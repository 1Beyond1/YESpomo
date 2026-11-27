import type { AccentPresetId, CardStyle, ClockFont, ClockStyle, UserSettings } from './types.js';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'light',
  accentPreset: 'terracotta',
  cardStyle: 'paper',
  clockStyle: 'ring',
  clockFont: 'mono',
  backgroundType: 'none',
  backgroundPreset: 'warm-sunlight',
  backgroundUrl: null,
  backgroundBlur: 6,
  backgroundDim: 16,
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 20,
  longBreakInterval: 4,
  examMinutes: 180,
  autoStartBreak: false,
  autoStartFocus: false,
  chimeSound: 'bowl',
  chimeVolume: 0.72,
  enableNotifications: true,
  keepScreenAwake: true,
  showQuoteOnFocus: true,
  showTasksOnFocus: true,
  showPresetsOnFocus: true,
  showCountdownCard: true,
};

export interface AccentPresetOption {
  id: AccentPresetId;
  name: string;
  light: string;
  lightHover: string;
  lightSoft: string;
  dark: string;
  darkHover: string;
  darkSoft: string;
}

export const ACCENT_PRESETS: AccentPresetOption[] = [
  {
    id: 'terracotta',
    name: '陶土橙',
    light: '#D97757',
    lightHover: '#C46344',
    lightSoft: 'rgba(217, 119, 87, 0.12)',
    dark: '#DE8465',
    darkHover: '#E7967A',
    darkSoft: 'rgba(222, 132, 101, 0.16)',
  },
  {
    id: 'sage',
    name: '鼠尾草绿',
    light: '#3D6B59',
    lightHover: '#305748',
    lightSoft: 'rgba(61, 107, 89, 0.12)',
    dark: '#6CA68E',
    darkHover: '#7EB79F',
    darkSoft: 'rgba(108, 166, 142, 0.16)',
  },
  {
    id: 'rose',
    name: '烟粉玫瑰',
    light: '#C26D7A',
    lightHover: '#AD5A67',
    lightSoft: 'rgba(194, 109, 122, 0.13)',
    dark: '#DC8B98',
    darkHover: '#E69EA9',
    darkSoft: 'rgba(220, 139, 152, 0.17)',
  },
  {
    id: 'lavender',
    name: '暮雾香芋',
    light: '#7C6A99',
    lightHover: '#685784',
    lightSoft: 'rgba(124, 106, 153, 0.13)',
    dark: '#A492C2',
    darkHover: '#B5A4D0',
    darkSoft: 'rgba(164, 146, 194, 0.17)',
  },
  {
    id: 'ocean',
    name: '雾海青蓝',
    light: '#4B6D8A',
    lightHover: '#3C5A73',
    lightSoft: 'rgba(75, 109, 138, 0.13)',
    dark: '#7BA2C4',
    darkHover: '#8FB2D1',
    darkSoft: 'rgba(123, 162, 196, 0.17)',
  },
  {
    id: 'amber',
    name: '焦糖琥珀',
    light: '#B3772A',
    lightHover: '#9A6420',
    lightSoft: 'rgba(179, 119, 42, 0.13)',
    dark: '#D69C4E',
    darkHover: '#E0AC66',
    darkSoft: 'rgba(214, 156, 78, 0.16)',
  },
];

export const CARD_STYLE_OPTIONS: { id: CardStyle; label: string; desc: string }[] = [
  { id: 'paper', label: '经典纸卡', desc: '温润实色纸面，专注沉静' },
  { id: 'frosted', label: '轻盈磨砂', desc: '柔和半透毛玻璃，绝配壁纸' },
  { id: 'minimal', label: '极简轻框', desc: '通透留白，突出背景画布' },
];

export const CLOCK_STYLE_OPTIONS: { id: ClockStyle; label: string; desc: string }[] = [
  { id: 'ring', label: '机械表盘环', desc: '60 刻度细环与柔和光晕' },
  { id: 'editorial', label: '封面大数字', desc: '无环大字号与细长进度条' },
  { id: 'flip', label: '复古翻页钟', desc: '经典分段翻页桌面卡片' },
];

export const CLOCK_FONT_OPTIONS: { id: ClockFont; label: string; sample: string }[] = [
  { id: 'mono', label: '现代等宽', sample: '50:00' },
  { id: 'serif', label: '文艺衬线', sample: '50:00' },
  { id: 'sans', label: '清爽无衬线', sample: '50:00' },
];

