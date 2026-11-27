import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Download, Copy, Check, Sun, Moon } from 'lucide-react';
import {
  formatLocalDate,
  formatMinutesZh,
  type StatsOverviewResponse,
  type UserProfile,
} from '@yespomo/shared';
import { toast } from '../store/useToastStore';

export interface SharePosterModalProps {
  open: boolean;
  onClose: () => void;
  stats: StatsOverviewResponse | null;
  user: UserProfile | null;
  pinnedNote?: string | null;
}

type PosterTheme = 'light' | 'dark';

const POSTER_W = 1080;
const POSTER_H = 1440;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const isCJK = /[\u4e00-\u9fa5]/.test(text);
  const tokens = isCJK ? Array.from(text) : text.split(/\s+/);
  const joiner = isCJK ? '' : ' ';

  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    const test = current ? `${current}${joiner}${token}` : token;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = token;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function formatMetricDuration(totalMinutes: number): { value: string; unit: string } {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins >= 60) {
    const hrs = mins / 60;
    const formatted = hrs >= 100 ? String(Math.round(hrs)) : hrs.toFixed(1).replace(/\.0$/, '');
    return { value: formatted, unit: '小时' };
  }
  return { value: String(mins), unit: '分钟' };
}

function drawPoster(
  canvas: HTMLCanvasElement,
  stats: StatsOverviewResponse,
  user: UserProfile | null,
  pinnedNote: string | null | undefined,
  theme: PosterTheme
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = POSTER_W;
  canvas.height = POSTER_H;

  const isDark = theme === 'dark';
  const colors = isDark
    ? {
        bg: '#1A1917',
        card: '#23221E',
        subtle: '#2B2924',
        border: 'rgba(250, 249, 245, 0.11)',
        ink: '#F3F1EA',
        secondary: '#A19C92',
        muted: '#7B766D',
        accent: '#DE8465',
        accentSoft: 'rgba(222, 132, 101, 0.16)',
        accentBorder: 'rgba(222, 132, 101, 0.35)',
        heat: ['#2F2D28', '#52382E', '#7E4C3B', '#B06148', '#DE8465'],
      }
    : {
        bg: '#FAF9F5',
        card: '#FFFFFF',
        subtle: '#F0EEE6',
        border: 'rgba(31, 30, 29, 0.10)',
        ink: '#1F1E1D',
        secondary: '#6B6862',
        muted: '#8F8B83',
        accent: '#D97757',
        accentSoft: 'rgba(217, 119, 87, 0.11)',
        accentBorder: 'rgba(217, 119, 87, 0.28)',
        heat: ['#ECE9DF', '#F1D4C6', '#E7AE97', '#DE8F72', '#D97757'],
      };

  const serifFont = '"Newsreader", Georgia, "Songti SC", serif';
  const sansFont = '"Inter", -apple-system, "PingFang SC", sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, monospace';

  // Background
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // Subtle top warm oat editorial band
  ctx.fillStyle = colors.subtle;
  ctx.fillRect(0, 0, POSTER_W, 176);

  // Outer editorial hairline frame
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 48, 48, POSTER_W - 96, POSTER_H - 96, 28);
  ctx.stroke();

  // Brand 4-point terracotta sparkle
  const markX = 94;
  const markY = 82;
  ctx.save();
  ctx.translate(markX, markY);
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(22, 2);
  ctx.quadraticCurveTo(24, 16, 38, 18);
  ctx.quadraticCurveTo(24, 20, 22, 34);
  ctx.quadraticCurveTo(20, 20, 6, 18);
  ctx.quadraticCurveTo(20, 16, 22, 2);
  ctx.fill();
  ctx.restore();

  // Brand Title & Date Stamp
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colors.ink;
  ctx.font = `500 38px ${serifFont}`;
  ctx.fillText('YESpomo', 148, 100);

  const dateParts = (stats.todayDate || formatLocalDate()).split('-');
  const dateText =
    dateParts.length === 3 ? `${dateParts[0]} · ${dateParts[1]} · ${dateParts[2]}` : stats.todayDate;
  ctx.fillStyle = colors.secondary;
  ctx.font = `400 19px ${monoFont}`;
  ctx.fillText(dateText, 150, 138);

  // Right Exam Countdown Pill Badge
  const daysLeft = stats.examCountdown?.daysLeft ?? 0;
  const countdownText = `距考研 ${daysLeft} 天`;
  ctx.font = `500 22px ${sansFont}`;
  const badgeTextW = ctx.measureText(countdownText).width;
  const badgePadX = 26;
  const badgeW = badgeTextW + badgePadX * 2;
  const badgeH = 52;
  const badgeX = POSTER_W - 96 - badgeW;
  const badgeY = 86;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 26);
  ctx.fillStyle = colors.accentSoft;
  ctx.fill();
  ctx.strokeStyle = colors.accentBorder;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = colors.accent;
  ctx.textAlign = 'center';
  ctx.fillText(countdownText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
  ctx.textAlign = 'left';

  // Hairline divider under top band
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(48, 176);
  ctx.lineTo(POSTER_W - 48, 176);
  ctx.stroke();

  const heroX = 96;
  const heroW = POSTER_W - 192;

  // Editorial Tag & User Profile Header
  ctx.fillStyle = colors.accent;
  ctx.font = `500 19px ${monoFont}`;
  ctx.fillText('DAILY FOCUS JOURNAL  ·  考研专注打卡', heroX, 224);

  const displayName = user?.displayName || user?.username || 'YESpomo 研友';
  ctx.fillStyle = colors.ink;
  ctx.font = `500 40px ${sansFont}`;
  ctx.fillText(displayName, heroX, 276);

  const subMetaParts = [
    stats.examCountdown?.targetSchool || user?.targetSchool,
    stats.examCountdown?.examName || user?.examName || '考研专注节律',
  ].filter(Boolean);
  ctx.fillStyle = colors.secondary;
  ctx.font = `400 22px ${sansFont}`;
  ctx.fillText(subMetaParts.join(' · '), heroX, 318);

  // Main Hero Paper Card: Today's Focus Duration + Streak & Total Days
  const heroY = 356;
  const heroH = 260;

  drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 24);
  ctx.fillStyle = colors.card;
  ctx.fill();
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent bar inside hero card
  drawRoundedRect(ctx, heroX + 44, heroY + 38, 56, 5, 3);
  ctx.fillStyle = colors.accent;
  ctx.fill();

  ctx.fillStyle = colors.secondary;
  ctx.font = `500 21px ${sansFont}`;
  ctx.fillText('今日专注时长', heroX + 44, heroY + 76);

  const todayMins = Math.max(0, Math.round(stats.todayMinutes));
  const useHours = todayMins >= 60;
  const heroNum = useHours
    ? (todayMins / 60).toFixed(1).replace(/\.0$/, '')
    : String(todayMins);
  const heroUnit = useHours ? 'hrs' : 'mins';

  ctx.fillStyle = colors.ink;
  ctx.font = `500 120px ${serifFont}`;
  ctx.fillText(heroNum, heroX + 42, heroY + 174);

  const heroNumW = ctx.measureText(heroNum).width;
  ctx.fillStyle = colors.accent;
  ctx.font = `italic 400 36px ${serifFont}`;
  ctx.fillText(heroUnit, heroX + 58 + heroNumW, heroY + 194);

  if (useHours) {
    ctx.fillStyle = colors.muted;
    ctx.font = `400 19px ${monoFont}`;
    ctx.fillText(formatMinutesZh(todayMins), heroX + 46, heroY + 234);
  }

  // Right side summary inside hero card
  ctx.textAlign = 'right';
  ctx.fillStyle = colors.muted;
  ctx.font = `400 19px ${sansFont}`;
  ctx.fillText('连续打卡天数', heroX + heroW - 44, heroY + 96);
  ctx.fillStyle = colors.ink;
  ctx.font = `500 34px ${monoFont}`;
  ctx.fillText(`${stats.streakDays} 天`, heroX + heroW - 44, heroY + 136);

  ctx.fillStyle = colors.muted;
  ctx.font = `400 19px ${sansFont}`;
  ctx.fillText('累计专注天数', heroX + heroW - 44, heroY + 184);
  ctx.fillStyle = colors.secondary;
  ctx.font = `500 28px ${monoFont}`;
  ctx.fillText(`${stats.totalStudyDays} 天`, heroX + heroW - 44, heroY + 220);
  ctx.textAlign = 'left';

  // 3-Column Metrics Row
  const metricsY = 642;
  const colGap = 22;
  const colW = (heroW - colGap * 2) / 3;
  const colH = 138;

  const weekFmt = formatMetricDuration(stats.weekMinutes);
  const totalFmt = formatMetricDuration(stats.totalMinutes);

  const metrics = [
    {
      label: '今日专注次数',
      value: String(stats.todaySessions),
      unit: '次',
      sub: `日目标 ${formatMinutesZh(stats.dailyGoalMinutes)}`,
    },
    {
      label: '本周累计时长',
      value: weekFmt.value,
      unit: weekFmt.unit,
      sub: `最长连续 ${Math.max(stats.longestStreak, stats.streakDays)} 天`,
    },
    {
      label: '累计专注总时长',
      value: totalFmt.value,
      unit: totalFmt.unit,
      sub: `共 ${stats.totalSessions} 次记录`,
    },
  ];

  metrics.forEach((m, i) => {
    const x = heroX + i * (colW + colGap);
    drawRoundedRect(ctx, x, metricsY, colW, colH, 20);
    ctx.fillStyle = colors.card;
    ctx.fill();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = colors.muted;
    ctx.font = `400 19px ${sansFont}`;
    ctx.fillText(m.label, x + 24, metricsY + 34);

    ctx.fillStyle = colors.ink;
    ctx.font = `500 40px ${monoFont}`;
    ctx.fillText(m.value, x + 24, metricsY + 80);
    const valW = ctx.measureText(m.value).width;

    ctx.fillStyle = colors.accent;
    ctx.font = `500 20px ${sansFont}`;
    ctx.fillText(m.unit, x + 32 + valW, metricsY + 86);

    ctx.fillStyle = colors.secondary;
    ctx.font = `400 17px ${sansFont}`;
    ctx.fillText(m.sub, x + 24, metricsY + 116);
  });

  // Subject Distribution Color Bar
  const subjectY = 812;
  const breakdown =
    stats.todaySubjectBreakdown && stats.todaySubjectBreakdown.length > 0
      ? stats.todaySubjectBreakdown
      : stats.subjectBreakdown || [];
  const isTodayBreakdown =
    Boolean(stats.todaySubjectBreakdown && stats.todaySubjectBreakdown.length > 0);

  ctx.fillStyle = colors.muted;
  ctx.font = `500 18px ${monoFont}`;
  ctx.fillText(
    isTodayBreakdown ? "TODAY'S SUBJECTS  ·  今日科目分布" : 'SUBJECT FOCUS  ·  近期科目分布',
    heroX,
    subjectY
  );

  const barY = subjectY + 26;
  const barH = 18;
  if (breakdown.length > 0) {
    const totalBarMinutes = breakdown.reduce((acc, s) => acc + Math.max(0, s.minutes), 0) || 1;
    const segGap = breakdown.length > 1 ? 6 : 0;
    const usableW = heroW - segGap * (breakdown.length - 1);
    let cursorX = heroX;

    breakdown.forEach((item, idx) => {
      const share = Math.max(0, item.minutes) / totalBarMinutes;
      const segW =
        idx === breakdown.length - 1
          ? Math.max(8, heroX + heroW - cursorX)
          : Math.max(8, usableW * share);
      drawRoundedRect(ctx, cursorX, barY, segW, barH, 9);
      ctx.fillStyle = item.color || colors.accent;
      ctx.fill();
      cursorX += segW + segGap;
    });

    // Legend Row (up to 4 items)
    const legendItems = breakdown.slice(0, 4);
    const legendY = barY + 44;
    let lx = heroX;
    legendItems.forEach((item) => {
      const label = `${item.name} ${formatMinutesZh(item.minutes)}`;
      ctx.font = `400 19px ${sansFont}`;
      const textW = ctx.measureText(label).width;
      if (lx + 24 + textW > heroX + heroW + 4) return;

      ctx.beginPath();
      ctx.arc(lx + 7, legendY, 6, 0, Math.PI * 2);
      ctx.fillStyle = item.color || colors.accent;
      ctx.fill();

      ctx.fillStyle = colors.secondary;
      ctx.fillText(label, lx + 20, legendY + 1);
      lx += 20 + textW + 26;
    });
  } else {
    drawRoundedRect(ctx, heroX, barY, heroW, barH, 9);
    ctx.fillStyle = colors.subtle;
    ctx.fill();

    ctx.fillStyle = colors.muted;
    ctx.font = `400 18px ${sansFont}`;
    ctx.fillText('完成一轮专注后，这里将呈现你的科目时间分布', heroX, barY + 44);
  }

  // Recent 42-Day Heatmap Strip (2 rows x 21 cols)
  const heatY = 944;
  ctx.fillStyle = colors.muted;
  ctx.font = `500 18px ${monoFont}`;
  ctx.fillText('RECENT 42 DAYS  ·  近六周专注节律', heroX, heatY);

  const recentDays = stats.heatmap.slice(-42);
  const cellCols = 21;
  const cellGap = 8;
  const cellSize = Math.floor((heroW - (cellCols - 1) * cellGap) / cellCols);

  recentDays.forEach((day, idx) => {
    const row = Math.floor(idx / cellCols);
    const col = idx % cellCols;
    const cx = heroX + col * (cellSize + cellGap);
    const cy = heatY + 26 + row * (cellSize + cellGap);
    drawRoundedRect(ctx, cx, cy, cellSize, cellSize, 8);
    ctx.fillStyle = colors.heat[day.level] ?? colors.heat[0];
    ctx.fill();
  });

  // Warm Quote / Companion Pinned Note Card
  const quoteY = 1094;
  const quoteH = 212;
  drawRoundedRect(ctx, heroX, quoteY, heroW, quoteH, 22);
  ctx.fillStyle = colors.subtle;
  ctx.fill();

  // Left vertical terracotta rule
  drawRoundedRect(ctx, heroX + 32, quoteY + 34, 4, quoteH - 68, 2);
  ctx.fillStyle = colors.accent;
  ctx.fill();

  const customNote = pinnedNote?.trim();
  if (customNote) {
    ctx.fillStyle = colors.accent;
    ctx.font = `500 18px ${monoFont}`;
    ctx.fillText('COMPANION NOTE  ·  今日鼓励寄语', heroX + 58, quoteY + 48);

    ctx.fillStyle = colors.ink;
    ctx.font = `400 28px ${serifFont}`;
    const noteLines = wrapLines(ctx, `“${customNote}”`, heroW - 102).slice(0, 2);
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, heroX + 58, quoteY + 98 + idx * 42);
    });

    ctx.fillStyle = colors.muted;
    ctx.font = `400 19px ${sansFont}`;
    ctx.fillText('— 来自 YESpomo 自习陪伴', heroX + 58, quoteY + 178);
  } else {
    const quoteText =
      stats.recentQuote?.text || '道阻且长，行则将至；行而不辍，未来可期。';
    const quoteSub = stats.recentQuote?.subtext || '';
    const quoteAuthor = stats.recentQuote?.author || '荀子';

    ctx.fillStyle = colors.ink;
    ctx.font = `400 29px ${serifFont}`;
    const textLines = wrapLines(ctx, `“${quoteText}”`, heroW - 102).slice(0, 2);
    textLines.forEach((line, idx) => {
      ctx.fillText(line, heroX + 58, quoteY + 60 + idx * 42);
    });

    if (quoteSub) {
      ctx.fillStyle = colors.secondary;
      ctx.font = `400 20px ${sansFont}`;
      const subLines = wrapLines(ctx, quoteSub, heroW - 102).slice(0, 1);
      subLines.forEach((line) => {
        ctx.fillText(line, heroX + 58, quoteY + 144);
      });
    }

    ctx.fillStyle = colors.muted;
    ctx.font = `400 19px ${monoFont}`;
    ctx.fillText(`— ${quoteAuthor}`, heroX + 58, quoteY + 180);
  }

  // Footer Colophon
  ctx.fillStyle = colors.muted;
  ctx.font = `400 20px ${sansFont}`;
  ctx.fillText('YESpomo · 温润克制，向岸而行', 96, POSTER_H - 90);

  ctx.textAlign = 'right';
  ctx.font = `400 18px ${monoFont}`;
  ctx.fillText('KAOYAN FOCUS RHYTHM', POSTER_W - 96, POSTER_H - 90);
  ctx.textAlign = 'left';
}

