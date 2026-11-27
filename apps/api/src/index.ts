import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { loadConfig, type AppConfig, type CreateAppOptions } from './config.js';
import { seedDemoData } from './data/seed.js';
import { initDatabase } from './db/index.js';
import { createAuthRoutes } from './routes/auth.js';
import { createCompanionRoutes } from './routes/companion.js';
import { createSessionRoutes } from './routes/sessions.js';
import { createStatsRoutes } from './routes/stats.js';
import { createSubjectRoutes } from './routes/subjects.js';
import { createTodoRoutes } from './routes/todos.js';
import { createWallpaperRoutes } from './routes/wallpapers.js';
import type { AppBindings } from './types.js';

export interface CreatedApp {
  app: Hono<AppBindings>;
  db: DatabaseSync;
  config: AppConfig;
  close: () => void;
}

function buildCorsOriginResolver(corsOrigin: string) {
  const origins = corsOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (origins.length === 0 || origins.includes('*')) {
    return '*';
  }
  if (origins.length === 1) {
    return origins[0]!;
  }
  return (origin: string) => (origins.includes(origin) ? origin : origins[0]!);
}

export function createApp(options: CreateAppOptions = {}): CreatedApp {
  const cfg = loadConfig(options);
  const db = initDatabase(cfg.dbPath);
  seedDemoData(db, cfg.seedDemo);

  const deps = { db, config: cfg };
  const app = new Hono<AppBindings>();

  app.use(
    '/api/*',
    cors({
      origin: buildCorsOriginResolver(cfg.corsOrigin),
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    })
  );

  app.onError((err, c) => {
    const rawStatus = 'status' in err ? (err as { status?: unknown }).status : undefined;
    const status: ContentfulStatusCode =
      typeof rawStatus === 'number' ? (rawStatus as ContentfulStatusCode) : 500;
    if (status >= 500 && cfg.nodeEnv !== 'test') {
      console.error('[YESpomo API Error]', err);
    }
    const message =
      status < 500
        ? err.message || '请求参数有误'
        : cfg.nodeEnv === 'production'
          ? '服务器内部错误，请稍后再试'
          : err.message || 'Internal Server Error';
    return c.json({ error: message }, status);
  });

  const demoUserCheckStmt = db.prepare("SELECT 1 FROM users WHERE LOWER(username) = 'demo'");

  app.get('/api/health', (c) => {
    return c.json({
      ok: true,
      version: '0.3.1',
      inviteRequired: Boolean(cfg.inviteCode),
      demoEnabled: Boolean(cfg.seedDemo && demoUserCheckStmt.get()),
    });
  });

  app.route('/api/auth', createAuthRoutes(deps));
  app.route('/api/subjects', createSubjectRoutes(deps));
  app.route('/api/todos', createTodoRoutes(deps));
  app.route('/api/sessions', createSessionRoutes(deps));
  app.route('/api/stats', createStatsRoutes(deps));
  app.route('/api/companion', createCompanionRoutes(deps));
  app.route('/api/wallpapers', createWallpaperRoutes(deps));

  app.all('/api/*', (c) => c.json({ error: 'API route not found' }, 404));

  if (cfg.webDistDir) {
    const resolvedDist = path.resolve(cfg.webDistDir);
    const indexHtmlPath = path.join(resolvedDist, 'index.html');
    if (fs.existsSync(resolvedDist) && fs.existsSync(indexHtmlPath)) {
      const relativeRoot = (path.relative(process.cwd(), resolvedDist) || '.').replace(/\\/g, '/');
      app.use('/*', serveStatic({ root: relativeRoot }));
      app.get('*', (c) => {
        const html = fs.readFileSync(indexHtmlPath, 'utf-8');
        return c.html(html);
      });
    }
  }

  return {
    app,
    db,
    config: cfg,
    close: () => {
      try {
        db.close();
      } catch {
        // Ignore if already closed
      }
    },
  };
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return pathToFileURL(path.resolve(entry)).href.toLowerCase() === import.meta.url.toLowerCase();
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  const { app, config, close } = createApp();
  if (
    config.nodeEnv === 'production' &&
    (config.jwtSecret.length < 16 ||
      config.jwtSecret.includes('replace-me') ||
      config.jwtSecret.includes('change-me'))
  ) {
    console.warn(
      '[YESpomo Security Warning] JWT_SECRET is using a weak/default placeholder in production. Please set a 32+ char random secret in .env!'
    );
  }

  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
    },
    (info) => {
      console.log(
        `YESpomo API listening on http://localhost:${info.port} (env=${config.nodeEnv}, db=${config.dbPath}, seedDemo=${config.seedDemo})`
      );
    }
  );

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[YESpomo] Received ${signal}, closing server and SQLite WAL cleanly...`);
    server.close(() => {
      close();
      process.exit(0);
    });
    setTimeout(() => {
      close();
      process.exit(0);
    }, 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
