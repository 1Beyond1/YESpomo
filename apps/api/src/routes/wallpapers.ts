import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { uploadWallpaperSchema } from '@yespomo/shared';
import { Hono } from 'hono';
import { getUserProfileById } from '../db/queries.js';
import { createRequireAuth } from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

const MAX_BYTES = 3 * 1024 * 1024; // 3 MB decoded ceiling
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;

const MIME_TO_EXT: Record<string, { ext: 'jpg' | 'png' | 'webp'; mime: string }> = {
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg' },
  'image/jpg': { ext: 'jpg', mime: 'image/jpeg' },
  'image/png': { ext: 'png', mime: 'image/png' },
  'image/webp': { ext: 'webp', mime: 'image/webp' },
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function extractFilenameFromUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/api/wallpapers/')) return null;
  const candidate = url.slice('/api/wallpapers/'.length);
  return SAFE_FILENAME_RE.test(candidate) ? candidate : null;
}

export function createWallpaperRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);
  const isMemory = config.wallpaperDir === ':memory:';
  const memoryStore = new Map<string, { buffer: Buffer; mime: string }>();

  if (!isMemory) {
    fs.mkdirSync(config.wallpaperDir, { recursive: true });
  }

  const removeStoredFile = (filename: string | null) => {
    if (!filename || !SAFE_FILENAME_RE.test(filename)) return;
    if (isMemory) {
      memoryStore.delete(filename);
      return;
    }
    const target = path.join(config.wallpaperDir, filename);
    try {
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // Ignore cleanup failures
    }
  };

  // Public immutable read by randomized unguessable filename (needed for CSS background-image)
  router.get('/:filename', (c) => {
    const filename = c.req.param('filename');
    if (!SAFE_FILENAME_RE.test(filename)) {
      return c.json({ error: '无效的壁纸路径' }, 400);
    }

    if (isMemory) {
      const entry = memoryStore.get(filename);
      if (!entry) {
        return c.json({ error: '壁纸不存在' }, 404);
      }
      return new Response(new Uint8Array(entry.buffer), {
        status: 200,
        headers: {
          'Content-Type': entry.mime,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    const fullPath = path.join(config.wallpaperDir, filename);
    if (!fs.existsSync(fullPath)) {
      return c.json({ error: '壁纸不存在' }, 404);
    }

    const ext = filename.split('.').pop() ?? 'jpg';
    const mime = EXT_TO_MIME[ext] ?? 'image/jpeg';
    const buffer = fs.readFileSync(fullPath);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  });

  // Upload & sync custom wallpaper
  router.post('/', requireAuth, async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = uploadWallpaperSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '壁纸格式有误' }, 400);
    }

    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
      parsed.data.dataUrl
    );
    if (!match) {
      return c.json({ error: '不支持的图片编码格式' }, 400);
    }

    const meta = MIME_TO_EXT[match[1]!];
    if (!meta) {
      return c.json({ error: '仅支持 JPG / PNG / WebP 图片' }, 400);
    }

    const buffer = Buffer.from(match[2]!.replace(/\s+/g, ''), 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) {
      return c.json({ error: '图片大小需在 3MB 以内' }, 400);
    }

    const existing = getUserProfileById(db, userId);
    if (!existing) {
      return c.json({ error: '账号不存在' }, 404);
    }

    const previousFilename = extractFilenameFromUrl(existing.settings.backgroundUrl);
    const filename = `wp_${randomBytes(12).toString('hex')}.${meta.ext}`;

    if (isMemory) {
      memoryStore.set(filename, { buffer, mime: meta.mime });
    } else {
      fs.mkdirSync(config.wallpaperDir, { recursive: true });
      fs.writeFileSync(path.join(config.wallpaperDir, filename), buffer);
    }

    const nextUrl = `/api/wallpapers/${filename}`;
    const nextSettings = {
      ...existing.settings,
      backgroundType: 'custom' as const,
      backgroundUrl: nextUrl,
    };

    db.prepare('UPDATE users SET settings_json = ? WHERE id = ?').run(
      JSON.stringify(nextSettings),
      userId
    );

    // Clean up previous custom wallpaper after DB update succeeds
    if (previousFilename && previousFilename !== filename) {
      removeStoredFile(previousFilename);
    }

    const user = getUserProfileById(db, userId)!;
    return c.json({ url: nextUrl, user }, 201);
  });

  // Delete custom wallpaper & reset background
  router.delete('/', requireAuth, (c) => {
    const userId = c.get('userId');
    const existing = getUserProfileById(db, userId);
    if (!existing) {
      return c.json({ error: '账号不存在' }, 404);
    }

    const previousFilename = extractFilenameFromUrl(existing.settings.backgroundUrl);
    const nextSettings = {
      ...existing.settings,
      backgroundType: existing.settings.backgroundType === 'custom' ? ('none' as const) : existing.settings.backgroundType,
      backgroundUrl: null,
    };

    db.prepare('UPDATE users SET settings_json = ? WHERE id = ?').run(
      JSON.stringify(nextSettings),
      userId
    );

    if (previousFilename) {
      removeStoredFile(previousFilename);
    }

    const user = getUserProfileById(db, userId)!;
    return c.json({ ok: true, user });
  });

  return router;
}
