import React, { useCallback, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Maximize,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sun,
} from 'lucide-react';
import { computeDaysLeft, DEFAULT_USER_SETTINGS } from '@yespomo/shared';
import { FocusClockDisplay } from './FocusClockDisplay';
import { AmbientSoundPopover } from './AmbientSoundPopover';
import { WallpaperBackdrop } from './WallpaperBackdrop';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useAuthStore } from '../store/useAuthStore';
import { useTimerStore } from '../store/useTimerStore';
import { toast } from '../store/useToastStore';

export const FullscreenClock: React.FC = () => {
  const isFullscreen = useTimerStore((s) => s.isFullscreen);
  const setFullscreen = useTimerStore((s) => s.setFullscreen);
  const mode = useTimerStore((s) => s.mode);
  const phase = useTimerStore((s) => s.phase);
  const status = useTimerStore((s) => s.status);
  const plannedSeconds = useTimerStore((s) => s.plannedSeconds);
  const displaySeconds = useTimerStore((s) => s.displaySeconds);
  const cycleCount = useTimerStore((s) => s.cycleCount);
  const selectedSubjectId = useTimerStore((s) => s.selectedSubjectId);
  const selectedTodoId = useTimerStore((s) => s.selectedTodoId);
  const pendingCompletion = useTimerStore((s) => s.pendingCompletion);
  const start = useTimerStore((s) => s.start);
  const pause = useTimerStore((s) => s.pause);
  const reset = useTimerStore((s) => s.reset);
  const finishEarly = useTimerStore((s) => s.finishEarly);
  const skipToNextPhase = useTimerStore((s) => s.skipToNextPhase);

  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const patchSettings = useAuthStore((s) => s.patchSettings);
  const settings = user?.settings ?? DEFAULT_USER_SETTINGS;

  const { isDark, toggleLightDark } = useTheme();
  const [isNativeFullscreen, setIsNativeFullscreen] = React.useState(false);

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => api.getSubjects(),
    staleTime: 60_000,
    enabled: Boolean(token && isFullscreen),
  });

  const { data: todosData } = useQuery({
    queryKey: ['todos'],
    queryFn: () => api.getTodos(),
    staleTime: 60_000,
    enabled: Boolean(token && isFullscreen),
  });

  const currentSubject = useMemo(
    () => subjectsData?.subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjectsData, selectedSubjectId]
  );

  const currentTodo = useMemo(
    () => todosData?.todos.find((t) => t.id === selectedTodoId) ?? null,
    [todosData, selectedTodoId]
  );

  const handleExit = useCallback(() => {
    setFullscreen(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    }
  }, [setFullscreen]);

  const handleToggleNativeFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else if (typeof document.documentElement.requestFullscreen === 'function') {
      document.documentElement.requestFullscreen().catch(() => {
        toast.info('当前浏览器不支持系统级全屏，已处于沉浸桌面时钟模式');
      });
    } else {
      toast.info('当前浏览器不支持系统级全屏，已处于沉浸桌面时钟模式');
    }
  };

  useEffect(() => {
    if (!isFullscreen) {
      setIsNativeFullscreen(false);
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      }
      return;
    }

    const handleFullscreenChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isFullscreen]);

  // Keyboard shortcuts: ESC to exit, Space to play/pause
  useEffect(() => {
    if (!isFullscreen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingCompletion) return;
        if (document.querySelector('[data-ambient-popover-open="true"]')) return;
        e.preventDefault();
        handleExit();
        return;
      }

      if (e.code === 'Space' && !pendingCompletion) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'SELECT') {
          return;
        }
        e.preventDefault();
        if (status === 'running') {
          pause();
        } else {
          start();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, pendingCompletion, status, pause, start, handleExit]);

  const handleQuickThemeToggle = () => {
    const nextTheme = toggleLightDark();
    patchSettings({ theme: nextTheme });
    api.updateMe({ settings: { theme: nextTheme } }).catch(() => undefined);
  };

  const handleFinishEarly = () => {
    const result = finishEarly();
    if (!result.openedModal) {
      toast.info('专注不足 30 秒，已为你重置当前计时');
    }
  };

  const isBreak = phase === 'short_break' || phase === 'long_break';
  const isStopwatch = mode === 'stopwatch';
  const isRunning = status === 'running';

  const progress = useMemo(() => {
    if (isStopwatch) {
      if (status === 'idle' && displaySeconds === 0) return 0;
      return (displaySeconds % 3600) / 3600;
    }
    if (plannedSeconds <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - displaySeconds / plannedSeconds));
  }, [isStopwatch, status, displaySeconds, plannedSeconds]);

  const phaseLabel = useMemo(() => {
    if (phase === 'short_break') return isRunning ? '短暂休息中' : '短暂休息';
    if (phase === 'long_break') return isRunning ? '深度长休中' : '深度长休';
    if (mode === 'exam') return isRunning ? '全真模考进行中' : status === 'paused' ? '模考已暂停' : '全真模考';
    if (mode === 'stopwatch') return isRunning ? '正计时专注中' : status === 'paused' ? '计时已暂停' : '正计时模式';
    return isRunning ? '深度专注中' : status === 'paused' ? '专注已暂停' : '准备专注';
  }, [phase, mode, isRunning, status]);

  const subLabel = useMemo(() => {
    if (isBreak) return '放下笔，活动一下肩颈与双眼';
    if (currentTodo) return currentTodo.title;
    if (currentSubject) return `${currentSubject.name} · 沉浸书桌模式`;
    return '心无旁骛，沉潜片刻';
  }, [isBreak, currentTodo, currentSubject]);

  const daysLeft = user?.examDate ? computeDaysLeft(user.examDate) : null;

  return (
    <AnimatePresence>
      {isFullscreen && (
        <motion.div
          key="fullscreen-clock"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          role="dialog"
          aria-modal="true"
          aria-label="沉浸全屏桌面时钟"
          className="fixed inset-0 z-[70] bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col justify-between px-5 sm:px-9 py-5 sm:py-7 overflow-hidden select-none"
        >
          <WallpaperBackdrop zIndexClass="z-0" />

          {/* Minimal Top Bar */}
          <header className="relative z-10 flex items-center justify-between gap-3 max-w-6xl w-full mx-auto">
            {/* Current Subject / Task */}
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: isBreak
                    ? 'var(--sage)'
                    : currentSubject?.color || 'var(--accent)',
                }}
              />
              <span className="text-sm font-medium text-[var(--ink-primary)] truncate">
                {currentSubject?.name || '自由专注'}
              </span>
              {currentTodo && (
                <>
                  <span className="text-[var(--ink-muted)] text-xs hidden sm:inline">/</span>
                  <span className="text-xs sm:text-[13px] text-[var(--ink-secondary)] truncate hidden sm:inline max-w-[260px] md:max-w-sm">
                    {currentTodo.title}
                  </span>
                </>
              )}
            </div>

            {/* Top-Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <AmbientSoundPopover compact align="right" />

              <button
                type="button"
                onClick={handleQuickThemeToggle}
                aria-label={isDark ? '切换至日间羊皮纸' : '切换至深焙暖炭'}
                title={isDark ? '日间羊皮纸' : '深焙暖炭'}
                className="p-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[var(--accent)]" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleNativeFullscreen}
                aria-label={isNativeFullscreen ? '退出浏览器全屏' : '进入浏览器真全屏'}
                title={isNativeFullscreen ? '退出浏览器全屏' : '进入浏览器真全屏'}
                className={`p-2 rounded-xl border transition-colors ${
                  isNativeFullscreen
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Maximize className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleExit}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
              >
                <Minimize2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">退出全屏</span>
                <kbd className="hidden md:inline-block ml-0.5 px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                  ESC
                </kbd>
              </button>
            </div>
          </header>

          {/* Center Giant Editorial Clock */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center py-4">
            <FocusClockDisplay
              clockStyle={settings.clockStyle}
              clockFont={settings.clockFont}
              displaySeconds={displaySeconds}
              progress={progress}
              isBreak={isBreak}
              isRunning={isRunning}
              isStopwatch={isStopwatch}
              accentColor={!isBreak ? currentSubject?.color : undefined}
              phaseLabel={phaseLabel}
              subLabel={subLabel}
              size="lg"
            />
          </main>

          {/* Bottom Minimal Control Strip */}
          <footer className="relative z-10 max-w-2xl w-full mx-auto flex flex-col items-center gap-4 pb-safe">
            <div className="flex items-center justify-center gap-3 flex-wrap">
              {/* Reset Button */}
              {status !== 'idle' && (
                <button
                  type="button"
                  onClick={() => reset(settings)}
                  title="重置当前计时"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>重置</span>
                </button>
              )}

              {/* Primary Play / Pause */}
              <button
                type="button"
                onClick={() => (isRunning ? pause() : start())}
                className={`inline-flex items-center justify-center gap-2 min-w-[144px] px-7 py-3 rounded-2xl text-[15px] font-medium text-white shadow-sm transition-all active:scale-[0.98] ${
                  isBreak
                    ? 'bg-[var(--sage)] hover:opacity-92'
                    : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
                }`}
              >
                {isRunning ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>暂停</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>{status === 'paused' ? '继续专注' : isBreak ? '开始休息' : '开始专注'}</span>
                  </>
                )}
              </button>

              {/* Finish Early (Focus) or Skip Break */}
              {!isBreak && status !== 'idle' && (
                <button
                  type="button"
                  onClick={handleFinishEarly}
                  title="提前结束并记录本次专注"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--ink-primary)] hover:border-[var(--accent)]/45 hover:text-[var(--accent)] transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>提前结算</span>
                </button>
              )}

              {isBreak && (
                <button
                  type="button"
                  onClick={() => skipToNextPhase(settings)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>跳过休息</span>
                </button>
              )}
            </div>

            {/* Subtle Exam Countdown & Cycle Caption */}
            <div className="flex items-center justify-center gap-2.5 flex-wrap text-xs text-[var(--ink-muted)]">
              {daysLeft !== null && (
                <span className="inline-flex items-center gap-1.5">
                  <span>距 {user?.examName || '考研初试'}</span>
                  <strong className="font-mono-num font-medium text-[var(--accent)]">
                    {daysLeft}
                  </strong>
                  <span>天</span>
                </span>
              )}
              {user?.targetSchool && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{user.targetSchool}</span>
                </>
              )}
              {cycleCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">本次会话已完成 {cycleCount} 轮</span>
                </>
              )}
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
