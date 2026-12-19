import { CheckInStatus, Habit, HabitLog, PrayerKey } from '../types/domain';
import { addDays, getDateRange, getTodayKey, getWeekDays } from './date';
import { evaluateHabitDay, getStatusScore } from './evaluation';
import { detectPrayerKey } from './prayerTimes';
import { isHabitDueOnDate } from './schedule';

export interface DailySummary {
  date: string;
  dueCount: number;
  completedCount: number;
  partialCount: number;
  skippedCount: number;
  incompleteCount: number;
  unloggedCount: number;
  remainingCount: number;
  completionRate: number; // 0..100 based on due items (excluding skipped from penalty)
}

export interface HabitStreakStats {
  currentStreak: number;
  longestStreak: number;
}

export interface HabitAnalyticsSummary {
  habitId: string;
  dueDays: number;
  loggedDays: number;
  completedDays: number;
  partialDays: number;
  skippedDays: number;
  incompleteDays: number;
  unloggedDays: number;
  adherenceRate: number; // 0..100 based on logged actionable due days
  loggingCoverageRate: number; // 0..100 logged / actionable due days
  averageProgress: number; // 0..100 average progressRatio on logged days
  totalValue: number;
  currentStreak: number;
  longestStreak: number;
}

export interface PeriodPoint {
  date: string;
  label: string;
  completionRate: number;
  completedCount: number;
  dueCount: number;
}

export interface PeriodComparison {
  currentRate: number;
  previousRate: number;
  deltaPercentagePoints: number;
  currentCompletedTotal: number;
  previousCompletedTotal: number;
}

export interface OverallAnalytics {
  adherenceRate: number;
  loggingCoverageRate: number;
  totalCompletions: number;
  totalDueActionable: number;
  activeDaysCount: number;
  bestCurrentStreak: number;
  bestLongestStreak: number;
  habitStats: HabitAnalyticsSummary[];
  topHabits: HabitAnalyticsSummary[];
  lowestHabits: HabitAnalyticsSummary[];
  weeklySeries: PeriodPoint[];
  monthlySeries: PeriodPoint[];
  weeklyComparison: PeriodComparison;
  monthlyComparison: PeriodComparison;
}

export function buildLogIndex(logs: HabitLog[]): Map<string, HabitLog> {
  const map = new Map<string, HabitLog>();
  for (const log of logs) {
    map.set(`${log.habitId}_${log.date}`, log);
  }
  return map;
}

export function getDailySummary(
  habits: Habit[],
  logIndex: Map<string, HabitLog>,
  dateKey: string
): DailySummary {
  const dueHabits = habits.filter((h) => isHabitDueOnDate(h, dateKey));
  let completedCount = 0;
  let partialCount = 0;
  let skippedCount = 0;
  let incompleteCount = 0;
  let unloggedCount = 0;

  for (const habit of dueHabits) {
    const log = logIndex.get(`${habit.id}_${dateKey}`);
    const evalResult = evaluateHabitDay(habit, log);
    switch (evalResult.status) {
      case 'completed':
        completedCount++;
        break;
      case 'partial':
        partialCount++;
        break;
      case 'skipped':
        skippedCount++;
        break;
      case 'incomplete':
        incompleteCount++;
        break;
      case 'unlogged':
        unloggedCount++;
        break;
    }
  }

  const actionableDue = Math.max(0, dueHabits.length - skippedCount);
  const weightedCompleted = completedCount + partialCount * 0.5;
  const completionRate =
    actionableDue > 0 ? Math.round((weightedCompleted / actionableDue) * 100) : 0;
  const remainingCount = unloggedCount + partialCount;

  return {
    date: dateKey,
    dueCount: dueHabits.length,
    completedCount,
    partialCount,
    skippedCount,
    incompleteCount,
    unloggedCount,
    remainingCount,
    completionRate,
  };
}

/**
 * Computes Current Streak and Longest Streak for a habit up to `asOfDate`.
 * Non-due days (before startDate, off-days, paused days) and 'skipped' days never break streaks.
 * Today being 'unlogged' does not erase yesterday's active streak.
 */
