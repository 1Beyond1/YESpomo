import fs from 'node:fs';
import path from 'node:path';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  dbPath: string;
  wallpaperDir: string;
  jwtSecret: string;
  inviteCode: string;
  corsOrigin: string;
  webDistDir: string;
  seedDemo: boolean;
}

export interface CreateAppOptions {
  port?: number;
  nodeEnv?: string;
  dbPath?: string;
  wallpaperDir?: string;
  jwtSecret?: string;
  inviteCode?: string;
  corsOrigin?: string;
  webDistDir?: string;
  seedDemo?: boolean;
}

function detectDefaultWebDist(): string {
  const candidates = [
    path.resolve(process.cwd(), 'apps/web/dist'),
    path.resolve(process.cwd(), '../web/dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return '';
}

function parseBoolEnv(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return undefined;
}

export function loadConfig(overrides: CreateAppOptions = {}): AppConfig {
  const portEnv = process.env.PORT ? Number(process.env.PORT) : 3002;
  const port = overrides.port ?? (Number.isFinite(portEnv) && portEnv > 0 ? portEnv : 3002);
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const seedDemoEnv = parseBoolEnv(process.env.SEED_DEMO);
  const seedDemo = overrides.seedDemo ?? seedDemoEnv ?? nodeEnv !== 'test';

  const dbPath = overrides.dbPath ?? process.env.DB_PATH ?? './data/yespomo.db';
  const defaultWallpaperDir =
    dbPath === ':memory:' ? ':memory:' : path.join(path.dirname(path.resolve(dbPath)), 'wallpapers');

  return {
    port,
    nodeEnv,
    dbPath,
    wallpaperDir: overrides.wallpaperDir ?? process.env.WALLPAPER_DIR ?? defaultWallpaperDir,
    jwtSecret: overrides.jwtSecret ?? process.env.JWT_SECRET ?? 'yespomo-dev-secret-change-me',
    inviteCode: overrides.inviteCode ?? process.env.INVITE_CODE ?? '',
    corsOrigin: overrides.corsOrigin ?? process.env.CORS_ORIGIN ?? '*',
    webDistDir: overrides.webDistDir ?? process.env.WEB_DIST_DIR ?? detectDefaultWebDist(),
    seedDemo,
  };
}

export const config: AppConfig = loadConfig();
