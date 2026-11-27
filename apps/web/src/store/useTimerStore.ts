import { create } from 'zustand';
import {
  DEFAULT_USER_SETTINGS,
  type TimerMode,
  type TimerPhase,
  type UserSettings,
} from '@yespomo/shared';

export type TimerRunStatus = 'idle' | 'running' | 'paused';

export interface PendingSessionCompletion {
  clientId: string;
  mode: TimerMode;
  phase: TimerPhase;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: string;
  endedAt: string;
  subjectId: string | null;
  todoId: string | null;
  autoCompleted: boolean;
}

interface PersistedTimerState {
  mode: TimerMode;
  phase: TimerPhase;
  status: TimerRunStatus;
  plannedSeconds: number;
  focusMinutesOverride: number | null;
  shortBreakMinutesOverride: number | null;
  examMinutesOverride: number | null;
  startedAtMs: number | null;
  sessionStartedAtIso: string | null;
  accumulatedElapsedMs: number;
  endsAtMs: number | null;
  cycleCount: number;
  selectedSubjectId: string | null;
  selectedTodoId: string | null;
}

const STORAGE_KEY = 'yespomo-timer-v1';

function getPlannedForPhase(
  mode: TimerMode,
  phase: TimerPhase,
  settings: UserSettings,
  overrides: {
    focusMinutesOverride: number | null;
    shortBreakMinutesOverride: number | null;
    examMinutesOverride: number | null;
  }
): number {
  if (mode === 'stopwatch') return 0;
  if (mode === 'exam') {
    return (overrides.examMinutesOverride ?? settings.examMinutes) * 60;
  }
  if (phase === 'short_break') {
    return (overrides.shortBreakMinutesOverride ?? settings.shortBreakMinutes) * 60;
  }
  if (phase === 'long_break') {
    return settings.longBreakMinutes * 60;
  }
  return (overrides.focusMinutesOverride ?? settings.focusMinutes) * 60;
}