export function computeHabitStreaks(
  habit: Habit,
  logIndex: Map<string, HabitLog>,
  asOfDate: string = getTodayKey()
): HabitStreakStats {
  if (asOfDate < habit.startDate) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  if (habit.kind === 'one_time' || habit.scheduleType === 'one_time') {
    const targetDate = habit.dueDate || habit.startDate;
    const log = logIndex.get(`${habit.id}_${targetDate}`);
    const done = log?.status === 'completed' ? 1 : 0;
    return { currentStreak: done, longestStreak: done };
  }

  // Weekly count habits calculate streak by consecutive successful weeks
  if (habit.scheduleType === 'weekly_count') {
    return computeWeeklyCountStreaks(habit, logIndex, asOfDate);
  }

  const allDays = getDateRange(habit.startDate, asOfDate);
  let longestStreak = 0;
  let running = 0;

  for (const day of allDays) {
    if (!isHabitDueOnDate(habit, day)) {
      continue;
    }
    const log = logIndex.get(`${habit.id}_${day}`);
    const status: CheckInStatus = log?.status ?? 'unlogged';

    if (status === 'completed') {
      running++;
      if (running > longestStreak) longestStreak = running;
    } else if (status === 'skipped') {
      // Skipped days preserve the streak without adding to it
      continue;
    } else if (day === asOfDate && status === 'unlogged') {
      // Today not logged yet — preserve streak up to yesterday
      continue;
    } else {
      running = 0;
    }
  }

  return {
    currentStreak: running,
    longestStreak,
  };
}

function computeWeeklyCountStreaks(
  habit: Habit,
  logIndex: Map<string, HabitLog>,
  asOfDate: string
): HabitStreakStats {
  const allDays = getDateRange(habit.startDate, asOfDate);
  const weekBuckets = new Map<string, { completed: number; hasCurrentDay: boolean }>();

  for (const day of allDays) {
    const weekDays = getWeekDays(day, 6);
    const weekKey = weekDays[0];
    const bucket = weekBuckets.get(weekKey) ?? { completed: 0, hasCurrentDay: false };
    if (day === asOfDate) bucket.hasCurrentDay = true;
    const log = logIndex.get(`${habit.id}_${day}`);
    if (log?.status === 'completed') {
      bucket.completed++;
    }
    weekBuckets.set(weekKey, bucket);
  }

  let longest = 0;
  let running = 0;
  const target = Math.max(1, habit.weeklyTarget);

  for (const bucket of weekBuckets.values()) {
    if (bucket.completed >= target) {
      running++;
      if (running > longest) longest = running;
    } else if (bucket.hasCurrentDay) {
      // Current week still in progress
      continue;
    } else {
      running = 0;
    }
  }

  return { currentStreak: running, longestStreak: longest };
}

export function computeHabitAnalytics(
  habit: Habit,
  logIndex: Map<string, HabitLog>,
  startDate: string,
  endDate: string,
  asOfDate: string = getTodayKey()
): HabitAnalyticsSummary {
  const effectiveStart = startDate > habit.startDate ? startDate : habit.startDate;
  const days = effectiveStart <= endDate ? getDateRange(effectiveStart, endDate) : [];

  let dueDays = 0;
  let completedDays = 0;
  let partialDays = 0;
  let skippedDays = 0;
  let incompleteDays = 0;
  let unloggedDays = 0;
  let totalValue = 0;
  let progressSum = 0;
  let progressCount = 0;

  for (const day of days) {
    if (!isHabitDueOnDate(habit, day)) continue;
    dueDays++;
    const log = logIndex.get(`${habit.id}_${day}`);
    const evalResult = evaluateHabitDay(habit, log);

    switch (evalResult.status) {
      case 'completed':
        completedDays++;
        totalValue += evalResult.value;
        progressSum += evalResult.progressRatio;
        progressCount++;
        break;
      case 'partial':
        partialDays++;
        totalValue += evalResult.value;
        progressSum += evalResult.progressRatio;
        progressCount++;
        break;
      case 'skipped':
        skippedDays++;
        break;
      case 'incomplete':
        incompleteDays++;
        totalValue += evalResult.value;
        progressSum += evalResult.progressRatio;
        progressCount++;
        break;
      case 'unlogged':
        unloggedDays++;
        break;
    }
  }

  const actionableDueDays = Math.max(0, dueDays - skippedDays);
  const loggedActionableDays = completedDays + partialDays + incompleteDays;

  let adherenceRate = 0;
  if (habit.scheduleType === 'weekly_count' && days.length > 0) {
    const weeks = Math.max(1, Math.ceil(days.length / 7));
    const expectedCompletions = weeks * Math.max(1, habit.weeklyTarget);
    adherenceRate = Math.min(
      100,
      Math.round(((completedDays + partialDays * 0.5) / expectedCompletions) * 100)
    );
  } else if (loggedActionableDays > 0) {
    const scoreSum = completedDays * 1 + partialDays * 0.5;
    adherenceRate = Math.round((scoreSum / loggedActionableDays) * 100);
  }

  const loggingCoverageRate =
    actionableDueDays > 0
      ? Math.round((loggedActionableDays / actionableDueDays) * 100)
      : 0;

  const averageProgress =
    progressCount > 0 ? Math.round((progressSum / progressCount) * 100) : 0;

  const streaks = computeHabitStreaks(habit, logIndex, asOfDate);

  return {
    habitId: habit.id,
    dueDays,
    loggedDays: loggedActionableDays,
    completedDays,
    partialDays,
    skippedDays,
    incompleteDays,
    unloggedDays,
    adherenceRate,
    loggingCoverageRate,
    averageProgress,
    totalValue,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
  };
}

