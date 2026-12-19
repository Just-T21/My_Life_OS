import {
  AI_COOLDOWN_HABIT_ID,
  DAILY_REVIEW_HABIT_ID,
  DailyReview,
  DayPeriodKey,
  Habit,
  HabitLog,
  MoodLevel,
} from '../types/domain';
import { buildLogIndex, getDailySummary } from './analytics';
import { addDays, getDateRange } from './date';
import { detectPrayerKey } from './prayerTimes';
import { isHabitDueOnDate } from './schedule';

export interface MoodOption {
  id: MoodLevel;
  label: string;
  score: number;
  emoji: string;
  color: string;
  softBg: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  {
    id: 'great',
    label: 'ممتاز',
    score: 5,
    emoji: '😄',
    color: '#047857',
    softBg: 'rgba(16, 185, 129, 0.14)',
  },
  {
    id: 'good',
    label: 'كويس',
    score: 4,
    emoji: '🙂',
    color: '#0f766e',
    softBg: 'rgba(20, 184, 166, 0.14)',
  },
  {
    id: 'neutral',
    label: 'عادي',
    score: 3,
    emoji: '😐',
    color: '#475569',
    softBg: 'rgba(100, 116, 139, 0.14)',
  },
  {
    id: 'stressed',
    label: 'مضغوط',
    score: 2,
    emoji: '😣',
    color: '#b45309',
    softBg: 'rgba(245, 158, 11, 0.15)',
  },
  {
    id: 'tired',
    label: 'متعب',
    score: 1,
    emoji: '😴',
    color: '#be123c',
    softBg: 'rgba(244, 63, 94, 0.14)',
  },
];

export const DAY_PERIOD_OPTIONS: { id: DayPeriodKey; label: string }[] = [
  { id: 'morning', label: 'الصباح' },
  { id: 'afternoon', label: 'منتصف اليوم' },
  { id: 'evening', label: 'المساء / آخر اليوم' },
];

export function getMoodOption(mood?: MoodLevel): MoodOption | undefined {
  if (!mood) return undefined;
  return MOOD_OPTIONS.find((m) => m.id === mood);
}

/**
 * Calculates sleep duration in hours (1 decimal) handling overnight sleep cleanly
 * (e.g. bedTime 01:30 -> wakeTime 08:30 = 7h, or 23:30 -> 07:00 = 7.5h).
 */
export function calculateSleepHours(
  bedTime?: string,
  wakeTime?: string
): number | undefined {
  if (!bedTime || !wakeTime) return undefined;
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!timeRegex.test(bedTime) || !timeRegex.test(wakeTime)) return undefined;

  const [bh, bm] = bedTime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  const bedMin = bh * 60 + bm;
  const wakeMin = wh * 60 + wm;
  let diff = wakeMin - bedMin;
  if (diff <= 0) {
    diff += 24 * 60;
  }
  return Math.round((diff / 60) * 10) / 10;
}

/**
 * Derives an overall mood level from one or more filled day-period moods.
 */
export function deriveOverallMoodFromPeriods(
  periods?: Partial<Record<DayPeriodKey, MoodLevel>>
): MoodLevel | undefined {
  if (!periods) return undefined;
  const scores = DAY_PERIOD_OPTIONS.map((p) => periods[p.id])
    .filter((m): m is MoodLevel => Boolean(m))
    .map((m) => getMoodOption(m)?.score ?? 3);

  if (scores.length === 0) return undefined;
  const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  const rounded = Math.max(1, Math.min(5, Math.round(avg)));
  return MOOD_OPTIONS.find((m) => m.score === rounded)?.id ?? 'neutral';
}

export function isDailyReviewLog(log: HabitLog): boolean {
  return log.habitId === DAILY_REVIEW_HABIT_ID;
}

export function toDailyReviewLog(review: DailyReview): HabitLog {
  return {
    id: `${DAILY_REVIEW_HABIT_ID}_${review.date}`,
    habitId: DAILY_REVIEW_HABIT_ID,
    date: review.date,
    status: 'unlogged',
    value: review.selfRating ?? 0,
    targetSnapshot: 10,
    dailyReview: review,
    updatedAt: review.updatedAt,
  };
}

export function extractDailyReviewsFromLogs(rawLogs: HabitLog[]): {
  habitLogs: HabitLog[];
  dailyReviews: DailyReview[];
} {
  const habitLogs: HabitLog[] = [];
  const dailyReviews: DailyReview[] = [];

  for (const log of rawLogs) {
    if (isDailyReviewLog(log)) {
      if (log.dailyReview) {
        dailyReviews.push(log.dailyReview);
      }
    } else if (log.habitId !== AI_COOLDOWN_HABIT_ID) {
      habitLogs.push(log);
    }
  }

  dailyReviews.sort((a, b) => b.date.localeCompare(a.date));
  return { habitLogs, dailyReviews };
}

export type DayRealityVerdict =
  | 'underestimated'
  | 'aligned'
  | 'generous'
  | 'no_rating'
  | 'no_habits';