export interface WallpaperPreset {
  id: string;
  name: string;
  subtitle: string;
  tone: 'light' | 'dark';
  previewGradient: string;
  canvasStyle: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'ocean-glass',
    name: '晴空琉璃',
    subtitle: '澄澈天青 · iOS 液态光感',
    tone: 'light',
    previewGradient: 'linear-gradient(135deg, #d8ecff 0%, #9cd4f6 42%, #f4d8c8 100%)',
    canvasStyle:
      'radial-gradient(circle at 18% 20%, rgba(112, 198, 255, 0.78) 0%, transparent 48%), radial-gradient(circle at 82% 24%, rgba(246, 189, 152, 0.72) 0%, transparent 46%), radial-gradient(circle at 72% 82%, rgba(129, 212, 232, 0.72) 0%, transparent 52%), radial-gradient(circle at 22% 84%, rgba(255, 224, 198, 0.75) 0%, transparent 48%), linear-gradient(145deg, #eaf4fc 0%, #dbeaf7 48%, #f4ebe3 100%)',
  },
  {
    id: 'warm-sunlight',
    name: '午后暖阳',
    subtitle: '陶土金光 · 图书馆窗边',
    tone: 'light',
    previewGradient: 'linear-gradient(135deg, #f8e5cf 0%, #e9a984 52%, #f4efe6 100%)',
    canvasStyle:
      'radial-gradient(circle at 20% 18%, rgba(235, 146, 102, 0.62) 0%, transparent 48%), radial-gradient(circle at 84% 26%, rgba(245, 206, 145, 0.75) 0%, transparent 48%), radial-gradient(circle at 64% 84%, rgba(217, 119, 87, 0.42) 0%, transparent 50%), radial-gradient(circle at 16% 80%, rgba(242, 224, 197, 0.85) 0%, transparent 50%), linear-gradient(140deg, #faf3e8 0%, #f3e2cf 55%, #f7efe4 100%)',
  },
  {
    id: 'misty-sage',
    name: '林间晨雾',
    subtitle: '鼠尾草绿 · 清新护眼',
    tone: 'light',
    previewGradient: 'linear-gradient(135deg, #d7eadf 0%, #8ec2ae 52%, #e6efe9 100%)',
    canvasStyle:
      'radial-gradient(circle at 22% 22%, rgba(102, 178, 150, 0.62) 0%, transparent 48%), radial-gradient(circle at 80% 24%, rgba(168, 212, 204, 0.72) 0%, transparent 46%), radial-gradient(circle at 74% 82%, rgba(231, 198, 156, 0.48) 0%, transparent 48%), radial-gradient(circle at 18% 80%, rgba(132, 189, 166, 0.54) 0%, transparent 50%), linear-gradient(145deg, #edf5f0 0%, #dcece4 50%, #f0f4ec 100%)',
  },
  {
    id: 'kyoto-dusk',
    name: '暮色晚霞',
    subtitle: '柔粉丁香 · 浪漫落日',
    tone: 'light',
    previewGradient: 'linear-gradient(135deg, #f7d5d2 0%, #d3bce8 52%, #f4c7a4 100%)',
    canvasStyle:
      'radial-gradient(circle at 22% 22%, rgba(240, 157, 149, 0.66) 0%, transparent 48%), radial-gradient(circle at 80% 26%, rgba(186, 159, 232, 0.66) 0%, transparent 48%), radial-gradient(circle at 68% 82%, rgba(244, 186, 134, 0.68) 0%, transparent 52%), radial-gradient(circle at 20% 80%, rgba(219, 181, 224, 0.56) 0%, transparent 48%), linear-gradient(145deg, #f9ecef 0%, #eee4f6 52%, #f9ece0 100%)',
  },
  {
    id: 'amber-study',
    name: '暖灯夜读',
    subtitle: '焦糖琥珀 · 暗夜书桌',
    tone: 'dark',
    previewGradient: 'linear-gradient(135deg, #2d221b 0%, #7d472e 50%, #191715 100%)',
    canvasStyle:
      'radial-gradient(circle at 22% 22%, rgba(217, 119, 87, 0.52) 0%, transparent 46%), radial-gradient(circle at 78% 28%, rgba(196, 138, 68, 0.42) 0%, transparent 48%), radial-gradient(circle at 66% 84%, rgba(124, 72, 54, 0.48) 0%, transparent 50%), radial-gradient(circle at 18% 82%, rgba(88, 66, 56, 0.48) 0%, transparent 48%), linear-gradient(145deg, #1b1815 0%, #261d17 52%, #151412 100%)',
  },
  {
    id: 'aurora-night',
    name: '极光静夜',
    subtitle: '深靛翡翠 · 沉浸星空',
    tone: 'dark',
    previewGradient: 'linear-gradient(135deg, #141e30 0%, #2c6e72 52%, #3d2c5e 100%)',
    canvasStyle:
      'radial-gradient(circle at 20% 22%, rgba(76, 186, 178, 0.48) 0%, transparent 46%), radial-gradient(circle at 80% 24%, rgba(126, 102, 214, 0.48) 0%, transparent 48%), radial-gradient(circle at 70% 82%, rgba(64, 134, 198, 0.44) 0%, transparent 50%), radial-gradient(circle at 18% 84%, rgba(217, 119, 87, 0.28) 0%, transparent 46%), linear-gradient(145deg, #111622 0%, #172330 52%, #191526 100%)',
  },
];

