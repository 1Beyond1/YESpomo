import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const hexColorRegex = /^#[0-9a-fA-F]{6}$/;

export const userSettingsPatchSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  accentPreset: z.enum(['terracotta', 'sage', 'rose', 'lavender', 'ocean', 'amber']).optional(),
  cardStyle: z.enum(['paper', 'frosted', 'minimal']).optional(),
  clockStyle: z.enum(['ring', 'editorial', 'flip']).optional(),
  clockFont: z.enum(['mono', 'serif', 'sans']).optional(),
  backgroundType: z.enum(['none', 'preset', 'custom']).optional(),
  backgroundPreset: z.string().trim().min(1).max(40).optional(),
  backgroundUrl: z.string().trim().max(300).nullable().optional(),
  backgroundBlur: z.number().min(0).max(24).optional(),
  backgroundDim: z.number().min(0).max(70).optional(),
  focusMinutes: z.number().int().min(1).max(240).optional(),
  shortBreakMinutes: z.number().int().min(1).max(60).optional(),
  longBreakMinutes: z.number().int().min(5).max(90).optional(),
  longBreakInterval: z.number().int().min(2).max(8).optional(),
  examMinutes: z.number().int().min(15).max(300).optional(),
  autoStartBreak: z.boolean().optional(),
  autoStartFocus: z.boolean().optional(),
  chimeSound: z.enum(['bowl', 'wood', 'piano', 'mute']).optional(),
  chimeVolume: z.number().min(0).max(1).optional(),
  enableNotifications: z.boolean().optional(),
  keepScreenAwake: z.boolean().optional(),
  showQuoteOnFocus: z.boolean().optional(),
  showTasksOnFocus: z.boolean().optional(),
  showPresetsOnFocus: z.boolean().optional(),
  showCountdownCard: z.boolean().optional(),
});

export const uploadWallpaperSchema = z.object({
  dataUrl: z
    .string()
    .min(32, '图片数据无效')
    .max(4_600_000, '图片体积过大，请压缩后再试')
    .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/, '仅支持 JPG / PNG / WebP 图片'),
});

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, '用户名至少 2 个字符')
    .max(24, '用户名最多 24 个字符')
    .regex(/^[a-zA-Z0-9_-]+$/, '用户名仅支持字母、数字、下划线和连字符'),
  email: z.string().trim().email('请输入有效的邮箱地址').max(120),
  password: z.string().min(6, '密码至少 6 位').max(72, '密码过长'),
  displayName: z.string().trim().min(1).max(32).optional(),
  examName: z.string().trim().min(1).max(40).optional(),
  examDate: z.string().regex(isoDateRegex, '日期格式应为 YYYY-MM-DD').optional(),
  targetSchool: z.string().trim().max(50).optional(),
  inviteCode: z.string().trim().max(64).optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, '请输入用户名或邮箱').max(120),
  password: z.string().min(1, '请输入密码').max(72),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1, '昵称不能为空').max(32).optional(),
  bio: z.string().trim().max(120).optional(),
  avatarColor: z.string().regex(hexColorRegex, '颜色格式不正确').optional(),
  examName: z.string().trim().min(1).max(40).optional(),
  examDate: z.string().regex(isoDateRegex, '日期格式应为 YYYY-MM-DD').optional(),
  targetSchool: z.string().trim().max(50).optional(),
  dailyGoalMinutes: z.number().int().min(30).max(960).optional(),
  settings: userSettingsPatchSchema.optional(),
});

export const createSubjectSchema = z.object({
  name: z.string().trim().min(1, '科目名称不能为空').max(24, '科目名称最多 24 字'),
  color: z.string().regex(hexColorRegex, '请选择有效的颜色').default('#D97757'),
  weeklyGoalMinutes: z.number().int().min(0).max(5000).default(480),
});

export const updateSubjectSchema = z.object({
  name: z.string().trim().min(1).max(24).optional(),
  color: z.string().regex(hexColorRegex).optional(),
  weeklyGoalMinutes: z.number().int().min(0).max(5000).optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  isArchived: z.boolean().optional(),
});

export const createTodoSchema = z.object({
  title: z.string().trim().min(1, '任务内容不能为空').max(120, '任务内容最多 120 字'),
  subjectId: z.string().trim().min(1).nullable().optional(),
  estimatedPomos: z.number().int().min(1).max(20).default(2),
  dueDate: z.string().regex(isoDateRegex).nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
});

export const updateTodoSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  subjectId: z.string().trim().min(1).nullable().optional(),
  estimatedPomos: z.number().int().min(1).max(20).optional(),
  completedPomos: z.number().int().min(0).max(100).optional(),
  isDone: z.boolean().optional(),
  dueDate: z.string().regex(isoDateRegex).nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export const createSessionSchema = z.object({
  clientId: z.string().trim().min(4).max(80).optional(),
  subjectId: z.string().trim().min(1).nullable().optional(),
  todoId: z.string().trim().min(1).nullable().optional(),
  mode: z.enum(['pomodoro', 'stopwatch', 'exam']).default('pomodoro'),
  phase: z.enum(['focus', 'short_break', 'long_break']).default('focus'),
  plannedSeconds: z.number().int().min(0).max(36000),
  actualSeconds: z.number().int().min(1).max(36000),
  status: z.enum(['completed', 'abandoned', 'manual']).default('completed'),
  note: z.string().trim().max(300).default(''),
  startedAt: z.string().min(10).max(40),
  endedAt: z.string().min(10).max(40),
  sessionDate: z.string().regex(isoDateRegex).optional(),
});

export const updateSessionSchema = z.object({
  subjectId: z.string().trim().min(1).nullable().optional(),
  note: z.string().trim().max(300).optional(),
});

export const heartbeatSchema = z.object({
  status: z.enum(['focusing', 'break', 'idle']),
  subjectName: z.string().trim().max(32).nullable().optional(),
  subjectColor: z.string().regex(hexColorRegex).nullable().optional(),
  taskTitle: z.string().trim().max(120).nullable().optional(),
  mode: z.enum(['pomodoro', 'stopwatch', 'exam']).nullable().optional(),
  startedAt: z.string().max(40).nullable().optional(),
  endsAt: z.string().max(40).nullable().optional(),
});

export const connectFriendSchema = z.object({
  friendCode: z
    .string()
    .trim()
    .min(4, '请输入有效的研友配对码')
    .max(20, '配对码格式不正确'),
});

export const createCompanionNoteSchema = z.object({
  toUserId: z.string().trim().min(1).nullable().optional(),
  content: z.string().trim().min(1, '寄语内容不能为空').max(200, '寄语最多 200 字'),
  moodTag: z.string().trim().max(16).default('加油打气'),
  noteDate: z.string().regex(isoDateRegex).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码').max(72),
  newPassword: z.string().min(6, '新密码至少 6 位').max(72, '密码过长'),
});

export const createCheerSchema = z.object({
  toUserId: z.string().trim().min(1, '请选择要互动的研友'),
  kind: z.enum(['tea', 'lamp', 'orange', 'clap']).default('tea'),
});
