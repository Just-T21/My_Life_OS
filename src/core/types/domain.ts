export type HabitType = 'boolean' | 'numeric' | 'duration' | 'negative';

export type HabitKind = 'habit' | 'one_time';

export type ScheduleType =
  | 'daily'
  | 'specific_days'
  | 'weekly_count'
  | 'one_time'
  | 'custom';

export type HabitStatus = 'active' | 'paused';

export type CheckInStatus =
  | 'completed'
  | 'partial'
  | 'skipped'
  | 'incomplete'
  | 'unlogged';

export type HabitCategory =
  | 'worship'
  | 'health'
  | 'fitness'
  | 'learning'
  | 'reading'
  | 'productivity'
  | 'self_care'
  | 'sleep'
  | 'relationships'
  | 'other';

export type ThemeMode = 'light' | 'dark';
export type AccentPalette = 'teal' | 'indigo' | 'emerald' | 'amber' | 'rose';
export type FontPreference = 'ibm' | 'cairo' | 'tajawal';
export type TimeFormat = '12h' | '24h';
export type IntelligenceMode = 'classic' | 'patterns' | 'ai' | 'full';
export type DashboardMode = 'simple' | 'detailed';
export type SortMode = 'manual' | 'time';
export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerTiming = 'on_time' | 'late';
export type PrayerCongregation = 'congregation' | 'solo';

export type PrayerCatchupResolution =
  | {
      type: 'completed';
      timing: PrayerTiming;
      congregation?: PrayerCongregation;
    }
  | { type: 'missed' };
export type MoodLevel = 'great' | 'good' | 'neutral' | 'stressed' | 'tired';
export type DayPeriodKey = 'morning' | 'afternoon' | 'evening';

export interface DailyReview {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  bedTime?: string;
  /** HH:mm */
  wakeTime?: string;
  /** Computed automatically from bedTime and wakeTime */
  sleepHours?: number;
  overallMood?: MoodLevel;
  moodPeriods?: Partial<Record<DayPeriodKey, MoodLevel>>;
  /** User's subjective rating 1..10 */
  selfRating?: number;
  reflectionNote?: string;
  updatedAt: string;
}

export const DAILY_REVIEW_HABIT_ID = '__daily_review__';
export const AI_COOLDOWN_HABIT_ID = '__ai_analyst_cooldown__';
export type PrayerCityId =
  | 'cairo'
  | 'alexandria'
  | 'mansoura'
  | 'asyut'
  | 'makkah'
  | 'madinah'
  | 'riyadh'
  | 'dubai'
  | 'amman'
  | 'kuwait';

export interface DashboardWidgetConfig {
  id: 'summary' | 'streaks' | 'charts' | 'weekly_monthly' | 'top_bottom' | 'period_comparison';
  label: string;
  visible: boolean;
  order: number;
}

export interface Habit {
  id: string;
  title: string;
  description: string;
  kind: HabitKind;
  type: HabitType;
  category: HabitCategory;
  icon: string;
  color: string;
  targetValue: number;
  targetUnit: string;
  scheduleType: ScheduleType;
  /** 0 = Sunday .. 6 = Saturday */
  scheduleDays: number[];
  /** Target times per week when scheduleType === 'weekly_count' */
  weeklyTarget: number;
  /** Interval in days when scheduleType === 'custom' */
  customIntervalDays: number;
  /** YYYY-MM-DD when kind === 'one_time' or scheduleType === 'one_time' */
  dueDate?: string;
  /** YYYY-MM-DD */
  startDate: string;
  /** HH:mm optional time used for time sorting & future reminders */
  timeOfDay?: string;
  /** HH:mm optional closing time for time-windowed habits (e.g., Duha prayer) */
  endTimeOfDay?: string;
  /** Optional mapping to Cairo daily prayer times */
  prayerKey?: PrayerKey;
  /** When true (default for prayer habits), timeOfDay updates automatically daily for Cairo */
  autoPrayerTime?: boolean;
  reminderEnabled: boolean;
  sortOrder: number;
  status: HabitStatus;
  pausedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  id: string;
  habitId: string;
  /** YYYY-MM-DD */
  date: string;
  status: CheckInStatus;
  value: number;
  /** Snapshot of habit.targetValue when this log was recorded */
  targetSnapshot: number;
  /** Optional insight for prayer habits (never penalizes score) */
  prayerTiming?: PrayerTiming;
  /** Optional insight for prayer habits (never penalizes score) */
  prayerCongregation?: PrayerCongregation;
  /** Embedded payload when habitId === DAILY_REVIEW_HABIT_ID */
  dailyReview?: DailyReview;
  note?: string;
  updatedAt: string;
}

export interface HabitLibraryItem {
  id: string;
  title: string;
  description: string;
  kind: HabitKind;
  type: HabitType;
  category: HabitCategory;
  icon: string;
  color: string;
  defaultTargetValue: number;
  defaultTargetUnit: string;
  defaultScheduleType: ScheduleType;
  defaultScheduleDays: number[];
  defaultWeeklyTarget: number;
  defaultCustomIntervalDays: number;
  defaultTimeOfDay?: string;
  prayerKey?: PrayerKey;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettings {
  id: 'default';
  userName: string;
  theme: ThemeMode;
  accentColor: AccentPalette;
  fontFamily?: FontPreference;
  dashboardMode: DashboardMode;
  sortMode: SortMode;
  /** 6 = Saturday, 0 = Sunday, 1 = Monday */
  weekStartsOn: 6 | 0 | 1;
  prayerCity?: PrayerCityId;
  timeFormat?: TimeFormat;
  intelligenceMode?: IntelligenceMode;
  countUnloggedPrayersAsQada?: boolean;
  language: 'ar' | 'en';
  dailySummaryReminderEnabled: boolean;
  dailySummaryReminderTime: string;
  prayerEndReminderEnabled?: boolean;
  prayerEndReminderMinutes?: number;
  dashboardWidgets: DashboardWidgetConfig[];
  updatedAt: string;
}

export interface AchievementUnlock {
  id: string;
  badgeKey: string;
  periodKey: string;
  unlockedAt: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  habits: Habit[];
  logs: HabitLog[];
  library: HabitLibraryItem[];
  settings: UserSettings;
  achievements: AchievementUnlock[];
}
