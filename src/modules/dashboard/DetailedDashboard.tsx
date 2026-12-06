import React, { useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Flame,
  TrendingUp,
} from 'lucide-react';
import {
  computeOverallAnalytics,
  computePrayerInsights,
} from '../../core/domain/analytics';
import { addDays, getTodayKey } from '../../core/domain/date';
import { useApp } from '../../core/state/AppContext';
import { HabitIcon } from '../../shared/components/IconResolver';
import {
  MonthlyTrendChart,
  WeeklyBarChart,
} from '../analytics/AnalyticsCharts';
import { PrayerInsightsCard } from '../analytics/PrayerInsightsCard';

export const DetailedDashboard: React.FC = () => {
  const { habits, logs, settings } = useApp();
  const today = getTodayKey();

  const analytics = useMemo(
    () => computeOverallAnalytics(habits, logs, today),
    [habits, logs, today]
  );

  const prayerInsights = useMemo(
    () => computePrayerInsights(habits, logs, addDays(today, -29), today),
    [habits, logs, today]
  );

  const habitMap = useMemo(
    () => new Map(habits.map((h) => [h.id, h])),
    [habits]
  );

  const visibleWidgets = useMemo(() => {
    const map = new Map(settings.dashboardWidgets.map((w) => [w.id, w.visible]));
    return {
      summary: map.get('summary') ?? true,
      streaks: map.get('streaks') ?? true,
      charts: map.get('charts') ?? true,
      weekly_monthly: map.get('weekly_monthly') ?? true,
      period_comparison: map.get('period_comparison') ?? true,
      top_bottom: map.get('top_bottom') ?? true,
    };
  }, [settings.dashboardWidgets]);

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
      {/* KPI Overview */}
      {visibleWidgets.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card-surface p-4">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              معدل الالتزام (30 يومًا)
            </div>
            <div className="text-2xl font-bold mt-1 tabular-nums" style={{ color: 'var(--accent)' }}>
              {analytics.adherenceRate}%
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              من الأيام المسجلة المستحقة
            </div>
          </div>

          <div className="card-surface p-4">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              إجمالي الإنجازات
            </div>
            <div className="text-2xl font-bold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {analytics.totalCompletions}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              خلال {analytics.activeDaysCount} يومًا نشطًا
            </div>
          </div>

          {visibleWidgets.streaks && (
            <>
              <div className="card-surface p-4">
                <div className="text-xs flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                  <Flame className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
                  <span>أحدث سلسلة نشطة</span>
                </div>
                <div className="text-2xl font-bold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {analytics.bestCurrentStreak} يوم
                </div>
              </div>

              <div className="card-surface p-4">
                <div className="text-xs flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                  <Award className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
                  <span>أطول سلسلة مسجلة</span>
                </div>
                <div className="text-2xl font-bold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {analytics.bestLongestStreak} يوم
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Charts */}
      {visibleWidgets.charts && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card-surface p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                الأداء الأسبوعي (آخر 7 أيام)
              </h3>
              <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {analytics.weeklyComparison.currentRate}% التزام
              </span>
            </div>
            <WeeklyBarChart data={analytics.weeklySeries} />
          </div>

          <div className="card-surface p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                الأداء الشهري (آخر 30 يومًا)
              </h3>
              <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {analytics.monthlyComparison.currentRate}% التزام
              </span>
            </div>
            <MonthlyTrendChart data={analytics.monthlySeries} />
          </div>
        </div>
      )}

      {/* Prayer Insights */}
      <PrayerInsightsCard insights={prayerInsights} />

      {/* Period Comparisons */}
      {visibleWidgets.period_comparison && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="card-surface p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                مقارنة الأسبوع الحالي بالسابق
              </span>
              {renderDeltaBadge(analytics.weeklyComparison.deltaPercentagePoints)}
            </div>
            <div className="flex items-baseline gap-4 pt-1 tabular-nums">
              <div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>هذا الأسبوع</div>
                <div className="text-xl font-bold">{analytics.weeklyComparison.currentRate}%</div>
              </div>
              <div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الأسبوع الماضي</div>
                <div className="text-xl font-bold opacity-75">{analytics.weeklyComparison.previousRate}%</div>
              </div>
            </div>
          </div>

          <div className="card-surface p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                مقارنة آخر 30 يومًا بالـ 30 السابقة
              </span>
              {renderDeltaBadge(analytics.monthlyComparison.deltaPercentagePoints)}
            </div>
            <div className="flex items-baseline gap-4 pt-1 tabular-nums">
              <div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الفترة الحالية</div>
                <div className="text-xl font-bold">{analytics.monthlyComparison.currentRate}%</div>
              </div>
              <div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الفترة السابقة</div>
                <div className="text-xl font-bold opacity-75">{analytics.monthlyComparison.previousRate}%</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top & Lowest Committed Habits */}
      {visibleWidgets.top_bottom && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card-surface p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              أفضل العادات التزامًا
            </h3>
            {analytics.topHabits.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                سجّل عاداتك لبضعة أيام لتظهر هنا أعلى العادات التزامًا.
              </p>
            ) : (
              <div className="space-y-2.5">
                {analytics.topHabits.map((stat) => {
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
            {analytics.lowestHabits.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                لا توجد بيانات كافية بعد.
              </p>
            ) : (
              <div className="space-y-2.5">
                {analytics.lowestHabits.map((stat) => {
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
    </div>
  );
};
