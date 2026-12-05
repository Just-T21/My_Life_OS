import { AchievementUnlock, Habit, HabitLog } from '../types/domain';
import { getMonthKey, getTodayKey, getWeekDays, getWeekPeriodKey } from './date';
import { buildLogIndex, computeHabitStreaks } from './analytics';
import { isHabitDueOnDate } from './schedule';

export interface BadgeDefinition {
  key: string;
  title: string;
  description: string;
  scope: 'lifetime' | 'weekly' | 'monthly';
  icon: string;
  tone: string;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    key: 'first_step',
    title: 'الخطوة الأولى',
    description: 'سجّلت أول إنجاز لك — البداية الهادئة هي الأهم.',
    scope: 'lifetime',
    icon: 'Sparkles',
    tone: '#0f766e',
  },
  {
    key: 'streak_3',
    title: 'انطلاقة 3 أيام',
    description: 'حافظت على سلسلة إنجاز لمدة 3 أيام متتالية.',
    scope: 'lifetime',
    icon: 'Flame',
    tone: '#f59e0b',
  },
  {
    key: 'streak_7',
    title: 'أسبوع متواصل',
    description: '7 أيام متتالية من الالتزام بعادة واحدة على الأقل.',
    scope: 'lifetime',
    icon: 'Award',
    tone: '#6366f1',
  },
  {
    key: 'streak_21',
    title: 'عادة راسخة',
    description: '21 يومًا متواصلة! خطواتك أصبحت جزءًا من روتينك.',
    scope: 'lifetime',
    icon: 'Crown',
    tone: '#10b981',
  },
  {
    key: 'weekly_momentum',
    title: 'إنجاز أسبوعي رائع',
    description: 'حققت 10 إنجازات مكتملة أو أكثر خلال هذا الأسبوع.',
    scope: 'weekly',
    icon: 'Zap',
    tone: '#0ea5e9',
  },
  {
    key: 'weekly_consistency',
    title: 'أسبوع متوازن',
    description: 'حققت نسبة التزام 75% فأكثر في أيامك المسجلة هذا الأسبوع.',
    scope: 'weekly',
    icon: 'ShieldCheck',
    tone: '#14b8a6',
  },
  {
    key: 'monthly_builder',
    title: 'بناء شهري قوي',
    description: 'أتممت 30 إنجازًا أو أكثر خلال هذا الشهر.',
    scope: 'monthly',
    icon: 'Trophy',
    tone: '#8b5cf6',
  },
  {
    key: 'habit_architect',
    title: 'مصمم الروتين',
    description: 'تتابع 5 عادات نشطة أو أكثر بانتظام.',
    scope: 'lifetime',
    icon: 'Layers',
    tone: '#ec4899',
  },
];

export interface EvaluatedAchievement {
  badge: BadgeDefinition;
  unlocked: boolean;
  unlockedAt?: string;
  periodKey: string;
}

export function evaluateAchievements(
  habits: Habit[],
  logs: HabitLog[],
  existingUnlocks: AchievementUnlock[],
  asOfDate: string = getTodayKey(),
  weekStartsOn: 6 | 0 | 1 = 6
): { newlyUnlocked: AchievementUnlock[]; all: EvaluatedAchievement[] } {
  const logIndex = buildLogIndex(logs);
  const weekPeriod = getWeekPeriodKey(asOfDate, weekStartsOn);
  const monthPeriod = `M:${getMonthKey(asOfDate)}`;
  const weekDays = new Set(getWeekDays(asOfDate, weekStartsOn));
  const currentMonth = getMonthKey(asOfDate);

  const completedLogs = logs.filter((l) => l.status === 'completed');
  const maxStreak = habits.reduce((max, h) => {
    const s = computeHabitStreaks(h, logIndex, asOfDate);
    return Math.max(max, s.longestStreak);
  }, 0);

  const weeklyCompleted = completedLogs.filter((l) => weekDays.has(l.date)).length;
  const monthlyCompleted = completedLogs.filter(
    (l) => getMonthKey(l.date) === currentMonth
  ).length;

  let weeklyActionable = 0;
  let weeklyScore = 0;
  for (const day of weekDays) {
    if (day > asOfDate) continue;
    for (const habit of habits) {
      if (!isHabitDueOnDate(habit, day)) continue;
      const log = logIndex.get(`${habit.id}_${day}`);
      if (!log || log.status === 'skipped' || log.status === 'unlogged') continue;
      weeklyActionable++;
      if (log.status === 'completed') weeklyScore += 1;
      else if (log.status === 'partial') weeklyScore += 0.5;
    }
  }
  const weeklyRate = weeklyActionable > 0 ? (weeklyScore / weeklyActionable) * 100 : 0;

  const activeHabitsCount = habits.filter((h) => h.status === 'active').length;

  const conditionMet: Record<string, boolean> = {
    first_step: completedLogs.length >= 1,
    streak_3: maxStreak >= 3,
    streak_7: maxStreak >= 7,
    streak_21: maxStreak >= 21,
    weekly_momentum: weeklyCompleted >= 10,
    weekly_consistency: weeklyActionable >= 5 && weeklyRate >= 75,
    monthly_builder: monthlyCompleted >= 30,
    habit_architect: activeHabitsCount >= 5,
  };

  const existingMap = new Map<string, AchievementUnlock>();
  for (const u of existingUnlocks) {
    existingMap.set(`${u.badgeKey}_${u.periodKey}`, u);
  }

  const nowIso = new Date().toISOString();
  const newlyUnlocked: AchievementUnlock[] = [];
  const all: EvaluatedAchievement[] = [];

  for (const badge of BADGE_DEFINITIONS) {
    const periodKey =
      badge.scope === 'weekly'
        ? weekPeriod
        : badge.scope === 'monthly'
          ? monthPeriod
          : 'lifetime';
    const lookupKey = `${badge.key}_${periodKey}`;
    const existing = existingMap.get(lookupKey);

    if (existing) {
      all.push({ badge, unlocked: true, unlockedAt: existing.unlockedAt, periodKey });
    } else if (conditionMet[badge.key]) {
      const created: AchievementUnlock = {
        id: lookupKey,
        badgeKey: badge.key,
        periodKey,
        unlockedAt: nowIso,
      };
      newlyUnlocked.push(created);
      all.push({ badge, unlocked: true, unlockedAt: nowIso, periodKey });
    } else {
      all.push({ badge, unlocked: false, periodKey });
    }
  }

  return { newlyUnlocked, all };
}
