import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AudioLines,
  Bell,
  CloudRain,
  Coffee,
  Flame,
  Headphones,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { DEFAULT_USER_SETTINGS, type AmbientTrack, type ChimeSound } from '@yespomo/shared';
import {
  AMBIENT_TRACKS,
  ambientSound,
  playChime,
  useAmbientSound,
} from '../lib/soundEngine';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from '../store/useToastStore';

export interface AmbientSoundPopoverProps {
  compact?: boolean;
  align?: 'left' | 'right' | 'center';
}

const TRACK_ICONS: Record<AmbientTrack, React.ComponentType<{ className?: string }>> = {
  rain: CloudRain,
  brown: Coffee,
  fire: Flame,
  pink: Wind,
};

const CHIME_LABELS: Record<ChimeSound, string> = {
  bowl: '颂钵余韵',
  wood: '清脆木鱼',
  piano: '温润钢琴',
  mute: '已静音',
};

export const AmbientSoundPopover: React.FC<AmbientSoundPopoverProps> = ({
  compact = false,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const [previewPulse, setPreviewPulse] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const ambient = useAmbientSound();
  const settings = useAuthStore((s) => s.user?.settings) ?? DEFAULT_USER_SETTINGS;

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  // Keep popover safely within mobile/desktop viewport bounds
  useLayoutEffect(() => {
    if (!open) return;

    const adjustPosition = () => {
      const el = panelRef.current;
      if (!el) return;
      el.style.marginLeft = '0px';
      const rect = el.getBoundingClientRect();
      const margin = 12;
      let nextShift = 0;
      if (rect.left < margin) {
        nextShift = margin - rect.left;
      } else if (rect.right > window.innerWidth - margin) {
        nextShift = window.innerWidth - margin - rect.right;
      }
      el.style.marginLeft = nextShift !== 0 ? `${Math.round(nextShift)}px` : '';
    };

    adjustPosition();
    window.addEventListener('resize', adjustPosition);
    return () => window.removeEventListener('resize', adjustPosition);
  }, [open, align]);

  const handleToggleTrackQuick = (track: AmbientTrack) => {
    const current = ambient.volumes[track] ?? 0;
    if (current > 0.01) {
      ambientSound.setVolume(track, 0);
    } else {
      ambientSound.setVolume(track, 0.45);
    }
  };

  const handlePreviewChime = () => {
    if (settings.chimeSound === 'mute' || settings.chimeVolume <= 0.01) {
      toast.info('结束提示音当前为静音，可在偏好设置中开启');
      return;
    }
    playChime(settings.chimeSound, settings.chimeVolume);
    setPreviewPulse(true);
    window.setTimeout(() => setPreviewPulse(false), 600);
  };

  const alignClass =
    align === 'left'
      ? 'left-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'right-0';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="白噪音与提示音控制"
        title="白噪音混音台"
        className={`inline-flex items-center gap-2 rounded-xl border text-[13px] transition-colors ${
          compact ? 'px-2.5 py-2' : 'px-3.5 py-2'
        } ${
          ambient.isPlaying
            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/35 text-[var(--accent)] font-medium'
            : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
        }`}
      >
        {ambient.isPlaying ? (
          <AudioLines className="w-4 h-4 shrink-0 animate-pulse" />
        ) : (
          <Headphones className="w-4 h-4 shrink-0" />
        )}
        {!compact && (
          <span className="whitespace-nowrap">
            {ambient.isPlaying ? `白噪音 · ${ambient.activeCount} 轨` : '白噪音'}
          </span>
        )}
        {compact && ambient.isPlaying && (
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            data-ambient-popover-open="true"
            role="dialog"
            aria-label="白噪音混音设置"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`absolute top-full mt-2 z-50 w-[304px] max-w-[calc(100vw-24px)] paper-card-elevated rounded-2xl p-4 ${alignClass}`}
          >
            {/* Header + Master Toggle */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                  书房白噪音
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  多轨自由叠加 · 本地实时合成
                </div>
              </div>

              <button
                type="button"
                onClick={() => ambientSound.toggle()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors shrink-0 ${
                  ambient.isPlaying
                    ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:bg-[var(--border-hairline)]'
                }`}
              >
                {ambient.isPlaying ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>开启中</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    <span>已静音</span>
                  </>
                )}
              </button>
            </div>

            {/* 4 Ambient Track Sliders */}
            <div className="py-3 space-y-3.5">
              {AMBIENT_TRACKS.map((track) => {
                const Icon = TRACK_ICONS[track.id];
                const vol = ambient.volumes[track.id] ?? 0;
                const percent = Math.round(vol * 100);
                const isActive = ambient.isPlaying && vol > 0.01;

                return (
                  <div key={track.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleTrackQuick(track.id)}
                        className="flex items-center gap-2 min-w-0 text-left group"
                      >
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                            isActive
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="text-[12.5px] font-medium text-[var(--ink-primary)] block leading-tight">
                            {track.label}
                          </span>
                          <span className="text-[10.5px] text-[var(--ink-muted)] block leading-tight mt-0.5">
                            {track.subtitle}
                          </span>
                        </span>
                      </button>

                      <span
                        className={`font-mono-num text-[11px] w-9 text-right shrink-0 ${
                          isActive ? 'text-[var(--accent)] font-medium' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {percent}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={vol}
                      aria-label={`${track.label}音量`}
                      onChange={(e) => ambientSound.setVolume(track.id, Number(e.target.value))}
                      className="editorial-range w-full block"
                    />
                  </div>
                );
              })}
            </div>

            {/* Footer: Quick Chime Preview */}
            <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                结束提示音 ·{' '}
                <span className="text-[var(--ink-secondary)] font-medium">
                  {CHIME_LABELS[settings.chimeSound]}
                </span>
              </div>

              <button
                type="button"
                onClick={handlePreviewChime}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs transition-colors shrink-0 ${
                  previewPulse
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>试听</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
