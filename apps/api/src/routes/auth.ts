import { randomUUID } from 'node:crypto';
import {
  AVATAR_COLOR_PALETTE,
  DEFAULT_USER_SETTINGS,
  changePasswordSchema,
  getDefaultKaoyanExam,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '@yespomo/shared';
import { Hono } from 'hono';
import { runInTransaction } from '../db/index.js';
import { createDefaultSubjectsForUser, getUserProfileById } from '../db/queries.js';
import {
  createRequireAuth,
  generateFriendCode,
  hashPassword,
  signToken,
  verifyPassword,
} from '../middleware/auth.js';
import type { AppBindings, AppDeps } from '../types.js';

export function createAuthRoutes({ db, config }: AppDeps): Hono<AppBindings> {
  const router = new Hono<AppBindings>();
  const requireAuth = createRequireAuth(db, config.jwtSecret);

  router.post('/register', async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '注册信息填写有误' }, 400);
    }

    const data = parsed.data;
    if (config.inviteCode) {
      const submitted = (data.inviteCode ?? '').trim();
      if (submitted !== config.inviteCode) {
        return c.json({ error: '邀请码不正确或未填写' }, 403);
      }
    }

    const dupUsername = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)')
      .get(data.username);
    if (dupUsername) {
      return c.json({ error: '该用户名已被使用' }, 409);
    }

    const dupEmail = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
      .get(data.email);
    if (dupEmail) {
      return c.json({ error: '该邮箱已注册' }, 409);
    }

    const userId = randomUUID();
    const nowIso = new Date().toISOString();
    const defaultExam = getDefaultKaoyanExam();
    const avatarColor =
      AVATAR_COLOR_PALETTE[Math.floor(Math.random() * AVATAR_COLOR_PALETTE.length)] ?? '#D97757';
    const passwordHash = hashPassword(data.password);

    runInTransaction(db, () => {
      const friendCode = generateFriendCode(db);
      db.prepare(
        `INSERT INTO users (
           id, username, email, password_hash, display_name, bio, avatar_color,
           friend_code, exam_name, exam_date, target_school, daily_goal_minutes,
           settings_json, created_at
         ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, 360, ?, ?)`
      ).run(
        userId,
        data.username,
        data.email.toLowerCase(),
        passwordHash,
        data.displayName || data.username,
        avatarColor,
        friendCode,
        data.examName || defaultExam.examName,
        data.examDate || defaultExam.examDate,
        data.targetSchool ?? '',
        JSON.stringify(DEFAULT_USER_SETTINGS),
        nowIso
      );

      createDefaultSubjectsForUser(db, userId);
    });

    const user = getUserProfileById(db, userId)!;
    const token = await signToken(userId, config.jwtSecret);
    return c.json({ token, user }, 201);
  });

  router.post('/login', async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '登录信息不完整' }, 400);
    }

    const { identifier, password } = parsed.data;
    const row = db
      .prepare(
        `SELECT id, password_hash
         FROM users
         WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`
      )
      .get(identifier, identifier) as { id: string; password_hash: string } | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      return c.json({ error: '用户名/邮箱或密码错误' }, 401);
    }

    const user = getUserProfileById(db, row.id)!;
    const token = await signToken(row.id, config.jwtSecret);
    return c.json({ token, user });
  });

  router.get('/me', requireAuth, (c) => {
    const userId = c.get('userId');
    const user = getUserProfileById(db, userId);
    if (!user) {
      return c.json({ error: '账号不存在' }, 404);
    }
    return c.json({ user });
  });

  router.patch('/me', requireAuth, async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '资料更新参数有误' }, 400);
    }

    const existing = getUserProfileById(db, userId);
    if (!existing) {
      return c.json({ error: '账号不存在' }, 404);
    }

    const data = parsed.data;
    const mergedSettings = data.settings
      ? { ...existing.settings, ...data.settings }
      : existing.settings;

    db.prepare(
      `UPDATE users
       SET display_name = ?,
           bio = ?,
           avatar_color = ?,
           exam_name = ?,
           exam_date = ?,
           target_school = ?,
           daily_goal_minutes = ?,
           settings_json = ?
       WHERE id = ?`
    ).run(
      data.displayName ?? existing.displayName,
      data.bio ?? existing.bio,
      data.avatarColor ?? existing.avatarColor,
      data.examName ?? existing.examName,
      data.examDate ?? existing.examDate,
      data.targetSchool ?? existing.targetSchool,
      data.dailyGoalMinutes ?? existing.dailyGoalMinutes,
      JSON.stringify(mergedSettings),
      userId
    );

    const updated = getUserProfileById(db, userId)!;
    return c.json({ user: updated });
  });

  router.post('/password', requireAuth, async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }

    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? '密码参数有误' }, 400);
    }

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;
    if (!row) {
      return c.json({ error: '账号不存在' }, 404);
    }

    if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      return c.json({ error: '当前密码不正确' }, 401);
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);
    return c.json({ ok: true });
  });

  return router;
}
