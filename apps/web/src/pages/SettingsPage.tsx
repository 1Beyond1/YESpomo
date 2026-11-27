import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Volume2,
  Sun,
  Moon,
  Monitor,
  Save,
  GraduationCap,
  Clock,
  Sparkles,
  KeyRound,
  Download,
  Palette,
} from 'lucide-react';
import {
  ACCENT_PRESETS,
  AVATAR_COLOR_PALETTE,
  CARD_STYLE_OPTIONS,
  CLOCK_STYLE_OPTIONS,
  DEFAULT_USER_SETTINGS,
  formatLocalDate,
  type ChimeSound,
  type ThemePreference,
} from '@yespomo/shared';
import { CustomizeDrawer } from '../components/CustomizeDrawer';
import { api, ApiError } from '../lib/api';
import { playChime } from '../lib/soundEngine';
import { setThemePreference } from '../lib/theme';
import { requestNotificationPermission } from '../lib/timerEngine';
import { useAuthStore } from '../store/useAuthStore';
import { useTimerStore } from '../store/useTimerStore';
import { toast } from '../store/useToastStore';

const CHIME_OPTIONS: { id: ChimeSound; label: string; desc: string }[] = [
  { id: 'bowl', label: '温润颂钵', desc: '沉静悠长泛音' },
  { id: 'wood', label: '轻木竹磬', desc: '清脆禅意双响' },
  { id: 'piano', label: '柔和钢琴', desc: '温暖轻柔琶音' },
  { id: 'mute', label: '静音模式', desc: '仅视觉提示' },
];

