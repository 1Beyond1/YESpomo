import React from 'react';
import { motion } from 'framer-motion';
import {
  formatTimerClock,
  type ClockFont,
  type ClockStyle,
} from '@yespomo/shared';
import { getClockFontClass } from '../lib/appearance';
import { FocusRing, type FocusRingProps } from './FocusRing';

export interface FocusClockDisplayProps extends FocusRingProps {
  clockStyle?: ClockStyle;
  clockFont?: ClockFont;
}

export const FocusClockDisplay: React.FC<FocusClockDisplayProps> = ({
  clockStyle = 'ring',
  clockFont = 'mono',
  displaySeconds,
  progress,
  isBreak,
  isRunning,
  isStopwatch,
  accentColor,
  phaseLabel,
  subLabel,
  size = 'md',
}) => {
  const fontClass = getClockFontClass(clockFont);

  if (clockStyle === 'ring') {
    return (
      <FocusRing
        displaySeconds={displaySeconds}
        progress={progress}
        isBreak={isBreak}
        isRunning={isRunning}
        isStopwatch={isStopwatch}
        accentColor={accentColor}
        phaseLabel={phaseLabel}
        subLabel={subLabel}
        size={size}
        fontClassName={fontClass}
      />
    );
  }

  const clockText = formatTimerClock(displaySeconds);
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const activeColor = isBreak ? 'var(--sage)' : accentColor || 'var(--accent)';

  const pillStyle: React.CSSProperties = isBreak
    ? {
        backgroundColor: 'var(--sage-soft)',
        color: 'var(--sage)',
        borderColor: 'color-mix(in srgb, var(--sage) 24%, transparent)',
      }
    : accentColor
      ? {
          backgroundColor: `color-mix(in srgb, ${accentColor} 12%, transparent)`,
          color: accentColor,
          borderColor: `color-mix(in srgb, ${accentColor} 25%, transparent)`,
        }
      : {
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent)',
          borderColor: 'color-mix(in srgb, var(--accent) 24%, transparent)',
        };

  if (clockStyle === 'flip') {
    const segments = clockText.split(':');
    const isLarge = size === 'lg';
    const tileClass = isLarge
      ? segments.length === 3
        ? 'w-[96px] h-[112px] sm:w-[132px] sm:h-[152px] text-[52px] sm:text-[74px]'
        : 'w-[128px] h-[146px] sm:w-[176px] sm:h-[196px] text-[72px] sm:text-[102px]'
      : segments.length === 3
        ? 'w-[78px] h-[90px] sm:w-[98px] sm:h-[112px] text-[40px] sm:text-[54px]'
        : 'w-[106px] h-[120px] sm:w-[132px] sm:h-[146px] text-[58px] sm:text-[74px]';

    return (
      <div className="flex flex-col items-center justify-center py-2 sm:py-4 select-none w-full max-w-xl">
        {/* Phase Pill */}
        <div
          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-medium tracking-wide mb-6"
          style={pillStyle}
        >
          {isRunning && (
            <motion.span
              animate={{ opacity: [1, 0.3, 1], scale: [1, 0.82, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: activeColor }}
            />
          )}
          <span>{phaseLabel}</span>
        </div>

        {/* Split-Flap Desk Flip Cards */}
        <div
          className="flex items-center justify-center gap-2 sm:gap-3.5"
          role="img"
          aria-label={`${phaseLabel} ${clockText}`}
        >
          {segments.map((seg, idx) => (
            <React.Fragment key={idx}>
              <motion.div
                key={`${idx}-${seg}`}
                initial={{ rotateX: -12, opacity: 0.88 }}
                animate={{ rotateX: 0, opacity: 1 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className={`flip-tile rounded-2xl sm:rounded-3xl flex items-center justify-center ${tileClass}`}
              >
                <span
                  className={`${fontClass} font-medium leading-none tracking-[-0.03em] text-[var(--ink-primary)]`}
                >
                  {seg}
                </span>
              </motion.div>
              {idx < segments.length - 1 && (
                <span
                  className={`font-mono-num font-medium text-[var(--ink-muted)] ${
                    isLarge ? 'text-4xl sm:text-6xl' : 'text-3xl sm:text-4xl'
                  }`}
                >
                  :
                </span>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Hairline Progress Track */}
        <div className="mt-7 w-full max-w-[300px] sm:max-w-[340px]">
          <div className="h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${Math.round(clamped * 100)}%`,
                backgroundColor: activeColor,
              }}
            />
          </div>
          {subLabel && (
            <p className="mt-3 text-center text-xs sm:text-[13px] text-[var(--ink-muted)] truncate">
              {subLabel}
            </p>
          )}
        </div>
      </div>
    );
  }

  // 'editorial': Oversized magazine-cover clock with minimal hairline progress bar
  const hasHours = clockText.length > 5;
  const heroTextClass =
    size === 'lg'
      ? hasHours
        ? 'text-[66px] sm:text-[98px] md:text-[118px]'
        : 'text-[92px] sm:text-[134px] md:text-[156px]'
      : hasHours
        ? 'text-[54px] sm:text-[74px]'
        : 'text-[76px] sm:text-[106px]';

  return (
    <div className="flex flex-col items-center justify-center py-4 sm:py-6 select-none w-full max-w-xl">
      <div
        className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-medium tracking-wide mb-5"
        style={pillStyle}
      >
        {isRunning && (
          <motion.span
            animate={{ opacity: [1, 0.3, 1], scale: [1, 0.82, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: activeColor }}
          />
        )}
        <span>{phaseLabel}</span>
      </div>

      <div
        role="img"
        aria-label={`${phaseLabel} ${clockText}`}
        className={`${fontClass} font-medium tracking-[-0.04em] leading-none text-[var(--ink-primary)] ${heroTextClass}`}
      >
        {clockText}
      </div>

      <div className="mt-7 w-full max-w-[320px] sm:max-w-[380px]">
        <div className="h-[3px] rounded-full bg-[var(--border-hairline)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${Math.round(clamped * 100)}%`,
              backgroundColor: activeColor,
            }}
          />
        </div>
        {subLabel && (
          <p className="mt-3.5 text-center text-xs sm:text-sm text-[var(--ink-muted)] truncate">
            {subLabel}
          </p>
        )}
      </div>
    </div>
  );
};
