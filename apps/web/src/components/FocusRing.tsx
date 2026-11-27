import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { formatTimerClock } from '@yespomo/shared';

export interface FocusRingProps {
  displaySeconds: number;
  progress: number; // 0..1
  isBreak: boolean;
  isRunning: boolean;
  isStopwatch: boolean;
  accentColor?: string;
  phaseLabel: string;
  subLabel?: string;
  size?: 'md' | 'lg';
  fontClassName?: string;
}

const VIEWBOX_SIZE = 320;
const CENTER = VIEWBOX_SIZE / 2;
const RING_RADIUS = 136;
const CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface TickMark {
  index: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isMajor: boolean;
}

function buildTickMarks(): TickMark[] {
  const ticks: TickMark[] = [];
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const outerR = isMajor ? 155 : 153;
    const innerR = isMajor ? 147 : 150;
    ticks.push({
      index: i,
      x1: CENTER + innerR * Math.cos(angle),
      y1: CENTER + innerR * Math.sin(angle),
      x2: CENTER + outerR * Math.cos(angle),
      y2: CENTER + outerR * Math.sin(angle),
      isMajor,
    });
  }
  return ticks;
}

const TICK_MARKS = buildTickMarks();

export const FocusRing: React.FC<FocusRingProps> = ({
  displaySeconds,
  progress,
  isBreak,
  isRunning,
  isStopwatch,
  accentColor,
  phaseLabel,
  subLabel,
  size = 'md',
  fontClassName = 'font-mono-num',
}) => {
  const clampedProgress = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const clockText = formatTimerClock(displaySeconds);
  const hasHours = clockText.length > 5;

  const strokeColor = isBreak ? 'var(--sage)' : accentColor || 'var(--accent)';
  const dashOffset = CIRCUMFERENCE * (1 - clampedProgress);

  const tipPoint = useMemo(() => {
    const angle = clampedProgress * Math.PI * 2 - Math.PI / 2;
    return {
      x: CENTER + RING_RADIUS * Math.cos(angle),
      y: CENTER + RING_RADIUS * Math.sin(angle),
    };
  }, [clampedProgress]);

  // Subtle mechanical second-hand indicator on outer dial when running in stopwatch mode
  const stopwatchSecondIdx = isStopwatch && isRunning ? displaySeconds % 60 : -1;

  const containerSizeClass =
    size === 'lg'
      ? 'w-[300px] h-[300px] sm:w-[392px] sm:h-[392px] md:w-[444px] md:h-[444px]'
      : 'w-[272px] h-[272px] sm:w-[320px] sm:h-[320px]';

  const clockSizeClass =
    size === 'lg'
      ? hasHours
        ? 'text-[46px] sm:text-[62px] md:text-[70px]'
        : 'text-[64px] sm:text-[84px] md:text-[94px]'
      : hasHours
        ? 'text-[38px] sm:text-[45px]'
        : 'text-[52px] sm:text-[62px]';

  const pillStyle: React.CSSProperties = isBreak
    ? {
        backgroundColor: 'var(--sage-soft)',
        color: 'var(--sage)',
        borderColor: 'color-mix(in srgb, var(--sage) 22%, transparent)',
      }
    : accentColor
      ? {
          backgroundColor: `color-mix(in srgb, ${accentColor} 12%, transparent)`,
          color: accentColor,
          borderColor: `color-mix(in srgb, ${accentColor} 24%, transparent)`,
        }
      : {
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent)',
          borderColor: 'color-mix(in srgb, var(--accent) 22%, transparent)',
        };

  return (
    <div className={`relative flex items-center justify-center select-none ${containerSizeClass}`}>
      {/* Gentle breathing ambient glow when active */}
      <motion.div
        aria-hidden="true"
        animate={{
          opacity: isRunning ? [0.06, 0.13, 0.06] : 0,
          scale: isRunning ? [0.985, 1.015, 0.985] : 0.97,
        }}
        transition={{
          duration: 4.2,
          repeat: isRunning ? Infinity : 0,
          ease: 'easeInOut',
        }}
        className="pointer-events-none absolute inset-4 rounded-full blur-2xl"
        style={{
          background: `radial-gradient(circle, ${strokeColor} 0%, transparent 72%)`,
        }}
      />

      {/* Precision Editorial SVG Dial */}
      <svg
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        className="w-full h-full overflow-visible"
        role="img"
        aria-label={`${phaseLabel} ${clockText}`}
      >
        {/* Subtle paper dial backdrop */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS - 6}
          fill="var(--bg-surface)"
          fillOpacity={size === 'lg' ? 0.55 : 0.72}
        />

        {/* 60 mechanical watch tick marks */}
        <g>
          {TICK_MARKS.map((tick) => {
            const isActiveSecond = tick.index === stopwatchSecondIdx;
            return (
              <line
                key={tick.index}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke={isActiveSecond ? strokeColor : 'var(--ink-muted)'}
                strokeWidth={isActiveSecond ? 2 : tick.isMajor ? 1.35 : 0.9}
                strokeOpacity={isActiveSecond ? 0.95 : tick.isMajor ? 0.28 : 0.14}
                strokeLinecap="round"
              />
            );
          })}
        </g>

        {/* Inner hairline ring for stationery precision */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS - 12}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth="0.85"
          strokeDasharray="2 4"
          opacity="0.7"
        />

        {/* Base hairline progress track */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth={size === 'lg' ? 2.6 : 3}
        />

        {/* Smooth eased progress arc */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke={strokeColor}
          strokeWidth={size === 'lg' ? 3.8 : 4.2}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          style={{
            transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1), stroke 260ms ease',
          }}
        />

        {/* Delicate luminous indicator at arc tip */}
        {clampedProgress > 0.005 && (
          <circle
            cx={tipPoint.x}
            cy={tipPoint.y}
            r={size === 'lg' ? 4.4 : 4.2}
            fill={strokeColor}
            stroke="var(--bg-canvas)"
            strokeWidth="2"
            style={{
              transition: 'cx 450ms cubic-bezier(0.22, 1, 0.36, 1), cy 450ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        )}
      </svg>

      {/* Center Readout Stack */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-9 text-center pointer-events-none">
        {/* Phase Status Pill */}
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border font-medium tracking-wide transition-colors ${
            size === 'lg' ? 'px-3.5 py-1 text-xs sm:text-[13px] mb-3.5' : 'px-3 py-0.5 text-[11.5px] mb-2.5'
          }`}
          style={pillStyle}
        >
          {isRunning && (
            <motion.span
              animate={{ opacity: [1, 0.3, 1], scale: [1, 0.82, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: strokeColor }}
            />
          )}
          <span>{phaseLabel}</span>
        </div>

        {/* Tabular Clock Readout */}
        <div
          className={`${fontClassName} font-medium tracking-[-0.03em] leading-none text-[var(--ink-primary)] ${clockSizeClass}`}
        >
          {clockText}
        </div>

        {/* Subtitle / Task Hint */}
        {subLabel && (
          <p
            className={`text-[var(--ink-muted)] max-w-[82%] truncate ${
              size === 'lg' ? 'mt-4 text-xs sm:text-sm' : 'mt-3 text-[12px]'
            }`}
          >
            {subLabel}
          </p>
        )}
      </div>
    </div>
  );
};
