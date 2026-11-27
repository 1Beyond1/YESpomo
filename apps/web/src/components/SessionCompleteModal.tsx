import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_USER_SETTINGS,
  formatLocalDate,
  formatMinutesZh,
  type TimerMode,
} from '@yespomo/shared';
import { api, sessionSyncQueue } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { useTimerStore } from '../store/useTimerStore';
import { toast } from '../store/useToastStore';

const REFLECTION_CHIPS = ['思路清晰', '攻克错题', '进入心流', '需二刷巩固'];

const MODE_LABELS: Record<TimerMode, string> = {
  pomodoro: '番茄专注',
  exam: '全真模考',
  stopwatch: '正计时',
};

function formatClockHHMM(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatActualDuration(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  if (safe < 60) return `${safe} 秒`;
  return formatMinutesZh(Math.round(safe / 60));
}

export const SessionCompleteModal: React.FC = () => {
  const pending = useTimerStore((s) => s.pendingCompletion);
  const clearPendingCompletion = useTimerStore((s) => s.clearPendingCompletion);
  const startBreakAfterFocus = useTimerStore((s) => s.startBreakAfterFocus);

  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const settings = user?.settings ?? DEFAULT_USER_SETTINGS;
  const queryClient = useQueryClient();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [markTodoDone, setMarkTodoDone] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => api.getSubjects(),
    staleTime: 60_000,
    enabled: Boolean(token && pending),
  });

  const { data: todosData } = useQuery({
    queryKey: ['todos'],
    queryFn: () => api.getTodos(),
    staleTime: 60_000,
    enabled: Boolean(token && pending),
  });

  // Reset form state whenever a new pending session arrives
  useEffect(() => {
    if (!pending) return;
    setSelectedSubjectId(pending.subjectId);
    setMarkTodoDone(false);
    setNote('');
    setSubmitting(false);
  }, [pending?.clientId, pending?.subjectId]);

  const activeSubjects = useMemo(
    () => (subjectsData?.subjects ?? []).filter((s) => !s.isArchived),
    [subjectsData]
  );

  const selectedSubject = useMemo(
    () => activeSubjects.find((s) => s.id === selectedSubjectId) ?? null,
    [activeSubjects, selectedSubjectId]
  );

  const linkedTodo = useMemo(() => {
    if (!pending?.todoId) return null;
    return (todosData?.todos ?? []).find((t) => t.id === pending.todoId) ?? null;
  }, [todosData, pending?.todoId]);

  const handleAppendChip = (chip: string) => {
    setNote((prev) => {
      const trimmed = prev.trim();
      if (trimmed.includes(chip)) return prev;
      const next = trimmed ? `${trimmed} · ${chip}` : chip;
      return next.slice(0, 300);
    });
  };

  const handleSave = async (withBreak: boolean) => {
    if (!pending || submitting) return;
    setSubmitting(true);

    try {
      const saved = await sessionSyncQueue.submitOrEnqueue({
        clientId: pending.clientId,
        subjectId: selectedSubjectId,
        todoId: pending.todoId,
        mode: pending.mode,
        phase: pending.phase,
        plannedSeconds: pending.plannedSeconds,
        actualSeconds: Math.max(1, pending.actualSeconds),
        status: 'completed',
        note: note.trim(),
        startedAt: pending.startedAt,
        endedAt: pending.endedAt,
        sessionDate: formatLocalDate(),
      });

      if (markTodoDone && linkedTodo && !linkedTodo.isDone) {
        await api.updateTodo(linkedTodo.id, { isDone: true }).catch(() => undefined);
      }

      // Refresh core caches so stats, timeline, subjects, todos & companion stay in sync
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['stats'] }),
        queryClient.invalidateQueries({ queryKey: ['sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['subjects'] }),
        queryClient.invalidateQueries({ queryKey: ['todos'] }),
        queryClient.invalidateQueries({ queryKey: ['companion'] }),
      ]);

      if (withBreak && pending.mode === 'pomodoro') {
        startBreakAfterFocus(settings, true);
      } else {
        clearPendingCompletion();
      }

      if (saved === null) {
        toast.warning('网络波动，专注记录已暂存本地并在恢复后自动同步');
      } else if (withBreak && pending.mode === 'pomodoro') {
        toast.success('专注记录已保存，安心小憩片刻吧');
      } else {
        toast.success('专注记录已保存，每一步都在靠近目标');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '保存失败，请稍后重试';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDiscard = () => {
    if (submitting) return;
    clearPendingCompletion();
    toast.info('已放弃本次专注记录');
  };

  return (
    <AnimatePresence>
      {pending && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="保存专注复盘记录"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#1F1E1D]/45 dark:bg-black/72 backdrop-blur-[3px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-md max-h-[92dvh] overflow-y-auto paper-card-elevated rounded-2xl p-5 sm:p-6"
          >
            {/* Celebration Top Summary */}
            <div className="pb-4 border-b border-[var(--border-hairline)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--sage-soft)] text-[var(--sage)] text-xs font-medium">
                  <Sparkles className="w-3.5 h-3.5" />
                  {pending.autoCompleted ? '专注圆满完成' : '提前结算记录'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-[11.5px] font-medium">
                  {MODE_LABELS[pending.mode]}
                </span>
              </div>

              <div className="flex items-end justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-xs text-[var(--ink-muted)] mb-1">本次投入时长</div>
                  <div className="font-serif-editorial text-3xl sm:text-[34px] font-medium tracking-[-0.02em] leading-none text-[var(--ink-primary)]">
                    {formatActualDuration(pending.actualSeconds)}
                  </div>
                </div>

                <div className="text-right space-y-1">
                  {selectedSubject ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--ink-primary)]">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: selectedSubject.color }}
                      />
                      {selectedSubject.name}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
                      未指定科目
                    </span>
                  )}
                  <div className="flex items-center justify-end gap-1 text-[11px] font-mono-num text-[var(--ink-muted)]">
                    <Clock className="w-3 h-3" />
                    <span>
                      {formatClockHHMM(pending.startedAt)} — {formatClockHHMM(pending.endedAt)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Subject Selector */}
            <div className="py-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-2">
                  归属考研科目
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectId(null)}
                    className={`px-3 py-1.5 rounded-xl text-xs border transition-colors ${
                      selectedSubjectId === null
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)] font-medium'
                        : 'bg-[var(--bg-subtle)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    未分类
                  </button>
                  {activeSubjects.map((subj) => {
                    const active = selectedSubjectId === subj.id;
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => setSelectedSubjectId(subj.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs border transition-colors ${
                          active
                            ? 'bg-[var(--bg-surface)] border-[var(--ink-primary)]/35 text-[var(--ink-primary)] font-medium shadow-2xs'
                            : 'bg-[var(--bg-subtle)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: subj.color }}
                        />
                        <span>{subj.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Linked Todo Completion Toggle */}
              {linkedTodo && !linkedTodo.isDone && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={markTodoDone}
                  onClick={() => setMarkTodoDone((v) => !v)}
                  className="w-full text-left flex items-start gap-2.5 p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors"
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      markTodoDone
                        ? 'bg-[var(--sage)] border-[var(--sage)] text-white'
                        : 'bg-[var(--bg-surface)] border-[var(--border-strong)]'
                    }`}
                  >
                    {markTodoDone && <Check className="w-3 h-3 stroke-[2.5]" />}
                  </span>
                  <span className="min-w-0 flex-1 select-none">
                    <span className="block text-[13px] font-medium text-[var(--ink-primary)]">
                      同时将关联待办标为已完成
                    </span>
                    <span className="block text-xs text-[var(--ink-muted)] truncate mt-0.5">
                      {linkedTodo.title}
                    </span>
                  </span>
                </button>
              )}

              {/* Quick Reflection Chips + Note Input */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="session-reflection-input"
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    一句复盘小结（选填）
                  </label>
                  <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    {note.length}/300
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {REFLECTION_CHIPS.map((chip) => {
                    const included = note.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleAppendChip(chip)}
                        className={`px-2.5 py-1 rounded-full text-[11.5px] border transition-colors ${
                          included
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/35 text-[var(--accent)] font-medium'
                            : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        + {chip}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  id="session-reflection-input"
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="记下刚攻克的知识点、错题反思或此刻的状态…"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-3.5 py-2.5 text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] transition-colors resize-none"
                />
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              {pending.mode === 'pomodoro' ? (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSave(true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-55"
                  >
                    <Coffee className="w-4 h-4" />
                    <span>{submitting ? '保存中…' : '保存并开始休息'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSave(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm text-[var(--ink-primary)] transition-colors disabled:opacity-55"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[var(--sage)]" />
                    <span>仅保存记录</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSave(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-55"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? '保存中…' : '保存本次专注记录'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleDiscard}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs text-[var(--ink-muted)] hover:text-[var(--clay)] hover:bg-[var(--clay-soft)]/60 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>放弃本次</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
