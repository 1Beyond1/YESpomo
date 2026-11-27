import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  SkipForward,
  Maximize2,
  Plus,
  Check,
  Heart,
  Sparkles,
  ArrowRight,
  Clock,
  GraduationCap,
  Circle,
  Keyboard,
  Palette,
} from 'lucide-react';
import {
  DEFAULT_USER_SETTINGS,
  EXAM_PRESETS,
  POMODORO_PRESETS,
  formatLocalDate,
  formatMinutesZh,
  type TimerMode,
  type TimerPhase,
} from '@yespomo/shared';
import { AmbientSoundPopover } from '../components/AmbientSoundPopover';
import { CustomizeDrawer } from '../components/CustomizeDrawer';
import { FocusClockDisplay } from '../components/FocusClockDisplay';
import { api } from '../lib/api';
import { ambientSound } from '../lib/soundEngine';
import { useAuthStore } from '../store/useAuthStore';
import { useTimerStore } from '../store/useTimerStore';
import { toast } from '../store/useToastStore';

const MODE_OPTIONS: { id: TimerMode; label: string; desc: string }[] = [
  { id: 'pomodoro', label: '番茄专注', desc: '张弛有度' },
  { id: 'stopwatch', label: '自由正计时', desc: '刷题不打断' },
  { id: 'exam', label: '模考定时', desc: '考场全真' },
];

const PHASE_OPTIONS: { id: TimerPhase; label: string }[] = [
  { id: 'focus', label: '专注' },
  { id: 'short_break', label: '短休' },
  { id: 'long_break', label: '长休' },
];

