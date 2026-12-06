import { Habit, PrayerCityId } from '../types/domain';
import { addDays, diffDays, getDayOfWeek, getTodayKey, getWeekDays } from './date';
import { resolveHabitTimeForDate } from './prayerTimes';

export function isHabitActiveOnDate(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.startDate) {
    return false;
  }
  if (habit.status === 'paused') {
    if (!habit.pausedAt) return false;
    const pausedDate = habit.pausedAt.slice(0, 10);
    return dateKey < pausedDate;
  }
  return true;
}

/**
 * Determines whether a habit/task is scheduled (due or available) on a given YYYY-MM-DD date.
 */
export function isHabitDueOnDate(habit: Habit, dateKey: string): boolean {
  if (!isHabitActiveOnDate(habit, dateKey)) {
    return false;
  }

  if (habit.kind === 'one_time' || habit.scheduleType === 'one_time') {
    const targetDate = habit.dueDate || habit.startDate;
    return dateKey === targetDate;
  }

  switch (habit.scheduleType) {
    case 'daily':
      return true;
    case 'specific_days':
      return habit.scheduleDays.includes(getDayOfWeek(dateKey));
    case 'weekly_count':
      // Available on any active day of the week until weekly target is completed
      return true;
    case 'custom': {
      const interval = Math.max(1, habit.customIntervalDays || 1);
      const delta = diffDays(habit.startDate, dateKey);
      return delta >= 0 && delta % interval === 0;
    }
    default:
      return true;
  }
}

/**
 * Returns whether a date is a strict scheduled day (where skipping/missing matters daily)
 * vs flexible weekly_count day.
 */
export function isStrictScheduledHabit(habit: Habit): boolean {
  return habit.scheduleType !== 'weekly_count';
}

export function sortHabitsForDisplay(
  habits: Habit[],
  sortMode: 'manual' | 'time',
  dateKey: string = getTodayKey(),
  cityId: PrayerCityId = 'cairo'
): Habit[] {
  const copy = [...habits];
  if (sortMode === 'time') {
    return copy.sort((a, b) => {
      const aTime = resolveHabitTimeForDate(a, dateKey, cityId).timeOfDay || '99:99';
      const bTime = resolveHabitTimeForDate(b, dateKey, cityId).timeOfDay || '99:99';
      if (aTime !== bTime) {
        return aTime.localeCompare(bTime);
      }
      return a.sortOrder - b.sortOrder;
    });
  }
  return copy.sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getWeeklyProgressCount(
  habitId: string,
  dateKey: string,
  weekStartsOn: 6 | 0 | 1,
  completedDates: Set<string>
): number {
  const weekDays = getWeekDays(dateKey, weekStartsOn);
  return weekDays.filter((d) => completedDates.has(`${habitId}_${d}`)).length;
}

export function getHabitScheduleLabel(habit: Habit): string {
  if (habit.kind === 'one_time' || habit.scheduleType === 'one_time') {
    return `مرة واحدة (${habit.dueDate || habit.startDate})`;
  }
  switch (habit.scheduleType) {
    case 'daily':
      return 'يوميًا';
    case 'specific_days': {
      const names = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      if (habit.scheduleDays.length === 0) return 'أيام محددة';
      return habit.scheduleDays
        .slice()
        .sort((a, b) => a - b)
        .map((d) => names[d])
        .join('، ');
    }
    case 'weekly_count':
      return `${habit.weeklyTarget} مرات أسبوعيًا`;
    case 'custom':
      return `كل ${Math.max(1, habit.customIntervalDays)} أيام`;
    default:
      return 'يوميًا';
  }
}

export function getRecentDateKeys(endDateKey: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(addDays(endDateKey, -i));
  }
  return keys;
}
