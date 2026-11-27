import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  AuthResponse,
  CompanionCheerItem,
  CompanionNoteItem,
  CompanionOverviewResponse,
  ExportedUserBackup,
  FocusSessionItem,
  HealthResponse,
  StatsOverviewResponse,
  SubjectItem,
  TodoItem,
  UserProfile,
} from '@yespomo/shared';
import type { Hono } from 'hono';
import { seedDemoData } from '../data/seed.js';
import { createApp, type CreatedApp } from '../index.js';
import type { AppBindings } from '../types.js';

interface JsonResponse<T> {
  status: number;
  data: T;
}

async function jsonReq<T = Record<string, unknown>>(
  app: Hono<AppBindings>,
  method: string,
  path: string,
  body?: unknown,
  token?: string
): Promise<JsonResponse<T>> {
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await app.request(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = (text ? JSON.parse(text) : null) as T;
  return { status: res.status, data };
}

function createTestApp(overrides: Parameters<typeof createApp>[0] = {}): CreatedApp {
  return createApp({
    dbPath: ':memory:',
    nodeEnv: 'test',
    jwtSecret: 'test-jwt-secret-yespomo',
    seedDemo: false,
    webDistDir: '',
    ...overrides,
  });
}

async function registerUser(
  app: Hono<AppBindings>,
  overrides: Partial<{
    username: string;
    email: string;
    password: string;
    displayName: string;
    examName: string;
    examDate: string;
    targetSchool: string;
    inviteCode: string;
  }> = {}
): Promise<AuthResponse> {
  const payload = {
    username: overrides.username ?? 'kaoyan01',
    email: overrides.email ?? 'kaoyan01@yespomo.app',
    password: overrides.password ?? 'secret123',
    displayName: overrides.displayName ?? '小研',
    examName: overrides.examName ?? '2027 考研初试',
    examDate: overrides.examDate ?? '2026-12-19',
    targetSchool: overrides.targetSchool ?? '清华大学',
    ...(overrides.inviteCode !== undefined ? { inviteCode: overrides.inviteCode } : {}),
  };

  const res = await jsonReq<AuthResponse>(app, 'POST', '/api/auth/register', payload);
  assert.equal(res.status, 201);
  return res.data;
}

describe('YESpomo API Integration Tests', () => {
  it('handles health check, 404 fallback, and invite code gating', async () => {
    const open = createTestApp();
    try {
      const health = await jsonReq<HealthResponse>(open.app, 'GET', '/api/health');
      assert.equal(health.status, 200);
      assert.deepEqual(health.data, {
        ok: true,
        version: '0.3.1',
        inviteRequired: false,
        demoEnabled: false,
      });

      const notFound = await jsonReq<{ error: string }>(open.app, 'GET', '/api/unknown-route');
      assert.equal(notFound.status, 404);
      assert.ok(notFound.data.error);
    } finally {
      open.close();
    }

    const gated = createTestApp({ inviteCode: 'KAOYAN2027' });
    try {
      const health = await jsonReq<HealthResponse>(gated.app, 'GET', '/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.data.inviteRequired, true);

      const noCode = await jsonReq<{ error: string }>(gated.app, 'POST', '/api/auth/register', {
        username: 'alice',
        email: 'alice@yespomo.app',
        password: 'password123',
      });
      assert.equal(noCode.status, 403);

      const wrongCode = await jsonReq<{ error: string }>(gated.app, 'POST', '/api/auth/register', {
        username: 'alice',
        email: 'alice@yespomo.app',
        password: 'password123',
        inviteCode: 'WRONG',
      });
      assert.equal(wrongCode.status, 403);

      const okReg = await jsonReq<AuthResponse>(gated.app, 'POST', '/api/auth/register', {
        username: 'alice',
        email: 'alice@yespomo.app',
        password: 'password123',
        inviteCode: 'KAOYAN2027',
      });
      assert.equal(okReg.status, 201);
      assert.equal(okReg.data.user.username, 'alice');
    } finally {
      gated.close();
    }
  });

  it('supports register, login by username/email, and profile/settings updates', async () => {
    const ctx = createTestApp();
    try {
      const reg = await registerUser(ctx.app, {
        username: 'LinWei',
        email: 'LinWei@YesPomo.App',
        password: 'mypassword',
        displayName: '林微',
      });

      assert.ok(reg.token);
      assert.match(reg.user.friendCode, /^YP-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,5}$/);
      assert.equal(reg.user.settings.focusMinutes, 50);
      assert.equal(reg.user.settings.chimeSound, 'bowl');

      // Duplicate username or email rejected
      const dupUser = await jsonReq(ctx.app, 'POST', '/api/auth/register', {
        username: 'linwei',
        email: 'other@yespomo.app',
        password: 'password123',
      });
      assert.equal(dupUser.status, 409);

      const dupEmail = await jsonReq(ctx.app, 'POST', '/api/auth/register', {
        username: 'otheruser',
        email: 'linwei@yespomo.app',
        password: 'password123',
      });
      assert.equal(dupEmail.status, 409);

      // Login by username (case-insensitive)
      const loginUser = await jsonReq<AuthResponse>(ctx.app, 'POST', '/api/auth/login', {
        identifier: 'linwei',
        password: 'mypassword',
      });
      assert.equal(loginUser.status, 200);
      assert.equal(loginUser.data.user.id, reg.user.id);

      // Login by email (case-insensitive)
      const loginEmail = await jsonReq<AuthResponse>(ctx.app, 'POST', '/api/auth/login', {
        identifier: 'LINWEI@yespomo.app',
        password: 'mypassword',
      });
      assert.equal(loginEmail.status, 200);
      assert.equal(loginEmail.data.user.id, reg.user.id);

      // Wrong password rejected
      const badPwd = await jsonReq(ctx.app, 'POST', '/api/auth/login', {
        identifier: 'linwei',
        password: 'wrongpassword',
      });
      assert.equal(badPwd.status, 401);

      // Auth middleware blocks missing token
      const unauth = await jsonReq(ctx.app, 'GET', '/api/auth/me');
      assert.equal(unauth.status, 401);

      // GET /me and PATCH /me (partial settings merge)
      const me = await jsonReq<{ user: UserProfile }>(
        ctx.app,
        'GET',
        '/api/auth/me',
        undefined,
        reg.token
      );
      assert.equal(me.status, 200);
      assert.equal(me.data.user.displayName, '林微');

      const patched = await jsonReq<{ user: UserProfile }>(
        ctx.app,
        'PATCH',
        '/api/auth/me',
        {
          displayName: '林微·冲刺版',
          bio: '稳扎稳打',
          examName: '2027 硕士研究生初试',
          examDate: '2026-12-20',
          targetSchool: '浙江大学计算机',
          dailyGoalMinutes: 420,
          settings: {
            focusMinutes: 45,
            theme: 'dark',
          },
        },
        reg.token
      );
      assert.equal(patched.status, 200);
      assert.equal(patched.data.user.displayName, '林微·冲刺版');
      assert.equal(patched.data.user.targetSchool, '浙江大学计算机');
      assert.equal(patched.data.user.dailyGoalMinutes, 420);
      assert.equal(patched.data.user.settings.focusMinutes, 45);
      assert.equal(patched.data.user.settings.theme, 'dark');
      // Preserves untouched defaults
      assert.equal(patched.data.user.settings.shortBreakMinutes, 10);
      assert.equal(patched.data.user.settings.chimeSound, 'bowl');
    } finally {
      ctx.close();
    }
  });

  it('initializes default Kaoyan subjects and supports subject CRUD', async () => {
    const ctx = createTestApp();
    try {
      const { token } = await registerUser(ctx.app);

      const listRes = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects',
        undefined,
        token
      );
      assert.equal(listRes.status, 200);
      assert.equal(listRes.data.subjects.length, 4);
      assert.deepEqual(
        listRes.data.subjects.map((s) => s.name),
        ['数学', '英语', '专业课', '政治']
      );

      // Create custom subject
      const created = await jsonReq<{ subject: SubjectItem }>(
        ctx.app,
        'POST',
        '/api/subjects',
        { name: '复试机试', color: '#7A6388', weeklyGoalMinutes: 300 },
        token
      );
      assert.equal(created.status, 201);
      assert.equal(created.data.subject.name, '复试机试');
      assert.equal(created.data.subject.weeklyGoalMinutes, 300);

      // Update & archive subject
      const updated = await jsonReq<{ subject: SubjectItem }>(
        ctx.app,
        'PATCH',
        `/api/subjects/${created.data.subject.id}`,
        { name: '机试算法', isArchived: true, weeklyGoalMinutes: 420 },
        token
      );
      assert.equal(updated.status, 200);
      assert.equal(updated.data.subject.name, '机试算法');
      assert.equal(updated.data.subject.isArchived, true);
      assert.equal(updated.data.subject.weeklyGoalMinutes, 420);

      // Archived hidden by default, shown when includeArchived=1
      const activeOnly = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects',
        undefined,
        token
      );
      assert.equal(activeOnly.data.subjects.length, 4);

      const withArchived = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects?includeArchived=1',
        undefined,
        token
      );
      assert.equal(withArchived.data.subjects.length, 5);

      // Delete subject
      const del = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'DELETE',
        `/api/subjects/${created.data.subject.id}`,
        undefined,
        token
      );
      assert.equal(del.status, 200);
      assert.equal(del.data.ok, true);

      const afterDel = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects?includeArchived=1',
        undefined,
        token
      );
      assert.equal(afterDel.data.subjects.length, 4);
    } finally {
      ctx.close();
    }
  });

  it('supports todo CRUD, completion timestamps, session deduplication, and completedPomos auto-increment', async () => {
    const ctx = createTestApp();
    try {
      const { token } = await registerUser(ctx.app);
      const { data: subjData } = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects',
        undefined,
        token
      );
      const math = subjData.subjects[0]!;
      const english = subjData.subjects[1]!;

      // Create todo linked to math
      const createdTodo = await jsonReq<{ todo: TodoItem }>(
        ctx.app,
        'POST',
        '/api/todos',
        {
          title: '完成 2024 数学一真题套卷',
          subjectId: math.id,
          estimatedPomos: 3,
          dueDate: '2026-11-27',
          priority: 3,
        },
        token
      );
      assert.equal(createdTodo.status, 201);
      assert.equal(createdTodo.data.todo.subjectName, '数学');
      assert.equal(createdTodo.data.todo.completedPomos, 0);
      assert.equal(createdTodo.data.todo.isDone, false);
      assert.equal(createdTodo.data.todo.completedAt, null);

      const todoId = createdTodo.data.todo.id;

      // Toggle isDone true -> sets completedAt, then false -> clears completedAt
      const markedDone = await jsonReq<{ todo: TodoItem }>(
        ctx.app,
        'PATCH',
        `/api/todos/${todoId}`,
        { isDone: true },
        token
      );
      assert.equal(markedDone.status, 200);
      assert.equal(markedDone.data.todo.isDone, true);
      assert.ok(markedDone.data.todo.completedAt);

      const markedActive = await jsonReq<{ todo: TodoItem }>(
        ctx.app,
        'PATCH',
        `/api/todos/${todoId}`,
        { isDone: false },
        token
      );
      assert.equal(markedActive.data.todo.isDone, false);
      assert.equal(markedActive.data.todo.completedAt, null);

      // Record a completed focus session linked to todo with clientId
      const sessionPayload = {
        clientId: 'client-pomo-001',
        subjectId: math.id,
        todoId,
        mode: 'pomodoro',
        phase: 'focus',
        plannedSeconds: 3000,
        actualSeconds: 3000,
        status: 'completed',
        note: '第一轮选填完成',
        startedAt: '2026-11-27T09:00:00+08:00',
        endedAt: '2026-11-27T09:50:00+08:00',
        sessionDate: '2026-11-27',
      };

      const sess1 = await jsonReq<{ session: FocusSessionItem; deduplicated?: boolean }>(
        ctx.app,
        'POST',
        '/api/sessions',
        sessionPayload,
        token
      );
      assert.equal(sess1.status, 201);
      assert.equal(sess1.data.deduplicated, undefined);
      assert.equal(sess1.data.session.subjectName, '数学');
      assert.equal(sess1.data.session.todoTitle, '完成 2024 数学一真题套卷');

      // Resubmit exact same clientId -> deduplicated, no extra pomo increment
      const sessDup = await jsonReq<{ session: FocusSessionItem; deduplicated?: boolean }>(
        ctx.app,
        'POST',
        '/api/sessions',
        sessionPayload,
        token
      );
      assert.equal(sessDup.status, 200);
      assert.equal(sessDup.data.deduplicated, true);
      assert.equal(sessDup.data.session.id, sess1.data.session.id);

      // Abandoned session should NOT increment completedPomos
      const sessAbandoned = await jsonReq<{ session: FocusSessionItem }>(
        ctx.app,
        'POST',
        '/api/sessions',
        {
          subjectId: math.id,
          todoId,
          mode: 'pomodoro',
          phase: 'focus',
          plannedSeconds: 3000,
          actualSeconds: 300,
          status: 'abandoned',
          startedAt: '2026-11-27T10:00:00+08:00',
          endedAt: '2026-11-27T10:05:00+08:00',
          sessionDate: '2026-11-27',
        },
        token
      );
      assert.equal(sessAbandoned.status, 201);

      // Break phase should NOT increment completedPomos
      const sessBreak = await jsonReq<{ session: FocusSessionItem }>(
        ctx.app,
        'POST',
        '/api/sessions',
        {
          subjectId: math.id,
          todoId,
          mode: 'pomodoro',
          phase: 'short_break',
          plannedSeconds: 600,
          actualSeconds: 600,
          status: 'completed',
          startedAt: '2026-11-27T10:05:00+08:00',
          endedAt: '2026-11-27T10:15:00+08:00',
          sessionDate: '2026-11-27',
        },
        token
      );
      assert.equal(sessBreak.status, 201);

      // Manual backfill session SHOULD increment completedPomos
      const sessManual = await jsonReq<{ session: FocusSessionItem }>(
        ctx.app,
        'POST',
        '/api/sessions',
        {
          subjectId: math.id,
          todoId,
          mode: 'stopwatch',
          phase: 'focus',
          plannedSeconds: 1800,
          actualSeconds: 2400,
          status: 'manual',
          note: '图书馆纸质刷题补录',
          startedAt: '2026-11-27T14:00:00+08:00',
          endedAt: '2026-11-27T14:40:00+08:00',
          sessionDate: '2026-11-27',
        },
        token
      );
      assert.equal(sessManual.status, 201);

      // Verify todo completedPomos === 2 (completed + manual only)
      const todosActive = await jsonReq<{ todos: TodoItem[] }>(
        ctx.app,
        'GET',
        `/api/todos?status=active&subjectId=${math.id}`,
        undefined,
        token
      );
      assert.equal(todosActive.data.todos.length, 1);
      assert.equal(todosActive.data.todos[0]!.completedPomos, 2);

      // Edit session note & subject
      const editedSession = await jsonReq<{ session: FocusSessionItem }>(
        ctx.app,
        'PATCH',
        `/api/sessions/${sessManual.data.session.id}`,
        { subjectId: english.id, note: '更正为英语精读补录' },
        token
      );
      assert.equal(editedSession.status, 200);
      assert.equal(editedSession.data.session.subjectName, '英语');
      assert.equal(editedSession.data.session.note, '更正为英语精读补录');

      // Delete session and todo
      const delSess = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'DELETE',
        `/api/sessions/${sessAbandoned.data.session.id}`,
        undefined,
        token
      );
      assert.equal(delSess.status, 200);
      assert.equal(delSess.data.ok, true);

      const listSess = await jsonReq<{ sessions: FocusSessionItem[] }>(
        ctx.app,
        'GET',
        '/api/sessions?date=2026-11-27',
        undefined,
        token
      );
      assert.equal(listSess.data.sessions.length, 3);

      const delTodo = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'DELETE',
        `/api/todos/${todoId}`,
        undefined,
        token
      );
      assert.equal(delTodo.status, 200);
    } finally {
      ctx.close();
    }
  });

  it('computes accurate stats overview (112-day heatmap, breakdown, streak, and countdown)', async () => {
    const ctx = createTestApp();
    try {
      const { token } = await registerUser(ctx.app, {
        examName: '2027 考研初试',
        examDate: '2026-12-19',
        targetSchool: '复旦大学',
      });
      const { data: subjData } = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects',
        undefined,
        token
      );
      const math = subjData.subjects[0]!;
      const english = subjData.subjects[1]!;

      const postFocus = (
        date: string,
        subjectId: string,
        minutes: number,
        hour: number,
        status: 'completed' | 'abandoned' | 'manual' = 'completed'
      ) => {
        const hh = String(hour).padStart(2, '0');
        return jsonReq(
          ctx.app,
          'POST',
          '/api/sessions',
          {
            subjectId,
            mode: 'pomodoro',
            phase: 'focus',
            plannedSeconds: minutes * 60,
            actualSeconds: minutes * 60,
            status,
            startedAt: `${date}T${hh}:00:00+08:00`,
            endedAt: `${date}T${hh}:50:00+08:00`,
            sessionDate: date,
          },
          token
        );
      };

      // Day -3 (2026-11-24): 360 mins -> level 4
      await postFocus('2026-11-24', math.id, 180, 9);
      await postFocus('2026-11-24', english.id, 180, 14);
      // Day -2 (2026-11-25): 180 mins -> level 3
      await postFocus('2026-11-25', math.id, 180, 10);
      // Day -1 (2026-11-26): 90 mins -> level 2
      await postFocus('2026-11-26', english.id, 90, 20);
      // Abandoned on today (should be ignored completely)
      await postFocus('2026-11-27', math.id, 50, 8, 'abandoned');

      // Check streak when today has no valid session yet, but yesterday does -> streakDays should still be 3!
      const statsBeforeToday = await jsonReq<StatsOverviewResponse>(
        ctx.app,
        'GET',
        '/api/stats/overview?range=7d&today=2026-11-27',
        undefined,
        token
      );
      assert.equal(statsBeforeToday.status, 200);
      assert.equal(statsBeforeToday.data.todayMinutes, 0);
      assert.equal(statsBeforeToday.data.streakDays, 3);
      assert.equal(statsBeforeToday.data.longestStreak, 3);
      assert.equal(statsBeforeToday.data.totalStudyDays, 3);

      // Now log 50 mins today -> level 1, streakDays becomes 4
      await postFocus('2026-11-27', math.id, 50, 9);

      const stats = await jsonReq<StatsOverviewResponse>(
        ctx.app,
        'GET',
        '/api/stats/overview?range=7d&today=2026-11-27',
        undefined,
        token
      );
      assert.equal(stats.status, 200);
      assert.equal(stats.data.todayDate, '2026-11-27');
      assert.equal(stats.data.todayMinutes, 50);
      assert.equal(stats.data.todaySessions, 1);
      assert.equal(stats.data.weekMinutes, 680);
      assert.equal(stats.data.totalMinutes, 680);
      assert.equal(stats.data.totalSessions, 5);
      assert.equal(stats.data.streakDays, 4);
      assert.equal(stats.data.longestStreak, 4);
      assert.equal(stats.data.totalStudyDays, 4);

      assert.equal(stats.data.heatmap.length, 112);
      assert.equal(stats.data.heatmap[111]!.date, '2026-11-27');
      assert.equal(stats.data.heatmap[111]!.level, 1);
      assert.equal(stats.data.heatmap[110]!.level, 2);
      assert.equal(stats.data.heatmap[109]!.level, 3);
      assert.equal(stats.data.heatmap[108]!.level, 4);
      assert.equal(stats.data.heatmap[0]!.level, 0);

      assert.equal(stats.data.dailyTrend.length, 14);
      assert.equal(stats.data.dailyTrend[13]!.label, '11/27');
      assert.equal(stats.data.dailyTrend[13]!.minutes, 50);

      assert.equal(stats.data.hourlyDistribution.length, 24);
      const totalHourlyMinutes = stats.data.hourlyDistribution.reduce(
        (sum, item) => sum + item.minutes,
        0
      );
      assert.equal(totalHourlyMinutes, 680);

      // Subject breakdown: math = 180 + 180 + 50 = 410 (60%), english = 180 + 90 = 270 (40%)
      assert.equal(stats.data.subjectBreakdown.length, 2);
      assert.equal(stats.data.subjectBreakdown[0]!.name, '数学');
      assert.equal(stats.data.subjectBreakdown[0]!.minutes, 410);
      assert.equal(stats.data.subjectBreakdown[0]!.ratio, 60);
      assert.equal(stats.data.subjectBreakdown[1]!.name, '英语');
      assert.equal(stats.data.subjectBreakdown[1]!.minutes, 270);
      assert.equal(stats.data.subjectBreakdown[1]!.ratio, 40);

      assert.equal(stats.data.todaySubjectBreakdown.length, 1);
      assert.equal(stats.data.todaySubjectBreakdown[0]!.ratio, 100);

      assert.equal(stats.data.examCountdown.daysLeft, 22);
      assert.equal(stats.data.examCountdown.targetSchool, '复旦大学');
      assert.ok(stats.data.recentQuote.text.length > 0);
    } finally {
      ctx.close();
    }
  });

  it('supports friendCode pairing, live heartbeat presence, companion notes, and permissions', async () => {
    const ctx = createTestApp();
    try {
      const userA = await registerUser(ctx.app, {
        username: 'usera',
        email: 'a@yespomo.app',
        displayName: '甲同学',
      });
      const userB = await registerUser(ctx.app, {
        username: 'userb',
        email: 'b@yespomo.app',
        displayName: '乙同学',
      });

      // Cannot pair with self
      const selfConnect = await jsonReq(
        ctx.app,
        'POST',
        '/api/companion/connect',
        { friendCode: userA.user.friendCode },
        userA.token
      );
      assert.equal(selfConnect.status, 400);

      // Unknown code -> 404
      const badConnect = await jsonReq(
        ctx.app,
        'POST',
        '/api/companion/connect',
        { friendCode: 'YP-ZZZZ' },
        userA.token
      );
      assert.equal(badConnect.status, 404);

      // Pair A -> B with lowercase and extra spaces
      const connected = await jsonReq<{ ok: boolean; friendDisplayName: string }>(
        ctx.app,
        'POST',
        '/api/companion/connect',
        { friendCode: `  ${userB.user.friendCode.toLowerCase()}  ` },
        userA.token
      );
      assert.equal(connected.status, 200);
      assert.equal(connected.data.ok, true);
      assert.equal(connected.data.friendDisplayName, '乙同学');

      // Reconnecting is idempotent
      const connectedAgain = await jsonReq<{ ok: boolean; friendDisplayName: string }>(
        ctx.app,
        'POST',
        '/api/companion/connect',
        { friendCode: userB.user.friendCode },
        userA.token
      );
      assert.equal(connectedAgain.status, 200);

      // B sends live focusing heartbeat
      const now = Date.now();
      const hb = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'POST',
        '/api/companion/heartbeat',
        {
          status: 'focusing',
          subjectName: '数学',
          subjectColor: '#D97757',
          taskTitle: '高数中值定理专题',
          mode: 'pomodoro',
          startedAt: new Date(now - 10 * 60_000).toISOString(),
          endsAt: new Date(now + 40 * 60_000).toISOString(),
        },
        userB.token
      );
      assert.equal(hb.status, 200);
      assert.equal(hb.data.ok, true);

      // A sends a self note, then B sends a directed note to A
      const noteA = await jsonReq<{ note: CompanionNoteItem }>(
        ctx.app,
        'POST',
        '/api/companion/notes',
        { content: '今天也要稳住心态！', moodTag: '加油打气' },
        userA.token
      );
      assert.equal(noteA.status, 201);
      assert.equal(noteA.data.note.isMine, true);

      const noteB = await jsonReq<{ note: CompanionNoteItem }>(
        ctx.app,
        'POST',
        '/api/companion/notes',
        { toUserId: userA.user.id, content: '一起加油上岸！', moodTag: '一起上岸' },
        userB.token
      );
      assert.equal(noteB.status, 201);
      assert.equal(noteB.data.note.toDisplayName, '甲同学');

      // A inspects companion overview -> sees B live focusing & B's directed note pinned
      const overviewA = await jsonReq<CompanionOverviewResponse>(
        ctx.app,
        'GET',
        '/api/companion/overview?today=2026-11-27',
        undefined,
        userA.token
      );
      assert.equal(overviewA.status, 200);
      assert.equal(overviewA.data.myFriendCode, userA.user.friendCode);
      assert.equal(overviewA.data.friends.length, 1);
      assert.equal(overviewA.data.friends[0]!.displayName, '乙同学');
      assert.equal(overviewA.data.friends[0]!.presence.status, 'focusing');
      assert.equal(overviewA.data.friends[0]!.presence.isOnline, true);
      assert.equal(overviewA.data.friends[0]!.presence.subjectName, '数学');
      assert.equal(overviewA.data.notes.length, 2);
      assert.equal(overviewA.data.pinnedNote?.id, noteB.data.note.id);

      // Permission check: A cannot delete B's note (403), but CAN delete A's own note (200)
      const forbiddenDel = await jsonReq(
        ctx.app,
        'DELETE',
        `/api/companion/notes/${noteB.data.note.id}`,
        undefined,
        userA.token
      );
      assert.equal(forbiddenDel.status, 403);

      const ownDel = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'DELETE',
        `/api/companion/notes/${noteA.data.note.id}`,
        undefined,
        userA.token
      );
      assert.equal(ownDel.status, 200);
      assert.equal(ownDel.data.ok, true);

      // Expire B's presence manually in DB -> should automatically degrade to idle / offline
      const pastIso = new Date(Date.now() - 10 * 60_000).toISOString();
      ctx.db
        .prepare('UPDATE active_presence SET updated_at = ?, ends_at = ? WHERE user_id = ?')
        .run(pastIso, pastIso, userB.user.id);

      const overviewAfterExpire = await jsonReq<CompanionOverviewResponse>(
        ctx.app,
        'GET',
        '/api/companion/overview?today=2026-11-27',
        undefined,
        userA.token
      );
      assert.equal(overviewAfterExpire.data.friends[0]!.presence.status, 'idle');
      assert.equal(overviewAfterExpire.data.friends[0]!.presence.isOnline, false);

      // Remove friendship -> both sides disconnected
      const removeFriend = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'DELETE',
        `/api/companion/friends/${userB.user.id}`,
        undefined,
        userA.token
      );
      assert.equal(removeFriend.status, 200);

      const overviewB = await jsonReq<CompanionOverviewResponse>(
        ctx.app,
        'GET',
        '/api/companion/overview?today=2026-11-27',
        undefined,
        userB.token
      );
      assert.equal(overviewB.data.friends.length, 0);
    } finally {
      ctx.close();
    }
  });

  it('seeds demo and companion data idempotently when seedDemo is enabled', async () => {
    const ctx = createTestApp({ seedDemo: true });
    try {
      // Calling seedDemoData again should be a no-op
      seedDemoData(ctx.db, true);

      const demoHealth = await jsonReq<HealthResponse>(ctx.app, 'GET', '/api/health');
      assert.equal(demoHealth.status, 200);
      assert.equal(demoHealth.data.demoEnabled, true);

      const loginRes = await jsonReq<AuthResponse>(ctx.app, 'POST', '/api/auth/login', {
        identifier: 'demo',
        password: 'yespomo123',
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.data.user.displayName, '林微');

      const token = loginRes.data.token;
      const [subjectsRes, todosRes, statsRes, companionRes] = await Promise.all([
        jsonReq<{ subjects: SubjectItem[] }>(ctx.app, 'GET', '/api/subjects', undefined, token),
        jsonReq<{ todos: TodoItem[] }>(ctx.app, 'GET', '/api/todos', undefined, token),
        jsonReq<StatsOverviewResponse>(ctx.app, 'GET', '/api/stats/overview?range=30d', undefined, token),
        jsonReq<CompanionOverviewResponse>(ctx.app, 'GET', '/api/companion/overview', undefined, token),
      ]);

      assert.equal(subjectsRes.data.subjects.length, 4);
      assert.equal(todosRes.data.todos.length, 4);
      assert.ok(statsRes.data.todayMinutes >= 150);
      assert.ok(statsRes.data.totalSessions > 20);
      assert.equal(statsRes.data.heatmap.length, 112);

      assert.equal(companionRes.data.friends.length, 1);
      assert.equal(companionRes.data.friends[0]!.displayName, '阿舟');
      assert.equal(companionRes.data.friends[0]!.presence.isOnline, true);
      assert.equal(companionRes.data.notes.length, 2);
      assert.ok(companionRes.data.pinnedNote);
      assert.equal(companionRes.data.recentCheers.length, 1);
      assert.equal(companionRes.data.todayReceivedCheers, 1);
      assert.ok(statsRes.data.weeklyInsight.suggestion.length > 0);
    } finally {
      ctx.close();
    }
  });

  it('supports password change, session delete completedPomos rollback, tzOffset stats, JSON backup export, and companion cheers', async () => {
    const ctx = createTestApp();
    try {
      const userA = await registerUser(ctx.app, {
        username: 'cheer_a',
        email: 'cheera@yespomo.app',
        password: 'oldpassword',
        displayName: '早睡小研',
      });
      const userB = await registerUser(ctx.app, {
        username: 'cheer_b',
        email: 'cheerb@yespomo.app',
        password: 'password123',
        displayName: '图书馆搭子',
      });

      // 1. Change password: wrong current fails (401), valid succeeds (200)
      const badChange = await jsonReq(
        ctx.app,
        'POST',
        '/api/auth/password',
        { currentPassword: 'wrong', newPassword: 'newpassword123' },
        userA.token
      );
      assert.equal(badChange.status, 401);

      const okChange = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'POST',
        '/api/auth/password',
        { currentPassword: 'oldpassword', newPassword: 'newpassword123' },
        userA.token
      );
      assert.equal(okChange.status, 200);
      assert.equal(okChange.data.ok, true);

      const oldLogin = await jsonReq(ctx.app, 'POST', '/api/auth/login', {
        identifier: 'cheer_a',
        password: 'oldpassword',
      });
      assert.equal(oldLogin.status, 401);

      const newLogin = await jsonReq<AuthResponse>(ctx.app, 'POST', '/api/auth/login', {
        identifier: 'cheer_a',
        password: 'newpassword123',
      });
      assert.equal(newLogin.status, 200);

      // 2. Deleting a counted focus session linked to a todo decrements completedPomos cleanly
      const subjs = await jsonReq<{ subjects: SubjectItem[] }>(
        ctx.app,
        'GET',
        '/api/subjects',
        undefined,
        userA.token
      );
      const mathId = subjs.data.subjects[0]!.id;
      const todoRes = await jsonReq<{ todo: TodoItem }>(
        ctx.app,
        'POST',
        '/api/todos',
        { title: '高数错题二刷', subjectId: mathId, estimatedPomos: 2 },
        userA.token
      );
      const todoId = todoRes.data.todo.id;

      // 01:15 UTC === 09:15 in UTC+8 (tzOffset=-480)
      const sessRes = await jsonReq<{ session: FocusSessionItem }>(
        ctx.app,
        'POST',
        '/api/sessions',
        {
          subjectId: mathId,
          todoId,
          mode: 'pomodoro',
          phase: 'focus',
          plannedSeconds: 3000,
          actualSeconds: 3000,
          status: 'completed',
          note: '早间高效',
          startedAt: '2026-11-27T01:15:00.000Z',
          endedAt: '2026-11-27T02:05:00.000Z',
          sessionDate: '2026-11-27',
        },
        userA.token
      );
      assert.equal(sessRes.status, 201);

      // Check tzOffset=-480 places 01:15 UTC into local hour 9 (not UTC hour 1)
      const tzStats = await jsonReq<StatsOverviewResponse>(
        ctx.app,
        'GET',
        '/api/stats/overview?range=7d&today=2026-11-27&tzOffset=-480',
        undefined,
        userA.token
      );
      assert.equal(tzStats.status, 200);
      assert.equal(tzStats.data.hourlyDistribution[9]!.minutes, 50);
      assert.equal(tzStats.data.hourlyDistribution[1]!.minutes, 0);
      assert.equal(tzStats.data.weeklyInsight.dailyAverageMinutes, Math.round(50 / 7));

      // Export full JSON backup
      const backupRes = await jsonReq<ExportedUserBackup>(
        ctx.app,
        'GET',
        '/api/stats/export?today=2026-11-27',
        undefined,
        userA.token
      );
      assert.equal(backupRes.status, 200);
      assert.equal(backupRes.data.appVersion, '0.3.1');
      assert.equal(backupRes.data.subjects.length, 4);
      assert.equal(backupRes.data.todos.length, 1);
      assert.equal(backupRes.data.sessions.length, 1);

      // Delete the linked session -> completedPomos rolls back from 1 to 0
      const delSess = await jsonReq<{ ok: boolean }>(
        ctx.app,
        'DELETE',
        `/api/sessions/${sessRes.data.session.id}`,
        undefined,
        userA.token
      );
      assert.equal(delSess.status, 200);

      const todosAfterDel = await jsonReq<{ todos: TodoItem[] }>(
        ctx.app,
        'GET',
        '/api/todos',
        undefined,
        userA.token
      );
      assert.equal(todosAfterDel.data.todos[0]!.completedPomos, 0);

      // 3. Companion cheers: rejected before pairing (403), succeeds after pairing (201), cooldown (429)
      const cheerBeforePair = await jsonReq(
        ctx.app,
        'POST',
        '/api/companion/cheers',
        { toUserId: userB.user.id, kind: 'tea' },
        userA.token
      );
      assert.equal(cheerBeforePair.status, 403);

      await jsonReq(
        ctx.app,
        'POST',
        '/api/companion/connect',
        { friendCode: userB.user.friendCode },
        userA.token
      );

      const cheerOk = await jsonReq<{ cheer: CompanionCheerItem }>(
        ctx.app,
        'POST',
        '/api/companion/cheers',
        { toUserId: userB.user.id, kind: 'tea' },
        userA.token
      );
      assert.equal(cheerOk.status, 201);
      assert.equal(cheerOk.data.cheer.kind, 'tea');
      assert.equal(cheerOk.data.cheer.toDisplayName, '图书馆搭子');

      const cheerCooldown = await jsonReq(
        ctx.app,
        'POST',
        '/api/companion/cheers',
        { toUserId: userB.user.id, kind: 'clap' },
        userA.token
      );
      assert.equal(cheerCooldown.status, 429);

      const compB = await jsonReq<CompanionOverviewResponse>(
        ctx.app,
        'GET',
        '/api/companion/overview?today=2026-11-27',
        undefined,
        userB.token
      );
      assert.equal(compB.data.todayReceivedCheers, 1);
      assert.equal(compB.data.recentCheers.length, 1);
      assert.equal(compB.data.recentCheers[0]!.isIncoming, true);
    } finally {
      ctx.close();
    }
  });

  it('supports cloud DIY wallpaper upload, immutable serving, replacement cleanup, deletion, and component customization persistence', async () => {
    const ctx = createTestApp();
    try {
      const { token } = await registerUser(ctx.app, {
        username: 'diy_user',
        email: 'diy@yespomo.app',
      });

      // Tiny valid 1x1 PNG data URL
      const pngDataUrl =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

      // Upload first custom wallpaper
      const upload1 = await jsonReq<{ url: string; user: UserProfile }>(
        ctx.app,
        'POST',
        '/api/wallpapers',
        { dataUrl: pngDataUrl },
        token
      );
      assert.equal(upload1.status, 201);
      assert.match(upload1.data.url, /^\/api\/wallpapers\/wp_[a-f0-9]+\.png$/);
      assert.equal(upload1.data.user.settings.backgroundType, 'custom');
      assert.equal(upload1.data.user.settings.backgroundUrl, upload1.data.url);

      // Public GET serves uploaded bytes with immutable cache header
      const imgRes = await ctx.app.request(upload1.data.url);
      assert.equal(imgRes.status, 200);
      assert.equal(imgRes.headers.get('content-type'), 'image/png');
      assert.match(imgRes.headers.get('cache-control') ?? '', /immutable/);

      // Reject invalid / traversal filenames
      const badName = await ctx.app.request('/api/wallpapers/..%2Fevil.png');
      assert.equal(badName.status, 400);

      // Uploading a second wallpaper cleans up the first
      const upload2 = await jsonReq<{ url: string; user: UserProfile }>(
        ctx.app,
        'POST',
        '/api/wallpapers',
        { dataUrl: pngDataUrl },
        token
      );
      assert.equal(upload2.status, 201);
      assert.notEqual(upload2.data.url, upload1.data.url);
      const oldImgRes = await ctx.app.request(upload1.data.url);
      assert.equal(oldImgRes.status, 404);

      // Persist component customization preferences
      const patched = await jsonReq<{ user: UserProfile }>(
        ctx.app,
        'PATCH',
        '/api/auth/me',
        {
          settings: {
            accentPreset: 'rose',
            cardStyle: 'frosted',
            clockStyle: 'flip',
            clockFont: 'serif',
            backgroundBlur: 10,
            backgroundDim: 24,
            showTasksOnFocus: false,
            showPresetsOnFocus: false,
            showCountdownCard: false,
          },
        },
        token
      );
      assert.equal(patched.status, 200);
      assert.equal(patched.data.user.settings.accentPreset, 'rose');
      assert.equal(patched.data.user.settings.cardStyle, 'frosted');
      assert.equal(patched.data.user.settings.clockStyle, 'flip');
      assert.equal(patched.data.user.settings.clockFont, 'serif');
      assert.equal(patched.data.user.settings.backgroundBlur, 10);
      assert.equal(patched.data.user.settings.showTasksOnFocus, false);

      // Delete custom wallpaper resets backgroundType to 'none'
      const del = await jsonReq<{ ok: boolean; user: UserProfile }>(
        ctx.app,
        'DELETE',
        '/api/wallpapers',
        undefined,
        token
      );
      assert.equal(del.status, 200);
      assert.equal(del.data.ok, true);
      assert.equal(del.data.user.settings.backgroundType, 'none');
      assert.equal(del.data.user.settings.backgroundUrl, null);

      const deletedImg = await ctx.app.request(upload2.data.url);
      assert.equal(deletedImg.status, 404);
    } finally {
      ctx.close();
    }
  });
});
