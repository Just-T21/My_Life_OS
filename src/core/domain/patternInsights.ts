import {
  DailyReview,
  Habit,
  HabitLog,
  PrayerCityId,
} from '../types/domain';
import { buildLogIndex, getDailySummary } from './analytics';
import { evaluateObjectiveDayPerformance, getMoodOption } from './dailyReview';
import { addDays, getArabicDayName, getDateRange, getTodayKey } from './date';
import { evaluateHabitDay } from './evaluation';
import { detectPrayerKey, resolveHabitTimeForDate } from './prayerTimes';
import { isHabitDueOnDate } from './schedule';

export type PatternCategory =
  | 'domino'
  | 'sleep_threshold'
  | 'sleep_lag'
  | 'time_of_day'
  | 'weekday_drop'
  | 'burnout_drift'
  | 'underestimation_bias'
  | 'prayer_anchor'
  | 'relapse_risk';

export type PatternTone = 'warning' | 'positive' | 'info';

export interface HiddenPatternInsight {
  id: string;
  category: PatternCategory;
  tone: PatternTone;
  title: string;
  summary: string;
  actionHint: string;
  leftMetricLabel: string;
  leftMetricValue: string;
  leftMetricPct?: number;
  rightMetricLabel: string;
  rightMetricValue: string;
  rightMetricPct?: number;
  sampleSize: number;
  confidenceLabel: 'عالية' | 'متوسطة';
  effectSize: number;
}

export interface ReviewTimelinePoint {
  date: string;
  sleepHours?: number;
  moodScore?: number;
  selfRating: number | null;
  objectiveScore: number | null;
  completionRate: number;
}

export interface HiddenPatternsReport {
  activeDaysCount: number;
  reviewedDaysCount: number;
  readyForDeepPatterns: boolean;
  readyForAiDigest: boolean;
  insights: HiddenPatternInsight[];
  reviewTimeline: ReviewTimelinePoint[];
  sleepComparison: {
    healthyAvgRate: number | null;
    healthyCount: number;
    shortAvgRate: number | null;
    shortCount: number;
  };
}

