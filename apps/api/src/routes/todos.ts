import { randomUUID } from 'node:crypto';
import { createTodoSchema, updateTodoSchema } from '@yespomo/shared';
import { Hono } from 'hono';
import { getTodoByIdForUser, listTodosForUser } from '../db/queries.js';
import { createRequireAuth } from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

export function createTodoRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);

  router.use('*', requireAuth);

  router.get('/', (c) => {
    const userId = c.get('userId');
    const rawStatus = c.req.query('status');
    const status =
      rawStatus === 'active' || rawStatus === 'done' || rawStatus === 'all' ? rawStatus : 'all';
    const subjectId = c.req.query('subjectId') || undefined;

    const todos = listTodosForUser(db, userId, { status, subjectId });
    return c.json({ todos });
  });

  router.post('/', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = createTodoSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '待办参数有误' }, 400);
    }

    const data = parsed.data;
    const subjectId = data.subjectId ?? null;
    if (subjectId) {
      const subj = db
        .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
        .get(subjectId, userId);
      if (!subj) {
        return c.json({ error: '关联的科目不存在' }, 400);
      }
    }

    const maxRow = db
      .prepare('SELECT MAX(sort_order) AS max_order FROM todos WHERE user_id = ?')
      .get(userId) as { max_order: number | null } | undefined;
    const nextOrder = maxRow?.max_order !== null && maxRow?.max_order !== undefined
      ? Number(maxRow.max_order) + 1
      : 0;

    const id = randomUUID();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO todos (
         id, user_id, subject_id, title, estimated_pomos, completed_pomos,
         is_done, due_date, priority, sort_order, completed_at, created_at
       ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, NULL, ?)`
    ).run(
      id,
      userId,
      subjectId,
      data.title,
      data.estimatedPomos,
      data.dueDate ?? null,
      data.priority,
      nextOrder,
      nowIso
    );

    const todo = getTodoByIdForUser(db, userId, id)!;
    return c.json({ todo }, 201);
  });

  router.patch('/:id', async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = updateTodoSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '待办更新参数有误' }, 400);
    }

    const existing = db
      .prepare(
        `SELECT id, subject_id, title, estimated_pomos, completed_pomos,
                is_done, due_date, priority, sort_order, completed_at
         FROM todos
         WHERE id = ? AND user_id = ?`
      )
      .get(id, userId) as
      | {
          id: string;
          subject_id: string | null;
          title: string;
          estimated_pomos: number;
          completed_pomos: number;
          is_done: number;
          due_date: string | null;
          priority: number;
          sort_order: number;
          completed_at: string | null;
        }
      | undefined;

    if (!existing) {
      return c.json({ error: '待办任务不存在' }, 404);
    }

    const data = parsed.data;
    const nextSubjectId =
      data.subjectId !== undefined ? data.subjectId : existing.subject_id;
    if (nextSubjectId) {
      const subj = db
        .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
        .get(nextSubjectId, userId);
      if (!subj) {
        return c.json({ error: '关联的科目不存在' }, 400);
      }
    }

    const nextIsDone =
      data.isDone !== undefined ? (data.isDone ? 1 : 0) : existing.is_done;
    let nextCompletedAt = existing.completed_at;
    if (data.isDone === true && !existing.is_done) {
      nextCompletedAt = new Date().toISOString();
    } else if (data.isDone === false) {
      nextCompletedAt = null;
    }

    db.prepare(
      `UPDATE todos
       SET subject_id = ?,
           title = ?,
           estimated_pomos = ?,
           completed_pomos = ?,
           is_done = ?,
           due_date = ?,
           priority = ?,
           sort_order = ?,
           completed_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextSubjectId,
      data.title ?? existing.title,
      data.estimatedPomos ?? existing.estimated_pomos,
      data.completedPomos ?? existing.completed_pomos,
      nextIsDone,
      data.dueDate !== undefined ? data.dueDate : existing.due_date,
      data.priority ?? existing.priority,
      data.sortOrder ?? existing.sort_order,
      nextCompletedAt,
      id,
      userId
    );

    const todo = getTodoByIdForUser(db, userId, id)!;
    return c.json({ todo });
  });

  router.delete('/:id', (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');

    const result = db.prepare('DELETE FROM todos WHERE id = ? AND user_id = ?').run(id, userId);
    if (Number(result.changes) === 0) {
      return c.json({ error: '待办任务不存在' }, 404);
    }

    return c.json({ ok: true });
  });

  return router;
}
