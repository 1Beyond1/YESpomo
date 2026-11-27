import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  CHEER_PRESETS,
  DEFAULT_KAOYAN_SUBJECTS,
  DEFAULT_USER_SETTINGS,
  computeDaysLeft,
  formatLocalDate,
  type CheerKind,
  type CompanionCheerItem,
  type CompanionFriend,
  type CompanionNoteItem,
  type CompanionOverviewResponse,
  type DailyTrendItem,
  type ExportedUserBackup,
  type FocusSessionItem,
  type HeatmapDay,
  type HourlyStatItem,
  type PresenceItem,
  type PresenceStatus,
  type SessionStatus,
  type StatsOverviewResponse,
  type SubjectItem,
  type SubjectStatItem,
  type TimerMode,
  type TimerPhase,
  type TodoItem,
  type TodoPriority,
  type UserProfile,
  type UserSettings,
  type WeeklyInsight,
} from '@yespomo/shared';
import { getDailyQuote } from '../data/quotes.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ONLINE_WINDOW_MS = 3 * 60 * 1000;

export function resolveTodayDate(candidate?: string): string {
  if (candidate && ISO_DATE_RE.test(candidate)) {
    return candidate;
  }
  return formatLocalDate(new Date());
}

export function addDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return formatLocalDate(new Date());
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function parseUserSettings(rawJson: string | null | undefined): UserSettings {
  if (!rawJson) return { ...DEFAULT_USER_SETTINGS };
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed === 'object') {
      return {
        ...DEFAULT_USER_SETTINGS,
        ...(parsed as Partial<UserSettings>),
      };
    }
  } catch {
    // Fall back to default settings if stored JSON is malformed
  }
  return { ...DEFAULT_USER_SETTINGS };
}

interface UserRow {
  id: string;
  username: string;
  email: string;
  display_name: string;
  bio: string;
  avatar_color: string;
  friend_code: string;
  exam_name: string;
  exam_date: string;
  target_school: string;
  daily_goal_minutes: number;
  settings_json: string;
  created_at: string;
}

export function getUserProfileById(db: DatabaseSync, userId: string): UserProfile | null {
  const row = db
    .prepare(
      `SELECT id, username, email, display_name, bio, avatar_color, friend_code,
              exam_name, exam_date, target_school, daily_goal_minutes, settings_json, created_at
       FROM users
       WHERE id = ?`
    )
    .get(userId) as UserRow | undefined;

  if (!row) return null;

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    bio: row.bio,
    avatarColor: row.avatar_color,
    friendCode: row.friend_code,
    examName: row.exam_name,
    examDate: row.exam_date,
    targetSchool: row.target_school,
    dailyGoalMinutes: Number(row.daily_goal_minutes),
    settings: parseUserSettings(row.settings_json),
    createdAt: row.created_at,
  };
}

export function createDefaultSubjectsForUser(db: DatabaseSync, userId: string): string[] {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO subjects (id, user_id, name, color, weekly_goal_minutes, sort_order, is_archived, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  );
  const createdIds: string[] = [];
  DEFAULT_KAOYAN_SUBJECTS.forEach((preset, idx) => {
    const id = randomUUID();
    stmt.run(id, userId, preset.name, preset.color, preset.weeklyGoalMinutes, idx, now);
    createdIds.push(id);
  });
  return createdIds;
}

interface SubjectRow {
  id: string;
  name: string;
  color: string;
  weekly_goal_minutes: number;
  sort_order: number;
  is_archived: number;
}

interface SubjectAggRow {
  subject_id: string;
  today_seconds: number;
  week_seconds: number;
  total_seconds: number;
}

export function listSubjectsWithStats(
  db: DatabaseSync,
  userId: string,
  todayDate: string,
  includeArchived = false
): SubjectItem[] {
  const whereArchived = includeArchived ? '' : 'AND is_archived = 0';
  const rows = db
    .prepare(
      `SELECT id, name, color, weekly_goal_minutes, sort_order, is_archived
       FROM subjects
       WHERE user_id = ? ${whereArchived}
       ORDER BY is_archived ASC, sort_order ASC, created_at ASC`
    )
    .all(userId) as unknown as SubjectRow[];

  if (rows.length === 0) return [];

  const weekStart = addDays(todayDate, -6);
  const aggRows = db
    .prepare(
      `SELECT subject_id,
              SUM(CASE WHEN session_date = ? THEN actual_seconds ELSE 0 END) AS today_seconds,
              SUM(CASE WHEN session_date >= ? AND session_date <= ? THEN actual_seconds ELSE 0 END) AS week_seconds,
              SUM(actual_seconds) AS total_seconds
       FROM focus_sessions
       WHERE user_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'
         AND subject_id IS NOT NULL
       GROUP BY subject_id`
    )
    .all(todayDate, weekStart, todayDate, userId) as unknown as SubjectAggRow[];

  const aggMap = new Map<string, SubjectAggRow>();
  for (const agg of aggRows) {
    aggMap.set(agg.subject_id, agg);
  }

  return rows.map((row) => {
    const agg = aggMap.get(row.id);
    return {
      id: row.id,
      name: row.name,
      color: row.color,
      weeklyGoalMinutes: Number(row.weekly_goal_minutes),
      sortOrder: Number(row.sort_order),
      isArchived: Boolean(row.is_archived),
      todayMinutes: Math.round(Number(agg?.today_seconds ?? 0) / 60),
      weekMinutes: Math.round(Number(agg?.week_seconds ?? 0) / 60),
      totalMinutes: Math.round(Number(agg?.total_seconds ?? 0) / 60),
    };
  });
}