export const FocusPage: React.FC = () => {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const settings = user?.settings ?? DEFAULT_USER_SETTINGS;
  const todayDate = formatLocalDate();

  const {
    mode,
    phase,
    status,
    plannedSeconds,
    displaySeconds,
    cycleCount,
    selectedSubjectId,
    selectedTodoId,
    focusMinutesOverride,
    shortBreakMinutesOverride,
    examMinutesOverride,
    setMode,
    setPhase,
    applyPomodoroPreset,
    applyExamPreset,
    selectSubject,
    selectTodo,
    start,
    pause,
    resume,
    reset,
    finishEarly,
    skipToNextPhase,
    isFullscreen,
    pendingCompletion,
    setFullscreen,
  } = useTimerStore();

  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => api.getSubjects(false),
    staleTime: 60_000,
  });

  const { data: todosData } = useQuery({
    queryKey: ['todos', 'active'],
    queryFn: () => api.getTodos({ status: 'active' }),
    staleTime: 30_000,
  });

  const { data: statsData } = useQuery({
    queryKey: ['stats', '30d', todayDate],
    queryFn: () => api.getStatsOverview('30d', todayDate),
    staleTime: 30_000,
  });

  const { data: companionData } = useQuery({
    queryKey: ['companion', todayDate],
    queryFn: () => api.getCompanionOverview(todayDate),
    staleTime: 30_000,
  });

  const subjects = subjectsData?.subjects ?? [];
  const activeTodos = todosData?.todos ?? [];

  // Default to first subject when none selected
  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      selectSubject(subjects[0].id);
    }
  }, [selectedSubjectId, subjects, selectSubject]);

  // Desktop keyboard shortcuts (Space: start/pause, F: fullscreen, M: white noise, 1-4: subjects, ?: help)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isFullscreen || pendingCompletion || customizeOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const st = useTimerStore.getState();
        if (st.status === 'running') st.pause();
        else st.start();
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setFullscreen(true);
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        ambientSound.toggle();
        toast.info(ambientSound.getSnapshot().isPlaying ? '已开启书房白噪音' : '已暂停白噪音');
        return;
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const targetSubj = subjects[idx];
        if (targetSubj) {
          selectSubject(targetSubj.id);
          toast.info(`已切换科目：${targetSubj.name}`);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, pendingCompletion, customizeOpen, subjects, selectSubject, setFullscreen]);

  const currentSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  );

  const currentTodo = useMemo(
    () => activeTodos.find((t) => t.id === selectedTodoId) ?? null,
    [activeTodos, selectedTodoId]
  );

  const createQuickTodo = useMutation({
    mutationFn: (title: string) =>
      api.createTodo({
        title,
        subjectId: selectedSubjectId,
        estimatedPomos: 2,
        dueDate: todayDate,
        priority: 1,
      }),
    onSuccess: (res) => {
      setQuickTaskTitle('');
      selectTodo(res.todo.id, res.todo.subjectId);
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.success('已加入今日备考清单并绑定当前番茄');
    },
    onError: () => {
      toast.error('添加任务失败，请重试');
    },
  });

  const toggleTodoMutation = useMutation({
    mutationFn: ({ id, isDone }: { id: string; isDone: boolean }) =>
      api.updateTodo(id, { isDone }),
    onSuccess: (_, vars) => {
      if (vars.isDone && selectedTodoId === vars.id) {
        selectTodo(null);
      }
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.success(vars.isDone ? '已完成一项备考任务' : '已恢复为待完成');
    },
  });

  const isBreak = mode === 'pomodoro' && phase !== 'focus';
  const isStopwatch = mode === 'stopwatch';

  const progress = useMemo(() => {
    if (isStopwatch) {
      return (displaySeconds % 3600) / 3600;
    }
    if (plannedSeconds <= 0) return 0;
    const done = Math.max(0, plannedSeconds - displaySeconds);
    return Math.min(1, done / plannedSeconds);
  }, [isStopwatch, displaySeconds, plannedSeconds]);

  const phaseLabel = useMemo(() => {
    if (mode === 'stopwatch') return status === 'running' ? '自由专注中' : '自由正计时';
    if (mode === 'exam') return status === 'running' ? '全真模考中' : '考场模考';
    if (phase === 'short_break') return '短休放松';
    if (phase === 'long_break') return '长休充电';
    return status === 'running' ? '深度专注中' : '准备专注';
  }, [mode, phase, status]);

  const activeFocusMins = focusMinutesOverride ?? settings.focusMinutes;
  const activeBreakMins = shortBreakMinutesOverride ?? settings.shortBreakMinutes;
  const activeExamMins = examMinutesOverride ?? settings.examMinutes;

  const handlePrimaryToggle = () => {
    if (status === 'idle') {
      start();
    } else if (status === 'running') {
      pause();
    } else {
      resume();
    }
  };

  const handleFinishEarly = () => {
    const res = finishEarly();
    if (!res.openedModal) {
      toast.info('专注不足 30 秒，已重置计时');
    }
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTaskTitle.trim();
    if (!trimmed) return;
    createQuickTodo.mutate(trimmed);
  };

  const cyclePos = cycleCount % settings.longBreakInterval;
  const pinnedNote = companionData?.pinnedNote ?? null;
  const latestIncomingCheer = useMemo(
    () => (companionData?.recentCheers ?? []).find((c) => c.isIncoming) ?? null,
    [companionData?.recentCheers]
  );
  const dailyQuote = statsData?.recentQuote ?? null;
  const onlineFriends = (companionData?.friends ?? []).filter((f) => f.presence.isOnline);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-5">
      {/* Gentle Companion Encouragement Note OR Daily Study Quote */}
      {settings.showQuoteOnFocus && (pinnedNote || dailyQuote) && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-[var(--bg-subtle)]/90 border border-[var(--border-hairline)] px-4 sm:px-5 py-3.5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-1 self-stretch rounded-full shrink-0 mt-0.5"
              style={{
                backgroundColor: pinnedNote ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            />
            <div className="min-w-0">
              {pinnedNote ? (
                <>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)] mb-1 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[var(--accent)] font-medium">
                      <Heart className="w-3 h-3" />
                      来自 {pinnedNote.fromDisplayName} 的今日寄语
                    </span>
                    {pinnedNote.moodTag && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10px]">
                        {pinnedNote.moodTag}
                      </span>
                    )}
                  </div>
                  <p className="font-serif-editorial text-[15px] sm:text-base text-[var(--ink-primary)] leading-relaxed">
                    “{pinnedNote.content}”
                  </p>
                  {latestIncomingCheer && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                      <span>{latestIncomingCheer.fromDisplayName}</span>
                      <span className="text-[var(--ink-muted)]">·</span>
                      <span>{latestIncomingCheer.label}</span>
                    </div>
                  )}
                </>
              ) : dailyQuote ? (
                <>
                  <p className="font-serif-editorial text-[15px] text-[var(--ink-primary)] leading-relaxed">
                    “{dailyQuote.text}”
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-muted)] mt-1">
                    — {dailyQuote.author}
                  </p>
                </>
              ) : null}
            </div>
          </div>

          <Link
            to="/companion"
            className="shrink-0 hidden sm:inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors mt-0.5"
          >
            {onlineFriends.length > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--sage)] animate-pulse" />
                {onlineFriends.length} 位研友自习中
              </span>
            ) : (
              <span>自习陪伴</span>
            )}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </motion.div>
      )}

      {/* Mode Switcher Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
          {MODE_OPTIONS.map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={status === 'running'}
                onClick={() => setMode(opt.id, settings)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-medium transition-colors disabled:opacity-60 ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Right Quick Utilities */}
        <div className="flex items-center gap-2">
          <AmbientSoundPopover align="right" />
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            title="DIY 壁纸与组件外观定制"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
          >
            <Palette className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span className="hidden sm:inline">外观定制</span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            title="进入极简书桌时钟（适合 iPad / 桌面常驻）"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">书桌全屏</span>
          </button>
        </div>
      </div>

      {/* Main Hero Focus Paper Card */}
      <section className="paper-card rounded-3xl p-5 sm:p-8 relative overflow-hidden">
        {/* Top Row: Subject Selector + Phase Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[var(--border-hairline)]">
          {/* Subject Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {subjects.map((subj) => {
              const selected = subj.id === selectedSubjectId;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => selectSubject(subj.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${
                    selected
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'bg-transparent border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                  style={
                    selected
                      ? {
                          borderColor: `${subj.color}55`,
                          backgroundColor: `${subj.color}14`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: subj.color }}
                  />
                  <span>{subj.name}</span>
                </button>
              );
            })}
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
              title="管理科目"
            >
              <Plus className="w-3 h-3" />
              科目
            </Link>
          </div>

          {/* Pomodoro Phase Tabs */}
          {mode === 'pomodoro' && (
            <div className="inline-flex items-center gap-1 self-start sm:self-auto bg-[var(--bg-subtle)] p-0.5 rounded-lg border border-[var(--border-hairline)]">
              {PHASE_OPTIONS.map((p) => {
                const active = phase === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={status === 'running'}
                    onClick={() => setPhase(p.id, settings)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-60 ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Center Customizable Clock Display */}
        <div className="py-7 sm:py-9 flex flex-col items-center">
          <FocusClockDisplay
            clockStyle={settings.clockStyle}
            clockFont={settings.clockFont}
            displaySeconds={displaySeconds}
            progress={progress}
            isBreak={isBreak}
            isRunning={status === 'running'}
            isStopwatch={isStopwatch}
            accentColor={isBreak ? undefined : currentSubject?.color}
            phaseLabel={phaseLabel}
            subLabel={
              currentTodo
                ? currentTodo.title
                : currentSubject
                  ? `${currentSubject.name} · 今日已学 ${formatMinutesZh(currentSubject.todayMinutes)}`
                  : '保持沉静，专注当下'
            }
            size="md"
          />

          {/* Quick Duration Presets (shown cleanly when idle) */}
          {settings.showPresetsOnFocus && status === 'idle' && mode === 'pomodoro' && phase === 'focus' && (
            <div className="mt-5 flex items-center justify-center gap-2 flex-wrap">
              {POMODORO_PRESETS.map((preset) => {
                const isSelected =
                  activeFocusMins === preset.focusMinutes &&
                  activeBreakMins === preset.shortBreakMinutes;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      applyPomodoroPreset(preset.focusMinutes, preset.shortBreakMinutes)
                    }
                    className={`px-3 py-1.5 rounded-xl border text-xs transition-colors flex items-center gap-1.5 ${
                      isSelected
                        ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span className="font-mono-num">{preset.label}</span>
                    <span className="text-[11px] opacity-75">{preset.subtitle}</span>
                  </button>
                );
              })}
            </div>
          )}

          {status === 'idle' && mode === 'exam' && (
            <div className="mt-5 flex items-center justify-center gap-2 flex-wrap">
              {EXAM_PRESETS.map((preset) => {
                const isSelected = activeExamMins === preset.minutes;
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => applyExamPreset(preset.minutes)}
                    className={`px-3 py-1.5 rounded-xl border text-xs transition-colors flex items-center gap-1.5 ${
                      isSelected
                        ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span className="font-mono-num">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {status === 'idle' && mode === 'stopwatch' && (
            <p className="mt-4 text-xs text-[var(--ink-muted)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              适合刷整套真题或深度推导，随时点击「完成结算」记入统计
            </p>
          )}

          {/* Primary Action Buttons */}
          <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handlePrimaryToggle}
              className="min-w-[152px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl text-white text-sm font-medium shadow-sm transition-all active:scale-[0.98]"
              style={{
                backgroundColor: isBreak ? 'var(--sage)' : 'var(--accent)',
              }}
            >
              {status === 'running' ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  暂停
                </>
              ) : status === 'paused' ? (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  继续{isBreak ? '休息' : '专注'}
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  开始{isBreak ? '休息' : mode === 'exam' ? '模考' : '专注'}
                </>
              )}
            </button>

            {status !== 'idle' && !isBreak && (
              <button
                type="button"
                onClick={handleFinishEarly}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--sage-soft)] hover:border-[var(--sage)]/30 hover:text-[var(--sage)] text-sm font-medium text-[var(--ink-primary)] transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                完成结算
              </button>
            )}

            {status !== 'idle' && isBreak && (
              <button
                type="button"
                onClick={() => skipToNextPhase(settings)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <SkipForward className="w-4 h-4" />
                跳过休息
              </button>
            )}

            {status !== 'idle' && (
              <button
                type="button"
                onClick={() => reset(settings)}
                title="重置计时"
                aria-label="重置计时"
                className="p-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--clay-soft)] hover:text-[var(--clay)] text-[var(--ink-muted)] transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Bottom Quiet Telemetry Strip */}
        <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <div className="flex items-center gap-2">
            <span>本轮节律</span>
            <div className="flex items-center gap-1.5" aria-label={`已完成 ${cyclePos} / ${settings.longBreakInterval} 个番茄`}>
              {Array.from({ length: settings.longBreakInterval }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i < cyclePos
                      ? 'bg-[var(--accent)]'
                      : 'bg-[var(--border-strong)]'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono-num text-[11px]">
              {cyclePos}/{settings.longBreakInterval}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono-num">
            <span>
              今日已专注{' '}
              <strong className="text-[var(--ink-primary)] font-medium">
                {formatMinutesZh(statsData?.todayMinutes ?? 0)}
              </strong>
            </span>
            <span className="opacity-40">·</span>
            <span>
              <strong className="text-[var(--ink-primary)] font-medium">
                {statsData?.todaySessions ?? 0}
              </strong>{' '}
              次专注
            </span>
            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              title="查看键盘快捷键 (?)"
              className="hidden sm:inline-flex items-center gap-1 ml-1 px-2 py-0.5 rounded-lg border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
            >
              <Keyboard className="w-3 h-3" />
              <span>快捷键</span>
            </button>
          </div>
        </div>

        {showShortcuts && (
          <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] font-mono-num text-[10.5px]">
                Space
              </kbd>
              开始 / 暂停
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] font-mono-num text-[10.5px]">
                F
              </kbd>
              书桌全屏
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] font-mono-num text-[10.5px]">
                M
              </kbd>
              开关白噪音
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] font-mono-num text-[10.5px]">
                1-4
              </kbd>
              切换科目
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] font-mono-num text-[10.5px]">
                ?
              </kbd>
              收起提示
            </span>
          </div>
        )}
      </section>

      {/* Linked Today Tasks Panel */}
      {settings.showTasksOnFocus && (
      <section className="paper-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-serif-editorial text-lg font-medium text-[var(--ink-primary)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              当前聚焦任务
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              点选一条任务绑定到时钟，完成番茄时自动计入进度
            </p>
          </div>
          <Link
            to="/tasks"
            className="text-xs text-[var(--ink-secondary)] hover:text-[var(--accent)] inline-flex items-center gap-1 transition-colors"
          >
            全部清单
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Inline Quick Add */}
        <form onSubmit={handleQuickAddSubmit} className="flex items-center gap-2 mb-4">
          <input
            type="text"
            value={quickTaskTitle}
            onChange={(e) => setQuickTaskTitle(e.target.value)}
            placeholder={`添加一条${currentSubject ? `「${currentSubject.name}」` : '备考'}任务，回车即加入…`}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
          <button
            type="submit"
            disabled={!quickTaskTitle.trim() || createQuickTodo.isPending}
            className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent)] hover:text-white border border-[var(--border-hairline)] text-sm font-medium text-[var(--ink-primary)] transition-colors disabled:opacity-45 shrink-0"
          >
            添加
          </button>
        </form>

        {/* Active Task List */}
        {activeTodos.length === 0 ? (
          <div className="py-7 text-center text-xs text-[var(--ink-muted)] bg-[var(--bg-canvas)] rounded-xl border border-dashed border-[var(--border-hairline)]">
            今日待办已全部清空，可以在上方快速新增一条备考计划
          </div>
        ) : (
          <ul className="space-y-2">
            {activeTodos.slice(0, 6).map((todo) => {
              const isSelected = todo.id === selectedTodoId;
              return (
                <li
                  key={todo.id}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-soft)]/70 border-[var(--accent)]/35'
                      : 'bg-[var(--bg-canvas)]/70 border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTodoMutation.mutate({ id: todo.id, isDone: true })}
                    aria-label="标记完成"
                    className="text-[var(--ink-muted)] hover:text-[var(--sage)] transition-colors shrink-0"
                  >
                    <Circle className="w-[18px] h-[18px]" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectTodo(isSelected ? null : todo.id, todo.subjectId ?? selectedSubjectId)
                    }
                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[var(--ink-primary)] truncate">
                        {todo.title}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--ink-muted)]">
                        {todo.subjectName && (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: todo.subjectColor || '#D97757' }}
                            />
                            {todo.subjectName}
                          </span>
                        )}
                        <span className="font-mono-num">
                          {todo.completedPomos}/{todo.estimatedPomos} 番茄
                        </span>
                      </div>
                    </div>

                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent)] text-white text-[11px] font-medium shrink-0">
                        <Check className="w-3 h-3" />
                        聚焦中
                      </span>
                    ) : (
                      <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
                        选为当前
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      )}

      <CustomizeDrawer open={customizeOpen} onClose={() => setCustomizeOpen(false)} />
    </div>
  );
};
