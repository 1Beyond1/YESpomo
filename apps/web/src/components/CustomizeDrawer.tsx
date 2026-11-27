import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ImagePlus,
  Palette,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ACCENT_PRESETS,
  CARD_STYLE_OPTIONS,
  CLOCK_FONT_OPTIONS,
  CLOCK_STYLE_OPTIONS,
  DEFAULT_USER_SETTINGS,
  WALLPAPER_PRESETS,
  type UserSettings,
} from '@yespomo/shared';
import { api, ApiError } from '../lib/api';
import { compressWallpaperFile, getClockFontClass } from '../lib/appearance';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from '../store/useToastStore';

export interface CustomizeDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const CustomizeDrawer: React.FC<CustomizeDrawerProps> = ({ open, onClose }) => {
  const user = useAuthStore((s) => s.user);
  const patchSettings = useAuthStore((s) => s.patchSettings);
  const setUser = useAuthStore((s) => s.setUser);
  const settings = user?.settings ?? DEFAULT_USER_SETTINGS;

  const [uploading, setUploading] = useState(false);
  const [removingBg, setRemovingBg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<Partial<UserSettings>>({});

  const flushPendingPatch = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const toSend = pendingPatchRef.current;
    if (Object.keys(toSend).length === 0) return;
    pendingPatchRef.current = {};
    api.updateMe({ settings: toSend }).catch(() => undefined);
  };