export function getSubjectByIdWithStats(
  db: DatabaseSync,
  userId: string,
  subjectId: string,
  todayDate: string
): SubjectItem | null {
  const row = db
    .prepare(
      `SELECT id, name, color, weekly_goal_minutes, sort_order, is_archived
       FROM subjects
       WHERE id = ? AND user_id = ?`
    )
    .get(subjectId, userId) as SubjectRow | undefined;

  if (!row) return null;

  const weekStart = addDays(todayDate, -6);
  const agg = db
    .prepare(
      `SELECT SUM(CASE WHEN session_date = ? THEN actual_seconds ELSE 0 END) AS today_seconds,
              SUM(CASE WHEN session_date >= ? AND session_date <= ? THEN actual_seconds ELSE 0 END) AS week_seconds,
              SUM(actual_seconds) AS total_seconds
       FROM focus_sessions
       WHERE user_id = ?
         AND subject_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'`
    )
    .get(todayDate, weekStart, todayDate, userId, subjectId) as
    | { today_seconds: number | null; week_seconds: number | null; total_seconds: number | null }
    | undefined;

  return {
    id: row.id,
    name: row.name,
    color: row.color,
    weeklyGoalMinutes: Number(row.weekly_goal_minutes),
    sortOrder: Number(row.sort_order),
    isArchived: Boolean(row.is_archived),
    todayMinutes: Math.round(Number(agg?.today_seconds ?? 0) / 60),
    weekMinutes: Math.round(Number(agg?.week_seconds ?? 0) / 60),
    totalMinutes: Math.round(Number(agg?.total_seconds ?? 0) / 60),
  };
}

interface TodoRow {
  id: string;
  subject_id: string | null;
  subject_name: string | null;
  subject_color: string | null;
  title: string;
  estimated_pomos: number;
  completed_pomos: number;
  is_done: number;
  due_date: string | null;
  priority: number;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
}