export const SettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const clearOverridesAndSync = useTimerStore((s) => s.clearOverridesAndSync);
  const settings = user?.settings ?? DEFAULT_USER_SETTINGS;

  // Profile & Exam Goal state
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor ?? '#D97757');
  const [examName, setExamName] = useState(user?.examName ?? '2027 考研初试');
  const [examDate, setExamDate] = useState(user?.examDate ?? '2026-12-19');
  const [targetSchool, setTargetSchool] = useState(user?.targetSchool ?? '');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(user?.dailyGoalMinutes ?? 360);

  // Timer & Audio settings
  const [focusMinutes, setFocusMinutes] = useState(settings.focusMinutes);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(settings.shortBreakMinutes);
  const [longBreakMinutes, setLongBreakMinutes] = useState(settings.longBreakMinutes);
  const [longBreakInterval, setLongBreakInterval] = useState(settings.longBreakInterval);
  const [examMinutes, setExamMinutes] = useState(settings.examMinutes);
  const [autoStartBreak, setAutoStartBreak] = useState(settings.autoStartBreak);
  const [autoStartFocus, setAutoStartFocus] = useState(settings.autoStartFocus);
  const [chimeSound, setChimeSound] = useState<ChimeSound>(settings.chimeSound);
  const [chimeVolume, setChimeVolume] = useState(settings.chimeVolume);
  const [enableNotifications, setEnableNotifications] = useState(settings.enableNotifications);
  const [keepScreenAwake, setKeepScreenAwake] = useState(settings.keepScreenAwake);
  const [showQuoteOnFocus, setShowQuoteOnFocus] = useState(settings.showQuoteOnFocus);
  const [theme, setTheme] = useState<ThemePreference>(settings.theme);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Password & Backup state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [exporting, setExporting] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setBio(user.bio);
    setAvatarColor(user.avatarColor);
    setExamName(user.examName);
    setExamDate(user.examDate);
    setTargetSchool(user.targetSchool);
    setDailyGoalMinutes(user.dailyGoalMinutes);
    setFocusMinutes(user.settings.focusMinutes);
    setShortBreakMinutes(user.settings.shortBreakMinutes);
    setLongBreakMinutes(user.settings.longBreakMinutes);
    setLongBreakInterval(user.settings.longBreakInterval);
    setExamMinutes(user.settings.examMinutes);
    setAutoStartBreak(user.settings.autoStartBreak);
    setAutoStartFocus(user.settings.autoStartFocus);
    setChimeSound(user.settings.chimeSound);
    setChimeVolume(user.settings.chimeVolume);
    setEnableNotifications(user.settings.enableNotifications);
    setKeepScreenAwake(user.settings.keepScreenAwake);
    setShowQuoteOnFocus(user.settings.showQuoteOnFocus);
    setTheme(user.settings.theme);
  }, [user]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.updateMe({
        displayName: displayName.trim() || user?.displayName,
        bio: bio.trim(),
        avatarColor,
        examName: examName.trim() || '考研初试',
        examDate,
        targetSchool: targetSchool.trim(),
        dailyGoalMinutes,
        settings: {
          theme,
          focusMinutes,
          shortBreakMinutes,
          longBreakMinutes,
          longBreakInterval,
          examMinutes,
          autoStartBreak,
          autoStartFocus,
          chimeSound,
          chimeVolume,
          enableNotifications,
          keepScreenAwake,
          showQuoteOnFocus,
        },
      }),
    onSuccess: (res) => {
      setUser(res.user);
      setThemePreference(res.user.settings.theme);
      clearOverridesAndSync(res.user.settings);
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.success('偏好设置已云端保存并立即生效');
    },
    onError: () => {
      toast.error('保存失败，请检查输入项');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      api.changePassword({
        currentPassword,
        newPassword,
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('登录密码已更新');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : '修改密码失败');
    },
  });

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.warning('新密码至少需要 6 位字符');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.warning('两次输入的新密码不一致');
      return;
    }
    passwordMutation.mutate();
  };

  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const backup = await api.exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `YESpomo-backup-${formatLocalDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`已导出 ${backup.sessions.length} 条专注记录与全部清单`);
    } catch {
      toast.error('导出备份失败，请稍后重试');
    } finally {
      setExporting(false);
    }
  };

  const handleRequestNotif = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      toast.success('已开启浏览器桌面通知');
    } else if (res === 'denied') {
      toast.warning('浏览器已拒绝通知权限，可在地址栏左侧图标处重新开启');
    } else {
      toast.info('当前浏览器暂不支持桌面通知');
    }
  };

  const handleSelectTheme = (next: ThemePreference) => {
    setTheme(next);
    setThemePreference(next);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-editorial text-2xl sm:text-[28px] font-medium tracking-[-0.02em]">
            考研目标与偏好设置
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            所有配置都会云端同步到你的电脑、iPad 与手机
          </p>
        </div>

        <button
          type="button"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-55 shrink-0"
        >
          <Save className="w-4 h-4" />
          {saveMutation.isPending ? '保存中…' : '保存设置'}
        </button>
      </div>

      {/* Section 1: Exam Goal & Countdown */}
      <section className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-[var(--accent)]" />
            考研倒计时与每日目标
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setExamName('2027 考研初试');
                setExamDate('2026-12-19');
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] text-[11px] text-[var(--ink-secondary)]"
            >
              27 考研
            </button>
            <button
              type="button"
              onClick={() => {
                setExamName('2028 考研初试');
                setExamDate('2027-12-18');
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] text-[11px] text-[var(--ink-secondary)]"
            >
              28 考研
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">考试名称</label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">初试日期</label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm font-mono-num"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">目标院校 / 专业</label>
          <input
            type="text"
            value={targetSchool}
            onChange={(e) => setTargetSchool(e.target.value)}
            placeholder="写下向往的学校与专业，作为每天的锚点"
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-[var(--ink-secondary)]">每日专注时长目标</span>
            <span className="font-mono-num text-[var(--accent)] font-medium">
              {(dailyGoalMinutes / 60).toFixed(1)} 小时（{dailyGoalMinutes} 分钟）
            </span>
          </div>
          <input
            type="range"
            min={60}
            max={720}
            step={30}
            value={dailyGoalMinutes}
            onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
            className="w-full editorial-range"
          />
        </div>
      </section>

      {/* Section 2: Timer Cadence */}
      <section className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
          <Clock className="w-4 h-4 text-[var(--accent)]" />
          番茄钟与模考默认时长
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">专注（分钟）</label>
            <input
              type="number"
              min={1}
              max={240}
              value={focusMinutes}
              onChange={(e) => setFocusMinutes(Math.max(1, Number(e.target.value) || 25))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">短休（分钟）</label>
            <input
              type="number"
              min={1}
              max={60}
              value={shortBreakMinutes}
              onChange={(e) => setShortBreakMinutes(Math.max(1, Number(e.target.value) || 5))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">长休（分钟）</label>
            <input
              type="number"
              min={5}
              max={90}
              value={longBreakMinutes}
              onChange={(e) => setLongBreakMinutes(Math.max(5, Number(e.target.value) || 15))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">长休间隔（轮）</label>
            <input
              type="number"
              min={2}
              max={8}
              value={longBreakInterval}
              onChange={(e) => setLongBreakInterval(Math.max(2, Number(e.target.value) || 4))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">模考默认（分钟）</label>
            <input
              type="number"
              min={15}
              max={300}
              value={examMinutes}
              onChange={(e) => setExamMinutes(Math.max(15, Number(e.target.value) || 180))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2.5 text-sm">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-[var(--ink-secondary)]">休息结束后自动开始下一轮专注</span>
            <input
              type="checkbox"
              checked={autoStartFocus}
              onChange={(e) => setAutoStartFocus(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-[var(--ink-secondary)]">专注期间保持屏幕常亮（书桌时钟 Wake Lock）</span>
            <input
              type="checkbox"
              checked={keepScreenAwake}
              onChange={(e) => setKeepScreenAwake(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-[var(--ink-secondary)]">在专注页顶部展示鼓励寄语 / 每日语录</span>
            <input
              type="checkbox"
              checked={showQuoteOnFocus}
              onChange={(e) => setShowQuoteOnFocus(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      </section>

      {/* Section 3: Audio & Notifications */}
      <section className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[var(--accent)]" />
          提示音与桌面提醒
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {CHIME_OPTIONS.map((opt) => {
            const active = chimeSound === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setChimeSound(opt.id);
                  playChime(opt.id, chimeVolume);
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="text-xs font-medium text-[var(--ink-primary)]">{opt.label}</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-[var(--ink-secondary)]">提示音音量</span>
            <span className="font-mono-num text-[var(--ink-primary)]">
              {Math.round(chimeVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={chimeVolume}
            onChange={(e) => setChimeVolume(Number(e.target.value))}
            className="w-full editorial-range"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2.5 text-sm text-[var(--ink-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={enableNotifications}
              onChange={(e) => setEnableNotifications(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            专注结束时弹出桌面通知
          </label>
          <button
            type="button"
            onClick={() => void handleRequestNotif()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-medium"
          >
            <Bell className="w-3.5 h-3.5 text-[var(--accent)]" />
            {notifPerm === 'granted' ? '已授权通知' : '授权浏览器通知'}
          </button>
        </div>
      </section>

      {/* Section 4: Appearance, DIY Background & Profile */}
      <section className="paper-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            外观、DIY 背景与个人资料
          </h2>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white text-xs font-medium transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            打开 DIY 背景与组件定制工坊
          </button>
        </div>

        {/* Current Customization Summary Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            背景：
            {settings.backgroundType === 'custom'
              ? '我的 DIY 壁纸'
              : settings.backgroundType === 'preset'
                ? '精选氛围壁纸'
                : '纯净纸面'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            时钟：{CLOCK_STYLE_OPTIONS.find((o) => o.id === settings.clockStyle)?.label ?? '机械表盘环'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            材质：{CARD_STYLE_OPTIONS.find((o) => o.id === settings.cardStyle)?.label ?? '经典纸卡'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            主题色：{ACCENT_PRESETS.find((o) => o.id === settings.accentPreset)?.name ?? '陶土橙'}
          </span>
        </div>

        <div>
          <div className="text-xs text-[var(--ink-secondary)] mb-2">主题氛围</div>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'light', label: '温润羊皮纸', icon: Sun },
                { id: 'dark', label: '深焙暖炭', icon: Moon },
                { id: 'system', label: '跟随系统', icon: Monitor },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTheme(item.id)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">显示昵称</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">头像底色</label>
            <div className="flex items-center gap-2.5 pt-1.5">
              {AVATAR_COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAvatarColor(hex)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    avatarColor === hex
                      ? 'scale-115 ring-2 ring-offset-2 ring-[var(--ink-primary)] ring-offset-[var(--bg-surface)]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">个性签名 / 备考座右铭</label>
          <input
            type="text"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="例如：慢慢来，稳稳走，一战成硕"
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
          />
        </div>
      </section>

      {/* Section 5: Security & Data Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form onSubmit={handlePasswordSubmit} className="paper-card rounded-2xl p-5 sm:p-6 space-y-3.5">
          <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent)]" />
            修改登录密码
          </h2>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="输入当前密码"
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="输入新密码（至少 6 位）"
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="再次确认新密码"
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
          />
          <button
            type="submit"
            disabled={passwordMutation.isPending}
            className="w-full py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent)] hover:text-white border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] transition-colors disabled:opacity-50"
          >
            {passwordMutation.isPending ? '更新中…' : '更新密码'}
          </button>
        </form>

        <section className="paper-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
              <Download className="w-4 h-4 text-[var(--sage)]" />
              备考数据备份导出
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              随时将你的全部科目、备考任务、历史专注记录、复盘小结与鼓励寄语导出为结构化 JSON 文件留作纪念与本地归档。
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--sage-soft)] hover:bg-[var(--sage)] text-[var(--sage)] hover:text-white border border-[var(--sage)]/25 text-xs font-medium transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? '正在打包数据…' : '一键导出完整 JSON 备份'}
          </button>
        </section>
      </div>

      <CustomizeDrawer open={customizeOpen} onClose={() => setCustomizeOpen(false)} />
    </div>
  );
};