function loadPersisted(): Partial<PersistedTimerState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePersisted(state: PersistedTimerState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function computeDisplaySeconds(s: {
  mode: TimerMode;
  status: TimerRunStatus;
  plannedSeconds: number;
  startedAtMs: number | null;
  accumulatedElapsedMs: number;
  endsAtMs: number | null;
}): number {
  const now = Date.now();
  if (s.mode === 'stopwatch') {
    if (s.status === 'idle') return 0;
    const extra = s.status === 'running' && s.startedAtMs ? Math.max(0, now - s.startedAtMs) : 0;
    return Math.floor((s.accumulatedElapsedMs + extra) / 1000);
  }
  if (s.status === 'idle') return s.plannedSeconds;
  if (s.status === 'running' && s.endsAtMs !== null) {
    return Math.max(0, Math.ceil((s.endsAtMs - now) / 1000));
  }
  const remainingMs = Math.max(0, s.plannedSeconds * 1000 - s.accumulatedElapsedMs);
  return Math.ceil(remainingMs / 1000);
}

interface TimerState extends PersistedTimerState {
  displaySeconds: number;
  isFullscreen: boolean;
  pendingCompletion: PendingSessionCompletion | null;
  lastBreakCompletedAt: number | null;

  syncFromSettings: (settings: UserSettings) => void;
  clearOverridesAndSync: (settings: UserSettings) => void;
  setMode: (mode: TimerMode, settings: UserSettings) => void;
  setPhase: (phase: TimerPhase, settings: UserSettings) => void;
  applyPomodoroPreset: (focusMinutes: number, shortBreakMinutes: number) => void;
  applyExamPreset: (examMinutes: number) => void;
  selectSubject: (subjectId: string | null) => void;
  selectTodo: (todoId: string | null, subjectId?: string | null) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: (settings?: UserSettings) => void;
  finishEarly: () => { elapsedSeconds: number; openedModal: boolean };
  skipToNextPhase: (settings: UserSettings) => void;
  tick: (settings: UserSettings) => {
    completedPhase: TimerPhase | null;
    completedMode: TimerMode | null;
  };
  clearPendingCompletion: () => void;
  startBreakAfterFocus: (settings: UserSettings, autoStart?: boolean) => void;
  setFullscreen: (value: boolean) => void;
}

const persisted = loadPersisted();
const initialMode: TimerMode = persisted.mode ?? 'pomodoro';
const initialPhase: TimerPhase = persisted.phase ?? 'focus';
const initialOverrides = {
  focusMinutesOverride: persisted.focusMinutesOverride ?? null,
  shortBreakMinutesOverride: persisted.shortBreakMinutesOverride ?? null,
  examMinutesOverride: persisted.examMinutesOverride ?? null,
};
const initialPlanned =
  typeof persisted.plannedSeconds === 'number'
    ? persisted.plannedSeconds
    : getPlannedForPhase(initialMode, initialPhase, DEFAULT_USER_SETTINGS, initialOverrides);

const initialBase: PersistedTimerState = {
  mode: initialMode,
  phase: initialPhase,
  status: persisted.status ?? 'idle',
  plannedSeconds: initialPlanned,
  ...initialOverrides,
  startedAtMs: persisted.startedAtMs ?? null,
  sessionStartedAtIso: persisted.sessionStartedAtIso ?? null,
  accumulatedElapsedMs: persisted.accumulatedElapsedMs ?? 0,
  endsAtMs: persisted.endsAtMs ?? null,
  cycleCount: persisted.cycleCount ?? 0,
  selectedSubjectId: persisted.selectedSubjectId ?? null,
  selectedTodoId: persisted.selectedTodoId ?? null,
};

function extractPersisted(s: TimerState): PersistedTimerState {
  return {
    mode: s.mode,
    phase: s.phase,
    status: s.status,
    plannedSeconds: s.plannedSeconds,
    focusMinutesOverride: s.focusMinutesOverride,
    shortBreakMinutesOverride: s.shortBreakMinutesOverride,
    examMinutesOverride: s.examMinutesOverride,
    startedAtMs: s.startedAtMs,
    sessionStartedAtIso: s.sessionStartedAtIso,
    accumulatedElapsedMs: s.accumulatedElapsedMs,
    endsAtMs: s.endsAtMs,
    cycleCount: s.cycleCount,
    selectedSubjectId: s.selectedSubjectId,
    selectedTodoId: s.selectedTodoId,
  };
}

export const useTimerStore = create<TimerState>((set, get) => ({
  ...initialBase,
  displaySeconds: computeDisplaySeconds(initialBase),
  isFullscreen: false,
  pendingCompletion: null,
  lastBreakCompletedAt: null,

  syncFromSettings: (settings) => {
    const s = get();
    if (s.status !== 'idle') return;
    const nextPlanned = getPlannedForPhase(s.mode, s.phase, settings, s);
    if (nextPlanned === s.plannedSeconds && s.displaySeconds === (s.mode === 'stopwatch' ? 0 : nextPlanned)) {
      return;
    }
    set((prev) => {
      const next = {
        ...prev,
        plannedSeconds: nextPlanned,
        displaySeconds: prev.mode === 'stopwatch' ? 0 : nextPlanned,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  clearOverridesAndSync: (settings) => {
    set((prev) => {
      const cleared = {
        focusMinutesOverride: null,
        shortBreakMinutesOverride: null,
        examMinutesOverride: null,
      };
      const nextPlanned =
        prev.status === 'idle'
          ? getPlannedForPhase(prev.mode, prev.phase, settings, cleared)
          : prev.plannedSeconds;
      const next: TimerState = {
        ...prev,
        ...cleared,
        plannedSeconds: nextPlanned,
        displaySeconds:
          prev.status === 'idle'
            ? prev.mode === 'stopwatch'
              ? 0
              : nextPlanned
            : prev.displaySeconds,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  setMode: (mode, settings) => {
    const s = get();
    const phase: TimerPhase = 'focus';
    const nextPlanned = getPlannedForPhase(mode, phase, settings, s);
    set((prev) => {
      const next: TimerState = {
        ...prev,
        mode,
        phase,
        status: 'idle',
        plannedSeconds: nextPlanned,
        displaySeconds: mode === 'stopwatch' ? 0 : nextPlanned,
        startedAtMs: null,
        sessionStartedAtIso: null,
        accumulatedElapsedMs: 0,
        endsAtMs: null,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  setPhase: (phase, settings) => {
    const s = get();
    const mode: TimerMode = s.mode === 'pomodoro' ? 'pomodoro' : 'pomodoro';
    const nextPlanned = getPlannedForPhase(mode, phase, settings, s);
    set((prev) => {
      const next: TimerState = {
        ...prev,
        mode,
        phase,
        status: 'idle',
        plannedSeconds: nextPlanned,
        displaySeconds: nextPlanned,
        startedAtMs: null,
        sessionStartedAtIso: null,
        accumulatedElapsedMs: 0,
        endsAtMs: null,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  applyPomodoroPreset: (focusMinutes, shortBreakMinutes) => {
    set((prev) => {
      const isBreak = prev.phase === 'short_break';
      const plannedSeconds = (isBreak ? shortBreakMinutes : focusMinutes) * 60;
      const next: TimerState = {
        ...prev,
        mode: 'pomodoro',
        phase: isBreak ? 'short_break' : 'focus',
        status: 'idle',
        focusMinutesOverride: focusMinutes,
        shortBreakMinutesOverride: shortBreakMinutes,
        plannedSeconds,
        displaySeconds: plannedSeconds,
        startedAtMs: null,
        sessionStartedAtIso: null,
        accumulatedElapsedMs: 0,
        endsAtMs: null,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  applyExamPreset: (examMinutes) => {
    set((prev) => {
      const plannedSeconds = examMinutes * 60;
      const next: TimerState = {
        ...prev,
        mode: 'exam',
        phase: 'focus',
        status: 'idle',
        examMinutesOverride: examMinutes,
        plannedSeconds,
        displaySeconds: plannedSeconds,
        startedAtMs: null,
        sessionStartedAtIso: null,
        accumulatedElapsedMs: 0,
        endsAtMs: null,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  selectSubject: (subjectId) => {
    set((prev) => {
      const next = { ...prev, selectedSubjectId: subjectId };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  selectTodo: (todoId, subjectId) => {
    set((prev) => {
      const next = {
        ...prev,
        selectedTodoId: todoId,
        selectedSubjectId: subjectId !== undefined ? subjectId : prev.selectedSubjectId,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  start: () => {
    const now = Date.now();
    set((prev) => {
      if (prev.status === 'running') return prev;
      const remainingMs =
        prev.mode === 'stopwatch'
          ? 0
          : Math.max(1000, prev.plannedSeconds * 1000 - prev.accumulatedElapsedMs);
      const next: TimerState = {
        ...prev,
        status: 'running',
        startedAtMs: now,
        sessionStartedAtIso: prev.sessionStartedAtIso ?? new Date(now).toISOString(),
        endsAtMs: prev.mode === 'stopwatch' ? null : now + remainingMs,
      };
      next.displaySeconds = computeDisplaySeconds(next);
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  pause: () => {
    const now = Date.now();
    set((prev) => {
      if (prev.status !== 'running') return prev;
      const delta = prev.startedAtMs ? Math.max(0, now - prev.startedAtMs) : 0;
      const accumulated = prev.accumulatedElapsedMs + delta;
      const next: TimerState = {
        ...prev,
        status: 'paused',
        startedAtMs: null,
        endsAtMs: null,
        accumulatedElapsedMs: accumulated,
      };
      next.displaySeconds = computeDisplaySeconds(next);
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  resume: () => {
    get().start();
  },

  reset: (settings) => {
    set((prev) => {
      const plannedSeconds = settings
        ? getPlannedForPhase(prev.mode, prev.phase, settings, prev)
        : prev.plannedSeconds;
      const next: TimerState = {
        ...prev,
        status: 'idle',
        plannedSeconds,
        displaySeconds: prev.mode === 'stopwatch' ? 0 : plannedSeconds,
        startedAtMs: null,
        sessionStartedAtIso: null,
        accumulatedElapsedMs: 0,
        endsAtMs: null,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  finishEarly: () => {
    const s = get();
    const now = Date.now();
    const extra = s.status === 'running' && s.startedAtMs ? Math.max(0, now - s.startedAtMs) : 0;
    const elapsedSeconds = Math.floor((s.accumulatedElapsedMs + extra) / 1000);
    const startedAt = s.sessionStartedAtIso ?? new Date(now - elapsedSeconds * 1000).toISOString();
    const endedAt = new Date(now).toISOString();

    const shouldRecord = s.phase === 'focus' && elapsedSeconds >= 30;
    set((prev) => {
      const next: TimerState = {
        ...prev,
        status: 'idle',
        displaySeconds: prev.mode === 'stopwatch' ? 0 : prev.plannedSeconds,
        startedAtMs: null,
        sessionStartedAtIso: null,
        accumulatedElapsedMs: 0,
        endsAtMs: null,
        cycleCount: shouldRecord ? prev.cycleCount + 1 : prev.cycleCount,
        pendingCompletion: shouldRecord
          ? {
              clientId: `sess-${now}-${Math.random().toString(36).slice(2, 8)}`,
              mode: prev.mode,
              phase: 'focus',
              plannedSeconds: prev.plannedSeconds,
              actualSeconds: elapsedSeconds,
              startedAt,
              endedAt,
              subjectId: prev.selectedSubjectId,
              todoId: prev.selectedTodoId,
              autoCompleted: false,
            }
          : prev.pendingCompletion,
      };
      savePersisted(extractPersisted(next));
      return next;
    });

    return { elapsedSeconds, openedModal: shouldRecord };
  },

  skipToNextPhase: (settings) => {
    const s = get();
    if (s.mode !== 'pomodoro') {
      get().reset(settings);
      return;
    }
    const nextPhase: TimerPhase =
      s.phase === 'focus'
        ? (s.cycleCount + 1) % settings.longBreakInterval === 0
          ? 'long_break'
          : 'short_break'
        : 'focus';
    get().setPhase(nextPhase, settings);
  },

  tick: (settings) => {
    const s = get();
    if (s.status !== 'running') {
      return { completedPhase: null, completedMode: null };
    }

    const now = Date.now();
    if (s.mode === 'stopwatch') {
      const nextDisplay = computeDisplaySeconds(s);
      if (nextDisplay !== s.displaySeconds) {
        set({ displaySeconds: nextDisplay });
      }
      return { completedPhase: null, completedMode: null };
    }

    const remainingMs = s.endsAtMs !== null ? s.endsAtMs - now : 0;
    if (remainingMs > 0) {
      const nextDisplay = Math.ceil(remainingMs / 1000);
      if (nextDisplay !== s.displaySeconds) {
        set({ displaySeconds: nextDisplay });
      }
      return { completedPhase: null, completedMode: null };
    }

    // Countdown reached 0!
    const completedPhase = s.phase;
    const completedMode = s.mode;
    const endedAt = new Date(s.endsAtMs ?? now).toISOString();
    const startedAt =
      s.sessionStartedAtIso ?? new Date((s.endsAtMs ?? now) - s.plannedSeconds * 1000).toISOString();

    if (completedPhase === 'focus') {
      const nextCycle = s.cycleCount + 1;
      set((prev) => {
        const next: TimerState = {
          ...prev,
          status: 'idle',
          displaySeconds: prev.plannedSeconds,
          startedAtMs: null,
          sessionStartedAtIso: null,
          accumulatedElapsedMs: 0,
          endsAtMs: null,
          cycleCount: nextCycle,
          pendingCompletion: {
            clientId: `sess-${now}-${Math.random().toString(36).slice(2, 8)}`,
            mode: prev.mode,
            phase: 'focus',
            plannedSeconds: prev.plannedSeconds,
            actualSeconds: prev.plannedSeconds,
            startedAt,
            endedAt,
            subjectId: prev.selectedSubjectId,
            todoId: prev.selectedTodoId,
            autoCompleted: true,
          },
        };
        savePersisted(extractPersisted(next));
        return next;
      });
    } else {
      // Break finished -> transition back to focus
      const nextPlanned = getPlannedForPhase('pomodoro', 'focus', settings, s);
      const autoStart = settings.autoStartFocus;
      set((prev) => {
        const next: TimerState = {
          ...prev,
          mode: 'pomodoro',
          phase: 'focus',
          status: autoStart ? 'running' : 'idle',
          plannedSeconds: nextPlanned,
          displaySeconds: nextPlanned,
          startedAtMs: autoStart ? now : null,
          sessionStartedAtIso: autoStart ? new Date(now).toISOString() : null,
          accumulatedElapsedMs: 0,
          endsAtMs: autoStart ? now + nextPlanned * 1000 : null,
          lastBreakCompletedAt: now,
        };
        savePersisted(extractPersisted(next));
        return next;
      });
    }

    return { completedPhase, completedMode };
  },

  clearPendingCompletion: () => set({ pendingCompletion: null }),

  startBreakAfterFocus: (settings, autoStart = true) => {
    const s = get();
    const isLong = s.cycleCount > 0 && s.cycleCount % settings.longBreakInterval === 0;
    const nextPhase: TimerPhase = isLong ? 'long_break' : 'short_break';
    const nextPlanned = getPlannedForPhase('pomodoro', nextPhase, settings, s);
    const now = Date.now();

    set((prev) => {
      const next: TimerState = {
        ...prev,
        mode: 'pomodoro',
        phase: nextPhase,
        status: autoStart ? 'running' : 'idle',
        plannedSeconds: nextPlanned,
        displaySeconds: nextPlanned,
        startedAtMs: autoStart ? now : null,
        sessionStartedAtIso: autoStart ? new Date(now).toISOString() : null,
        accumulatedElapsedMs: 0,
        endsAtMs: autoStart ? now + nextPlanned * 1000 : null,
        pendingCompletion: null,
      };
      savePersisted(extractPersisted(next));
      return next;
    });
  },

  setFullscreen: (value) => set({ isFullscreen: value }),
}));
