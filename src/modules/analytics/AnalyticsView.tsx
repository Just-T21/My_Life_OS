import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  Info,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  buildLogIndex,
  computeHabitAnalytics,
  computeOverallAnalytics,
  computePrayerInsights,
  computePrayerQadaSummary,
} from '../../core/domain/analytics';
import { addDays, getTodayKey } from '../../core/domain/date';
import { computeHiddenPatterns } from '../../core/domain/patternInsights';
import { useApp } from '../../core/state/AppContext';
import { HabitIcon } from '../../shared/components/IconResolver';
import { MonthlyTrendChart, WeeklyBarChart } from './AnalyticsCharts';
import { HiddenPatternsSection } from './HiddenPatternsSection';
import { PrayerInsightsCard } from './PrayerInsightsCard';

export const AnalyticsView: React.FC = () => {
  const { habits, logs, dailyReviews, settings, checkInHabit } = useApp();
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const today = getTodayKey();

  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);
  const overall = useMemo(
    () => computeOverallAnalytics(habits, logs, today),
    [habits, logs, today]
  );

  const habitMap = useMemo(
    () => new Map(habits.map((h) => [h.id, h])),
    [habits]
  );

  const perHabitStats = useMemo(() => {
    const start = addDays(today, -(rangeDays - 1));
    return habits.map((habit) => ({
      habit,
      stats: computeHabitAnalytics(habit, logIndex, start, today, today),
    }));
  }, [habits, logIndex, rangeDays, today]);

  const prayerInsights = useMemo(() => {
    const start = addDays(today, -(rangeDays - 1));
    return computePrayerInsights(habits, logs, start, today);
  }, [habits, logs, rangeDays, today]);

  const countUnloggedAsQada = settings.countUnloggedPrayersAsQada ?? false;

  const prayerQadaSummary = useMemo(
    () =>
      computePrayerQadaSummary(habits, logs, today, countUnloggedAsQada),
    [habits, logs, today, countUnloggedAsQada]
  );

  const intelligenceMode = settings.intelligenceMode ?? 'classic';
  const hiddenPatternsReport = useMemo(
    () =>
      intelligenceMode === 'classic'
        ? null
        : computeHiddenPatterns({
            habits,
            logs,
            dailyReviews,
            today,
            lookbackDays: Math.max(rangeDays, 30),
            cityId: settings.prayerCity ?? 'cairo',
          }),
    [dailyReviews, habits, intelligenceMode, logs, rangeDays, settings.prayerCity, today]
  );

  const renderDeltaBadge = (delta: number) => {
    const positive = delta >= 0;
    return (
      <span
        className="inline-flex items-center gap-0.5 text-xs font-bold px-2 py-0.5 rounded-full tabular-nums"
        style={{
          backgroundColor: positive ? 'var(--success-soft)' : 'var(--warning-soft)',
          color: positive ? 'var(--success)' : 'var(--warning)',
        }}
      >
        {positive ? (
          <ArrowUpRight className="w-3.5 h-3.5" />
        ) : (
          <ArrowDownRight className="w-3.5 h-3.5" />
        )}
        {positive ? `+${delta}%` : `${delta}%`}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            الإحصائيات والتحليلات
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            تحليلات أسبوعية وشهرية ومقارنات الفترات بناءً على الأيام المستحقة فقط
          </p>
        </div>

        <div
          className="inline-flex p-1 rounded-xl border self-start"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
        >
          {([7, 30, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: rangeDays === days ? 'var(--accent)' : 'transparent',
                color: rangeDays === days ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              {days} يومًا
            </button>
          ))}
        </div>
      </div>

      {/* Smart Executive Summary */}
      {habits.length > 0 && (
        <div className="card-surface p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>ملخص الأداء السريع</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--bg-app)' }}>
              <div style={{ color: 'var(--text-muted)' }}>معدل الالتزام (آخر 30 يومًا)</div>
              <div className="text-base font-bold mt-1 tabular-nums" style={{ color: 'var(--accent)' }}>
                {overall.adherenceRate}%
                <span className="text-[11px] font-medium mr-1.5" style={{ color: 'var(--text-muted)' }}>
                  ({overall.monthlyComparison.deltaPercentagePoints >= 0 ? '+' : ''}
                  {overall.monthlyComparison.deltaPercentagePoints}% عن الفترة السابقة)
                </span>
              </div>
            </div>
            <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--bg-app)' }}>
              <div style={{ color: 'var(--text-muted)' }}>أعلى عادة التزامًا</div>
              <div className="text-sm font-bold mt-1 truncate" style={{ color: 'var(--text-primary)' }}>
                {overall.topHabits[0]
                  ? `${habitMap.get(overall.topHabits[0].habitId)?.title ?? '—'} (${overall.topHabits[0].adherenceRate}%)`
                  : 'لا توجد بيانات كافية بعد'}
              </div>
            </div>
            <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--bg-app)' }}>
              <div style={{ color: 'var(--text-muted)' }}>أفضل سلسلة نشطة / مسجلة</div>
              <div className="text-sm font-bold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {overall.bestCurrentStreak} يوم نشط • {overall.bestLongestStreak} أطول سلسلة
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              الأداء الأسبوعي (آخر 7 أيام)
            </h2>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {overall.weeklyComparison.currentRate}% التزام
            </span>
          </div>
          <WeeklyBarChart data={overall.weeklySeries} />
        </div>

        <div className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              مسار الالتزام الشهري (آخر 30 يومًا)
            </h2>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {overall.monthlyComparison.currentRate}% التزام
            </span>
          </div>
          <MonthlyTrendChart data={overall.monthlySeries} />
        </div>
      </div>

      {/* Period Comparisons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card-surface p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              مقارنة الأسبوع الحالي بالسابق
            </span>
            {renderDeltaBadge(overall.weeklyComparison.deltaPercentagePoints)}
          </div>
          <div className="flex items-baseline gap-4 pt-1 tabular-nums">
            <div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>هذا الأسبوع</div>
              <div className="text-xl font-bold">{overall.weeklyComparison.currentRate}%</div>
            </div>
            <div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الأسبوع الماضي</div>
              <div className="text-xl font-bold opacity-75">{overall.weeklyComparison.previousRate}%</div>
            </div>
          </div>
        </div>

        <div className="card-surface p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              مقارنة آخر 30 يومًا بالـ 30 السابقة
            </span>
            {renderDeltaBadge(overall.monthlyComparison.deltaPercentagePoints)}
          </div>
          <div className="flex items-baseline gap-4 pt-1 tabular-nums">
            <div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الفترة الحالية</div>
              <div className="text-xl font-bold">{overall.monthlyComparison.currentRate}%</div>
            </div>
            <div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الفترة السابقة</div>
              <div className="text-xl font-bold opacity-75">{overall.monthlyComparison.previousRate}%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Prayer Insights (On-time, Congregation & Qada Tracker, non-scoring) */}
      <PrayerInsightsCard
        insights={prayerInsights}
        qada={prayerQadaSummary}
        countUnloggedAsQada={countUnloggedAsQada}
        onResolveQada={async (habitId, dateKey, timing = 'late', congregation) => {
          await checkInHabit(habitId, dateKey, 'completed', 1, undefined, {
            prayerTiming: timing,
            ...(congregation ? { prayerCongregation: congregation } : {}),
          });
        }}
        onResolveUnlogged={async (habitId, dateKey, resolution) => {
          if (resolution.type === 'completed') {
            await checkInHabit(habitId, dateKey, 'completed', 1, undefined, {
              prayerTiming: resolution.timing,
              ...(resolution.congregation
                ? { prayerCongregation: resolution.congregation }
                : {}),
            });
          } else {
            await checkInHabit(habitId, dateKey, 'incomplete', 0);
          }
        }}
      />

      {/* Conflict-Free Pattern Mining, Sleep/Rating Charts & Optional Deep AI Analyst */}
      {intelligenceMode !== 'classic' && hiddenPatternsReport && (
        <HiddenPatternsSection
          report={hiddenPatternsReport}
          mode={intelligenceMode}
        />
      )}

      {/* Top & Lowest Committed Habits */}
      {habits.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card-surface p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              أفضل العادات التزامًا
            </h3>
            {overall.topHabits.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                سجّل عاداتك لبضعة أيام لتظهر هنا أعلى العادات التزامًا.
              </p>
            ) : (
              <div className="space-y-2.5">
                {overall.topHabits.map((stat) => {
                  const h = habitMap.get(stat.habitId);
                  if (!h) return null;
                  return (
                    <div key={stat.habitId} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${h.color}1a`, color: h.color }}
                        >
                          <HabitIcon name={h.icon} className="w-4 h-4" />
                        </div>
                        <span className="text-sm font-medium truncate">{h.title}</span>
                      </div>
                      <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--success)' }}>
                        {stat.adherenceRate}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card-surface p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              عادات تحتاج اهتمامًا أهدأ
            </h3>
            {overall.lowestHabits.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                لا توجد بيانات كافية بعد.
              </p>
            ) : (
              <div className="space-y-2.5">
                {overall.lowestHabits.map((stat) => {
                  const h = habitMap.get(stat.habitId);
                  if (!h) return null;
                  return (
                    <div key={stat.habitId} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${h.color}1a`, color: h.color }}
                        >
                          <HabitIcon name={h.icon} className="w-4 h-4" />
                        </div>
                        <span className="text-sm font-medium truncate">{h.title}</span>
                      </div>
                      <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--warning)' }}>
                        {stat.adherenceRate}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transparency Box: How Adherence is Calculated */}
      <div
        className="card-surface p-4 flex items-start gap-3"
        style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'transparent' }}
      >
        <Info className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
        <div className="text-xs leading-relaxed space-y-1" style={{ color: 'var(--text-primary)' }}>
          <div className="font-bold">كيف تُحسب نسبة الالتزام بعدالة؟</div>
          <p style={{ color: 'var(--text-secondary)' }}>
            • تُحسب النسبة بناءً على <strong>الأيام المستحقة فقط</strong> (أيام الراحة، وقبل تاريخ بداية العادة، والأيام المتوقفة مؤقتًا لا تُحسب أبدًا كأيام فشل).
          </p>
          <p style={{ color: 'var(--text-secondary)' }}>
            • أيام <strong>التخطي</strong> والأيام التي <strong>لم يتم تسجيلها</strong> لا تُعتبر فشلًا، وتُعرض نسبة التغطية بوضوح لمعرفة كم يومًا سجّلته من إجمالي المطلوب.
          </p>
        </div>
      </div>

      {/* Per-Habit Detailed Breakdown */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          تفاصيل كل عادة (آخر {rangeDays} يومًا)
        </h2>

        {perHabitStats.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            أضف عادات وابدأ بتسجيلها لتظهر تحليلات كل عادة هنا.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {perHabitStats.map(({ habit, stats }) => (
              <div key={habit.id} className="card-surface p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${habit.color}1a`, color: habit.color }}
                    >
                      <HabitIcon name={habit.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{habit.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        أيام مستحقة: {stats.dueDays} • مسجلة: {stats.loggedDays} • تخطي: {stats.skippedDays}
                      </div>
                    </div>
                  </div>
                  <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                    {stats.adherenceRate}%
                  </div>
                </div>

                <div
                  className="h-2 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${stats.adherenceRate}%`,
                      backgroundColor: habit.color,
                    }}
                  />
                </div>

                <div className="grid grid-cols-4 gap-2 text-center pt-1">
                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--bg-app)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>مكتمل</div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">{stats.completedDays}</div>
                  </div>
                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--bg-app)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>متوسط التقدم</div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">{stats.averageProgress}%</div>
                  </div>
                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--bg-app)' }}>
                    <div className="text-[10px] flex items-center justify-center gap-0.5" style={{ color: 'var(--text-muted)' }}>
                      <Flame className="w-3 h-3" style={{ color: 'var(--warning)' }} />
                      <span>حالي</span>
                    </div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">{stats.currentStreak}</div>
                  </div>
                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--bg-app)' }}>
                    <div className="text-[10px] flex items-center justify-center gap-0.5" style={{ color: 'var(--text-muted)' }}>
                      <Trophy className="w-3 h-3" style={{ color: 'var(--success)' }} />
                      <span>أطول</span>
                    </div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">{stats.longestStreak}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
