import { useSyncExternalStore } from 'react';
import {
  formatLocalDate,
  type AuthResponse,
  type CheerKind,
  type CompanionCheerItem,
  type CompanionNoteItem,
  type CompanionOverviewResponse,
  type ExportedUserBackup,
  type FocusSessionItem,
  type HealthResponse,
  type PresenceStatus,
  type SessionStatus,
  type StatsOverviewResponse,
  type SubjectItem,
  type TimerMode,
  type TimerPhase,
  type TodoItem,
  type TodoPriority,
  type UserProfile,
  type UserSettings,
} from '@yespomo/shared';
import { useAuthStore } from '../store/useAuthStore';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token;
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
  });

  if (res.status === 401 && token && !path.startsWith('/api/auth/login')) {
    useAuthStore.getState().logout();
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `请求失败 (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}

export interface CreateSessionPayload {
  clientId?: string;
  subjectId?: string | null;
  todoId?: string | null;
  mode: TimerMode;
  phase: TimerPhase;
  plannedSeconds: number;
  actualSeconds: number;
  status: SessionStatus;
  note?: string;
  startedAt: string;
  endedAt: string;
  sessionDate?: string;
}

export interface HeartbeatPayload {
  status: PresenceStatus;
  subjectName?: string | null;
  subjectColor?: string | null;
  taskTitle?: string | null;
  mode?: TimerMode | null;
  startedAt?: string | null;
  endsAt?: string | null;
}

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  register: (payload: {
    username: string;
    email: string;
    password: string;
    displayName?: string;
    examName?: string;
    examDate?: string;
    targetSchool?: string;
    inviteCode?: string;
  }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { identifier: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: UserProfile }>('/api/auth/me'),

  updateMe: (payload: {
    displayName?: string;
    bio?: string;
    avatarColor?: string;
    examName?: string;
    examDate?: string;
    targetSchool?: string;
    dailyGoalMinutes?: number;
    settings?: Partial<UserSettings>;
  }) =>
    request<{ user: UserProfile }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSubjects: (includeArchived = false) => {
    const qs = new URLSearchParams({ today: formatLocalDate() });
    if (includeArchived) qs.set('includeArchived', '1');
    return request<{ subjects: SubjectItem[] }>(`/api/subjects?${qs.toString()}`);
  },

  createSubject: (payload: { name: string; color: string; weeklyGoalMinutes?: number }) =>
    request<{ subject: SubjectItem }>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSubject: (
    id: string,
    payload: {
      name?: string;
      color?: string;
      weeklyGoalMinutes?: number;
      sortOrder?: number;
      isArchived?: boolean;
    }
  ) =>
    request<{ subject: SubjectItem }>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteSubject: (id: string) =>
    request<{ ok: boolean }>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getTodos: (params?: { status?: 'active' | 'done' | 'all'; subjectId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ todos: TodoItem[] }>(`/api/todos${suffix}`);
  },

  createTodo: (payload: {
    title: string;
    subjectId?: string | null;
    estimatedPomos?: number;
    dueDate?: string | null;
    priority?: TodoPriority;
  }) =>
    request<{ todo: TodoItem }>('/api/todos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTodo: (
    id: string,
    payload: {
      title?: string;
      subjectId?: string | null;
      estimatedPomos?: number;
      completedPomos?: number;
      isDone?: boolean;
      dueDate?: string | null;
      priority?: TodoPriority;
      sortOrder?: number;
    }
  ) =>
    request<{ todo: TodoItem }>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTodo: (id: string) =>
    request<{ ok: boolean }>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSessions: (params?: { date?: string; limit?: number; subjectId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ sessions: FocusSessionItem[] }>(`/api/sessions${suffix}`);
  },

  createSession: (payload: CreateSessionPayload) =>
    request<{ session: FocusSessionItem; deduplicated?: boolean }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSession: (id: string, payload: { subjectId?: string | null; note?: string }) =>
    request<{ session: FocusSessionItem }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteSession: (id: string) =>
    request<{ ok: boolean }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getStatsOverview: (range: '7d' | '30d' | 'all' = '30d', todayDate?: string) => {
    const qs = new URLSearchParams({
      range,
      today: todayDate || formatLocalDate(),
      tzOffset: String(new Date().getTimezoneOffset()),
    });
    return request<StatsOverviewResponse>(`/api/stats/overview?${qs.toString()}`);
  },

  exportBackup: () =>
    request<ExportedUserBackup>(
      `/api/stats/export?today=${encodeURIComponent(formatLocalDate())}`
    ),

  sendHeartbeat: (payload: HeartbeatPayload) =>
    request<{ ok: boolean }>('/api/companion/heartbeat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCompanionOverview: (todayDate?: string) => {
    const qs = todayDate ? `?today=${encodeURIComponent(todayDate)}` : '';
    return request<CompanionOverviewResponse>(`/api/companion/overview${qs}`);
  },

  connectFriend: (friendCode: string) =>
    request<{ ok: boolean; friendDisplayName: string }>('/api/companion/connect', {
      method: 'POST',
      body: JSON.stringify({ friendCode }),
    }),

  removeFriend: (userId: string) =>
    request<{ ok: boolean }>(`/api/companion/friends/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  createCompanionNote: (payload: {
    toUserId?: string | null;
    content: string;
    moodTag?: string;
    noteDate?: string;
  }) =>
    request<{ note: CompanionNoteItem }>('/api/companion/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteCompanionNote: (id: string) =>
    request<{ ok: boolean }>(`/api/companion/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sendCheer: (payload: { toUserId: string; kind: CheerKind }) =>
    request<{ cheer: CompanionCheerItem }>('/api/companion/cheers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadWallpaper: (dataUrl: string) =>
    request<{ url: string; user: UserProfile }>('/api/wallpapers', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  deleteWallpaper: () =>
    request<{ ok: boolean; user: UserProfile }>('/api/wallpapers', {
      method: 'DELETE',
    }),
};

// Offline-first focus session sync queue
const QUEUE_KEY = 'yespomo-pending-sessions';

interface SyncStatusSnapshot {
  pendingCount: number;
  isSyncing: boolean;
}

class SessionSyncQueue {
  private queue: CreateSessionPayload[] = this.load();
  private isSyncing = false;
  private listeners = new Set<() => void>();
  private snapshot: SyncStatusSnapshot;

  constructor() {
    this.snapshot = { pendingCount: this.queue.length, isSyncing: false };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.flush();
      });
    }
  }

  private load(): CreateSessionPayload[] {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private save() {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    } catch {
      // ignore
    }
    this.snapshot = { pendingCount: this.queue.length, isSyncing: this.isSyncing };
    this.listeners.forEach((fn) => fn());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SyncStatusSnapshot => this.snapshot;

  async submitOrEnqueue(payload: CreateSessionPayload): Promise<FocusSessionItem | null> {
    const withClientId: CreateSessionPayload = {
      ...payload,
      clientId:
        payload.clientId ||
        `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    };
    try {
      const res = await api.createSession(withClientId);
      return res.session;
    } catch (err) {
      // Do not queue client validation errors (4xx except 408/429)
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
        throw err;
      }
      this.queue.push(withClientId);
      this.save();
      return null;
    }
  }

  async flush(): Promise<number> {
    if (this.isSyncing || this.queue.length === 0 || !useAuthStore.getState().token) {
      return 0;
    }
    this.isSyncing = true;
    this.save();
    let synced = 0;
    const remaining: CreateSessionPayload[] = [];
    try {
      for (const item of this.queue) {
        try {
          await api.createSession(item);
          synced += 1;
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
            // Drop permanently invalid payload
            continue;
          }
          remaining.push(item);
        }
      }
      this.queue = remaining;
    } finally {
      this.isSyncing = false;
      this.save();
    }
    return synced;
  }

  clear() {
    this.queue = [];
    this.isSyncing = false;
    this.save();
  }
}

export const sessionSyncQueue = new SessionSyncQueue();

export function usePendingSyncStatus(): SyncStatusSnapshot {
  return useSyncExternalStore(sessionSyncQueue.subscribe, sessionSyncQueue.getSnapshot);
}
