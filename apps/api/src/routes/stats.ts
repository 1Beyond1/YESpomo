import { Hono } from 'hono';
import { getStatsOverview, resolveTodayDate } from '../db/queries.js';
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

    const overview = getStatsOverview(db, userId, range, todayDate);
    return c.json(overview);
  });

  return router;
}
