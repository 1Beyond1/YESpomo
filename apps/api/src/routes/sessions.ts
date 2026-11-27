import { randomUUID } from 'node:crypto';
import { createSessionSchema, formatLocalDate, updateSessionSchema } from '@yespomo/shared';
import { Hono } from 'hono';
import { runInTransaction } from '../db/index.js';
import { getSessionByIdForUser, listSessionsForUser } from '../db/queries.js';
import { createRequireAuth } from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function deriveSessionDate(startedAt: string): string {
  const parsed = new Date(startedAt);
  if (Number.isFinite(parsed.getTime())) {
    return formatLocalDate(parsed);
  }
  const prefix = startedAt.slice(0, 10);
  if (ISO_DATE_RE.test(prefix)) {
    return prefix;
  }
  return formatLocalDate(new Date());
}

export function createSessionRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);

  router.use('*', requireAuth);

  router.get('/', (c) => {
    const userId = c.get('userId');
    const date = c.req.query('date') || undefined;
    const subjectId = c.req.query('subjectId') || undefined;
    const rawLimit = c.req.query('limit');
    const parsedLimit = rawLimit ? Number(rawLimit) : 50;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 50;

    const sessions = listSessionsForUser(db, userId, { date, limit, subjectId });
    return c.json({ sessions });
  });

  router.post('/', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = createSessionSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '专注记录参数有误' }, 400);
    }

    const data = parsed.data;
    if (data.clientId) {
      const existing = db
        .prepare('SELECT id, user_id FROM focus_sessions WHERE client_id = ?')
        .get(data.clientId) as { id: string; user_id: string } | undefined;
      if (existing) {
        if (existing.user_id !== userId) {
          return c.json({ error: '专注记录标识冲突' }, 409);
        }
        const session = getSessionByIdForUser(db, userId, existing.id)!;
        return c.json({ session, deduplicated: true }, 200);
      }
    }

    // Verify ownership of referenced subject/todo gracefully so offline sync never drops sessions
    let validSubjectId: string | null = null;
    if (data.subjectId) {
      const subj = db
        .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
        .get(data.subjectId, userId);
      if (subj) {
        validSubjectId = data.subjectId;
      }
    }

    let validTodoId: string | null = null;
    if (data.todoId) {
      const todo = db
        .prepare('SELECT id FROM todos WHERE id = ? AND user_id = ?')
        .get(data.todoId, userId);
      if (todo) {
        validTodoId = data.todoId;
      }
    }

    const sessionId = randomUUID();
    const sessionDate = data.sessionDate ?? deriveSessionDate(data.startedAt);

    runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO focus_sessions (
           id, client_id, user_id, subject_id, todo_id, mode, phase,
           planned_seconds, actual_seconds, status, note, started_at, ended_at, session_date
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        sessionId,
        data.clientId ?? null,
        userId,
        validSubjectId,
        validTodoId,
        data.mode,
        data.phase,
        data.plannedSeconds,
        data.actualSeconds,
        data.status,
        data.note,
        data.startedAt,
        data.endedAt,
        sessionDate
      );

      if (data.phase === 'focus' && data.status !== 'abandoned' && validTodoId) {
        db.prepare(
          'UPDATE todos SET completed_pomos = completed_pomos + 1 WHERE id = ? AND user_id = ?'
        ).run(validTodoId, userId);
      }
    });

    const session = getSessionByIdForUser(db, userId, sessionId)!;
    return c.json({ session }, 201);
  });

  router.patch('/:id', async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = updateSessionSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '记录更新参数有误' }, 400);
    }

    const existing = db
      .prepare('SELECT id, subject_id, note FROM focus_sessions WHERE id = ? AND user_id = ?')
      .get(id, userId) as { id: string; subject_id: string | null; note: string } | undefined;

    if (!existing) {
      return c.json({ error: '专注记录不存在' }, 404);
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

    db.prepare(
      `UPDATE focus_sessions
       SET subject_id = ?, note = ?
       WHERE id = ? AND user_id = ?`
    ).run(nextSubjectId, data.note ?? existing.note, id, userId);

    const session = getSessionByIdForUser(db, userId, id)!;
    return c.json({ session });
  });

  router.delete('/:id', (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');

    const existing = db
      .prepare(
        'SELECT id, todo_id, phase, status FROM focus_sessions WHERE id = ? AND user_id = ?'
      )
      .get(id, userId) as
      | { id: string; todo_id: string | null; phase: string; status: string }
      | undefined;

    if (!existing) {
      return c.json({ error: '专注记录不存在' }, 404);
    }

    runInTransaction(db, () => {
      db.prepare('DELETE FROM focus_sessions WHERE id = ? AND user_id = ?').run(id, userId);

      if (existing.todo_id && existing.phase === 'focus' && existing.status !== 'abandoned') {
        db.prepare(
          'UPDATE todos SET completed_pomos = MAX(0, completed_pomos - 1) WHERE id = ? AND user_id = ?'
        ).run(existing.todo_id, userId);
      }
    });

    return c.json({ ok: true });
  });

  return router;
}
