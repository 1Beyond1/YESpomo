import { useEffect } from 'react';
import {
  ACCENT_PRESETS,
  DEFAULT_USER_SETTINGS,
  type ClockFont,
  type UserSettings,
} from '@yespomo/shared';
import { useAuthStore } from '../store/useAuthStore';
import { useTheme } from './theme';

export function applyAppearanceToDom(settings: UserSettings, isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const preset =
    ACCENT_PRESETS.find((p) => p.id === settings.accentPreset) ?? ACCENT_PRESETS[0]!;

  root.style.setProperty('--accent', isDark ? preset.dark : preset.light);
  root.style.setProperty('--accent-hover', isDark ? preset.darkHover : preset.lightHover);
  root.style.setProperty('--accent-soft', isDark ? preset.darkSoft : preset.lightSoft);

  root.dataset.cardStyle = settings.cardStyle || 'paper';
  const hasBg =
    settings.backgroundType === 'preset' ||
    (settings.backgroundType === 'custom' && Boolean(settings.backgroundUrl));
  root.dataset.hasBg = hasBg ? '1' : '0';
}

export function getClockFontClass(font: ClockFont = 'mono'): string {
  if (font === 'serif') return 'font-serif-editorial tabular-nums';
  if (font === 'sans') return 'font-sans tabular-nums';
  return 'font-mono-num';
}

export function useAppearanceSync(): void {
  const settings = useAuthStore((s) => s.user?.settings) ?? DEFAULT_USER_SETTINGS;
  const { isDark } = useTheme();

  useEffect(() => {
    applyAppearanceToDom(settings, isDark);
  }, [
    settings.accentPreset,
    settings.cardStyle,
    settings.backgroundType,
    settings.backgroundUrl,
    isDark,
  ]);
}

/**
 * Resize and compress a user-selected image file on an offscreen Canvas
 * so wallpapers upload quickly and look razor-sharp across laptop / iPad / phone.
 */
export async function compressWallpaperFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件（JPG / PNG / WebP）');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('原始图片不能超过 20MB');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败，请换一张重试'));
      el.src = objectUrl;
    });

    const maxDim = 1920;
    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;
    if (targetW > maxDim || targetH > maxDim) {
      const scale = Math.min(maxDim / targetW, maxDim / targetH);
      targetW = Math.max(1, Math.round(targetW * scale));
      targetH = Math.max(1, Math.round(targetH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器画布不可用');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP when supported, fallback cleanly to JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }

    // If still larger than 2.4MB base64, gently lower quality
    if (dataUrl.length > 3_200_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
