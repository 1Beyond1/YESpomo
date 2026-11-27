import { randomUUID } from 'node:crypto';
import { createSubjectSchema, updateSubjectSchema } from '@yespomo/shared';
import { Hono } from 'hono';
import {
  getSubjectByIdWithStats,
  listSubjectsWithStats,
  resolveTodayDate,
} from '../db/queries.js';
import { createRequireAuth } from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

export function createSubjectRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);

  router.use('*', requireAuth);

  router.get('/', (c) => {
    const userId = c.get('userId');
    const includeArchivedRaw = c.req.query('includeArchived');
    const includeArchived = includeArchivedRaw === '1' || includeArchivedRaw === 'true';
    const todayDate = resolveTodayDate(c.req.query('today'));

    const subjects = listSubjectsWithStats(db, userId, todayDate, includeArchived);
    return c.json({ subjects });
  });

  router.post('/', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = createSubjectSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '科目参数有误' }, 400);
    }

    const data = parsed.data;
    const maxRow = db
      .prepare('SELECT MAX(sort_order) AS max_order FROM subjects WHERE user_id = ?')
      .get(userId) as { max_order: number | null } | undefined;
    const nextOrder = maxRow?.max_order !== null && maxRow?.max_order !== undefined
      ? Number(maxRow.max_order) + 1
      : 0;

    const id = randomUUID();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO subjects (
         id, user_id, name, color, weekly_goal_minutes, sort_order, is_archived, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, userId, data.name, data.color, data.weeklyGoalMinutes, nextOrder, nowIso);

    const subject = getSubjectByIdWithStats(db, userId, id, resolveTodayDate())!;
    return c.json({ subject }, 201);
  });

  router.patch('/:id', async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = updateSubjectSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '科目更新参数有误' }, 400);
    }

    const existing = db
      .prepare(
        `SELECT id, name, color, weekly_goal_minutes, sort_order, is_archived
         FROM subjects
         WHERE id = ? AND user_id = ?`
      )
      .get(id, userId) as
      | {
          id: string;
          name: string;
          color: string;
          weekly_goal_minutes: number;
          sort_order: number;
          is_archived: number;
        }
      | undefined;

    if (!existing) {
      return c.json({ error: '科目不存在' }, 404);
    }

    const data = parsed.data;
    db.prepare(
      `UPDATE subjects
       SET name = ?,
           color = ?,
           weekly_goal_minutes = ?,
           sort_order = ?,
           is_archived = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      data.name ?? existing.name,
      data.color ?? existing.color,
      data.weeklyGoalMinutes ?? existing.weekly_goal_minutes,
      data.sortOrder ?? existing.sort_order,
      data.isArchived !== undefined ? (data.isArchived ? 1 : 0) : existing.is_archived,
      id,
      userId
    );

    const subject = getSubjectByIdWithStats(db, userId, id, resolveTodayDate())!;
    return c.json({ subject });
  });

  router.delete('/:id', (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');

    const result = db.prepare('DELETE FROM subjects WHERE id = ? AND user_id = ?').run(id, userId);
    if (Number(result.changes) === 0) {
      return c.json({ error: '科目不存在' }, 404);
    }

    return c.json({ ok: true });
  });

  return router;
}
