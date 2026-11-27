import { randomUUID } from 'node:crypto';
import {
  connectFriendSchema,
  createCheerSchema,
  createCompanionNoteSchema,
  formatLocalDate,
  heartbeatSchema,
} from '@yespomo/shared';
import { Hono } from 'hono';
import { runInTransaction } from '../db/index.js';
import {
  getCompanionCheerById,
  getCompanionNoteById,
  getCompanionOverview,
  resolveTodayDate,
} from '../db/queries.js';
import { createRequireAuth } from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

export function createCompanionRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);

  router.use('*', requireAuth);

  router.post('/heartbeat', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = heartbeatSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '状态心跳参数有误' }, 400);
    }

    const data = parsed.data;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO active_presence (
         user_id, status, subject_name, subject_color, task_title, mode, started_at, ends_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         status = excluded.status,
         subject_name = excluded.subject_name,
         subject_color = excluded.subject_color,
         task_title = excluded.task_title,
         mode = excluded.mode,
         started_at = excluded.started_at,
         ends_at = excluded.ends_at,
         updated_at = excluded.updated_at`
    ).run(
      userId,
      data.status,
      data.subjectName ?? null,
      data.subjectColor ?? null,
      data.taskTitle ?? null,
      data.mode ?? null,
      data.startedAt ?? null,
      data.endsAt ?? null,
      nowIso
    );

    return c.json({ ok: true });
  });

  router.get('/overview', (c) => {
    const userId = c.get('userId');
    const todayDate = resolveTodayDate(c.req.query('today'));
    const overview = getCompanionOverview(db, userId, todayDate);
    return c.json(overview);
  });

  router.post('/connect', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = connectFriendSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '配对码格式有误' }, 400);
    }

    const normalized = parsed.data.friendCode.trim().toUpperCase().replace(/\s+/g, '');
    const withPrefix = normalized.startsWith('YP-') ? normalized : `YP-${normalized}`;

    const target = db
      .prepare(
        `SELECT id, display_name
         FROM users
         WHERE UPPER(friend_code) = ? OR UPPER(friend_code) = ?`
      )
      .get(normalized, withPrefix) as { id: string; display_name: string } | undefined;

    if (!target) {
      return c.json({ error: '未找到对应的研友配对码，请核对后再试' }, 404);
    }

    if (target.id === userId) {
      return c.json({ error: '不能添加自己为研友哦' }, 400);
    }

    const nowIso = new Date().toISOString();
    runInTransaction(db, () => {
      const insertStmt = db.prepare(
        'INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
      );
      insertStmt.run(userId, target.id, nowIso);
      insertStmt.run(target.id, userId, nowIso);
    });

    return c.json({ ok: true, friendDisplayName: target.display_name });
  });

  router.delete('/friends/:id', (c) => {
    const userId = c.get('userId');
    const friendId = c.req.param('id');

    runInTransaction(db, () => {
      db.prepare(
        `DELETE FROM friendships
         WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)`
      ).run(userId, friendId, friendId, userId);
    });

    return c.json({ ok: true });
  });

  router.post('/notes', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = createCompanionNoteSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '寄语内容有误' }, 400);
    }

    const data = parsed.data;
    const toUserId = data.toUserId ?? null;
    if (toUserId && toUserId !== userId) {
      const isFriend = db
        .prepare('SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?')
        .get(userId, toUserId);
      if (!isFriend) {
        return c.json({ error: '只能向已配对的研友发送定向寄语' }, 400);
      }
    }

    const noteId = randomUUID();
    const nowIso = new Date().toISOString();
    const noteDate = data.noteDate ?? formatLocalDate(new Date());

    db.prepare(
      `INSERT INTO companion_notes (
         id, from_user_id, to_user_id, content, mood_tag, note_date, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(noteId, userId, toUserId, data.content, data.moodTag, noteDate, nowIso);

    const note = getCompanionNoteById(db, noteId, userId)!;
    return c.json({ note }, 201);
  });

  router.delete('/notes/:id', (c) => {
    const userId = c.get('userId');
    const noteId = c.req.param('id');

    const row = db
      .prepare('SELECT from_user_id FROM companion_notes WHERE id = ?')
      .get(noteId) as { from_user_id: string } | undefined;

    if (!row) {
      return c.json({ error: '寄语不存在' }, 404);
    }

    if (row.from_user_id !== userId) {
      return c.json({ error: '只能删除自己发布的寄语' }, 403);
    }

    db.prepare('DELETE FROM companion_notes WHERE id = ?').run(noteId);
    return c.json({ ok: true });
  });

  router.post('/cheers', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = createCheerSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '互动参数有误' }, 400);
    }

    const { toUserId, kind } = parsed.data;
    if (toUserId === userId) {
      return c.json({ error: '不能给自己隔空打气哦' }, 400);
    }

    const isFriend = db
      .prepare('SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?')
      .get(userId, toUserId);
    if (!isFriend) {
      return c.json({ error: '只能向已配对的研友送出暖心互动' }, 403);
    }

    // Gentle 15-second cooldown per friend to prevent accidental double-taps
    const recent = db
      .prepare(
        `SELECT created_at
         FROM companion_cheers
         WHERE from_user_id = ? AND to_user_id = ?
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get(userId, toUserId) as { created_at: string } | undefined;

    if (recent && Date.now() - Date.parse(recent.created_at) < 15_000) {
      return c.json({ error: '心意刚刚送出啦，稍等片刻再互动吧' }, 429);
    }

    const cheerId = randomUUID();
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO companion_cheers (id, from_user_id, to_user_id, kind, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(cheerId, userId, toUserId, kind, nowIso);

    const cheer = getCompanionCheerById(db, cheerId, userId)!;
    return c.json({ cheer }, 201);
  });

  return router;
}
