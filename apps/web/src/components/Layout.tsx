import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Timer,
  CheckSquare,
  BarChart3,
  Users,
  Settings,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  CloudOff,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import {
  DEFAULT_USER_SETTINGS,
  computeDaysLeft,
  formatLocalDate,
  formatTimerClock,
} from '@yespomo/shared';
import { BrandMark } from './BrandMark';
import { TimerRuntime } from './TimerRuntime';
import { WallpaperBackdrop } from './WallpaperBackdrop';
import { api, sessionSyncQueue, usePendingSyncStatus } from '../lib/api';
import { useAppearanceSync } from '../lib/appearance';
import { ambientSound } from '../lib/soundEngine';
import { useAuthStore } from '../store/useAuthStore';
import { useTimerStore } from '../store/useTimerStore';
import { useTheme } from '../lib/theme';
import { toast } from '../store/useToastStore';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: '专注计时', shortLabel: '专注', icon: Timer },
  { to: '/tasks', label: '备考清单', shortLabel: '清单', icon: CheckSquare },
  { to: '/stats', label: '数据统计', shortLabel: '统计', icon: BarChart3 },
  { to: '/companion', label: '自习陪伴', shortLabel: '陪伴', icon: Users },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': '专注计时',
  '/tasks': '备考清单',
  '/stats': '数据统计',
  '/companion': '自习陪伴',
  '/settings': '偏好设置',
};