function buildDailySeries(
  habits: Habit[],
  logIndex: Map<string, HabitLog>,
  dates: string[]
): PeriodPoint[] {
  return dates.map((date) => {
    const summary = getDailySummary(habits, logIndex, date);
    return {
      date,
      label: date.slice(5),
      completionRate: summary.completionRate,
      completedCount: summary.completedCount,
      dueCount: summary.dueCount,
    };
  });
}

function computePeriodStats(
  habits: Habit[],
  logIndex: Map<string, HabitLog>,
  dates: string[]
): { rate: number; completedTotal: number; loggedTotal: number } {
  let scoreTotal = 0;
  let loggedTotal = 0;
  let completedTotal = 0;

  for (const date of dates) {
    for (const habit of habits) {
      if (!isHabitDueOnDate(habit, date)) continue;
      const log = logIndex.get(`${habit.id}_${date}`);
      const status: CheckInStatus = log?.status ?? 'unlogged';
      const score = getStatusScore(status);
      if (score !== null) {
        scoreTotal += score;
        loggedTotal++;
        if (status === 'completed') completedTotal++;
      }
    }
  }

  return {
    rate: loggedTotal > 0 ? Math.round((scoreTotal / loggedTotal) * 100) : 0,
    completedTotal,
    loggedTotal,
  };
}

export function computeOverallAnalytics(
  habits: Habit[],
  logs: HabitLog[],
  asOfDate: string = getTodayKey()
): OverallAnalytics {
  const logIndex = buildLogIndex(logs);
  const start30 = addDays(asOfDate, -29);
  const last7Dates = getDateRange(addDays(asOfDate, -6), asOfDate);
  const prev7Dates = getDateRange(addDays(asOfDate, -13), addDays(asOfDate, -7));
  const last30Dates = getDateRange(start30, asOfDate);
  const prev30Dates = getDateRange(addDays(asOfDate, -59), addDays(asOfDate, -30));

  const habitStats = habits.map((habit) =>
    computeHabitAnalytics(habit, logIndex, start30, asOfDate, asOfDate)
  );

  let totalScore = 0;
  let totalLogged = 0;
  let totalDueActionable = 0;
  let totalCompletions = 0;

  for (const stat of habitStats) {
    totalScore += stat.completedDays + stat.partialDays * 0.5;
    totalLogged += stat.loggedDays;
    totalDueActionable += Math.max(0, stat.dueDays - stat.skippedDays);
    totalCompletions += stat.completedDays;
  }

  const adherenceRate = totalLogged > 0 ? Math.round((totalScore / totalLogged) * 100) : 0;
  const loggingCoverageRate =
    totalDueActionable > 0 ? Math.round((totalLogged / totalDueActionable) * 100) : 0;

  const activeDaysSet = new Set<string>();
  for (const log of logs) {
    if (log.date >= start30 && log.date <= asOfDate && (log.status === 'completed' || log.status === 'partial')) {
      activeDaysSet.add(log.date);
    }
  }

  const bestCurrentStreak = habitStats.reduce(
    (max, item) => Math.max(max, item.currentStreak),
    0
  );
  const bestLongestStreak = habitStats.reduce(
    (max, item) => Math.max(max, item.longestStreak),
    0
  );

  const ranked = habitStats
    .filter((s) => s.loggedDays > 0)
    .slice()
    .sort((a, b) => b.adherenceRate - a.adherenceRate);

  const topHabits = ranked.slice(0, 3);
  const lowestHabits = ranked.slice(-3).reverse();

  const curWeek = computePeriodStats(habits, logIndex, last7Dates);
  const prevWeek = computePeriodStats(habits, logIndex, prev7Dates);
  const curMonth = computePeriodStats(habits, logIndex, last30Dates);
  const prevMonth = computePeriodStats(habits, logIndex, prev30Dates);

  return {
    adherenceRate,
    loggingCoverageRate,
    totalCompletions,
    totalDueActionable,
    activeDaysCount: activeDaysSet.size,
    bestCurrentStreak,
    bestLongestStreak,
    habitStats,
    topHabits,
    lowestHabits,
    weeklySeries: buildDailySeries(habits, logIndex, last7Dates),
    monthlySeries: buildDailySeries(habits, logIndex, last30Dates),
    weeklyComparison: {
      currentRate: curWeek.rate,
      previousRate: prevWeek.rate,
      deltaPercentagePoints: curWeek.rate - prevWeek.rate,
      currentCompletedTotal: curWeek.completedTotal,
      previousCompletedTotal: prevWeek.completedTotal,
    },
    monthlyComparison: {
      currentRate: curMonth.rate,
      previousRate: prevMonth.rate,
      deltaPercentagePoints: curMonth.rate - prevMonth.rate,
      currentCompletedTotal: curMonth.completedTotal,
      previousCompletedTotal: prevMonth.completedTotal,
    },
  };
}

