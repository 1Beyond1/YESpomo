import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Share2,
  Flame,
  Clock,
  CalendarDays,
  Target,
  Trash2,
  Pencil,
  Check,
  X,
  TrendingUp,
  TrendingDown,
  Sparkles,
} from 'lucide-react';
import { formatLocalDate, formatMinutesZh } from '@yespomo/shared';
import { Heatmap } from '../components/Heatmap';
import { SharePosterModal } from '../components/SharePosterModal';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from '../store/useToastStore';

type StatsRange = '7d' | '30d' | 'all';

const RANGE_LABELS: { id: StatsRange; label: string }[] = [
  { id: '7d', label: '近 7 天' },
  { id: '30d', label: '近 30 天' },
  { id: 'all', label: '全部累计' },
];

export const StatsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { isDark } = useTheme();
  const todayDate = formatLocalDate();

  const [range, setRange] = useState<StatsRange>('30d');
  const [posterOpen, setPosterOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [sessionSubjectFilter, setSessionSubjectFilter] = useState<string>('');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState('');

  const { data: stats, isLoading } = useQuery({
    queryKey: ['stats', range, todayDate],
    queryFn: () => api.getStatsOverview(range, todayDate),
    staleTime: 20_000,
  });

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => api.getSubjects(false),
    staleTime: 60_000,
  });

  const { data: sessionsData } = useQuery({
    queryKey: ['sessions', 'recent', selectedDate, sessionSubjectFilter],
    queryFn: () =>
      api.getSessions({
        date: selectedDate || undefined,
        subjectId: sessionSubjectFilter || undefined,
        limit: selectedDate ? 50 : 25,
      }),
    staleTime: 20_000,
  });

  const { data: companionData } = useQuery({
    queryKey: ['companion', todayDate],
    queryFn: () => api.getCompanionOverview(todayDate),
    staleTime: 30_000,
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api.updateSession(id, { note }),
    onSuccess: () => {
      setEditingSessionId(null);
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      toast.success('复盘记录已更新');
    },
  });

  const deleteSessionMutation = useMutation({
    mutationFn: (id: string) => api.deleteSession(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      toast.info('已删除该条专注记录');
    },
  });

  const maxDailyMins = useMemo(() => {
    const vals = (stats?.dailyTrend ?? []).map((d) => d.minutes);
    return Math.max(stats?.dailyGoalMinutes ?? 120, ...vals, 60);
  }, [stats]);

  const maxHourlyMins = useMemo(() => {
    const vals = (stats?.hourlyDistribution ?? []).map((h) => h.minutes);
    return Math.max(...vals, 30);
  }, [stats]);

  const peakHour = useMemo(() => {
    if (!stats?.hourlyDistribution?.length) return null;
    const best = [...stats.hourlyDistribution].sort((a, b) => b.minutes - a.minutes)[0];
    return best && best.minutes > 0 ? best : null;
  }, [stats]);

  const todayGoalPct = stats
    ? Math.min(100, Math.round((stats.todayMinutes / Math.max(1, stats.dailyGoalMinutes)) * 100))
    : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-editorial text-2xl sm:text-[28px] font-medium tracking-[-0.02em]">
            学习统计与复盘
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            看见每一小时的沉淀，用真实数据校准各科备考投入
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {RANGE_LABELS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  range === r.id
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPosterOpen(true)}
            disabled={!stats}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            生成打卡海报
          </button>
        </div>
      </div>

      {isLoading || !stats ? (
        <div className="paper-card rounded-2xl p-12 text-center text-sm text-[var(--ink-muted)]">
          正在汇总你的专注数据…
        </div>
      ) : (
        <>
          {/* 4 Hero Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="paper-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span>今日专注</span>
                <Clock className="w-4 h-4 text-[var(--accent)]" />
              </div>
              <div className="mt-2 font-mono-num text-xl sm:text-2xl font-medium text-[var(--ink-primary)]">
                {formatMinutesZh(stats.todayMinutes)}
              </div>
              <div className="mt-2.5 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${todayGoalPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--ink-muted)] font-mono-num">
                <span>{stats.todaySessions} 次专注</span>
                <span>目标 {todayGoalPct}%</span>
              </div>
            </div>

            <div className="paper-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span>连续打卡</span>
                <Flame className="w-4 h-4 text-[var(--accent)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono-num text-2xl sm:text-3xl font-medium text-[var(--ink-primary)]">
                  {stats.streakDays}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">天</span>
              </div>
              <div className="mt-3 text-[11px] text-[var(--ink-muted)] font-mono-num">
                最长连续 {stats.longestStreak} 天 · 共 {stats.totalStudyDays} 天
              </div>
            </div>

            <div className="paper-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span>本周 / 累计</span>
                <CalendarDays className="w-4 h-4 text-[var(--sage)]" />
              </div>
              <div className="mt-2 font-mono-num text-xl sm:text-2xl font-medium text-[var(--ink-primary)]">
                {formatMinutesZh(stats.weekMinutes)}
              </div>
              <div className="mt-3 text-[11px] text-[var(--ink-muted)] font-mono-num">
                累计 {formatMinutesZh(stats.totalMinutes)}（{stats.totalSessions} 次）
              </div>
            </div>

            <div className="paper-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="truncate">{stats.examCountdown.examName}</span>
                <Target className="w-4 h-4 text-[var(--ochre)] shrink-0" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono-num text-2xl sm:text-3xl font-medium text-[var(--accent)]">
                  {stats.examCountdown.daysLeft}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">天后</span>
              </div>
              <div className="mt-3 text-[11px] text-[var(--ink-muted)] truncate">
                {stats.examCountdown.targetSchool || stats.examCountdown.examDate}
              </div>
            </div>
          </div>

          {/* Weekly Insight Editorial Strip */}
          {stats.weeklyInsight && (
            <section className="rounded-2xl bg-[var(--bg-subtle)]/90 border border-[var(--border-hairline)] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--ink-secondary)]">
                    近 7 日考研节律洞察
                  </div>
                  <p className="text-sm text-[var(--ink-primary)] mt-1 leading-relaxed">
                    {stats.weeklyInsight.suggestion}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 sm:gap-5 shrink-0 font-mono-num text-xs border-t md:border-t-0 md:border-l border-[var(--border-hairline)] pt-3 md:pt-0 md:pl-5">
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">环比上周</div>
                  <div
                    className={`mt-0.5 font-medium inline-flex items-center gap-1 ${
                      stats.weeklyInsight.weekDeltaMinutes >= 0
                        ? 'text-[var(--sage)]'
                        : 'text-[var(--ochre)]'
                    }`}
                  >
                    {stats.weeklyInsight.weekDeltaMinutes >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {stats.weeklyInsight.weekDeltaMinutes >= 0 ? '+' : '-'}
                    {formatMinutesZh(Math.abs(stats.weeklyInsight.weekDeltaMinutes))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">日均专注</div>
                  <div className="mt-0.5 font-medium text-[var(--ink-primary)]">
                    {formatMinutesZh(stats.weeklyInsight.dailyAverageMinutes)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">7 日达标</div>
                  <div className="mt-0.5 font-medium text-[var(--accent)]">
                    {stats.weeklyInsight.goalHitDays7d} / 7 天
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 16-Week Heatmap Card */}
          <section className="paper-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-serif-editorial text-lg font-medium">近 16 周专注热力图</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  点击任意日期格子，可在下方筛选查看当天的每一条专注足迹与复盘
                </p>
              </div>
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-mono-num font-medium"
                >
                  已筛选：{selectedDate}
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <Heatmap
              days={stats.heatmap}
              isDark={isDark}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
          </section>

          {/* Subject Breakdown + 14-Day Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Subject Breakdown */}
            <section className="paper-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif-editorial text-lg font-medium">各科时间投入分布</h2>
                <span className="text-xs text-[var(--ink-muted)]">
                  {RANGE_LABELS.find((r) => r.id === range)?.label}
                </span>
              </div>

              {stats.subjectBreakdown.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--ink-muted)]">
                  该时段暂无科目专注记录
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Stacked Editorial Bar */}
                  <div className="h-3.5 rounded-full overflow-hidden flex bg-[var(--bg-subtle)] gap-0.5">
                    {stats.subjectBreakdown.map((item, idx) => (
                      <div
                        key={item.subjectId ?? `none-${idx}`}
                        title={`${item.name}: ${formatMinutesZh(item.minutes)} (${item.ratio}%)`}
                        style={{
                          width: `${Math.max(item.ratio, 2)}%`,
                          backgroundColor: item.color,
                        }}
                        className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                      />
                    ))}
                  </div>

                  {/* Legend Rows */}
                  <div className="space-y-2.5">
                    {stats.subjectBreakdown.map((item, idx) => (
                      <div
                        key={item.subjectId ?? `row-${idx}`}
                        className="flex items-center justify-between text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium truncate">{item.name}</span>
                          <span className="text-xs text-[var(--ink-muted)] font-mono-num">
                            {item.sessions} 次
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono-num text-xs shrink-0">
                          <span className="text-[var(--ink-primary)] font-medium">
                            {formatMinutesZh(item.minutes)}
                          </span>
                          <span className="w-9 text-right text-[var(--ink-muted)]">
                            {item.ratio}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 14-Day Daily Bar Chart */}
            <section className="paper-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif-editorial text-lg font-medium">近 14 日专注趋势</h2>
                <span className="text-xs text-[var(--ink-muted)] font-mono-num">
                  日目标 {Math.round(stats.dailyGoalMinutes / 60)}h
                </span>
              </div>

              <div className="relative h-44 flex items-end gap-1.5 sm:gap-2 pt-4">
                {/* Daily goal hairline */}
                <div
                  className="absolute inset-x-0 border-t border-dashed border-[var(--accent)]/40 pointer-events-none"
                  style={{
                    bottom: `${Math.min(95, (stats.dailyGoalMinutes / maxDailyMins) * 100)}%`,
                  }}
                />
                {stats.dailyTrend.map((day) => {
                  const pct = Math.max(
                    day.minutes > 0 ? 5 : 2,
                    Math.round((day.minutes / maxDailyMins) * 100)
                  );
                  const reached = day.minutes >= stats.dailyGoalMinutes;
                  return (
                    <div
                      key={day.date}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
                      title={`${day.date} · ${formatMinutesZh(day.minutes)} (${day.sessions}次)`}
                    >
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-md transition-all duration-300"
                          style={{
                            height: `${pct}%`,
                            backgroundColor:
                              day.minutes === 0
                                ? 'var(--bg-subtle)'
                                : reached
                                  ? 'var(--accent)'
                                  : 'var(--accent)',
                            opacity: day.minutes === 0 ? 1 : reached ? 1 : 0.58,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-mono-num text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]">
                        {day.label.slice(-2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* 24-Hour Golden Focus Rhythm */}
          <section className="paper-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-serif-editorial text-lg font-medium">24 小时专注黄金时段</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  了解自己一天中精力最充沛的黄金窗口，把重难点科目放进去
                </p>
              </div>
              {peakHour && (
                <span className="px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-mono-num font-medium">
                  高效峰值：{String(peakHour.hour).padStart(2, '0')}:00
                </span>
              )}
            </div>

            <div className="h-28 flex items-end gap-1 pt-2">
              {stats.hourlyDistribution.map((h) => {
                const pct =
                  h.minutes > 0 ? Math.max(8, Math.round((h.minutes / maxHourlyMins) * 100)) : 4;
                const isPeak = peakHour?.hour === h.hour;
                return (
                  <div
                    key={h.hour}
                    title={`${String(h.hour).padStart(2, '0')}:00 · 累计 ${formatMinutesZh(h.minutes)}`}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t-sm transition-all"
                        style={{
                          height: `${pct}%`,
                          backgroundColor:
                            h.minutes === 0
                              ? 'var(--bg-subtle)'
                              : isPeak
                                ? 'var(--accent)'
                                : 'var(--sage)',
                          opacity: h.minutes === 0 ? 0.9 : isPeak ? 1 : 0.55,
                        }}
                      />
                    </div>
                    <span className="text-[9px] font-mono-num text-[var(--ink-muted)]">
                      {h.hour % 4 === 0 ? h.hour : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Focus History & Reflections */}
          <section className="paper-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-serif-editorial text-lg font-medium">
                  {selectedDate ? `${selectedDate} 专注足迹` : '近期专注足迹与复盘'}
                </h2>
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="text-xs text-[var(--accent)] hover:underline"
                  >
                    查看全部日期
                  </button>
                )}
              </div>

              <select
                value={sessionSubjectFilter}
                onChange={(e) => setSessionSubjectFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">全部科目</option>
                {(subjectsData?.subjects ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {!sessionsData?.sessions.length ? (
              <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
                还没有专注记录，去完成第一个番茄吧
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {sessionsData.sessions.map((sess) => {
                  const isEditing = editingSessionId === sess.id;
                  const mins = Math.max(1, Math.round(sess.actualSeconds / 60));
                  return (
                    <div
                      key={sess.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: sess.subjectColor || '#D97757' }}
                          />
                          <span className="text-sm font-medium">
                            {sess.subjectName || '自由专注'}
                          </span>
                          <span className="font-mono-num text-xs text-[var(--accent)] font-medium">
                            {formatMinutesZh(mins)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[10.5px] text-[var(--ink-muted)]">
                            {sess.status === 'manual'
                              ? '补录'
                              : sess.mode === 'exam'
                                ? '模考'
                                : sess.mode === 'stopwatch'
                                  ? '正计时'
                                  : '番茄'}
                          </span>
                          <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                            {sess.sessionDate}
                          </span>
                        </div>

                        {sess.todoTitle && (
                          <div className="text-xs text-[var(--ink-secondary)] mt-1">
                            任务：{sess.todoTitle}
                          </div>
                        )}

                        {isEditing ? (
                          <div className="mt-2 flex items-center gap-2">
                            <input
                              type="text"
                              value={editingNote}
                              onChange={(e) => setEditingNote(e.target.value)}
                              placeholder="写一句简短复盘…"
                              className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--accent)] text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateNoteMutation.mutate({ id: sess.id, note: editingNote })
                              }
                              className="p-1.5 rounded-lg bg-[var(--sage-soft)] text-[var(--sage)]"
                              aria-label="保存复盘"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSessionId(null)}
                              className="p-1.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                              aria-label="取消"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : sess.note ? (
                          <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                            “{sess.note}”
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSessionId(sess.id);
                            setEditingNote(sess.note || '');
                          }}
                          title="编辑复盘"
                          className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSessionMutation.mutate(sess.id)}
                          title="删除记录"
                          className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--clay)] hover:bg-[var(--clay-soft)] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <SharePosterModal
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        stats={stats ?? null}
        user={user}
        pinnedNote={companionData?.pinnedNote?.content ?? null}
      />
    </div>
  );
};