export const SharePosterModal: React.FC<SharePosterModalProps> = ({
  open,
  onClose,
  stats,
  user,
  pinnedNote,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('light');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !stats) return;
    let cancelled = false;

    const render = async () => {
      try {
        await document.fonts.ready;
      } catch {
        // ignore
      }
      if (cancelled || !canvasRef.current) return;
      drawPoster(canvasRef.current, stats, user, pinnedNote, posterTheme);
    };

    void render();
    return () => {
      cancelled = true;
    };
  }, [open, stats, user, pinnedNote, posterTheme]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    const today = stats?.todayDate || formatLocalDate();
    a.href = url;
    a.download = `YESpomo-checkin-${today}.png`;
    a.click();
    toast.success('高清打卡海报已保存');
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
      toast.warning('当前浏览器不支持直接复制图片，请点击下载保存');
      return;
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Blob failed');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      toast.success('海报已复制到剪贴板');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.warning('复制失败，请使用下载 PNG 按钮');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="生成考研专注打卡海报"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1F1E1D]/45 dark:bg-black/70 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-lg max-h-[92dvh] overflow-y-auto paper-card-elevated rounded-2xl p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-serif-editorial text-xl font-medium text-[var(--ink-primary)]">
                  极简专注打卡海报
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  1080 × 1440 高清导出 · 适合朋友圈与考研群打卡分享
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                aria-label="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Theme Switcher */}
            <div className="flex items-center justify-between gap-2 mb-4 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setPosterTheme('light')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  posterTheme === 'light'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-[var(--accent)]" />
                温润羊皮纸
              </button>
              <button
                type="button"
                onClick={() => setPosterTheme('dark')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  posterTheme === 'dark'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
                深焙暖炭黑
              </button>
            </div>

            {/* Canvas Preview */}
            <div className="rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex items-center justify-center">
              {stats ? (
                <canvas
                  ref={canvasRef}
                  className="w-full max-w-[360px] h-auto aspect-[3/4] block"
                />
              ) : (
                <div className="py-24 text-sm text-[var(--ink-muted)]">正在汇总今日专注数据…</div>
              )}
            </div>

            {/* Actions */}
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                disabled={!stats}
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                下载高清 PNG
              </button>
              <button
                type="button"
                disabled={!stats}
                onClick={() => void handleCopyImage()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm text-[var(--ink-primary)] transition-colors disabled:opacity-50"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[var(--sage)]" /> 已复制
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[var(--ink-secondary)]" /> 复制图片
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