export interface PrayerPerItemInsight {
  totalCompleted: number;
  onTime: number;
  late: number;
  congregation: number;
  solo: number;
}

export interface PrayerInsightsSummary {
  totalCompletedPrayers: number;
  onTimeCount: number;
  lateCount: number;
  onTimeRate: number | null;
  lateRate: number | null;
  congregationCount: number;
  soloCount: number;
  congregationRate: number | null;
  soloRate: number | null;
  perPrayer: Record<PrayerKey, PrayerPerItemInsight>;
}

export interface QadaPrayerEntry {
  habitId: string;
  prayerKey: PrayerKey;
  title: string;
  date: string;
  source?: 'missed' | 'unlogged';
}

export interface PrayerQadaSummary {
  totalMissed: number;
  missedByPrayer: Record<PrayerKey, number>;
  missedEntries: QadaPrayerEntry[];
  totalUnloggedPast: number;
  unloggedPastEntries: QadaPrayerEntry[];
}

/**
 * Finds up to `maxLookbackDays` recent due past dates (yesterday backwards)
 * for an obligatory prayer habit that remain completely unlogged.
 */
export function findRecentUnloggedPrayerDates(
  habit: Habit,
  logIndex: Map<string, HabitLog>,
  today: string = getTodayKey(),
  maxLookbackDays: number = 3
): string[] {
  if (!detectPrayerKey(habit)) return [];
  const dates: string[] = [];
  for (let offset = 1; offset <= maxLookbackDays; offset++) {
    const d = addDays(today, -offset);
    if (d < habit.startDate) break;
    if (!isHabitDueOnDate(habit, d)) continue;
    if (!logIndex.has(`${habit.id}_${d}`)) {
      dates.push(d);
    }
  }
  return dates;
}

/**
 * Computes obligatory prayers (excluding Duha) requiring Qada:
 * - Confirmed missed prayers (`status === 'incomplete'`), always included.
 * - Unlogged past prayers (`unloggedPastEntries`), also merged into `missedEntries` / `totalMissed`
 *   when `countUnloggedAsQada` is enabled (opt-in user preference).
 */
