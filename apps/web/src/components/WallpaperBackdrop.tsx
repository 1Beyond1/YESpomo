import React, { useMemo } from 'react';
import { DEFAULT_USER_SETTINGS, WALLPAPER_PRESETS } from '@yespomo/shared';
import { useAuthStore } from '../store/useAuthStore';
import { useTheme } from '../lib/theme';

interface WallpaperBackdropProps {
  /** Optional class override (e.g., inside fullscreen clock) */
  zIndexClass?: string;
}

export const WallpaperBackdrop: React.FC<WallpaperBackdropProps> = ({
  zIndexClass = 'z-0',
}) => {
  const settings = useAuthStore((s) => s.user?.settings) ?? DEFAULT_USER_SETTINGS;
  const { isDark } = useTheme();

  const preset = useMemo(
    () =>
      WALLPAPER_PRESETS.find((p) => p.id === settings.backgroundPreset) ??
      WALLPAPER_PRESETS[0]!,
    [settings.backgroundPreset]
  );

  const isPreset = settings.backgroundType === 'preset';
  const isCustom = settings.backgroundType === 'custom' && Boolean(settings.backgroundUrl);

  if (!isPreset && !isCustom) {
    return null;
  }

  const blurPx = Math.max(0, Math.min(24, settings.backgroundBlur ?? 6));
  const dimPct = Math.max(0, Math.min(70, settings.backgroundDim ?? 16)) / 100;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 ${zIndexClass} pointer-events-none overflow-hidden select-none`}
    >
      {isCustom && settings.backgroundUrl ? (
        <div
          className="absolute inset-0 bg-cover bg-center transition-all duration-300"
          style={{
            backgroundImage: `url("${settings.backgroundUrl}")`,
            filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
            transform: blurPx > 0 ? 'scale(1.06)' : 'scale(1)',
          }}
        />
      ) : (
        <div
          className="absolute inset-0 transition-all duration-300"
          style={{
            background: preset.canvasStyle,
            filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
            transform: blurPx > 0 ? 'scale(1.06)' : 'scale(1)',
          }}
        />
      )}

      {/* Adaptive legibility veil: protects high-contrast typography on any uploaded photo */}
      <div
        className="absolute inset-0 transition-colors duration-200"
        style={{
          backgroundColor: isDark
            ? `rgba(18, 17, 15, ${Math.min(0.84, 0.22 + dimPct * 0.85)})`
            : `rgba(250, 249, 245, ${Math.min(0.78, 0.08 + dimPct * 0.85)})`,
        }}
      />
    </div>
  );
};
