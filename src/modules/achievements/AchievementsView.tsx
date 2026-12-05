import React, { useMemo } from 'react';
import { Flame, Lock, Sparkles } from 'lucide-react';
import { evaluateAchievements } from '../../core/domain/achievements';
import { buildLogIndex, computeHabitStreaks } from '../../core/domain/analytics';
import { getTodayKey } from '../../core/domain/date';
import { useApp } from '../../core/state/AppContext';
import { HabitIcon } from '../../shared/components/IconResolver';

export const AchievementsView: React.FC = () => {
  const { habits, logs, achievements, settings } = useApp();
  const today = getTodayKey();

  const evaluated = useMemo(
    () =>
      evaluateAchievements(
        habits,
        logs,
        achievements,
        today,
        settings.weekStartsOn
      ),
    [achievements, habits, logs, settings.weekStartsOn, today]
  );

  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);

  const habitStreaks = useMemo(() => {
    return habits
      .filter((h) => h.status === 'active')
      .map((h) => ({
        habit: h,
        ...computeHabitStreaks(h, logIndex, today),
      }))
      .sort((a, b) => b.currentStreak - a.currentStreak);
  }, [habits, logIndex, today]);

  const unlockedCount = evaluated.all.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            التحفيز والإنجازات
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            احتفل بخطواتك الإيجابية — يوم هادئ أو متعب لا يمحو ما بنيته
          </p>
        </div>
        <div
          className="px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 tabular-nums"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Sparkles className="w-4 h-4" />
          <span>
            {unlockedCount} / {evaluated.all.length} شارة مفتوحة
          </span>
        </div>
      </div>

      {/* Badges Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {evaluated.all.map(({ badge, unlocked }) => (
          <div
            key={badge.key}
            className="card-surface p-4 flex items-start gap-3.5 transition-all"
            style={{
              opacity: unlocked ? 1 : 0.65,
              borderColor: unlocked
                ? 'color-mix(in srgb, var(--accent) 35%, var(--border-color))'
                : 'var(--border-color)',
            }}
          >
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: unlocked ? `${badge.tone}20` : 'var(--bg-subtle)',
                color: unlocked ? badge.tone : 'var(--text-muted)',
              }}
            >
              {unlocked ? (
                <HabitIcon name={badge.icon} className="w-5 h-5" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {badge.title}
                </h3>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                  style={{
                    backgroundColor: unlocked ? 'var(--success-soft)' : 'var(--bg-subtle)',
                    color: unlocked ? 'var(--success)' : 'var(--text-muted)',
                  }}
                >
                  {badge.scope === 'weekly'
                    ? 'أسبوعي'
                    : badge.scope === 'monthly'
                      ? 'شهري'
                      : 'دائم'}
                </span>
              </div>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {badge.description}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Active Streaks Leaderboard */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
          <Flame className="w-4 h-4" style={{ color: 'var(--warning)' }} />
          <span>سلاسل الإنجاز لكل عادة</span>
        </h2>

        {habitStreaks.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            أضف عادات وابدأ بتسجيلها لرؤية سلاسل الإنجاز هنا.
          </p>
        ) : (
          <div className="space-y-2">
            {habitStreaks.map(({ habit, currentStreak, longestStreak }) => (
              <div
                key={habit.id}
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-color)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${habit.color}1a`, color: habit.color }}
                  >
                    <HabitIcon name={habit.icon} className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-semibold truncate">{habit.title}</span>
                </div>

                <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                  <span style={{ color: 'var(--warning)' }} className="font-bold">
                    الحالي: {currentStreak}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    الأطول: {longestStreak}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