  useEffect(() => {
    if (!open) {
      flushPendingPatch();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => () => flushPendingPatch(), []);

  const applyAndSync = (partial: Partial<UserSettings>, immediate = false) => {
    patchSettings(partial);
    pendingPatchRef.current = { ...pendingPatchRef.current, ...partial };
    if (immediate) {
      flushPendingPatch();
    } else {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      debounceRef.current = window.setTimeout(flushPendingPatch, 350);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const dataUrl = await compressWallpaperFile(file);
      const res = await api.uploadWallpaper(dataUrl);
      setUser(res.user);
      // Automatically switch to frosted card when user uploads a wallpaper if still on paper
      if (res.user.settings.cardStyle === 'paper') {
        applyAndSync({ cardStyle: 'frosted' }, true);
      }
      toast.success('DIY 壁纸已上传并云端同步至多端');
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error ? err.message : '壁纸上传失败，请重试';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCustomWallpaper = async () => {
    setRemovingBg(true);
    try {
      const res = await api.deleteWallpaper();
      setUser(res.user);
      toast.info('已移除自定义壁纸');
    } catch {
      toast.error('移除失败，请稍后重试');
    } finally {
      setRemovingBg(false);
    }
  };

  const handleResetDefaults = () => {
    const resetPatch: Partial<UserSettings> = {
      accentPreset: 'terracotta',
      cardStyle: 'paper',
      clockStyle: 'ring',
      clockFont: 'mono',
      backgroundType: 'none',
      backgroundBlur: 6,
      backgroundDim: 16,
      showQuoteOnFocus: true,
      showTasksOnFocus: true,
      showPresetsOnFocus: true,
      showCountdownCard: true,
    };
    applyAndSync(resetPatch, true);
    toast.success('已恢复默认 Claude 温润纸感外观');
  };

  const hasCustomUrl = Boolean(settings.backgroundUrl);
  const showBgSliders =
    settings.backgroundType === 'preset' ||
    (settings.backgroundType === 'custom' && hasCustomUrl);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[65] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="外观与组件定制"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1F1E1D]/30 dark:bg-black/55 backdrop-blur-[1px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 w-full max-w-[392px] h-dvh bg-[var(--bg-surface)] border-l border-[var(--border-hairline)] shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2 text-[var(--ink-primary)]">
                  <Palette className="w-4 h-4 text-[var(--accent)]" />
                  书桌外观与组件定制
                </h2>
                <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5">
                  实时预览，所有选择自动云端同步到多端
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭定制抽屉"
                className="p-2 rounded-xl border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Customization Controls */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              {/* 1. DIY Wallpaper & Presets */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--ink-primary)] tracking-wide">
                    DIY 背景与氛围壁纸
                  </h3>
                  <button
                    type="button"
                    onClick={() => applyAndSync({ backgroundType: 'none' }, true)}
                    className={`text-[11px] px-2 py-0.5 rounded-md transition-colors ${
                      settings.backgroundType === 'none'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    纯净纸面
                  </button>
                </div>

                {/* Upload Custom Photo Row */}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs font-medium text-[var(--ink-primary)] transition-colors disabled:opacity-55"
                  >
                    <ImagePlus className="w-4 h-4" />
                    {uploading ? '正在压缩并云端同步…' : hasCustomUrl ? '更换我的 DIY 壁纸' : '上传本地图片作为壁纸'}
                  </button>

                  {hasCustomUrl && (
                    <button
                      type="button"
                      disabled={removingBg}
                      onClick={() => void handleDeleteCustomWallpaper()}
                      title="删除自定义壁纸"
                      aria-label="删除自定义壁纸"
                      className="p-2.5 rounded-xl border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--clay)] hover:bg-[var(--clay-soft)] transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Custom Thumbnail Pill if uploaded */}
                {hasCustomUrl && settings.backgroundUrl && (
                  <button
                    type="button"
                    onClick={() => applyAndSync({ backgroundType: 'custom' }, true)}
                    className={`w-full flex items-center gap-3 p-2 rounded-xl border text-left transition-colors ${
                      settings.backgroundType === 'custom'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <img
                      src={settings.backgroundUrl}
                      alt="自定义壁纸预览"
                      className="w-12 h-9 rounded-lg object-cover border border-[var(--border-hairline)] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[var(--ink-primary)]">我的 DIY 壁纸</div>
                      <div className="text-[10.5px] text-[var(--ink-muted)]">已云端保存 · 多端自动同步</div>
                    </div>
                    {settings.backgroundType === 'custom' && (
                      <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    )}
                  </button>
                )}

                {/* 6 Curated Atmospheric Presets */}
                <div className="grid grid-cols-3 gap-2">
                  {WALLPAPER_PRESETS.map((wp) => {
                    const active =
                      settings.backgroundType === 'preset' && settings.backgroundPreset === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => {
                          const patch: Partial<UserSettings> = {
                            backgroundType: 'preset',
                            backgroundPreset: wp.id,
                          };
                          if (settings.cardStyle === 'paper') {
                            patch.cardStyle = 'frosted';
                          }
                          applyAndSync(patch, true);
                        }}
                        className={`group rounded-xl overflow-hidden border text-left transition-all ${
                          active
                            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25'
                            : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div
                          className="h-12 w-full relative"
                          style={{ background: wp.previewGradient }}
                        >
                          {active && (
                            <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="px-2 py-1.5 bg-[var(--bg-canvas)]">
                          <div className="text-[11px] font-medium text-[var(--ink-primary)] truncate">
                            {wp.name}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Background Blur & Legibility Dim Sliders */}
                {showBgSliders && (
                  <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-3">
                    <div>
                      <div className="flex justify-between text-[11.5px] mb-1.5">
                        <span className="text-[var(--ink-secondary)]">壁纸柔焦模糊</span>
                        <span className="font-mono-num text-[var(--ink-primary)]">
                          {Math.round(settings.backgroundBlur)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        step={1}
                        value={settings.backgroundBlur}
                        onChange={(e) => applyAndSync({ backgroundBlur: Number(e.target.value) })}
                        className="w-full editorial-range"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11.5px] mb-1.5">
                        <span className="text-[var(--ink-secondary)]">护眼柔光遮罩（文字更清晰）</span>
                        <span className="font-mono-num text-[var(--ink-primary)]">
                          {Math.round(settings.backgroundDim)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={70}
                        step={2}
                        value={settings.backgroundDim}
                        onChange={(e) => applyAndSync({ backgroundDim: Number(e.target.value) })}
                        className="w-full editorial-range"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* 2. Clock Component Variant */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--ink-primary)] tracking-wide">
                  主时钟组件样式
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {CLOCK_STYLE_OPTIONS.map((opt) => {
                    const active = settings.clockStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => applyAndSync({ clockStyle: opt.id }, true)}
                        className={`p-2.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-medium text-[var(--ink-primary)]">
                          {opt.label}
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Clock Font Family */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--ink-primary)] tracking-wide">
                  时钟数字字体
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {CLOCK_FONT_OPTIONS.map((opt) => {
                    const active = settings.clockFont === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => applyAndSync({ clockFont: opt.id }, true)}
                        className={`py-2.5 px-2 rounded-xl border text-center transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div
                          className={`${getClockFontClass(opt.id)} text-base font-medium text-[var(--ink-primary)]`}
                        >
                          {opt.sample}
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)] mt-0.5">
                          {opt.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 4. Card Surface Material */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--ink-primary)] tracking-wide">
                  卡片材质风格
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {CARD_STYLE_OPTIONS.map((opt) => {
                    const active = settings.cardStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => applyAndSync({ cardStyle: opt.id }, true)}
                        className={`p-2.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-medium text-[var(--ink-primary)]">
                          {opt.label}
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 5. Accent Theme Palette */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--ink-primary)] tracking-wide">
                  专属主题强调色
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {ACCENT_PRESETS.map((p) => {
                    const active = settings.accentPreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyAndSync({ accentPreset: p.id }, true)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--ink-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.light }}
                        />
                        <span className="truncate">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 6. Focus Desk Module Toggles */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--ink-primary)] tracking-wide">
                  专注页组件显示
                </h3>
                <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-2.5 text-xs">
                  {(
                    [
                      { key: 'showQuoteOnFocus', label: '顶部每日寄语 / 语录横幅' },
                      { key: 'showPresetsOnFocus', label: '番茄快捷时长芯片（25/5、50/10…）' },
                      { key: 'showTasksOnFocus', label: '下方「当前聚焦任务」清单栏' },
                      { key: 'showCountdownCard', label: '侧栏「考研倒计时与今日目标」卡片' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <span className="text-[var(--ink-secondary)]">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settings[item.key])}
                        onChange={(e) => applyAndSync({ [item.key]: e.target.checked }, true)}
                        className="w-4 h-4 accent-[var(--accent)]"
                      />
                    </label>
                  ))}
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                恢复默认纸感
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition-colors"
              >
                完成
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
