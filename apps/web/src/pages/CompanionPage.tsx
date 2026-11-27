import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  Check,
  UserPlus,
  Heart,
  Send,
  Trash2,
  UserMinus,
  Flame,
  Coffee,
  Sparkles,
} from 'lucide-react';
import {
  CHEER_PRESETS,
  MOOD_TAGS,
  formatLocalDate,
  formatMinutesZh,
  type CheerKind,
} from '@yespomo/shared';
import { api, ApiError } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from '../store/useToastStore';

function formatRemainingUntil(endsAt: string | null): string | null {
  if (!endsAt) return null;
  const diffSec = Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000));
  if (diffSec <= 0) return null;
  const mins = Math.ceil(diffSec / 60);
  return `剩余约 ${mins} 分钟`;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} 小时前`;
  return `${Math.floor(hrs / 24)} 天前`;
}

export const CompanionPage: React.FC = () => {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const todayDate = formatLocalDate();

  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [noteTargetId, setNoteTargetId] = useState<string>('');
  const [noteContent, setNoteContent] = useState('');
  const [noteMood, setNoteMood] = useState(MOOD_TAGS[0]);

  const { data, isLoading } = useQuery({
    queryKey: ['companion', todayDate],
    queryFn: () => api.getCompanionOverview(todayDate),
    refetchInterval: 20_000,
    staleTime: 10_000,
  });

  const connectMutation = useMutation({
    mutationFn: (code: string) => api.connectFriend(code),
    onSuccess: (res) => {
      setFriendCodeInput('');
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.success(`已与 ${res.friendDisplayName} 成为研友`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : '配对失败，请核对配对码');
    },
  });

  const removeFriendMutation = useMutation({
    mutationFn: (userId: string) => api.removeFriend(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.info('已移除该研友');
    },
  });

  const createNoteMutation = useMutation({
    mutationFn: () =>
      api.createCompanionNote({
        toUserId: noteTargetId || null,
        content: noteContent.trim(),
        moodTag: noteMood,
        noteDate: todayDate,
      }),
    onSuccess: () => {
      setNoteContent('');
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.success('今日鼓励寄语已送出');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : '发送失败');
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (id: string) => api.deleteCompanionNote(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.info('寄语已删除');
    },
  });

  const sendCheerMutation = useMutation({
    mutationFn: ({ toUserId, kind }: { toUserId: string; kind: CheerKind }) =>
      api.sendCheer({ toUserId, kind }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.success(`已向 ${res.cheer.toDisplayName} 送出暖心互动`);
    },
    onError: (err) => {
      toast.info(err instanceof ApiError ? err.message : '发送互动失败');
    },
  });

  const handleCopyCode = async () => {
    const code = data?.myFriendCode || user?.friendCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success('研友配对码已复制');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast.info(`你的配对码：${code}`);
    }
  };

  const friends = data?.friends ?? [];
  const notes = data?.notes ?? [];
  const recentCheers = data?.recentCheers ?? [];
  const myCode = data?.myFriendCode || user?.friendCode || '—';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
      <div>
        <h1 className="font-serif-editorial text-2xl sm:text-[28px] font-medium tracking-[-0.02em]">
          自习陪伴与每日寄语
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          彼此安静陪伴自习，隔空递一杯热茶，顺手留一句温柔鼓励
        </p>
      </div>

      {/* Top Row: Friend Pairing & Leave Encouragement Note */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pairing Card */}
        <section className="lg:col-span-5 paper-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="text-xs text-[var(--ink-muted)] mb-2">我的专属研友配对码</div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              <span className="font-mono-num text-xl font-semibold tracking-wider text-[var(--ink-primary)]">
                {myCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--ink-primary)] transition-colors"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--sage)]" />
                    已复制
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    复制
                  </>
                )}
              </button>
            </div>
            <p className="text-[11.5px] text-[var(--ink-muted)] mt-2 leading-relaxed">
              把配对码发给你的备考搭子或朋友，绑定后即可看到彼此的实时专注状态、隔空轻拍加油与每日鼓励寄语。
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!friendCodeInput.trim()) return;
              connectMutation.mutate(friendCodeInput.trim());
            }}
            className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5"
          >
            <label className="block text-xs font-medium text-[var(--ink-secondary)]">
              输入对方的配对码建立自习室
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={friendCodeInput}
                onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                placeholder="例如：YP-7K3M"
                className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm font-mono-num uppercase"
              />
              <button
                type="submit"
                disabled={!friendCodeInput.trim() || connectMutation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50 shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                绑定
              </button>
            </div>
          </form>
        </section>

        {/* Write Daily Encouragement Note */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!noteContent.trim()) return;
            createNoteMutation.mutate();
          }}
          className="lg:col-span-7 paper-card rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
                <Heart className="w-4 h-4 text-[var(--accent)]" />
                写一句今日鼓励寄语
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                发送后会温柔地展示在对方专注页顶部卡片
              </p>
            </div>

            {friends.length > 0 && (
              <select
                value={noteTargetId}
                onChange={(e) => setNoteTargetId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">写给所有研友</option>
                {friends.map((f) => (
                  <option key={f.userId} value={f.userId}>
                    写给 {f.displayName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {MOOD_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setNoteMood(tag)}
                className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                  noteMood === tag
                    ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            maxLength={200}
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="例如：今天高数哪怕只弄懂一道中值定理也很棒，累了记得喝口温水，我在另一边陪你一起学。"
            className="w-full px-4 py-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm leading-relaxed resize-none"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
              {noteContent.length}/200
            </span>
            <button
              type="submit"
              disabled={!noteContent.trim() || createNoteMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              贴到自习墙
            </button>
          </div>
        </form>
      </div>

      {/* Live Study Room Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            安静自习室
          </h2>
          <span className="text-xs text-[var(--ink-muted)]">每 20 秒自动同步状态</span>
        </div>

        {isLoading ? (
          <div className="paper-card rounded-2xl p-8 text-center text-sm text-[var(--ink-muted)]">
            正在同步自习室状态…
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* My Own Card */}
            {user && data && (
              <div className="paper-card rounded-2xl p-5 border-[var(--accent)]/25 relative flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-medium shrink-0"
                      style={{ backgroundColor: user.avatarColor }}
                    >
                      {(user.displayName || user.username).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-medium truncate">{user.displayName}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-medium">
                          我
                        </span>
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] truncate">
                        {user.targetSchool || user.examName}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] text-xs flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        data.myPresence.status === 'focusing'
                          ? 'bg-[var(--accent)] animate-pulse'
                          : data.myPresence.status === 'break'
                            ? 'bg-[var(--sage)]'
                            : 'bg-[var(--ink-muted)]/50'
                      }`}
                    />
                    <span className="truncate text-[var(--ink-primary)]">
                      {data.myPresence.status === 'focusing'
                        ? `正在专注${data.myPresence.subjectName ? ` · ${data.myPresence.subjectName}` : ''}`
                        : data.myPresence.status === 'break'
                          ? '正在休息放松'
                          : '暂未开启番茄'}
                    </span>
                  </div>

                  {data.todayReceivedCheers > 0 && (
                    <div className="mt-2.5 text-[11.5px] text-[var(--accent)]">
                      近 24 小时收到 {data.todayReceivedCheers} 份暖心打气
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs font-mono-num">
                  <span className="text-[var(--ink-secondary)]">
                    今日 <strong className="text-[var(--ink-primary)]">{formatMinutesZh(data.myTodayMinutes)}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                    <Flame className="w-3.5 h-3.5" />
                    连签 {data.myStreakDays} 天
                  </span>
                </div>
              </div>
            )}

            {/* Friend Cards with Warm Cheer Buttons */}
            {friends.map((friend) => {
              const isFocusing = friend.presence.isOnline && friend.presence.status === 'focusing';
              const isBreak = friend.presence.isOnline && friend.presence.status === 'break';
              const remainText = isFocusing ? formatRemainingUntil(friend.presence.endsAt) : null;

              return (
                <div key={friend.userId} className="paper-card rounded-2xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-medium shrink-0"
                          style={{ backgroundColor: friend.avatarColor }}
                        >
                          {(friend.displayName || friend.username).slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{friend.displayName}</div>
                          <div className="text-xs text-[var(--ink-muted)] truncate">
                            {friend.targetSchool || `@${friend.username}`}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFriendMutation.mutate(friend.userId)}
                        title="移除研友"
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--clay)] hover:bg-[var(--clay-soft)] transition-colors"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div
                      className={`mt-4 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 ${
                        isFocusing
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : isBreak
                            ? 'bg-[var(--sage-soft)] text-[var(--sage)]'
                            : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate font-medium">
                        {isFocusing ? (
                          <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse shrink-0" />
                        ) : isBreak ? (
                          <Coffee className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-[var(--ink-muted)]/40 shrink-0" />
                        )}
                        <span className="truncate">
                          {isFocusing
                            ? `专注中 · ${friend.presence.subjectName || '自习'}`
                            : isBreak
                              ? '课间休息中'
                              : '离线 / 休息中'}
                        </span>
                      </span>
                      {remainText && (
                        <span className="font-mono-num text-[11px] shrink-0 opacity-85">
                          {remainText}
                        </span>
                      )}
                    </div>

                    {isFocusing && friend.presence.taskTitle && (
                      <div className="mt-2 text-xs text-[var(--ink-secondary)] truncate">
                        正在推进：{friend.presence.taskTitle}
                      </div>
                    )}

                    {/* Quiet 1-Tap Cheer Actions (Never interrupts focus) */}
                    <div className="mt-3.5 flex items-center gap-1.5 flex-wrap">
                      {CHEER_PRESETS.map((preset) => (
                        <button
                          key={preset.kind}
                          type="button"
                          disabled={sendCheerMutation.isPending}
                          onClick={() =>
                            sendCheerMutation.mutate({
                              toUserId: friend.userId,
                              kind: preset.kind,
                            })
                          }
                          title={preset.message}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-canvas)] hover:bg-[var(--accent-soft)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/35 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors disabled:opacity-50"
                        >
                          <span>{preset.emoji}</span>
                          <span>{preset.shortLabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[var(--ink-secondary)]">
                      今日{' '}
                      <strong className="text-[var(--ink-primary)]">
                        {formatMinutesZh(friend.todayMinutes)}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                      <Flame className="w-3.5 h-3.5" />
                      连签 {friend.streakDays} 天
                    </span>
                  </div>
                </div>
              );
            })}

            {friends.length === 0 && (
              <div className="paper-card rounded-2xl p-6 border-dashed flex flex-col items-center justify-center text-center text-xs text-[var(--ink-muted)]">
                <p>还没有绑定研友</p>
                <p className="mt-1">复制左侧的配对码发给对方，即可开启双人安静自习室</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Recent Quiet Cheers Timeline */}
      {recentCheers.length > 0 && (
        <section className="paper-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-editorial text-base font-medium">最近暖心轻互动</h2>
            <span className="text-[11px] text-[var(--ink-muted)]">安静送达，不打扰专注</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentCheers.slice(0, 8).map((c) => (
              <div
                key={c.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs"
              >
                <span className="font-medium text-[var(--ink-primary)]">
                  {c.isIncoming ? c.fromDisplayName : `你 → ${c.toDisplayName}`}
                </span>
                <span className="text-[var(--ink-secondary)]">{c.label}</span>
                <span className="text-[10.5px] text-[var(--ink-muted)] font-mono-num">
                  {formatRelativeTime(c.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Encouragement Notes Wall */}
      <section className="space-y-3">
        <h2 className="font-serif-editorial text-lg font-medium">每日鼓励便利贴</h2>
        {notes.length === 0 ? (
          <div className="paper-card rounded-2xl p-8 text-center text-xs text-[var(--ink-muted)]">
            还没有留下寄语，写一句温暖的话作为今天的开场吧
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {notes.map((note) => (
              <article
                key={note.id}
                className="paper-card rounded-2xl p-5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-medium shrink-0"
                      style={{ backgroundColor: note.fromAvatarColor }}
                    >
                      {note.fromDisplayName.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                        {note.fromDisplayName}
                        {note.toDisplayName ? (
                          <span className="text-[var(--ink-muted)] font-normal">
                            {' '}
                            → {note.toDisplayName}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                        {note.noteDate}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {note.moodTag && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10.5px] font-medium">
                        {note.moodTag}
                      </span>
                    )}
                    {note.isMine && (
                      <button
                        type="button"
                        onClick={() => deleteNoteMutation.mutate(note.id)}
                        aria-label="删除寄语"
                        className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--clay)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="font-serif-editorial text-[15.5px] text-[var(--ink-primary)] leading-relaxed">
                  “{note.content}”
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