export interface ObjectiveDayAnalysis {
  date: string;
  hasHabitsData: boolean;
  objectiveScore: number | null;
  selfRating: number | null;
  gap: number | null;
  verdict: DayRealityVerdict;
  completionRate: number;
  completedCount: number;
  partialCount: number;
  dueCount: number;
  skippedCount: number;
  remainingCount: number;
  baselineRate: number | null;
  deltaFromBaseline: number | null;
  sleepHours: number | undefined;
  prayerSummary: {
    totalDue: number;
    completed: number;
    onTime: number;
    congregation: number;
  };
  headline: string;
  summary: string;
  evidences: string[];
}

/**
 * Computes an objective day performance score (1..10) from actual habit completion,
 * 14-day personal baseline, prayer quality insights, and sleep resilience, then
 * compares it with the user's subjective rating to detect self-underestimation.
 */
export function evaluateObjectiveDayPerformance(params: {
  dateKey: string;
  habits: Habit[];
  logs: HabitLog[];
  review?: DailyReview;
}): ObjectiveDayAnalysis {
  const { dateKey, habits, logs, review } = params;
  const logIndex = buildLogIndex(logs);
  const dailySummary = getDailySummary(habits, logIndex, dateKey);

  // Prayer quality insights for that day
  const dueHabits = habits.filter((h) => isHabitDueOnDate(h, dateKey));
  const prayerSummary = { totalDue: 0, completed: 0, onTime: 0, congregation: 0 };
  for (const h of dueHabits) {
    if (!detectPrayerKey(h)) continue;
    prayerSummary.totalDue += 1;
    const log = logIndex.get(`${h.id}_${dateKey}`);
    if (log?.status === 'completed') {
      prayerSummary.completed += 1;
      if (log.prayerTiming === 'on_time') prayerSummary.onTime += 1;
      if (log.prayerCongregation === 'congregation') prayerSummary.congregation += 1;
    }
  }

  // 14-day active baseline prior to dateKey
  const priorDays = getDateRange(addDays(dateKey, -14), addDays(dateKey, -1));
  const priorRates: number[] = [];
  for (const d of priorDays) {
    const s = getDailySummary(habits, logIndex, d);
    const hasLoggedActivity = s.completedCount + s.partialCount + s.incompleteCount > 0;
    if (s.dueCount > 0 && hasLoggedActivity) {
      priorRates.push(s.completionRate);
    }
  }
  const baselineRate =
    priorRates.length >= 2
      ? Math.round(priorRates.reduce((acc, r) => acc + r, 0) / priorRates.length)
      : null;

  const deltaFromBaseline =
    baselineRate !== null ? dailySummary.completionRate - baselineRate : null;

  const sleepHours =
    review?.sleepHours ??
    calculateSleepHours(review?.bedTime, review?.wakeTime);

  const selfRating =
    typeof review?.selfRating === 'number' ? review.selfRating : null;

  if (dailySummary.dueCount === 0) {
    return {
      date: dateKey,
      hasHabitsData: false,
      objectiveScore: null,
      selfRating,
      gap: null,
      verdict: 'no_habits',
      completionRate: 0,
      completedCount: 0,
      partialCount: 0,
      dueCount: 0,
      skippedCount: 0,
      remainingCount: 0,
      baselineRate,
      deltaFromBaseline: null,
      sleepHours,
      prayerSummary,
      headline: 'لا توجد عادات مجدولة لهذا اليوم للمقارنة',
      summary:
        'سجّل عاداتك أو اختر يومًا يحتوي على مهام مجدولة ليقوم النظام بحساب التقييم الموضوعي ومقارنته بتقييمك.',
      evidences: [],
    };
  }

  // Base score 1.0 .. 9.5 from completion rate, plus up to +0.8 context resilience/quality
  let score = 1 + (dailySummary.completionRate / 100) * 8.5;
  if (deltaFromBaseline !== null) {
    if (deltaFromBaseline >= 10) score += 0.4;
    else if (deltaFromBaseline >= 0) score += 0.2;
  }
  if (sleepHours !== undefined && sleepHours < 6 && dailySummary.completionRate >= 55) {
    score += 0.4;
  }
  if (prayerSummary.onTime > 0) {
    score += 0.2;
  }
  if (prayerSummary.congregation > 0) {
    score += 0.1;
  }

  const objectiveScore = Math.round(Math.max(1, Math.min(10, score)) * 10) / 10;

  // Build objective evidence bullets from real data
  const evidences: string[] = [];
  evidences.push(
    `نسبة إنجاز اليوم: ${dailySummary.completionRate}% (${dailySummary.completedCount} مكتملة${
      dailySummary.partialCount > 0 ? ` + ${dailySummary.partialCount} جزئية` : ''
    } من أصل ${dailySummary.dueCount} مهام مجدولة).`
  );

  if (deltaFromBaseline !== null && baselineRate !== null) {
    if (deltaFromBaseline > 0) {
      evidences.push(
        `أداؤك اليوم أعلى من متوسطك آخر أسبوعين (${baselineRate}%) بمقدار +${deltaFromBaseline}%.`
      );
    } else if (deltaFromBaseline === 0) {
      evidences.push(`أداؤك اليوم يطابق متوسطك المعتاد (${baselineRate}%).`);
    } else {
      evidences.push(
        `متوسطك آخر أسبوعين كان ${baselineRate}% (اليوم أقل بـ ${Math.abs(deltaFromBaseline)}%).`
      );
    }
  }

  if (prayerSummary.totalDue > 0) {
    evidences.push(
      `الصلوات: ${prayerSummary.completed} من ${prayerSummary.totalDue}${
        prayerSummary.onTime > 0 ? ` (${prayerSummary.onTime} في وقتها)` : ''
      }${prayerSummary.congregation > 0 ? ` • ${prayerSummary.congregation} في جماعة` : ''}.`
    );
  }

  if (sleepHours !== undefined) {
    if (sleepHours < 6) {
      evidences.push(
        dailySummary.completionRate >= 55
          ? `رغم قلة النوم (${sleepHours} ساعات فقط)، حافظت على إنجاز جيد جدًا مقارنة بظرف التعب.`
          : `نومك كان ${sleepHours} ساعات فقط — قلة النوم تفسر جزءًا كبيرًا من الإرهاق أو بطء الإنجاز اليوم.`
      );
    } else {
      evidences.push(`ساعات النوم المسجلة: ${sleepHours} ساعات.`);
    }
  }

  if (selfRating === null) {
    return {
      date: dateKey,
      hasHabitsData: true,
      objectiveScore,
      selfRating: null,
      gap: null,
      verdict: 'no_rating',
      completionRate: dailySummary.completionRate,
      completedCount: dailySummary.completedCount,
      partialCount: dailySummary.partialCount,
      dueCount: dailySummary.dueCount,
      skippedCount: dailySummary.skippedCount,
      remainingCount: dailySummary.remainingCount,
      baselineRate,
      deltaFromBaseline,
      sleepHours,
      prayerSummary,
      headline: `الأداء الموضوعي ليومك هو ${objectiveScore} / 10`,
      summary:
        'اختر تقييمك الشخصي من 1 إلى 10 بالأعلى ليكشف لك النظام هل كنت منصفًا لنفسك أم قلّلت من قدر يومك.',
      evidences,
    };
  }

  const gap = Math.round((objectiveScore - selfRating) * 10) / 10;

  if (gap >= 1.5) {
    return {
      date: dateKey,
      hasHabitsData: true,
      objectiveScore,
      selfRating,
      gap,
      verdict: 'underestimated',
      completionRate: dailySummary.completionRate,
      completedCount: dailySummary.completedCount,
      partialCount: dailySummary.partialCount,
      dueCount: dailySummary.dueCount,
      skippedCount: dailySummary.skippedCount,
      remainingCount: dailySummary.remainingCount,
      baselineRate,
      deltaFromBaseline,
      sleepHours,
      prayerSummary,
      headline: 'أنت تقلّل من قيمة يومك — أداؤك الفعلي أفضل!',
      summary: `قيّمت يومك بـ ${selfRating}/10، بينما الأرقام الفعلية تمنحه ${objectiveScore}/10 (فارق +${gap} نقطة). أحيانًا الإرهاق أو مهمة واحدة ناقصة يجعلنا ننسى حجم ما أنجزناه فعلاً.`,
      evidences,
    };
  }

  if (gap <= -1.5) {
    return {
      date: dateKey,
      hasHabitsData: true,
      objectiveScore,
      selfRating,
      gap,
      verdict: 'generous',
      completionRate: dailySummary.completionRate,
      completedCount: dailySummary.completedCount,
      partialCount: dailySummary.partialCount,
      dueCount: dailySummary.dueCount,
      skippedCount: dailySummary.skippedCount,
      remainingCount: dailySummary.remainingCount,
      baselineRate,
      deltaFromBaseline,
      sleepHours,
      prayerSummary,
      headline: 'رضاك النفسي عن اليوم أعلى من رقم المهام!',
      summary: `أعطيت يومك ${selfRating}/10 مقابل ${objectiveScore}/10 حسب المهام المسجلة — وده غالبًا معناه إنك عشت يوم مريح أو حققت مكاسب خارج قائمة العادات.`,
      evidences,
    };
  }

  return {
    date: dateKey,
    hasHabitsData: true,
    objectiveScore,
    selfRating,
    gap,
    verdict: 'aligned',
    completionRate: dailySummary.completionRate,
    completedCount: dailySummary.completedCount,
    partialCount: dailySummary.partialCount,
    dueCount: dailySummary.dueCount,
    skippedCount: dailySummary.skippedCount,
    remainingCount: dailySummary.remainingCount,
    baselineRate,
    deltaFromBaseline,
    sleepHours,
    prayerSummary,
    headline: 'نظرتك ليومك واقعية ومتوازنة',
    summary: `تقييمك الشخصي (${selfRating}/10) قريب جدًا من أدائك الفعلي (${objectiveScore}/10).`,
    evidences,
  };
}