interface DayObservation {
  date: string;
  dayOfWeek: number;
  dueCount: number;
  completedCount: number;
  completionRate: number;
  nonPrayerRate: number | null;
  prayerOnTimeAnchor: boolean | null;
  sleepHours?: number;
  moodScore?: number;
  selfRating: number | null;
  objectiveScore: number | null;
  gap: number | null;
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function confidenceFromSample(n: number): 'عالية' | 'متوسطة' {
  return n >= 12 ? 'عالية' : 'متوسطة';
}

function hhmmToMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Mines non-obvious, statistically guarded patterns across habits, prayers,
 * sleep, mood, and subjective vs objective day ratings.
 * Applies minimum-sample guards, effect-size cutoffs, and conflict resolution.
 */
export function computeHiddenPatterns(params: {
  habits: Habit[];
  logs: HabitLog[];
  dailyReviews: DailyReview[];
  today?: string;
  lookbackDays?: number;
  cityId?: PrayerCityId;
}): HiddenPatternsReport {
  const {
    habits,
    logs,
    dailyReviews,
    today = getTodayKey(),
    lookbackDays = 60,
    cityId = 'cairo',
  } = params;

  const logIndex = buildLogIndex(logs);
  const reviewMap = new Map(dailyReviews.map((r) => [r.date, r]));
  const start = addDays(today, -(lookbackDays - 1));
  const dates = getDateRange(start, today);

  const activeObs: DayObservation[] = [];
  const obsByDate = new Map<string, DayObservation>();

  for (const dateKey of dates) {
    const due = habits.filter((h) => isHabitDueOnDate(h, dateKey));
    const review = reviewMap.get(dateKey);
    const summary = getDailySummary(habits, logIndex, dateKey);
    const hasHabitActivity =
      summary.completedCount + summary.partialCount + summary.incompleteCount > 0;

    if (!hasHabitActivity && !review) continue;

    // Non-prayer completion rate & prayer on-time anchor
    const nonPrayerScores: number[] = [];
    let prayerDue = 0;
    let prayerCompletedOnTime = 0;
    let prayerLateOrMissed = 0;

    for (const h of due) {
      const log = logIndex.get(`${h.id}_${dateKey}`);
      const ev = evaluateHabitDay(h, log);
      const isPrayer = Boolean(detectPrayerKey(h));
      if (isPrayer) {
        prayerDue += 1;
        if (log?.status === 'completed' && log.prayerTiming === 'on_time') {
          prayerCompletedOnTime += 1;
        } else if (
          log?.status === 'incomplete' ||
          (log?.status === 'completed' && log.prayerTiming === 'late')
        ) {
          prayerLateOrMissed += 1;
        }
      } else if (ev.status !== 'skipped') {
        nonPrayerScores.push(
          ev.status === 'completed' ? 1 : ev.status === 'partial' ? 0.5 : 0
        );
      }
    }

    let prayerOnTimeAnchor: boolean | null = null;
    if (prayerDue > 0 && prayerCompletedOnTime + prayerLateOrMissed > 0) {
      prayerOnTimeAnchor = prayerCompletedOnTime > prayerLateOrMissed;
    }

    const analysis = evaluateObjectiveDayPerformance({
      dateKey,
      habits,
      logs,
      review,
    });

    const obs: DayObservation = {
      date: dateKey,
      dayOfWeek: new Date(`${dateKey}T12:00:00Z`).getUTCDay(),
      dueCount: summary.dueCount,
      completedCount: summary.completedCount,
      completionRate: summary.completionRate,
      nonPrayerRate:
        nonPrayerScores.length > 0
          ? Math.round(avg(nonPrayerScores) * 100)
          : null,
      prayerOnTimeAnchor,
      sleepHours: analysis.sleepHours,
      moodScore: getMoodOption(review?.overallMood)?.score,
      selfRating: analysis.selfRating,
      objectiveScore: analysis.objectiveScore,
      gap: analysis.gap,
    };

    if (hasHabitActivity && summary.dueCount > 0) {
      activeObs.push(obs);
      obsByDate.set(dateKey, obs);
    }
  }

  const reviewedObs = dates
    .map((d) => {
      const r = reviewMap.get(d);
      if (!r) return null;
      const analysis = evaluateObjectiveDayPerformance({
        dateKey: d,
        habits,
        logs,
        review: r,
      });
      return {
        date: d,
        sleepHours: analysis.sleepHours,
        moodScore: getMoodOption(r.overallMood)?.score,
        selfRating: analysis.selfRating,
        objectiveScore: analysis.objectiveScore,
        completionRate: analysis.completionRate,
        gap: analysis.gap,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const candidates: HiddenPatternInsight[] = [];

  // 1) Sleep Tipping Point (Same-day) & Lag Effect (t -> t+1) with Conflict Guard
  const sleepDays = activeObs.filter((o) => o.sleepHours !== undefined);
  let bestSameDaySplit: {
    threshold: number;
    aboveRate: number;
    belowRate: number;
    delta: number;
    n: number;
  } | null = null;

  if (sleepDays.length >= 6) {
    for (const threshold of [5.5, 6, 6.5, 7, 7.5]) {
      const above = sleepDays.filter((d) => d.sleepHours! >= threshold);
      const below = sleepDays.filter((d) => d.sleepHours! < threshold);
      if (above.length < 3 || below.length < 3) continue;
      const aboveRate = Math.round(avg(above.map((d) => d.completionRate)));
      const belowRate = Math.round(avg(below.map((d) => d.completionRate)));
      const delta = aboveRate - belowRate;
      if (delta >= 12 && (!bestSameDaySplit || delta > bestSameDaySplit.delta)) {
        bestSameDaySplit = {
          threshold,
          aboveRate,
          belowRate,
          delta,
          n: sleepDays.length,
        };
      }
    }
  }

  // Next-day lag (sleep on t vs completion on t+1)
  const lagPairs: { prevSleep: number; nextRate: number }[] = [];
  for (const o of activeObs) {
    if (o.sleepHours === undefined) continue;
    const nextObs = obsByDate.get(addDays(o.date, 1));
    if (nextObs) {
      lagPairs.push({ prevSleep: o.sleepHours, nextRate: nextObs.completionRate });
    }
  }
  let bestLagSplit: {
    threshold: number;
    aboveRate: number;
    belowRate: number;
    delta: number;
    n: number;
  } | null = null;
  if (lagPairs.length >= 6) {
    for (const threshold of [6, 6.5, 7]) {
      const above = lagPairs.filter((p) => p.prevSleep >= threshold);
      const below = lagPairs.filter((p) => p.prevSleep < threshold);
      if (above.length < 3 || below.length < 3) continue;
      const aboveRate = Math.round(avg(above.map((p) => p.nextRate)));
      const belowRate = Math.round(avg(below.map((p) => p.nextRate)));
      const delta = aboveRate - belowRate;
      if (delta >= 12 && (!bestLagSplit || delta > bestLagSplit.delta)) {
        bestLagSplit = {
          threshold,
          aboveRate,
          belowRate,
          delta,
          n: lagPairs.length,
        };
      }
    }
  }

  if (
    bestLagSplit &&
    (!bestSameDaySplit || bestLagSplit.delta >= bestSameDaySplit.delta + 6)
  ) {
    candidates.push({
      id: 'sleep_lag',
      category: 'sleep_lag',
      tone: 'info',
      title: 'التأثير المؤجّل لقلة النوم على اليوم التالي',
      summary: `النوم أقل من ${bestLagSplit.threshold} ساعات قد لا يظهر أثره فورًا، لكنه يخفض التزامك في اليوم التالي من ${bestLagSplit.aboveRate}% إلى ${bestLagSplit.belowRate}% (عبر ${bestLagSplit.n} يومًا).`,
      actionHint: 'بعد أي ليلة قصيرة النوم، خفّف أحمال الغد مبكرًا لحماية سلسلتك.',
      leftMetricLabel: `تالي لنوم ≥ ${bestLagSplit.threshold}س`,
      leftMetricValue: `${bestLagSplit.aboveRate}%`,
      leftMetricPct: bestLagSplit.aboveRate,
      rightMetricLabel: `تالي لنوم < ${bestLagSplit.threshold}س`,
      rightMetricValue: `${bestLagSplit.belowRate}%`,
      rightMetricPct: bestLagSplit.belowRate,
      sampleSize: bestLagSplit.n,
      confidenceLabel: confidenceFromSample(bestLagSplit.n),
      effectSize: bestLagSplit.delta,
    });
  } else if (bestSameDaySplit) {
    candidates.push({
      id: 'sleep_threshold',
      category: 'sleep_threshold',
      tone: 'positive',
      title: `نقطة توازن نومك: ${bestSameDaySplit.threshold} ساعات`,
      summary: `تصل نسبة إنجازك إلى ${bestSameDaySplit.aboveRate}% عندما تنام ${bestSameDaySplit.threshold} ساعات فأكثر، وتنخفض إلى ${bestSameDaySplit.belowRate}% دون ذلك (عبر ${bestSameDaySplit.n} يومًا).`,
      actionHint: `حافظ على خط أحمر للنوم لا يقل عن ${bestSameDaySplit.threshold} ساعات لحماية يومك.`,
      leftMetricLabel: `نوم ≥ ${bestSameDaySplit.threshold}س`,
      leftMetricValue: `${bestSameDaySplit.aboveRate}%`,
      leftMetricPct: bestSameDaySplit.aboveRate,
      rightMetricLabel: `نوم < ${bestSameDaySplit.threshold}س`,
      rightMetricValue: `${bestSameDaySplit.belowRate}%`,
      rightMetricPct: bestSameDaySplit.belowRate,
      sampleSize: bestSameDaySplit.n,
      confidenceLabel: confidenceFromSample(bestSameDaySplit.n),
      effectSize: bestSameDaySplit.delta,
    });
  }

  // 2) Domino / Keystone Habit Effect (P(B fails | A failed) vs P(B fails | A succeeded))
  let bestDomino: {
    triggerHabit: Habit;
    targetHabit: Habit;
    failGivenFail: number;
    failGivenSuccess: number;
    lift: number;
    n: number;
  } | null = null;

  if (habits.length >= 2 && activeObs.length >= 8) {
    for (const a of habits) {
      for (const b of habits) {
        if (a.id === b.id) continue;
        let bFailWhenAFail = 0;
        let aFailTotal = 0;
        let bFailWhenASuccess = 0;
        let aSuccessTotal = 0;

        for (const obs of activeObs) {
          if (!isHabitDueOnDate(a, obs.date) || !isHabitDueOnDate(b, obs.date)) {
            continue;
          }
          const logA = logIndex.get(`${a.id}_${obs.date}`);
          const logB = logIndex.get(`${b.id}_${obs.date}`);
          const evA = evaluateHabitDay(a, logA);
          const evB = evaluateHabitDay(b, logB);
          if (evA.status === 'skipped' || evB.status === 'skipped') continue;

          const aSuccess = evA.status === 'completed';
          const bFail = evB.status === 'incomplete' || evB.status === 'unlogged';
          if (aSuccess) {
            aSuccessTotal += 1;
            if (bFail) bFailWhenASuccess += 1;
          } else {
            aFailTotal += 1;
            if (bFail) bFailWhenAFail += 1;
          }
        }

        if (aFailTotal < 4 || aSuccessTotal < 4) continue;
        const failGivenFail = Math.round((bFailWhenAFail / aFailTotal) * 100);
        const failGivenSuccess = Math.round(
          (bFailWhenASuccess / aSuccessTotal) * 100
        );
        const lift = failGivenFail - failGivenSuccess;
        if (lift >= 25 && (!bestDomino || lift > bestDomino.lift)) {
          bestDomino = {
            triggerHabit: a,
            targetHabit: b,
            failGivenFail,
            failGivenSuccess,
            lift,
            n: aFailTotal + aSuccessTotal,
          };
        }
      }
    }
  }

  if (bestDomino) {
    candidates.push({
      id: `domino_${bestDomino.triggerHabit.id}_${bestDomino.targetHabit.id}`,
      category: 'domino',
      tone: 'warning',
      title: `تأثير الدومينو: «${bestDomino.triggerHabit.title}»`,
      summary: `عندما تتعثر عادة «${bestDomino.triggerHabit.title}»، يرتفع احتمال تعثر «${bestDomino.targetHabit.title}» في نفس اليوم من ${bestDomino.failGivenSuccess}% إلى ${bestDomino.failGivenFail}% (+${bestDomino.lift}%).`,
      actionHint: `ركّز على حماية «${bestDomino.triggerHabit.title}» أولاً لأنها عادة مفتاح لليوم كله.`,
      leftMetricLabel: 'خطر التعثر بعد الإخفاق',
      leftMetricValue: `${bestDomino.failGivenFail}%`,
      leftMetricPct: bestDomino.failGivenFail,
      rightMetricLabel: 'خطر التعثر في العادي',
      rightMetricValue: `${bestDomino.failGivenSuccess}%`,
      rightMetricPct: bestDomino.failGivenSuccess,
      sampleSize: bestDomino.n,
      confidenceLabel: confidenceFromSample(bestDomino.n),
      effectSize: bestDomino.lift,
    });
  }

  // 3) Circadian / Time-of-Day Decay
  const timeBuckets: Record<
    'morning' | 'afternoon' | 'evening' | 'untimed',
    { label: string; scores: number[] }
  > = {
    morning: { label: 'الصباح (قبل الظهر)', scores: [] },
    afternoon: { label: 'الظهر والعصر', scores: [] },
    evening: { label: 'المساء والليل', scores: [] },
    untimed: { label: 'بدون وقت محدد', scores: [] },
  };

  for (const obs of activeObs) {
    for (const h of habits) {
      if (!isHabitDueOnDate(h, obs.date)) continue;
      const log = logIndex.get(`${h.id}_${obs.date}`);
      const ev = evaluateHabitDay(h, log);
      if (ev.status === 'skipped') continue;
      const resolved = resolveHabitTimeForDate(h, obs.date, cityId);
      const mins = hhmmToMinutes(resolved.timeOfDay);
      const score = ev.status === 'completed' ? 100 : ev.status === 'partial' ? 50 : 0;
      if (mins === null) {
        timeBuckets.untimed.scores.push(score);
      } else if (mins >= 240 && mins < 720) {
        timeBuckets.morning.scores.push(score);
      } else if (mins >= 720 && mins < 1020) {
        timeBuckets.afternoon.scores.push(score);
      } else {
        timeBuckets.evening.scores.push(score);
      }
    }
  }

  const eligibleBuckets = Object.values(timeBuckets)
    .filter((b) => b.scores.length >= 5)
    .map((b) => ({
      label: b.label,
      rate: Math.round(avg(b.scores)),
      n: b.scores.length,
    }))
    .sort((a, b) => b.rate - a.rate);

  if (eligibleBuckets.length >= 2) {
    const strongest = eligibleBuckets[0];
    const weakest = eligibleBuckets[eligibleBuckets.length - 1];
    const diff = strongest.rate - weakest.rate;
    if (diff >= 20) {
      candidates.push({
        id: 'time_of_day_decay',
        category: 'time_of_day',
        tone: 'info',
        title: 'أين تتسرب طاقتك خلال اليوم؟',
        summary: `أعلى التزام لديك في فترة «${strongest.label}» بنسبة ${strongest.rate}%، بينما يهبط إلى ${weakest.rate}% في «${weakest.label}» (بفارق ${diff}%).`,
        actionHint:
          weakest.label === 'بدون وقت محدد'
            ? 'حدّد وقتًا تقريبًا للمهام غير المؤقتة حتى لا تُنسى آخر اليوم.'
            : `انقل العادات الأهم من «${weakest.label}» إلى «${strongest.label}» أو خفف هدفها.`,
        leftMetricLabel: strongest.label,
        leftMetricValue: `${strongest.rate}%`,
        leftMetricPct: strongest.rate,
        rightMetricLabel: weakest.label,
        rightMetricValue: `${weakest.rate}%`,
        rightMetricPct: weakest.rate,
        sampleSize: strongest.n + weakest.n,
        confidenceLabel: confidenceFromSample(
          Math.min(strongest.n, weakest.n)
        ),
        effectSize: diff,
      });
    }
  }

  // 4) Weekday Blind Spot
  if (activeObs.length >= 10) {
    const byDow = new Map<number, number[]>();
    for (const obs of activeObs) {
      const list = byDow.get(obs.dayOfWeek) ?? [];
      list.push(obs.completionRate);
      byDow.set(obs.dayOfWeek, list);
    }
    const dowStats = [...byDow.entries()]
      .filter(([, rates]) => rates.length >= 2)
      .map(([dow, rates]) => ({ dow, rate: Math.round(avg(rates)), n: rates.length }));

    if (dowStats.length >= 4) {
      const sorted = [...dowStats].sort((a, b) => a.rate - b.rate);
      const worst = sorted[0];
      const best = sorted[sorted.length - 1];
      const restAvg = Math.round(
        avg(
          activeObs
            .filter((o) => o.dayOfWeek !== worst.dow)
            .map((o) => o.completionRate)
        )
      );
      const drop = restAvg - worst.rate;
      if (drop >= 18) {
        candidates.push({
          id: `weekday_${worst.dow}`,
          category: 'weekday_drop',
          tone: 'warning',
          title: `ثغرة أسبوعية: يوم ${getArabicDayName(worst.dow)}`,
          summary: `متوسط التزامك يوم ${getArabicDayName(worst.dow)} هو ${worst.rate}% مقارنة بـ ${restAvg}% في بقية أيام الأسبوع (وأفضل يوم لديك ${getArabicDayName(best.dow)} بنسبة ${best.rate}%).`,
          actionHint: `اجعل جدول يوم ${getArabicDayName(worst.dow)} أخف بـ 20% أو خصصه للمهام الأساسية فقط.`,
          leftMetricLabel: `بقية الأسبوع`,
          leftMetricValue: `${restAvg}%`,
          leftMetricPct: restAvg,
          rightMetricLabel: getArabicDayName(worst.dow),
          rightMetricValue: `${worst.rate}%`,
          rightMetricPct: worst.rate,
          sampleSize: activeObs.length,
          confidenceLabel: confidenceFromSample(worst.n * 3),
          effectSize: drop,
        });
      }
    }
  }

  // 5) Underestimation Bias Pattern (Self-rating vs Objective score across days)
  const ratedDays = reviewedObs.filter(
    (d) => d.selfRating !== null && d.objectiveScore !== null && d.gap !== null
  );
  if (ratedDays.length >= 4) {
    const meanGap = Math.round(avg(ratedDays.map((d) => d.gap!)) * 10) / 10;
    const underCount = ratedDays.filter((d) => d.gap! >= 1.5).length;
    if (meanGap >= 1.0 || underCount / ratedDays.length >= 0.4) {
      const meanSelf =
        Math.round(avg(ratedDays.map((d) => d.selfRating!)) * 10) / 10;
      const meanObj =
        Math.round(avg(ratedDays.map((d) => d.objectiveScore!)) * 10) / 10;
      candidates.push({
        id: 'underestimation_bias',
        category: 'underestimation_bias',
        tone: 'positive',
        title: 'نمط متكرر: أنت تقلل من تقدير يومك',
        summary: `في ${underCount} من أصل ${ratedDays.length} يومًا قيّمتها، كان إحساسك أقل من إنجازك الفعلي بمتوسط ${meanGap >= 0 ? `+${meanGap}` : meanGap} نقطة (${meanSelf}/10 مقابل ${meanObj}/10).`,
        actionHint: 'اعتمد على نسبة الإنجاز الموضوعية قبل الحكم على يومك في المراجعة المسائية.',
        leftMetricLabel: 'متوسط الأداء الفعلي',
        leftMetricValue: `${meanObj}/10`,
        leftMetricPct: Math.round(meanObj * 10),
        rightMetricLabel: 'متوسط تقييمك لنفسك',
        rightMetricValue: `${meanSelf}/10`,
        rightMetricPct: Math.round(meanSelf * 10),
        sampleSize: ratedDays.length,
        confidenceLabel: confidenceFromSample(ratedDays.length),
        effectSize: Math.round(Math.abs(meanGap) * 12),
      });
    }
  }

  // 6) Prayer Anchor Lift on Non-Prayer Habits
  const anchorOnDays = activeObs.filter(
    (o) => o.prayerOnTimeAnchor === true && o.nonPrayerRate !== null
  );
  const anchorOffDays = activeObs.filter(
    (o) => o.prayerOnTimeAnchor === false && o.nonPrayerRate !== null
  );
  if (anchorOnDays.length >= 3 && anchorOffDays.length >= 3) {
    const onRate = Math.round(avg(anchorOnDays.map((d) => d.nonPrayerRate!)));
    const offRate = Math.round(avg(anchorOffDays.map((d) => d.nonPrayerRate!)));
    const lift = onRate - offRate;
    if (lift >= 12) {
      candidates.push({
        id: 'prayer_anchor_lift',
        category: 'prayer_anchor',
        tone: 'positive',
        title: 'الصلوات في وقتها ترفع إنتاجية يومك',
        summary: `في الأيام التي تؤدي فيها أغلب صلواتك في وقتها، يرتفع إنجازك في بقية عاداتك إلى ${onRate}% مقابل ${offRate}% عند التأخير (+${lift}%).`,
        actionHint: 'اعتبر أول صلاة في وقتها نقطة تثبيت (Anchor) لباقي مهام اليوم.',
        leftMetricLabel: 'صلوات في وقتها',
        leftMetricValue: `${onRate}%`,
        leftMetricPct: onRate,
        rightMetricLabel: 'صلوات متأخرة',
        rightMetricValue: `${offRate}%`,
        rightMetricPct: offRate,
        sampleSize: anchorOnDays.length + anchorOffDays.length,
        confidenceLabel: confidenceFromSample(
          anchorOnDays.length + anchorOffDays.length
        ),
        effectSize: lift,
      });
    }
  }

  // 7) Burnout Drift Detection (Recent 7 active days vs Prior 7)
  if (activeObs.length >= 10) {
    const recent7 = activeObs.slice(-5);
    const prev7 = activeObs.slice(-10, -5);
    const recentSleep = recent7
      .map((d) => d.sleepHours)
      .filter((s): s is number => s !== undefined);
    const prevSleep = prev7
      .map((d) => d.sleepHours)
      .filter((s): s is number => s !== undefined);
    const recentRate = Math.round(avg(recent7.map((d) => d.completionRate)));
    const prevRate = Math.round(avg(prev7.map((d) => d.completionRate)));

    if (recentSleep.length >= 3 && prevSleep.length >= 3) {
      const avgRecentSleep = Math.round(avg(recentSleep) * 10) / 10;
      const avgPrevSleep = Math.round(avg(prevSleep) * 10) / 10;
      const sleepDrop = Math.round((avgPrevSleep - avgRecentSleep) * 10) / 10;
      if (sleepDrop >= 0.8 && recentRate >= 60) {
        candidates.push({
          id: 'burnout_drift',
          category: 'burnout_drift',
          tone: 'warning',
          title: 'مؤشر إرهاق مبكر: نومك يتراجع رغم ثبات إنجازك',
          summary: `إنجازك ما زال جيدًا (${recentRate}%)، لكن متوسط نومك انخفض مؤخرًا من ${avgPrevSleep} إلى ${avgRecentSleep} ساعات — وهذا غالبًا يسبق هبوط الالتزام.`,
          actionHint: 'امنح نفسك ليلتين بنوم مبكر هذا الأسبوع قبل تراكم الإرهاق.',
          leftMetricLabel: 'متوسط النوم السابق',
          leftMetricValue: `${avgPrevSleep}س`,
          leftMetricPct: Math.min(100, Math.round((avgPrevSleep / 9) * 100)),
          rightMetricLabel: 'متوسط النوم مؤخرًا',
          rightMetricValue: `${avgRecentSleep}س`,
          rightMetricPct: Math.min(100, Math.round((avgRecentSleep / 9) * 100)),
          sampleSize: recentSleep.length + prevSleep.length,
          confidenceLabel: 'متوسطة',
          effectSize: Math.round(sleepDrop * 20),
        });
      }
    } else if (prevRate - recentRate >= 18) {
      candidates.push({
        id: 'momentum_drop',
        category: 'burnout_drift',
        tone: 'warning',
        title: 'هبوط تدريجي في الزخم آخر 5 أيام',
        summary: `انخفض معدل إنجازك من ${prevRate}% في الفترة السابقة إلى ${recentRate}% مؤخرًا.`,
        actionHint: 'ركّز على أول 3 عادات أساسية فقط ليومين حتى تستعيد الزخم.',
        leftMetricLabel: 'الفترة السابقة',
        leftMetricValue: `${prevRate}%`,
        leftMetricPct: prevRate,
        rightMetricLabel: 'آخر 5 أيام',
        rightMetricValue: `${recentRate}%`,
        rightMetricPct: recentRate,
        sampleSize: 10,
        confidenceLabel: 'متوسطة',
        effectSize: prevRate - recentRate,
      });
    }
  }

  // 8) Relapse / Bounce-Back Risk for Daily Habits
  let riskiestHabit: {
    habit: Habit;
    bounceRate: number;
    misses: number;
  } | null = null;
  for (const h of habits) {
    if (h.scheduleType !== 'daily') continue;
    let missWithNextDue = 0;
    let recoveredNextDay = 0;
    for (let i = 0; i < dates.length - 1; i++) {
      const d = dates[i];
      const nextD = dates[i + 1];
      if (!obsByDate.has(d) || !obsByDate.has(nextD)) continue;
      if (!isHabitDueOnDate(h, d) || !isHabitDueOnDate(h, nextD)) continue;
      const ev = evaluateHabitDay(h, logIndex.get(`${h.id}_${d}`));
      if (ev.status === 'incomplete' || ev.status === 'unlogged') {
        missWithNextDue += 1;
        const nextEv = evaluateHabitDay(h, logIndex.get(`${h.id}_${nextD}`));
        if (nextEv.status === 'completed') {
          recoveredNextDay += 1;
        }
      }
    }
    if (missWithNextDue >= 3) {
      const bounceRate = Math.round((recoveredNextDay / missWithNextDue) * 100);
      if (
        bounceRate <= 45 &&
        (!riskiestHabit || bounceRate < riskiestHabit.bounceRate)
      ) {
        riskiestHabit = { habit: h, bounceRate, misses: missWithNextDue };
      }
    }
  }

  if (riskiestHabit) {
    candidates.push({
      id: `relapse_${riskiestHabit.habit.id}`,
      category: 'relapse_risk',
      tone: 'warning',
      title: `صعوبة العودة بعد تفويت «${riskiestHabit.habit.title}»`,
      summary: `عندما تفوتك «${riskiestHabit.habit.title}»، تعود إليها في اليوم التالي بنسبة ${riskiestHabit.bounceRate}% فقط — أي أن التوقف ليوم واحد يميل للاستمرار عدة أيام.`,
      actionHint: 'طبّق قاعدة "عدم التفويت يومين متتاليين" ولو بأصغر نسخة ممكنة من العادة.',
      leftMetricLabel: 'الحد الآمن المقترح',
      leftMetricValue: '70%+',
      leftMetricPct: 70,
      rightMetricLabel: 'نسبة عودتك تاني يوم',
      rightMetricValue: `${riskiestHabit.bounceRate}%`,
      rightMetricPct: riskiestHabit.bounceRate,
      sampleSize: riskiestHabit.misses,
      confidenceLabel: confidenceFromSample(riskiestHabit.misses * 2),
      effectSize: 70 - riskiestHabit.bounceRate,
    });
  }

  // Sort by effect size * confidence weight and keep top 5 non-conflicting insights
  const sortedInsights = candidates
    .sort((a, b) => {
      const scoreA = a.effectSize * (a.confidenceLabel === 'عالية' ? 1.2 : 1);
      const scoreB = b.effectSize * (b.confidenceLabel === 'عالية' ? 1.2 : 1);
      return scoreB - scoreA;
    })
    .slice(0, 5);

  // Sleep Comparison Summary (>=7h vs <6h)
  const healthySleepDays = activeObs.filter(
    (d) => d.sleepHours !== undefined && d.sleepHours >= 7
  );
  const shortSleepDays = activeObs.filter(
    (d) => d.sleepHours !== undefined && d.sleepHours < 6
  );

  return {
    activeDaysCount: activeObs.length,
    reviewedDaysCount: reviewedObs.length,
    readyForDeepPatterns: activeObs.length >= 7,
    readyForAiDigest: activeObs.length >= 14,
    insights: sortedInsights,
    reviewTimeline: reviewedObs.slice(-14).map((r) => ({
      date: r.date,
      sleepHours: r.sleepHours,
      moodScore: r.moodScore,
      selfRating: r.selfRating,
      objectiveScore: r.objectiveScore,
      completionRate: r.completionRate,
    })),
    sleepComparison: {
      healthyAvgRate:
        healthySleepDays.length > 0
          ? Math.round(avg(healthySleepDays.map((d) => d.completionRate)))
          : null,
      healthyCount: healthySleepDays.length,
      shortAvgRate:
        shortSleepDays.length > 0
          ? Math.round(avg(shortSleepDays.map((d) => d.completionRate)))
          : null,
      shortCount: shortSleepDays.length,
    },
  };
}
