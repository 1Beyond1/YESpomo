export type ThemePreference = 'light' | 'dark' | 'system';

export type CardStyle = 'paper' | 'frosted' | 'minimal';

export type ClockStyle = 'ring' | 'editorial' | 'flip';

export type ClockFont = 'mono' | 'serif' | 'sans';

export type AccentPresetId = 'terracotta' | 'sage' | 'rose' | 'lavender' | 'ocean' | 'amber';

export type BackgroundType = 'none' | 'preset' | 'custom';

export type TimerMode = 'pomodoro' | 'stopwatch' | 'exam';

export type TimerPhase = 'focus' | 'short_break' | 'long_break';

export type ChimeSound = 'bowl' | 'wood' | 'piano' | 'mute';

export type AmbientTrack = 'rain' | 'brown' | 'fire' | 'pink';

export type SessionStatus = 'completed' | 'abandoned' | 'manual';

export type PresenceStatus = 'focusing' | 'break' | 'idle';

export type TodoPriority = 1 | 2 | 3;

export interface UserSettings {
  theme: ThemePreference;
  accentPreset: AccentPresetId;
  cardStyle: CardStyle;
  clockStyle: ClockStyle;
  clockFont: ClockFont;
  backgroundType: BackgroundType;
  backgroundPreset: string;
  backgroundUrl: string | null;
  backgroundBlur: number; // 0..24 px
  backgroundDim: number; // 0..70 %
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  examMinutes: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
  chimeSound: ChimeSound;
  chimeVolume: number;
  enableNotifications: boolean;
  keepScreenAwake: boolean;
  showQuoteOnFocus: boolean;
  showTasksOnFocus: boolean;
  showPresetsOnFocus: boolean;
  showCountdownCard: boolean;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  friendCode: string;
  examName: string;
  examDate: string; // YYYY-MM-DD
  targetSchool: string;
  dailyGoalMinutes: number;
  settings: UserSettings;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface HealthResponse {
  ok: boolean;
  version: string;
  inviteRequired: boolean;
  demoEnabled: boolean;
}

export interface SubjectItem {
  id: string;
  name: string;
  color: string;
  weeklyGoalMinutes: number;
  sortOrder: number;
  isArchived: boolean;
  todayMinutes: number;
  weekMinutes: number;
  totalMinutes: number;
}

export interface TodoItem {
  id: string;
  subjectId: string | null;
  subjectName: string | null;
  subjectColor: string | null;
  title: string;
  estimatedPomos: number;
  completedPomos: number;
  isDone: boolean;
  dueDate: string | null;
  priority: TodoPriority;
  sortOrder: number;
  completedAt: string | null;
  createdAt: string;
}

export interface FocusSessionItem {
  id: string;
  clientId: string | null;
  subjectId: string | null;
  subjectName: string | null;
  subjectColor: string | null;
  todoId: string | null;
  todoTitle: string | null;
  mode: TimerMode;
  phase: TimerPhase;
  plannedSeconds: number;
  actualSeconds: number;
  status: SessionStatus;
  note: string;
  startedAt: string;
  endedAt: string;
  sessionDate: string; // YYYY-MM-DD
}

export interface HeatmapDay {
  date: string;
  minutes: number;
  sessions: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface SubjectStatItem {
  subjectId: string | null;
  name: string;
  color: string;
  minutes: number;
  sessions: number;
  ratio: number; // 0..100
}

export interface DailyTrendItem {
  date: string;
  label: string;
  minutes: number;
  sessions: number;
}

export interface HourlyStatItem {
  hour: number; // 0..23
  minutes: number;
  sessions: number;
}

export interface StudyQuote {
  text: string;
  subtext?: string;
  author: string;
}

export interface ExamCountdown {
  examName: string;
  examDate: string;
  targetSchool: string;
  daysLeft: number;
}

export interface WeeklyInsight {
  prevWeekMinutes: number;
  weekDeltaMinutes: number;
  dailyAverageMinutes: number;
  goalHitDays7d: number;
  suggestion: string;
}

export interface StatsOverviewResponse {
  todayDate: string;
  todayMinutes: number;
  todaySessions: number;
  dailyGoalMinutes: number;
  weekMinutes: number;
  totalMinutes: number;
  totalSessions: number;
  streakDays: number;
  longestStreak: number;
  totalStudyDays: number;
  examCountdown: ExamCountdown;
  weeklyInsight: WeeklyInsight;
  heatmap: HeatmapDay[];
  subjectBreakdown: SubjectStatItem[];
  todaySubjectBreakdown: SubjectStatItem[];
  dailyTrend: DailyTrendItem[];
  hourlyDistribution: HourlyStatItem[];
  recentQuote: StudyQuote;
}

export interface PresenceItem {
  status: PresenceStatus;
  subjectName: string | null;
  subjectColor: string | null;
  taskTitle: string | null;
  mode: TimerMode | null;
  startedAt: string | null;
  endsAt: string | null;
  updatedAt: string | null;
  isOnline: boolean;
}

export interface CompanionFriend {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  targetSchool: string;
  bio: string;
  todayMinutes: number;
  todaySessions: number;
  streakDays: number;
  presence: PresenceItem;
}

export interface CompanionNoteItem {
  id: string;
  fromUserId: string;
  fromDisplayName: string;
  fromAvatarColor: string;
  toUserId: string | null;
  toDisplayName: string | null;
  content: string;
  moodTag: string;
  noteDate: string;
  createdAt: string;
  isMine: boolean;
}

export type CheerKind = 'tea' | 'lamp' | 'orange' | 'clap';

export interface CompanionCheerItem {
  id: string;
  fromUserId: string;
  fromDisplayName: string;
  fromAvatarColor: string;
  toUserId: string;
  toDisplayName: string;
  kind: CheerKind;
  label: string;
  createdAt: string;
  isIncoming: boolean;
}

export interface CompanionOverviewResponse {
  myFriendCode: string;
  myPresence: PresenceItem;
  myTodayMinutes: number;
  myTodaySessions: number;
  myStreakDays: number;
  friends: CompanionFriend[];
  notes: CompanionNoteItem[];
  pinnedNote: CompanionNoteItem | null;
  recentCheers: CompanionCheerItem[];
  todayReceivedCheers: number;
}

export interface ExportedUserBackup {
  exportedAt: string;
  appVersion: string;
  profile: UserProfile;
  subjects: SubjectItem[];
  todos: TodoItem[];
  sessions: FocusSessionItem[];
  notes: CompanionNoteItem[];
}
