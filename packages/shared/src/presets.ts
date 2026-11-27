import type { UserSettings } from './types.js';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'light',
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
};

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
