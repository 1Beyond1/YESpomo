/**
 * Format a Date into local YYYY-MM-DD string.
 */
export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Compute days left until examDate (YYYY-MM-DD) from todayDate (YYYY-MM-DD).
 * Returns 0 if examDate is today or in the past.
 */
export function computeDaysLeft(examDate: string, todayDate: string = formatLocalDate()): number {
  const [ey, em, ed] = examDate.split('-').map(Number);
  const [ty, tm, td] = todayDate.split('-').map(Number);
  if (!ey || !em || !ed || !ty || !tm || !td) return 0;
  const examUtc = Date.UTC(ey, em - 1, ed);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const diff = Math.ceil((examUtc - todayUtc) / 86_400_000);
  return Math.max(0, diff);
}

/**
 * Compute default next graduate entrance exam date (3rd Saturday of December).
 * If less than 10 days away, roll to next year's exam.
 */
export function getDefaultKaoyanExam(now: Date = new Date()): {
  examName: string;
  examDate: string;
} {
  const getThirdSaturdayOfDecember = (year: number): Date => {
    const dec1 = new Date(year, 11, 1);
    const dayOfWeek = dec1.getDay(); // 0=Sun ... 6=Sat
    const firstSat = 1 + ((6 - dayOfWeek + 7) % 7);
    const thirdSat = firstSat + 14;
    return new Date(year, 11, thirdSat);
  };

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let year = today.getFullYear();
  let candidate = getThirdSaturdayOfDecember(year);
  if ((candidate.getTime() - today.getTime()) / 86_400_000 < 10) {
    year += 1;
    candidate = getThirdSaturdayOfDecember(year);
  }
  const examYearLabel = year + 1; // e.g., Dec 2026 exam is "2027 硕士研究生初试"
  return {
    examName: `${examYearLabel} 考研初试`,
    examDate: formatLocalDate(candidate),
  };
}

/**
 * Format duration minutes nicely in Chinese, e.g. "2小时 35分" or "45 分钟".
 */
export function formatMinutesZh(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) return `${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分`;
}

/**
 * Format seconds into MM:SS or HH:MM:SS for display.
 */
export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}
