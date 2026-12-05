import { CheckInStatus, Habit, HabitLog } from '../types/domain';

export interface HabitDayEvaluation {
  status: CheckInStatus;
  value: number;
  target: number;
  progressRatio: number; // 0..1
  displayProgressText: string;
}

export function getEffectiveTarget(habit: Habit, log?: HabitLog): number {
  if (log && typeof log.targetSnapshot === 'number' && log.targetSnapshot >= 0) {
    // Allow 0 target for negative habits (e.g., 0 cigarettes)
    if (habit.type === 'negative') return log.targetSnapshot;
    if (log.targetSnapshot > 0) return log.targetSnapshot;
  }
  return habit.type === 'negative'
    ? Math.max(0, habit.targetValue)
    : Math.max(1, habit.targetValue);
}

/**
 * Derives CheckInStatus from a numeric logged value according to habit type.
 */
export function computeStatusFromValue(
  habit: Habit,
  value: number,
  targetOverride?: number
): CheckInStatus {
  const target =
    targetOverride !== undefined
      ? targetOverride
      : habit.type === 'negative'
        ? Math.max(0, habit.targetValue)
        : Math.max(1, habit.targetValue);

  if (habit.type === 'boolean') {
    return value >= 1 ? 'completed' : 'incomplete';
  }

  if (habit.type === 'numeric' || habit.type === 'duration') {
    if (value >= target) return 'completed';
    if (value > 0) return 'partial';
    return 'incomplete';
  }

  // Negative / Reduction habit: lower occurrences is better!
  if (value <= target) return 'completed';
  if (target > 0 && value <= Math.ceil(target * 1.5)) return 'partial';
  return 'incomplete';
}

export function evaluateHabitDay(habit: Habit, log?: HabitLog): HabitDayEvaluation {
  const target = getEffectiveTarget(habit, log);

  if (!log) {
    return {
      status: 'unlogged',
      value: 0,
      target,
      progressRatio: 0,
      displayProgressText: formatDefaultProgressText(habit, 0, target, 'unlogged'),
    };
  }

  const { status, value } = log;

  if (status === 'unlogged') {
    return {
      status: 'unlogged',
      value: 0,
      target,
      progressRatio: 0,
      displayProgressText: formatDefaultProgressText(habit, 0, target, 'unlogged'),
    };
  }

  if (status === 'skipped') {
    return {
      status: 'skipped',
      value,
      target,
      progressRatio: 0,
      displayProgressText: 'تم التخطي',
    };
  }

  if (habit.type === 'boolean') {
    const completed = status === 'completed';
    return {
      status,
      value: completed ? 1 : 0,
      target: 1,
      progressRatio: completed ? 1 : status === 'partial' ? 0.5 : 0,
      displayProgressText: completed ? 'مكتملة' : status === 'partial' ? 'جزئية' : 'غير مكتملة',
    };
  }

  if (habit.type === 'negative') {
    let ratio = 0;
    if (status === 'completed' || value <= target) {
      ratio = 1;
    } else if (status === 'partial') {
      ratio = 0.5;
    } else {
      ratio = 0;
    }
    return {
      status,
      value,
      target,
      progressRatio: ratio,
      displayProgressText:
        target === 0
          ? `${value} ${habit.targetUnit || 'مرة'} (الهدف: 0)`
          : `${value} / ${target} ${habit.targetUnit || 'مرة'} كحد أقصى`,
    };
  }

  // numeric or duration
  const ratio =
    status === 'completed'
      ? 1
      : Math.min(1, Math.max(0, value / Math.max(1, target)));

  return {
    status,
    value,
    target,
    progressRatio: ratio,
    displayProgressText: `${value} / ${target} ${habit.targetUnit || ''}`.trim(),
  };
}

function formatDefaultProgressText(
  habit: Habit,
  value: number,
  target: number,
  status: CheckInStatus
): string {
  if (status === 'unlogged') {
    if (habit.type === 'boolean') return 'لم يتم التسجيل';
    if (habit.type === 'negative') {
      return target === 0
        ? 'الهدف: 0 مرات'
        : `الحد الأقصى: ${target} ${habit.targetUnit || 'مرة'}`;
    }
    return `${value} / ${target} ${habit.targetUnit || ''}`.trim();
  }
  return '';
}

export function getStatusScore(status: CheckInStatus): number | null {
  switch (status) {
    case 'completed':
      return 1;
    case 'partial':
      return 0.5;
    case 'incomplete':
      return 0;
    case 'skipped':
    case 'unlogged':
      return null; // Excluded from adherence denominator
  }
}

export function getStatusLabelArabic(status: CheckInStatus): string {
  switch (status) {
    case 'completed':
      return 'مكتملة';
    case 'partial':
      return 'مكتملة جزئيًا';
    case 'skipped':
      return 'تم التخطي';
    case 'incomplete':
      return 'غير مكتملة';
    case 'unlogged':
      return 'لم يتم التسجيل';
  }
}
