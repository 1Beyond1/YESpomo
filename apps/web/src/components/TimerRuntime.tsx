import React, { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_USER_SETTINGS,
  formatTimerClock,
  type PresenceStatus,
} from '@yespomo/shared';
import { SessionCompleteModal } from './SessionCompleteModal';
import { FullscreenClock } from './FullscreenClock';
import { api, sessionSyncQueue, type HeartbeatPayload } from '../lib/api';
import {
  acquireWakeLock,
  createWorkerTicker,
  releaseWakeLock,
  sendBrowserNotification,
} from '../lib/timerEngine';
import { playChime } from '../lib/soundEngine';
import { useAuthStore } from '../store/useAuthStore';
import { useTimerStore } from '../store/useTimerStore';
import { toast } from '../store/useToastStore';

const DEFAULT_DOCUMENT_TITLE = 'YESpomo — 温润克制的考研专注番茄钟';

export const TimerRuntime: React.FC = () => {
  const token = useAuthStore((s) => s.token);
  const userSettings = useAuthStore((s) => s.user?.settings);
  const settings = userSettings ?? DEFAULT_USER_SETTINGS;

  const mode = useTimerStore((s) => s.mode);
  const phase = useTimerStore((s) => s.phase);
  const status = useTimerStore((s) => s.status);
  const displaySeconds = useTimerStore((s) => s.displaySeconds);
  const selectedSubjectId = useTimerStore((s) => s.selectedSubjectId);
  const selectedTodoId = useTimerStore((s) => s.selectedTodoId);
  const sessionStartedAtIso = useTimerStore((s) => s.sessionStartedAtIso);
  const endsAtMs = useTimerStore((s) => s.endsAtMs);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => api.getSubjects(),
    staleTime: 60_000,
    enabled: Boolean(token),
  });

  const { data: todosData } = useQuery({
    queryKey: ['todos'],
    queryFn: () => api.getTodos(),
    staleTime: 60_000,
    enabled: Boolean(token),
  });

  const currentSubject = useMemo(
    () => subjectsData?.subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjectsData, selectedSubjectId]
  );

  const currentTodo = useMemo(
    () => todosData?.todos.find((t) => t.id === selectedTodoId) ?? null,
    [todosData, selectedTodoId]
  );

  // 1. Sync user settings to timer store whenever idle durations change
  useEffect(() => {
    useTimerStore.getState().syncFromSettings(settings);
  }, [settings]);

  // Flush any offline pending focus sessions when authenticated
  useEffect(() => {
    if (!token) return;
    if (sessionSyncQueue.getSnapshot().pendingCount > 0) {
      void sessionSyncQueue.flush();
    }
  }, [token]);

  // 2. Web Worker precision ticker + visibilitychange anti-drift catch-up
  useEffect(() => {
    const runTick = () => {
      const currentSettings = settingsRef.current;
      const result = useTimerStore.getState().tick(currentSettings);

      if (result.completedPhase === 'focus') {
        playChime(currentSettings.chimeSound, currentSettings.chimeVolume);
        if (currentSettings.enableNotifications) {
          sendBrowserNotification(
            '专注时间到 · YESpomo',
            result.completedMode === 'exam'
              ? '全真模考计时结束，请保存并复盘本次作答。'
              : '一轮深度专注已完成，记录一句复盘后休息片刻吧。'
          );
        }
      } else if (
        result.completedPhase === 'short_break' ||
        result.completedPhase === 'long_break'
      ) {
        playChime(currentSettings.chimeSound, Math.min(currentSettings.chimeVolume, 0.55));
        if (currentSettings.enableNotifications) {
          sendBrowserNotification(
            '休息结束 · YESpomo',
            currentSettings.autoStartFocus
              ? '休息结束，已为你自动开启下一轮专注。'
              : '休息好了，准备好开启下一轮专注了吗？'
          );
        }
        toast.info(
          result.completedPhase === 'long_break'
            ? '深度长休结束，继续向岸而行吧'
            : '短暂休息结束，回到专注节奏吧'
        );
      }
    };

    const ticker = createWorkerTicker(runTick, 250);
    if (status === 'running') {
      runTick();
      ticker.start();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        runTick();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ticker.dispose();
    };
  }, [status]);

  // 3. Real-time document.title synchronization
  useEffect(() => {
    if (status === 'running' || status === 'paused') {
      const clock = formatTimerClock(displaySeconds);
      let label: string;
      if (phase === 'short_break') {
        label = status === 'paused' ? '短休(暂停)' : '短暂休息';
      } else if (phase === 'long_break') {
        label = status === 'paused' ? '长休(暂停)' : '深度长休';
      } else {
        const base =
          currentSubject?.name || (mode === 'exam' ? '全真模考' : '专注中');
        label = status === 'paused' ? `${base} · 已暂停` : base;
      }
      document.title = `${clock} · ${label} | YESpomo`;
    } else {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }
  }, [status, displaySeconds, phase, mode, currentSubject?.name]);

  useEffect(() => {
    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, []);

  // 4. Screen Wake Lock management (with automatic re-acquire on returning to tab)
  useEffect(() => {
    const shouldKeepAwake = status === 'running' && settings.keepScreenAwake;

    if (!shouldKeepAwake) {
      void releaseWakeLock();
      return;
    }

    void acquireWakeLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void releaseWakeLock();
    };
  }, [status, settings.keepScreenAwake]);

  // 5. Companion presence heartbeat reporting (on change + every 45s + idle on unload)
  const heartbeatPayload = useMemo<HeartbeatPayload>(() => {
    const presenceStatus: PresenceStatus =
      status === 'running' ? (phase === 'focus' ? 'focusing' : 'break') : 'idle';

    if (presenceStatus === 'idle') {
      return {
        status: 'idle',
        subjectName: null,
        subjectColor: null,
        taskTitle: null,
        mode: null,
        startedAt: null,
        endsAt: null,
      };
    }

    return {
      status: presenceStatus,
      subjectName: currentSubject?.name ?? null,
      subjectColor: currentSubject?.color ?? null,
      taskTitle: currentTodo?.title ?? null,
      mode,
      startedAt: sessionStartedAtIso,
      endsAt: endsAtMs ? new Date(endsAtMs).toISOString() : null,
    };
  }, [
    status,
    phase,
    mode,
    currentSubject?.name,
    currentSubject?.color,
    currentTodo?.title,
    sessionStartedAtIso,
    endsAtMs,
  ]);

  const heartbeatRef = useRef<HeartbeatPayload>(heartbeatPayload);
  heartbeatRef.current = heartbeatPayload;

  useEffect(() => {
    if (!token) return;

    const sendNow = () => {
      api.sendHeartbeat(heartbeatRef.current).catch(() => undefined);
    };

    sendNow();
    const intervalId = window.setInterval(sendNow, 45_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [token, heartbeatPayload]);

  // Send best-effort idle heartbeat on page unload or unmount
  useEffect(() => {
    if (!token) return;

    const sendIdleKeepalive = () => {
      try {
        void fetch('/api/companion/heartbeat', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: 'idle' }),
        });
      } catch {
        // ignore
      }
    };

    window.addEventListener('pagehide', sendIdleKeepalive);
    window.addEventListener('beforeunload', sendIdleKeepalive);

    return () => {
      window.removeEventListener('pagehide', sendIdleKeepalive);
      window.removeEventListener('beforeunload', sendIdleKeepalive);
      api.sendHeartbeat({ status: 'idle' }).catch(() => undefined);
    };
  }, [token]);

  return (
    <>
      <SessionCompleteModal />
      <FullscreenClock />
    </>
  );
};