export function computePrayerQadaSummary(
  habits: Habit[],
  logs: HabitLog[],
  today: string = getTodayKey(),
  countUnloggedAsQada: boolean = false
): PrayerQadaSummary {
  const prayerHabits: Array<{ habit: Habit; prayerKey: PrayerKey }> = [];
  const habitById = new Map<string, { habit: Habit; prayerKey: PrayerKey }>();

  for (const h of habits) {
    const key = detectPrayerKey(h);
    if (key) {
      prayerHabits.push({ habit: h, prayerKey: key });
      habitById.set(h.id, { habit: h, prayerKey: key });
    }
  }

  const missedByPrayer: Record<PrayerKey, number> = {
    fajr: 0,
    dhuhr: 0,
    asr: 0,
    maghrib: 0,
    isha: 0,
  };
  const missedEntries: QadaPrayerEntry[] = [];

  for (const log of logs) {
    if (log.status !== 'incomplete' || log.date > today) continue;
    const info = habitById.get(log.habitId);
    if (!info) continue;
    missedByPrayer[info.prayerKey] += 1;
    missedEntries.push({
      habitId: log.habitId,
      prayerKey: info.prayerKey,
      title: info.habit.title,
      date: log.date,
      source: 'missed',
    });
  }

  const logIndex = buildLogIndex(logs);
  const unloggedPastEntries: QadaPrayerEntry[] = [];
  const yesterday = addDays(today, -1);
  const maxDaysBack = countUnloggedAsQada ? 365 : 30;
  let scanStart = addDays(today, -maxDaysBack);

  if (countUnloggedAsQada && prayerHabits.length > 0) {
    let earliestStart = prayerHabits[0].habit.startDate;
    for (const { habit } of prayerHabits) {
      if (habit.startDate < earliestStart) {
        earliestStart = habit.startDate;
      }
    }
    if (earliestStart > scanStart) {
      scanStart = earliestStart;
    }
  }

  if (yesterday >= scanStart && prayerHabits.length > 0) {
    const pastDates = getDateRange(scanStart, yesterday).reverse();
    for (const d of pastDates) {
      for (const { habit, prayerKey } of prayerHabits) {
        if (!isHabitDueOnDate(habit, d)) continue;
        if (!logIndex.has(`${habit.id}_${d}`)) {
          const entry: QadaPrayerEntry = {
            habitId: habit.id,
            prayerKey,
            title: habit.title,
            date: d,
            source: 'unlogged',
          };
          unloggedPastEntries.push(entry);
          if (countUnloggedAsQada) {
            missedByPrayer[prayerKey] += 1;
            missedEntries.push(entry);
          }
        }
      }
    }
  }

  missedEntries.sort((a, b) => b.date.localeCompare(a.date));

  return {
    totalMissed: missedEntries.length,
    missedByPrayer,
    missedEntries,
    totalUnloggedPast: unloggedPastEntries.length,
    unloggedPastEntries,
  };
}

export function computePrayerInsights(
  habits: Habit[],
  logs: HabitLog[],
  startDate: string,
  endDate: string
): PrayerInsightsSummary {
  const prayerHabitMap = new Map<string, PrayerKey>();
  for (const h of habits) {
    const key = detectPrayerKey(h);
    if (key) prayerHabitMap.set(h.id, key);
  }

  const perPrayer: Record<PrayerKey, PrayerPerItemInsight> = {
    fajr: { totalCompleted: 0, onTime: 0, late: 0, congregation: 0, solo: 0 },
    dhuhr: { totalCompleted: 0, onTime: 0, late: 0, congregation: 0, solo: 0 },
    asr: { totalCompleted: 0, onTime: 0, late: 0, congregation: 0, solo: 0 },
    maghrib: { totalCompleted: 0, onTime: 0, late: 0, congregation: 0, solo: 0 },
    isha: { totalCompleted: 0, onTime: 0, late: 0, congregation: 0, solo: 0 },
  };

  let totalCompletedPrayers = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let congregationCount = 0;
  let soloCount = 0;

  for (const log of logs) {
    if (log.date < startDate || log.date > endDate) continue;
    if (log.status !== 'completed') continue;
    const key = prayerHabitMap.get(log.habitId);
    if (!key) continue;

    totalCompletedPrayers++;
    perPrayer[key].totalCompleted++;

    if (log.prayerTiming === 'on_time') {
      onTimeCount++;
      perPrayer[key].onTime++;
    } else if (log.prayerTiming === 'late') {
      lateCount++;
      perPrayer[key].late++;
    }

    if (log.prayerCongregation === 'congregation') {
      congregationCount++;
      perPrayer[key].congregation++;
    } else if (log.prayerCongregation === 'solo') {
      soloCount++;
      perPrayer[key].solo++;
    }
  }

  const timingRecorded = onTimeCount + lateCount;
  const congRecorded = congregationCount + soloCount;
  const onTimeRate =
    timingRecorded > 0 ? Math.round((onTimeCount / timingRecorded) * 100) : null;
  const congregationRate =
    congRecorded > 0 ? Math.round((congregationCount / congRecorded) * 100) : null;

  return {
    totalCompletedPrayers,
    onTimeCount,
    lateCount,
    onTimeRate,
    lateRate: onTimeRate !== null ? 100 - onTimeRate : null,
    congregationCount,
    soloCount,
    congregationRate,
    soloRate: congregationRate !== null ? 100 - congregationRate : null,
    perPrayer,
  };
}