function mapTodoRow(row: TodoRow): TodoItem {
  const pri = Number(row.priority);
  const priority: TodoPriority = pri === 3 ? 3 : pri === 2 ? 2 : 1;
  return {
    id: row.id,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    subjectColor: row.subject_color,
    title: row.title,
    estimatedPomos: Number(row.estimated_pomos),
    completedPomos: Number(row.completed_pomos),
    isDone: Boolean(row.is_done),
    dueDate: row.due_date,
    priority,
    sortOrder: Number(row.sort_order),
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

export function listTodosForUser(
  db: DatabaseSync,
  userId: string,
  options: { status?: 'active' | 'done' | 'all'; subjectId?: string } = {}
): TodoItem[] {
  const clauses = ['t.user_id = ?'];
  const params: Array<string | number> = [userId];

  if (options.status === 'active') {
    clauses.push('t.is_done = 0');
  } else if (options.status === 'done') {
    clauses.push('t.is_done = 1');
  }

  if (options.subjectId) {
    clauses.push('t.subject_id = ?');
    params.push(options.subjectId);
  }

  const rows = db
    .prepare(
      `SELECT t.id, t.subject_id, s.name AS subject_name, s.color AS subject_color,
              t.title, t.estimated_pomos, t.completed_pomos, t.is_done,
              t.due_date, t.priority, t.sort_order, t.completed_at, t.created_at
       FROM todos t
       LEFT JOIN subjects s ON s.id = t.subject_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY t.is_done ASC, t.priority DESC, t.sort_order ASC, t.created_at DESC`
    )
    .all(...params) as unknown as TodoRow[];

  return rows.map(mapTodoRow);
}

export function getTodoByIdForUser(
  db: DatabaseSync,
  userId: string,
  todoId: string
): TodoItem | null {
  const row = db
    .prepare(
      `SELECT t.id, t.subject_id, s.name AS subject_name, s.color AS subject_color,
              t.title, t.estimated_pomos, t.completed_pomos, t.is_done,
              t.due_date, t.priority, t.sort_order, t.completed_at, t.created_at
       FROM todos t
       LEFT JOIN subjects s ON s.id = t.subject_id
       WHERE t.id = ? AND t.user_id = ?`
    )
    .get(todoId, userId) as TodoRow | undefined;

  return row ? mapTodoRow(row) : null;
}

interface SessionRow {
  id: string;
  client_id: string | null;
  subject_id: string | null;
  subject_name: string | null;
  subject_color: string | null;
  todo_id: string | null;
  todo_title: string | null;
  mode: TimerMode;
  phase: TimerPhase;
  planned_seconds: number;
  actual_seconds: number;
  status: SessionStatus;
  note: string;
  started_at: string;
  ended_at: string;
  session_date: string;
}

function mapSessionRow(row: SessionRow): FocusSessionItem {
  return {
    id: row.id,
    clientId: row.client_id,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    subjectColor: row.subject_color,
    todoId: row.todo_id,
    todoTitle: row.todo_title,
    mode: row.mode,
    phase: row.phase,
    plannedSeconds: Number(row.planned_seconds),
    actualSeconds: Number(row.actual_seconds),
    status: row.status,
    note: row.note,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    sessionDate: row.session_date,
  };
}

export function listSessionsForUser(
  db: DatabaseSync,
  userId: string,
  options: { date?: string; limit?: number; subjectId?: string } = {}
): FocusSessionItem[] {
  const clauses = ['fs.user_id = ?'];
  const params: Array<string | number> = [userId];

  if (options.date && ISO_DATE_RE.test(options.date)) {
    clauses.push('fs.session_date = ?');
    params.push(options.date);
  }
  if (options.subjectId) {
    clauses.push('fs.subject_id = ?');
    params.push(options.subjectId);
  }

  const limit = Math.min(200, Math.max(1, options.limit ?? 50));
  params.push(limit);

  const rows = db
    .prepare(
      `SELECT fs.id, fs.client_id, fs.subject_id, s.name AS subject_name, s.color AS subject_color,
              fs.todo_id, t.title AS todo_title, fs.mode, fs.phase,
              fs.planned_seconds, fs.actual_seconds, fs.status, fs.note,
              fs.started_at, fs.ended_at, fs.session_date
       FROM focus_sessions fs
       LEFT JOIN subjects s ON s.id = fs.subject_id
       LEFT JOIN todos t ON t.id = fs.todo_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY fs.ended_at DESC, fs.started_at DESC
       LIMIT ?`
    )
    .all(...params) as unknown as SessionRow[];

  return rows.map(mapSessionRow);
}

export function getSessionByIdForUser(
  db: DatabaseSync,
  userId: string,
  sessionId: string
): FocusSessionItem | null {
  const row = db
    .prepare(
      `SELECT fs.id, fs.client_id, fs.subject_id, s.name AS subject_name, s.color AS subject_color,
              fs.todo_id, t.title AS todo_title, fs.mode, fs.phase,
              fs.planned_seconds, fs.actual_seconds, fs.status, fs.note,
              fs.started_at, fs.ended_at, fs.session_date
       FROM focus_sessions fs
       LEFT JOIN subjects s ON s.id = fs.subject_id
       LEFT JOIN todos t ON t.id = fs.todo_id
       WHERE fs.id = ? AND fs.user_id = ?`
    )
    .get(sessionId, userId) as SessionRow | undefined;

  return row ? mapSessionRow(row) : null;
}

export function computeUserStreak(
  db: DatabaseSync,
  userId: string,
  todayDate: string
): { streakDays: number; longestStreak: number; totalStudyDays: number } {
  const rows = db
    .prepare(
      `SELECT DISTINCT session_date
       FROM focus_sessions
       WHERE user_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'
         AND actual_seconds > 0
       ORDER BY session_date ASC`
    )
    .all(userId) as unknown as Array<{ session_date: string }>;

  const dates = rows.map((r) => r.session_date).filter((d) => ISO_DATE_RE.test(d));
  const totalStudyDays = dates.length;
  if (totalStudyDays === 0) {
    return { streakDays: 0, longestStreak: 0, totalStudyDays: 0 };
  }

  let longestStreak = 1;
  let currentRun = 1;
  for (let i = 1; i < dates.length; i += 1) {
    if (addDays(dates[i - 1]!, 1) === dates[i]) {
      currentRun += 1;
      if (currentRun > longestStreak) {
        longestStreak = currentRun;
      }
    } else {
      currentRun = 1;
    }
  }

  const dateSet = new Set(dates);
  let streakDays = 0;
  let cursor: string | null = null;
  if (dateSet.has(todayDate)) {
    cursor = todayDate;
  } else {
    const yesterday = addDays(todayDate, -1);
    if (dateSet.has(yesterday)) {
      cursor = yesterday;
    }
  }

  while (cursor && dateSet.has(cursor)) {
    streakDays += 1;
    cursor = addDays(cursor, -1);
  }

  return {
    streakDays,
    longestStreak: Math.max(longestStreak, streakDays),
    totalStudyDays,
  };
}

function getHeatmapLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  if (minutes < 60) return 1;
  if (minutes < 180) return 2;
  if (minutes < 360) return 3;
  return 4;
}

function extractHourFromIso(startedAt: string, tzOffsetMinutes?: number): number | null {
  const parsed = new Date(startedAt);
  if (Number.isFinite(parsed.getTime())) {
    if (
      typeof tzOffsetMinutes === 'number' &&
      Number.isFinite(tzOffsetMinutes) &&
      tzOffsetMinutes >= -840 &&
      tzOffsetMinutes <= 840
    ) {
      // JS getTimezoneOffset() is UTC - local (e.g. -480 for UTC+8), so local = UTC - offset
      const shifted = new Date(parsed.getTime() - tzOffsetMinutes * 60_000);
      return shifted.getUTCHours();
    }
    return parsed.getHours();
  }
  const match = /T(\d{2}):/.exec(startedAt);
  if (match) {
    const hour = Number(match[1]);
    if (hour >= 0 && hour <= 23) return hour;
  }
  return null;
}

function buildSubjectBreakdown(
  rows: Array<{
    subject_id: string | null;
    subject_name: string | null;
    subject_color: string | null;
    total_seconds: number;
    sessions: number;
  }>
): SubjectStatItem[] {
  const grandTotalSeconds = rows.reduce((acc, r) => acc + Number(r.total_seconds ?? 0), 0);
  return rows
    .map((r) => {
      const secs = Number(r.total_seconds ?? 0);
      const ratio =
        grandTotalSeconds > 0
          ? Math.min(100, Math.max(0, Math.round((secs / grandTotalSeconds) * 100)))
          : 0;
      return {
        subjectId: r.subject_id,
        name: r.subject_name ?? '未分类',
        color: r.subject_color ?? '#8C857B',
        minutes: Math.round(secs / 60),
        sessions: Number(r.sessions ?? 0),
        ratio,
      };
    })
    .sort((a, b) => b.minutes - a.minutes || b.sessions - a.sessions);
}

export function getStatsOverview(
  db: DatabaseSync,
  userId: string,
  range: '7d' | '30d' | 'all',
  todayDate: string,
  tzOffsetMinutes?: number
): StatsOverviewResponse {
  const userRow = db
    .prepare(
      `SELECT exam_name, exam_date, target_school, daily_goal_minutes
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        exam_name: string;
        exam_date: string;
        target_school: string;
        daily_goal_minutes: number;
      }
    | undefined;

  const weekStart = addDays(todayDate, -6);
  const totals = db
    .prepare(
      `SELECT
         SUM(CASE WHEN session_date = ? THEN actual_seconds ELSE 0 END) AS today_seconds,
         SUM(CASE WHEN session_date = ? THEN 1 ELSE 0 END) AS today_sessions,
         SUM(CASE WHEN session_date >= ? AND session_date <= ? THEN actual_seconds ELSE 0 END) AS week_seconds,
         SUM(actual_seconds) AS total_seconds,
         COUNT(*) AS total_sessions
       FROM focus_sessions
       WHERE user_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'`
    )
    .get(todayDate, todayDate, weekStart, todayDate, userId) as
    | {
        today_seconds: number | null;
        today_sessions: number | null;
        week_seconds: number | null;
        total_seconds: number | null;
        total_sessions: number | null;
      }
    | undefined;

  const heatmapStart = addDays(todayDate, -111);
  const dailyRows = db
    .prepare(
      `SELECT session_date, SUM(actual_seconds) AS total_seconds, COUNT(*) AS sessions
       FROM focus_sessions
       WHERE user_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'
         AND session_date >= ?
         AND session_date <= ?
       GROUP BY session_date`
    )
    .all(userId, heatmapStart, todayDate) as unknown as Array<{
    session_date: string;
    total_seconds: number;
    sessions: number;
  }>;

  const dailyMap = new Map<string, { minutes: number; sessions: number }>();
  for (const row of dailyRows) {
    dailyMap.set(row.session_date, {
      minutes: Math.round(Number(row.total_seconds ?? 0) / 60),
      sessions: Number(row.sessions ?? 0),
    });
  }

  const heatmap: HeatmapDay[] = [];
  for (let offset = -111; offset <= 0; offset += 1) {
    const date = addDays(todayDate, offset);
    const entry = dailyMap.get(date);
    const minutes = entry?.minutes ?? 0;
    const sessions = entry?.sessions ?? 0;
    heatmap.push({
      date,
      minutes,
      sessions,
      level: getHeatmapLevel(minutes),
    });
  }

  const dailyTrend: DailyTrendItem[] = [];
  for (let offset = -13; offset <= 0; offset += 1) {
    const date = addDays(todayDate, offset);
    const entry = dailyMap.get(date);
    dailyTrend.push({
      date,
      label: date.slice(5).replace('-', '/'),
      minutes: entry?.minutes ?? 0,
      sessions: entry?.sessions ?? 0,
    });
  }

  const rangeClause =
    range === '7d'
      ? 'AND fs.session_date >= ? AND fs.session_date <= ?'
      : range === '30d'
        ? 'AND fs.session_date >= ? AND fs.session_date <= ?'
        : '';
  const rangeParams: Array<string> =
    range === '7d'
      ? [addDays(todayDate, -6), todayDate]
      : range === '30d'
        ? [addDays(todayDate, -29), todayDate]
        : [];

  const rangeSubjectRows = db
    .prepare(
      `SELECT fs.subject_id, s.name AS subject_name, s.color AS subject_color,
              SUM(fs.actual_seconds) AS total_seconds, COUNT(*) AS sessions
       FROM focus_sessions fs
       LEFT JOIN subjects s ON s.id = fs.subject_id
       WHERE fs.user_id = ?
         AND fs.phase = 'focus'
         AND fs.status != 'abandoned'
         ${rangeClause}
       GROUP BY fs.subject_id`
    )
    .all(userId, ...rangeParams) as unknown as Array<{
    subject_id: string | null;
    subject_name: string | null;
    subject_color: string | null;
    total_seconds: number;
    sessions: number;
  }>;

  const todaySubjectRows = db
    .prepare(
      `SELECT fs.subject_id, s.name AS subject_name, s.color AS subject_color,
              SUM(fs.actual_seconds) AS total_seconds, COUNT(*) AS sessions
       FROM focus_sessions fs
       LEFT JOIN subjects s ON s.id = fs.subject_id
       WHERE fs.user_id = ?
         AND fs.phase = 'focus'
         AND fs.status != 'abandoned'
         AND fs.session_date = ?
       GROUP BY fs.subject_id`
    )
    .all(userId, todayDate) as unknown as Array<{
    subject_id: string | null;
    subject_name: string | null;
    subject_color: string | null;
    total_seconds: number;
    sessions: number;
  }>;

  const hourlyRows = db
    .prepare(
      `SELECT fs.started_at, fs.actual_seconds
       FROM focus_sessions fs
       WHERE fs.user_id = ?
         AND fs.phase = 'focus'
         AND fs.status != 'abandoned'
         ${rangeClause}`
    )
    .all(userId, ...rangeParams) as unknown as Array<{
    started_at: string;
    actual_seconds: number;
  }>;

  const hourBuckets = Array.from({ length: 24 }, () => ({ seconds: 0, sessions: 0 }));
  for (const row of hourlyRows) {
    const hour = extractHourFromIso(row.started_at, tzOffsetMinutes);
    if (hour !== null && hour >= 0 && hour <= 23) {
      hourBuckets[hour]!.seconds += Number(row.actual_seconds ?? 0);
      hourBuckets[hour]!.sessions += 1;
    }
  }
  const hourlyDistribution: HourlyStatItem[] = hourBuckets.map((bucket, hour) => ({
    hour,
    minutes: Math.round(bucket.seconds / 60),
    sessions: bucket.sessions,
  }));

  const streak = computeUserStreak(db, userId, todayDate);
  const examName = userRow?.exam_name ?? '2027 考研初试';
  const examDate = userRow?.exam_date ?? todayDate;
  const targetSchool = userRow?.target_school ?? '';
  const dailyGoalMinutes = Number(userRow?.daily_goal_minutes ?? 360);

  // Weekly insight: compare last 7 days vs previous 7 days + calm subject balance tip
  const weekMinutes = Math.round(Number(totals?.week_seconds ?? 0) / 60);
  const prevWeekStart = addDays(todayDate, -13);
  const prevWeekEnd = addDays(todayDate, -7);
  const prevWeekRow = db
    .prepare(
      `SELECT SUM(actual_seconds) AS prev_seconds
       FROM focus_sessions
       WHERE user_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'
         AND session_date >= ?
         AND session_date <= ?`
    )
    .get(userId, prevWeekStart, prevWeekEnd) as { prev_seconds: number | null } | undefined;
  const prevWeekMinutes = Math.round(Number(prevWeekRow?.prev_seconds ?? 0) / 60);
  const weekDeltaMinutes = weekMinutes - prevWeekMinutes;
  const dailyAverageMinutes = Math.round(weekMinutes / 7);

  let goalHitDays7d = 0;
  for (let offset = -6; offset <= 0; offset += 1) {
    const d = addDays(todayDate, offset);
    if ((dailyMap.get(d)?.minutes ?? 0) >= dailyGoalMinutes) {
      goalHitDays7d += 1;
    }
  }

  const weekSubjectRows = db
    .prepare(
      `SELECT fs.subject_id, s.name AS subject_name, s.color AS subject_color,
              SUM(fs.actual_seconds) AS total_seconds, COUNT(*) AS sessions
       FROM focus_sessions fs
       LEFT JOIN subjects s ON s.id = fs.subject_id
       WHERE fs.user_id = ?
         AND fs.phase = 'focus'
         AND fs.status != 'abandoned'
         AND fs.session_date >= ?
         AND fs.session_date <= ?
       GROUP BY fs.subject_id`
    )
    .all(userId, weekStart, todayDate) as unknown as Array<{
    subject_id: string | null;
    subject_name: string | null;
    subject_color: string | null;
    total_seconds: number;
    sessions: number;
  }>;
  const weekSubjects = buildSubjectBreakdown(weekSubjectRows);
  const activeSubjects = db
    .prepare('SELECT id, name FROM subjects WHERE user_id = ? AND is_archived = 0 ORDER BY sort_order ASC')
    .all(userId) as unknown as Array<{ id: string; name: string }>;

  let suggestion = '开启今天的第一个番茄钟，稳稳建立专注节律。';
  if (weekMinutes > 0) {
    const coveredIds = new Set(weekSubjects.map((s) => s.subjectId).filter(Boolean));
    const untouched = activeSubjects.find((s) => !coveredIds.has(s.id));
    const topSubj = weekSubjects[0];
    if (untouched) {
      suggestion = `近 7 天「${untouched.name}」尚未安排专注，今天可插入 1 轮热身保持手感。`;
    } else if (topSubj && topSubj.ratio >= 55 && weekSubjects.length >= 2) {
      const lowSubj = weekSubjects[weekSubjects.length - 1]!;
      suggestion = `本周重心集中在「${topSubj.name}」(${topSubj.ratio}%)，适当给「${lowSubj.name}」留出复盘窗口更利于全科稳分。`;
    } else if (goalHitDays7d >= 5) {
      suggestion = `近 7 天已有 ${goalHitDays7d} 天达成每日目标，节奏非常扎实，记得保证充足睡眠。`;
    } else if (weekDeltaMinutes > 60) {
      suggestion = `本周投入较上周增加 ${Math.round(weekDeltaMinutes / 60 * 10) / 10} 小时，保持这份专注惯性继续向前。`;
    } else {
      suggestion = '各科分布比较均衡，按计划推进真题与错题复盘即可。';
    }
  }

  const weeklyInsight: WeeklyInsight = {
    prevWeekMinutes,
    weekDeltaMinutes,
    dailyAverageMinutes,
    goalHitDays7d,
    suggestion,
  };

  return {
    todayDate,
    todayMinutes: Math.round(Number(totals?.today_seconds ?? 0) / 60),
    todaySessions: Number(totals?.today_sessions ?? 0),
    dailyGoalMinutes,
    weekMinutes,
    totalMinutes: Math.round(Number(totals?.total_seconds ?? 0) / 60),
    totalSessions: Number(totals?.total_sessions ?? 0),
    streakDays: streak.streakDays,
    longestStreak: streak.longestStreak,
    totalStudyDays: streak.totalStudyDays,
    examCountdown: {
      examName,
      examDate,
      targetSchool,
      daysLeft: computeDaysLeft(examDate, todayDate),
    },
    weeklyInsight,
    heatmap,
    subjectBreakdown: buildSubjectBreakdown(rangeSubjectRows),
    todaySubjectBreakdown: buildSubjectBreakdown(todaySubjectRows),
    dailyTrend,
    hourlyDistribution,
    recentQuote: getDailyQuote(todayDate),
  };
}

interface PresenceRow {
  status: PresenceStatus;
  subject_name: string | null;
  subject_color: string | null;
  task_title: string | null;
  mode: TimerMode | null;
  started_at: string | null;
  ends_at: string | null;
  updated_at: string | null;
}

function resolvePresence(row: PresenceRow | null | undefined, nowMs: number): PresenceItem {
  if (!row || !row.updated_at) {
    return {
      status: 'idle',
      subjectName: null,
      subjectColor: null,
      taskTitle: null,
      mode: null,
      startedAt: null,
      endsAt: null,
      updatedAt: null,
      isOnline: false,
    };
  }

  const updatedMs = Date.parse(row.updated_at);
  const endsMs = row.ends_at ? Date.parse(row.ends_at) : NaN;
  const recentlyUpdated = Number.isFinite(updatedMs) && nowMs - updatedMs <= ONLINE_WINDOW_MS;
  const activeUntilFuture =
    row.status !== 'idle' && Number.isFinite(endsMs) && endsMs > nowMs;
  const isOnline = recentlyUpdated || activeUntilFuture;

  if (!isOnline) {
    return {
      status: 'idle',
      subjectName: null,
      subjectColor: null,
      taskTitle: null,
      mode: null,
      startedAt: null,
      endsAt: null,
      updatedAt: row.updated_at,
      isOnline: false,
    };
  }

  return {
    status: row.status,
    subjectName: row.subject_name,
    subjectColor: row.subject_color,
    taskTitle: row.task_title,
    mode: row.mode,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    updatedAt: row.updated_at,
    isOnline: true,
  };
}

function getTodaySummaryForUser(
  db: DatabaseSync,
  userId: string,
  todayDate: string
): { minutes: number; sessions: number } {
  const row = db
    .prepare(
      `SELECT SUM(actual_seconds) AS total_seconds, COUNT(*) AS sessions
       FROM focus_sessions
       WHERE user_id = ?
         AND phase = 'focus'
         AND status != 'abandoned'
         AND session_date = ?`
    )
    .get(userId, todayDate) as { total_seconds: number | null; sessions: number | null } | undefined;

  return {
    minutes: Math.round(Number(row?.total_seconds ?? 0) / 60),
    sessions: Number(row?.sessions ?? 0),
  };
}

interface CompanionNoteRow {
  id: string;
  from_user_id: string;
  from_display_name: string;
  from_avatar_color: string;
  to_user_id: string | null;
  to_display_name: string | null;
  content: string;
  mood_tag: string;
  note_date: string;
  created_at: string;
}

function mapCompanionNoteRow(row: CompanionNoteRow, viewerUserId: string): CompanionNoteItem {
  return {
    id: row.id,
    fromUserId: row.from_user_id,
    fromDisplayName: row.from_display_name,
    fromAvatarColor: row.from_avatar_color,
    toUserId: row.to_user_id,
    toDisplayName: row.to_display_name,
    content: row.content,
    moodTag: row.mood_tag,
    noteDate: row.note_date,
    createdAt: row.created_at,
    isMine: row.from_user_id === viewerUserId,
  };
}

export function getCompanionNoteById(
  db: DatabaseSync,
  noteId: string,
  viewerUserId: string
): CompanionNoteItem | null {
  const row = db
    .prepare(
      `SELECT cn.id, cn.from_user_id, fu.display_name AS from_display_name,
              fu.avatar_color AS from_avatar_color,
              cn.to_user_id, tu.display_name AS to_display_name,
              cn.content, cn.mood_tag, cn.note_date, cn.created_at
       FROM companion_notes cn
       JOIN users fu ON fu.id = cn.from_user_id
       LEFT JOIN users tu ON tu.id = cn.to_user_id
       WHERE cn.id = ?`
    )
    .get(noteId) as CompanionNoteRow | undefined;

  return row ? mapCompanionNoteRow(row, viewerUserId) : null;
}

export function getCompanionOverview(
  db: DatabaseSync,
  userId: string,
  todayDate: string
): CompanionOverviewResponse {
  const nowMs = Date.now();
  const meRow = db
    .prepare('SELECT friend_code FROM users WHERE id = ?')
    .get(userId) as { friend_code: string } | undefined;

  const myPresenceRow = db
    .prepare(
      `SELECT status, subject_name, subject_color, task_title, mode, started_at, ends_at, updated_at
       FROM active_presence
       WHERE user_id = ?`
    )
    .get(userId) as PresenceRow | undefined;

  const myToday = getTodaySummaryForUser(db, userId, todayDate);
  const myStreak = computeUserStreak(db, userId, todayDate);

  interface FriendQueryRow {
    user_id: string;
    username: string;
    display_name: string;
    avatar_color: string;
    target_school: string;
    bio: string;
    p_status: PresenceStatus | null;
    p_subject_name: string | null;
    p_subject_color: string | null;
    p_task_title: string | null;
    p_mode: TimerMode | null;
    p_started_at: string | null;
    p_ends_at: string | null;
    p_updated_at: string | null;
  }

  const friendRows = db
    .prepare(
      `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_color, u.target_school, u.bio,
              ap.status AS p_status, ap.subject_name AS p_subject_name, ap.subject_color AS p_subject_color,
              ap.task_title AS p_task_title, ap.mode AS p_mode, ap.started_at AS p_started_at,
              ap.ends_at AS p_ends_at, ap.updated_at AS p_updated_at
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       LEFT JOIN active_presence ap ON ap.user_id = u.id
       WHERE f.user_id = ?
       ORDER BY f.created_at DESC`
    )
    .all(userId) as unknown as FriendQueryRow[];

  const friends: CompanionFriend[] = friendRows.map((row) => {
    const todayStats = getTodaySummaryForUser(db, row.user_id, todayDate);
    const streak = computeUserStreak(db, row.user_id, todayDate);
    const presence = resolvePresence(
      row.p_status
        ? {
            status: row.p_status,
            subject_name: row.p_subject_name,
            subject_color: row.p_subject_color,
            task_title: row.p_task_title,
            mode: row.p_mode,
            started_at: row.p_started_at,
            ends_at: row.p_ends_at,
            updated_at: row.p_updated_at,
          }
        : null,
      nowMs
    );

    return {
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarColor: row.avatar_color,
      targetSchool: row.target_school,
      bio: row.bio,
      todayMinutes: todayStats.minutes,
      todaySessions: todayStats.sessions,
      streakDays: streak.streakDays,
      presence,
    };
  });

  friends.sort((a, b) => {
    const score = (f: CompanionFriend) =>
      f.presence.isOnline ? (f.presence.status === 'focusing' ? 3 : 2) : 0;
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return b.todayMinutes - a.todayMinutes;
  });

  const friendIds = friends.map((f) => f.userId);
  let noteRows: CompanionNoteRow[];
  if (friendIds.length > 0) {
    const placeholders = friendIds.map(() => '?').join(', ');
    noteRows = db
      .prepare(
        `SELECT cn.id, cn.from_user_id, fu.display_name AS from_display_name,
                fu.avatar_color AS from_avatar_color,
                cn.to_user_id, tu.display_name AS to_display_name,
                cn.content, cn.mood_tag, cn.note_date, cn.created_at
         FROM companion_notes cn
         JOIN users fu ON fu.id = cn.from_user_id
         LEFT JOIN users tu ON tu.id = cn.to_user_id
         WHERE cn.from_user_id = ?
            OR cn.to_user_id = ?
            OR (cn.from_user_id IN (${placeholders}) AND (cn.to_user_id IS NULL OR cn.to_user_id = ?))
         ORDER BY cn.created_at DESC
         LIMIT 30`
      )
      .all(userId, userId, ...friendIds, userId) as unknown as CompanionNoteRow[];
  } else {
    noteRows = db
      .prepare(
        `SELECT cn.id, cn.from_user_id, fu.display_name AS from_display_name,
                fu.avatar_color AS from_avatar_color,
                cn.to_user_id, tu.display_name AS to_display_name,
                cn.content, cn.mood_tag, cn.note_date, cn.created_at
         FROM companion_notes cn
         JOIN users fu ON fu.id = cn.from_user_id
         LEFT JOIN users tu ON tu.id = cn.to_user_id
         WHERE cn.from_user_id = ? OR cn.to_user_id = ?
         ORDER BY cn.created_at DESC
         LIMIT 30`
      )
      .all(userId, userId) as unknown as CompanionNoteRow[];
  }

  const notes = noteRows.map((r) => mapCompanionNoteRow(r, userId));
  const pinnedNote =
    notes.find((n) => !n.isMine && n.toUserId === userId) ??
    notes.find((n) => !n.isMine) ??
    notes[0] ??
    null;

  interface CheerRow {
    id: string;
    from_user_id: string;
    from_display_name: string;
    from_avatar_color: string;
    to_user_id: string;
    to_display_name: string;
    kind: string;
    created_at: string;
  }

  const cheerRows = db
    .prepare(
      `SELECT cc.id, cc.from_user_id, fu.display_name AS from_display_name,
              fu.avatar_color AS from_avatar_color,
              cc.to_user_id, tu.display_name AS to_display_name,
              cc.kind, cc.created_at
       FROM companion_cheers cc
       JOIN users fu ON fu.id = cc.from_user_id
       JOIN users tu ON tu.id = cc.to_user_id
       WHERE cc.to_user_id = ? OR cc.from_user_id = ?
       ORDER BY cc.created_at DESC
       LIMIT 12`
    )
    .all(userId, userId) as unknown as CheerRow[];

  const mapCheer = (row: CheerRow): CompanionCheerItem => {
    const preset = CHEER_PRESETS.find((p) => p.kind === row.kind) ?? CHEER_PRESETS[0]!;
    return {
      id: row.id,
      fromUserId: row.from_user_id,
      fromDisplayName: row.from_display_name,
      fromAvatarColor: row.from_avatar_color,
      toUserId: row.to_user_id,
      toDisplayName: row.to_display_name,
      kind: preset.kind as CheerKind,
      label: `${preset.emoji} ${preset.message}`,
      createdAt: row.created_at,
      isIncoming: row.to_user_id === userId,
    };
  };

  const recentCheers = cheerRows.map(mapCheer);
  const cutoff24hIso = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const receivedRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM companion_cheers
       WHERE to_user_id = ? AND created_at >= ?`
    )
    .get(userId, cutoff24hIso) as { cnt: number } | undefined;

  return {
    myFriendCode: meRow?.friend_code ?? '',
    myPresence: resolvePresence(myPresenceRow, nowMs),
    myTodayMinutes: myToday.minutes,
    myTodaySessions: myToday.sessions,
    myStreakDays: myStreak.streakDays,
    friends,
    notes,
    pinnedNote,
    recentCheers,
    todayReceivedCheers: Number(receivedRow?.cnt ?? 0),
  };
}

export function getCompanionCheerById(
  db: DatabaseSync,
  cheerId: string,
  viewerUserId: string
): CompanionCheerItem | null {
  const row = db
    .prepare(
      `SELECT cc.id, cc.from_user_id, fu.display_name AS from_display_name,
              fu.avatar_color AS from_avatar_color,
              cc.to_user_id, tu.display_name AS to_display_name,
              cc.kind, cc.created_at
       FROM companion_cheers cc
       JOIN users fu ON fu.id = cc.from_user_id
       JOIN users tu ON tu.id = cc.to_user_id
       WHERE cc.id = ?`
    )
    .get(cheerId) as
    | {
        id: string;
        from_user_id: string;
        from_display_name: string;
        from_avatar_color: string;
        to_user_id: string;
        to_display_name: string;
        kind: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  const preset = CHEER_PRESETS.find((p) => p.kind === row.kind) ?? CHEER_PRESETS[0]!;
  return {
    id: row.id,
    fromUserId: row.from_user_id,
    fromDisplayName: row.from_display_name,
    fromAvatarColor: row.from_avatar_color,
    toUserId: row.to_user_id,
    toDisplayName: row.to_display_name,
    kind: preset.kind as CheerKind,
    label: `${preset.emoji} ${preset.message}`,
    createdAt: row.created_at,
    isIncoming: row.to_user_id === viewerUserId,
  };
}

export function exportUserBackupData(
  db: DatabaseSync,
  userId: string,
  todayDate: string
): ExportedUserBackup | null {
  const profile = getUserProfileById(db, userId);
  if (!profile) return null;
  const subjects = listSubjectsWithStats(db, userId, todayDate, true);
  const todos = listTodosForUser(db, userId, { status: 'all' });
  const sessions = listSessionsForUser(db, userId, { limit: 10000 });
  const companion = getCompanionOverview(db, userId, todayDate);

  return {
    exportedAt: new Date().toISOString(),
    appVersion: '0.3.1',
    profile,
    subjects,
    todos,
    sessions,
    notes: companion.notes,
  };
}