export const Layout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const patchSettings = useAuthStore((s) => s.patchSettings);
  const logout = useAuthStore((s) => s.logout);

  const timerStatus = useTimerStore((s) => s.status);
  const timerPhase = useTimerStore((s) => s.phase);
  const displaySeconds = useTimerStore((s) => s.displaySeconds);

  const { isDark, toggleLightDark } = useTheme();
  const syncStatus = usePendingSyncStatus();
  useAppearanceSync();
  const userSettings = user?.settings ?? DEFAULT_USER_SETTINGS;
  const hasWallpaper =
    userSettings.backgroundType === 'preset' ||
    (userSettings.backgroundType === 'custom' && Boolean(userSettings.backgroundUrl));

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yespomo-rail-collapsed') === '1';
    } catch {
      return false;
    }
  });

  const todayDate = formatLocalDate();
  const { data: statsData } = useQuery({
    queryKey: ['stats', '30d', todayDate],
    queryFn: () => api.getStatsOverview('30d', todayDate),
    staleTime: 60_000,
    enabled: Boolean(token),
  });

  const examName = statsData?.examCountdown?.examName || user?.examName || '考研初试';
  const targetSchool = statsData?.examCountdown?.targetSchool || user?.targetSchool || '';
  const daysLeft = useMemo(() => {
    if (typeof statsData?.examCountdown?.daysLeft === 'number') {
      return statsData.examCountdown.daysLeft;
    }
    if (user?.examDate) {
      return computeDaysLeft(user.examDate, todayDate);
    }
    return 0;
  }, [statsData?.examCountdown?.daysLeft, user?.examDate, todayDate]);

  const todayMinutes = statsData?.todayMinutes ?? 0;
  const dailyGoalMinutes = statsData?.dailyGoalMinutes ?? user?.dailyGoalMinutes ?? 240;
  const goalPercent =
    dailyGoalMinutes > 0 ? Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100)) : 0;

  const isTimerActiveElsewhere =
    (timerStatus === 'running' || timerStatus === 'paused') && location.pathname !== '/';
  const isBreakPhase = timerPhase === 'short_break' || timerPhase === 'long_break';
  const miniClockText = formatTimerClock(displaySeconds);
  const miniPhaseLabel =
    timerStatus === 'paused'
      ? '已暂停'
      : isBreakPhase
        ? '休息中'
        : '专注中';

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('yespomo-rail-collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleQuickThemeToggle = () => {
    const nextTheme = toggleLightDark();
    patchSettings({ theme: nextTheme });
    api.updateMe({ settings: { theme: nextTheme } }).catch(() => undefined);
  };

  const handleLogout = () => {
    ambientSound.stop();
    useTimerStore.getState().reset();
    sessionSyncQueue.clear();
    queryClient.clear();
    logout();
    toast.info('已退出当前账号');
    navigate('/auth', { replace: true });
  };

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'YESpomo';
  const avatarInitial = (user?.displayName || user?.username || 'Y').slice(0, 1).toUpperCase();

  return (
    <div
      className={`min-h-dvh flex text-[var(--ink-primary)] relative ${
        hasWallpaper ? 'bg-transparent' : 'bg-[var(--bg-canvas)]'
      }`}
    >
      {/* Synced DIY / Preset Wallpaper Canvas */}
      <WallpaperBackdrop zIndexClass="z-0" />

      {/* Global Timer Runtime + Modals + Fullscreen Desk Clock */}
      <TimerRuntime />

      {/* Desktop Left Editorial Rail (Claude-inspired) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sidebar-shell border-r border-[var(--border-hairline)] sticky top-0 h-dvh transition-[width] duration-200 ease-out z-30 ${
          collapsed ? 'w-[74px]' : 'w-[244px]'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 min-w-0 group text-left"
          >
            <BrandMark
              size={30}
              className="shrink-0 transition-transform duration-200 group-hover:scale-[1.03]"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-serif-editorial text-[19px] font-medium tracking-[-0.02em] leading-none text-[var(--ink-primary)]">
                  YESpomo
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 tracking-wide">
                  考研专注节律
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleCollapse}
            title={collapsed ? '展开侧栏' : '收起侧栏'}
            aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/70 transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Kaoyan Countdown & Today Focus Progress Card */}
        {!collapsed && userSettings.showCountdownCard && (
          <div className="px-3 mb-3">
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden">
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="w-full text-left px-3 pt-2.5 pb-2 hover:bg-[var(--bg-surface-hover)]/70 transition-colors group"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--ink-muted)]">
                  <span className="truncate">距 {examName} 还有</span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-55 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono-num text-[24px] font-semibold tracking-[-0.02em] leading-none text-[var(--accent)]">
                      {daysLeft}
                    </span>
                    <span className="text-[11.5px] text-[var(--ink-secondary)]">天</span>
                  </div>
                  {targetSchool && (
                    <span className="text-[11px] text-[var(--ink-muted)] truncate max-w-[116px]">
                      {targetSchool}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('/stats')}
                className="w-full text-left px-3 py-2 border-t border-[var(--border-hairline)] hover:bg-[var(--bg-surface-hover)]/70 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="text-[var(--ink-muted)]">今日专注</span>
                  <span className="font-mono-num text-[var(--ink-secondary)]">
                    <strong className="font-medium text-[var(--ink-primary)]">
                      {todayMinutes}
                    </strong>
                    /{dailyGoalMinutes}m
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${goalPercent}%`,
                      backgroundColor: goalPercent >= 100 ? 'var(--sage)' : 'var(--accent)',
                    }}
                  />
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Active Mini Timer Pill (when running/paused on non-timer routes) */}
        {isTimerActiveElsewhere && (
          <div className="px-2.5 mb-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              title={`${miniClockText} · ${miniPhaseLabel}（点击返回计时器）`}
              className={`w-full flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                collapsed ? 'justify-center px-0' : ''
              } ${
                isBreakPhase
                  ? 'bg-[var(--sage-soft)] border-[var(--sage)]/25 text-[var(--sage)]'
                  : 'bg-[var(--accent-soft)] border-[var(--accent)]/25 text-[var(--accent)]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  timerStatus === 'running' ? 'animate-pulse' : 'opacity-65'
                }`}
                style={{
                  backgroundColor: isBreakPhase ? 'var(--sage)' : 'var(--accent)',
                }}
              />
              {collapsed ? (
                <span className="font-mono-num text-[10px] font-medium">
                  {miniClockText.slice(0, 5)}
                </span>
              ) : (
                <span className="font-mono-num font-medium truncate">
                  {miniClockText} · {miniPhaseLabel}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Primary Navigation */}
        <nav className="flex-1 px-2.5 py-1 space-y-1 overflow-y-auto" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors ${
                    collapsed ? 'justify-center px-0' : ''
                  } ${
                    isActive
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium shadow-[0_1px_2px_rgba(31,30,29,0.05)] border border-[var(--border-hairline)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/55 border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                        isActive ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && isActive && (
                      <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Utility Area */}
        <div className="p-2.5 border-t border-[var(--border-hairline)] space-y-1">
          {syncStatus.pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void sessionSyncQueue.flush()}
              title="点击重试同步专注记录"
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs bg-[var(--ochre-soft)] text-[var(--ochre)] transition-colors ${
                collapsed ? 'justify-center px-0' : ''
              }`}
            >
              {syncStatus.isSyncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              )}
              {!collapsed && (
                <span className="truncate font-mono-num">
                  {syncStatus.isSyncing
                    ? `正在同步 ${syncStatus.pendingCount} 条`
                    : `待同步 ${syncStatus.pendingCount} 条`}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleQuickThemeToggle}
            title={isDark ? '切换至日间羊皮纸' : '切换至深焙暖炭'}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13.5px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/60 transition-colors ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            {isDark ? (
              <Sun className="w-[17px] h-[17px] shrink-0 text-[var(--accent)]" />
            ) : (
              <Moon className="w-[17px] h-[17px] shrink-0 text-[var(--ink-muted)]" />
            )}
            {!collapsed && <span>{isDark ? '日间羊皮纸' : '深焙暖炭'}</span>}
          </button>

          <NavLink
            to="/settings"
            title={collapsed ? '偏好设置' : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-xl text-[13.5px] transition-colors ${
                collapsed ? 'justify-center px-0' : ''
              } ${
                isActive
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium border border-[var(--border-hairline)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/60 border border-transparent'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Settings
                  className={`w-[17px] h-[17px] shrink-0 ${
                    isActive ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                  }`}
                />
                {!collapsed && <span>偏好设置</span>}
              </>
            )}
          </NavLink>

          {/* User Profile Pill */}
          <div
            className={`mt-1.5 pt-2 border-t border-[var(--border-hairline)] flex items-center gap-2.5 ${
              collapsed ? 'justify-center' : 'px-2'
            }`}
          >
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
              title={user ? `${user.displayName} (@${user.username})` : undefined}
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-medium shrink-0 shadow-xs"
                style={{ backgroundColor: user?.avatarColor || '#D97757' }}
              >
                {avatarInitial}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[var(--ink-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                    {user?.displayName || user?.username}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate font-mono-num">
                    @{user?.username}
                  </div>
                </div>
              )}
            </button>

            {!collapsed && (
              <button
                type="button"
                onClick={handleLogout}
                title="退出登录"
                aria-label="退出登录"
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--clay)] hover:bg-[var(--clay-soft)] transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Mobile Minimal Sticky Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-2 bg-[var(--bg-canvas)]/88 backdrop-blur-md border-b border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 min-w-0"
          >
            <BrandMark size={26} className="shrink-0" />
            <span className="font-serif-editorial text-[17px] font-medium tracking-[-0.015em] shrink-0">
              YESpomo
            </span>
            {!isTimerActiveElsewhere && (
              <>
                <span className="text-[var(--ink-muted)] text-xs mx-0.5">·</span>
                <span className="text-xs text-[var(--ink-secondary)] font-medium truncate">
                  {pageTitle}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {isTimerActiveElsewhere && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-mono-num font-medium border mr-1 ${
                  isBreakPhase
                    ? 'bg-[var(--sage-soft)] border-[var(--sage)]/25 text-[var(--sage)]'
                    : 'bg-[var(--accent-soft)] border-[var(--accent)]/25 text-[var(--accent)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    timerStatus === 'running' ? 'animate-pulse' : 'opacity-65'
                  }`}
                  style={{
                    backgroundColor: isBreakPhase ? 'var(--sage)' : 'var(--accent)',
                  }}
                />
                <span>
                  {miniClockText} · {miniPhaseLabel}
                </span>
              </button>
            )}

            {syncStatus.pendingCount > 0 && (
              <button
                type="button"
                onClick={() => void sessionSyncQueue.flush()}
                className="p-2 rounded-lg text-[var(--ochre)]"
                aria-label="同步待提交专注记录"
              >
                <RefreshCw className={`w-4 h-4 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={handleQuickThemeToggle}
              aria-label="切换明暗主题"
              className="p-2 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
            >
              {isDark ? (
                <Sun className="w-[18px] h-[18px]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>

            <NavLink
              to="/settings"
              aria-label="偏好设置"
              className={({ isActive }) =>
                `p-2 rounded-lg transition-colors ${
                  isActive ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'
                }`
              }
            >
              <Settings className="w-[18px] h-[18px]" />
            </NavLink>
          </div>
        </header>

        {/* Page Canvas */}
        <main className="flex-1 w-full pb-24 lg:pb-12">
          <Outlet />
        </main>

        {/* Mobile Bottom 4-Tab Navigation Bar */}
        <nav
          aria-label="移动端导航"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-canvas)]/92 backdrop-blur-lg border-t border-[var(--border-hairline)] pb-safe"
        >
          <div className="grid grid-cols-4 h-15 px-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                      isActive
                        ? 'text-[var(--accent)] font-medium'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div
                        className={`px-3.5 py-1 rounded-full transition-colors ${
                          isActive ? 'bg-[var(--accent-soft)]' : ''
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px]" />
                      </div>
                      <span>{item.shortLabel}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