export interface SubjectPreset {
  name: string;
  color: string;
  weeklyGoalMinutes: number;
}

export const DEFAULT_KAOYAN_SUBJECTS: SubjectPreset[] = [
  { name: '数学', color: '#D97757', weeklyGoalMinutes: 900 },
  { name: '英语', color: '#3D6B59', weeklyGoalMinutes: 480 },
  { name: '专业课', color: '#4B6782', weeklyGoalMinutes: 900 },
  { name: '政治', color: '#B84A39', weeklyGoalMinutes: 360 },
];

export const SUBJECT_COLOR_PALETTE: { name: string; hex: string }[] = [
  { name: '陶土橙', hex: '#D97757' },
  { name: '鼠尾草绿', hex: '#3D6B59' },
  { name: '暮蓝灰', hex: '#4B6782' },
  { name: '朱砂陶红', hex: '#B84A39' },
  { name: '赭石暖棕', hex: '#B3772A' },
  { name: '藕荷黛紫', hex: '#7A6388' },
  { name: '青苔灰绿', hex: '#5E7A6A' },
  { name: '暖炭深灰', hex: '#6B6862' },
];

export const AVATAR_COLOR_PALETTE: string[] = [
  '#D97757',
  '#3D6B59',
  '#4B6782',
  '#B3772A',
  '#7A6388',
  '#B84A39',
];

export interface FocusPresetChip {
  id: string;
  label: string;
  subtitle: string;
  focusMinutes: number;
  shortBreakMinutes: number;
}

export const POMODORO_PRESETS: FocusPresetChip[] = [
  { id: 'classic', label: '25 / 5', subtitle: '轻量热身', focusMinutes: 25, shortBreakMinutes: 5 },
  { id: 'kaoyan', label: '50 / 10', subtitle: '考研刷题', focusMinutes: 50, shortBreakMinutes: 10 },
  { id: 'deep', label: '45 / 10', subtitle: '课堂节奏', focusMinutes: 45, shortBreakMinutes: 10 },
  { id: 'sprint', label: '90 / 15', subtitle: '深度攻坚', focusMinutes: 90, shortBreakMinutes: 15 },
];

export const EXAM_PRESETS: { label: string; minutes: number; desc: string }[] = [
  { label: '180 分钟', minutes: 180, desc: '全真初试模考（数/英/政/专业课）' },
  { label: '120 分钟', minutes: 120, desc: '专项套卷限时训练' },
  { label: '90 分钟', minutes: 90, desc: '英语阅读 + 写作冲刺' },
];

export const MOOD_TAGS: string[] = ['加油打气', '温柔陪伴', '一起上岸', '注意休息', '今日夸夸'];

export interface CheerPreset {
  kind: 'tea' | 'lamp' | 'orange' | 'clap';
  emoji: string;
  shortLabel: string;
  message: string;
}

export const CHEER_PRESETS: CheerPreset[] = [
  { kind: 'tea', emoji: '☕', shortLabel: '递杯热茶', message: '给你递了一杯温热好茶，慢慢学不着急' },
  { kind: 'lamp', emoji: '🕯️', shortLabel: '点亮台灯', message: '在另一边陪你点亮了一盏暖灯' },
  { kind: 'orange', emoji: '🍊', shortLabel: '提醒休息', message: '番茄结束后记得远眺喝水、放松肩颈' },
  { kind: 'clap', emoji: '✨', shortLabel: '隔空加油', message: '隔空轻拍加油，稳住节奏一定上岸' },
];
