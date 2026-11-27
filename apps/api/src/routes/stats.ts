import { Hono } from 'hono';
import { exportUserBackupData, getStatsOverview, resolveTodayDate } from '../db/queries.js';
import { createRequireAuth } from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

export function createStatsRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);

  router.use('*', requireAuth);

  router.get('/overview', (c) => {
    const userId = c.get('userId');
    const rawRange = c.req.query('range');
    const range: '7d' | '30d' | 'all' =
      rawRange === '7d' || rawRange === '30d' || rawRange === 'all' ? rawRange : '30d';
    const todayDate = resolveTodayDate(c.req.query('today'));
    const rawTz = c.req.query('tzOffset');
    const parsedTz = rawTz !== undefined && rawTz !== '' ? Number(rawTz) : undefined;
    const tzOffsetMinutes =
      parsedTz !== undefined && Number.isFinite(parsedTz) ? parsedTz : undefined;

    const overview = getStatsOverview(db, userId, range, todayDate, tzOffsetMinutes);
    return c.json(overview);
  });

  router.get('/export', (c) => {
    const userId = c.get('userId');
    const todayDate = resolveTodayDate(c.req.query('today'));
    const backup = exportUserBackupData(db, userId, todayDate);
    if (!backup) {
      return c.json({ error: '账号不存在' }, 404);
    }
    return c.json(backup);
  });

  return router;
}
