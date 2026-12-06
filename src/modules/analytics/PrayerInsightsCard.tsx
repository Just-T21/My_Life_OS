import React from 'react';
import { Clock, Users } from 'lucide-react';
import { PrayerInsightsSummary } from '../../core/domain/analytics';
import { PRAYER_LABELS_AR } from '../../core/domain/prayerTimes';
import { PrayerKey } from '../../core/types/domain';

interface PrayerInsightsCardProps {
  insights: PrayerInsightsSummary;
}

const PRAYER_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PrayerInsightsCard: React.FC<PrayerInsightsCardProps> = ({
  insights,
}) => {
  if (insights.totalCompletedPrayers === 0) return null;

  const topSoloPrayers = PRAYER_ORDER.filter((k) => insights.perPrayer[k].solo > 0)
    .sort((a, b) => insights.perPrayer[b].solo - insights.perPrayer[a].solo)
    .slice(0, 2);

  const topLatePrayers = PRAYER_ORDER.filter((k) => insights.perPrayer[k].late > 0)
    .sort((a, b) => insights.perPrayer[b].late - insights.perPrayer[a].late)
    .slice(0, 2);

  return (
    <div className="card-surface p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            رؤى الصلوات (Insights)
          </h3>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            مؤشر شخصي لمتابعة الأداء في الوقت والجماعة والمنفرد — لا يؤثر على نسبة إنجازك أو السلسلة
          </p>
        </div>
        <span
          className="text-[11px] px-2.5 py-1 rounded-full font-semibold tabular-nums"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {insights.totalCompletedPrayers} صلاة مكتملة
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* On-time vs Late */}
        <div
          className="p-3.5 rounded-xl border space-y-2"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <Clock className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
              <span>التوقيت (في وقتها / بعد الوقت)</span>
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full overflow-hidden flex"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            {insights.onTimeRate !== null && (
              <>
                <div
                  className="h-full"
                  style={{
                    width: `${insights.onTimeRate}%`,
                    backgroundColor: 'var(--success)',
                  }}
                />
                <div
                  className="h-full"
                  style={{
                    width: `${insights.lateRate ?? 0}%`,
                    backgroundColor: 'var(--warning)',
                  }}
                />
              </>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span style={{ color: 'var(--success)' }} className="font-semibold">
              في وقتها: {insights.onTimeCount}
              {insights.onTimeRate !== null ? ` (${insights.onTimeRate}%)` : ''}
            </span>
            <span style={{ color: 'var(--warning)' }} className="font-semibold">
              بعد الوقت: {insights.lateCount}
              {insights.lateRate !== null ? ` (${insights.lateRate}%)` : ''}
            </span>
          </div>
        </div>

        {/* Congregation vs Solo */}
        <div
          className="p-3.5 rounded-xl border space-y-2"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <Users className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>الأداء (في جماعة / منفرد)</span>
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full overflow-hidden flex"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            {insights.congregationRate !== null && (
              <>
                <div
                  className="h-full"
                  style={{
                    width: `${insights.congregationRate}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
                <div
                  className="h-full"
                  style={{
                    width: `${insights.soloRate ?? 0}%`,
                    backgroundColor: '#6366f1',
                  }}
                />
              </>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span style={{ color: 'var(--accent)' }} className="font-semibold">
              في جماعة: {insights.congregationCount}
              {insights.congregationRate !== null ? ` (${insights.congregationRate}%)` : ''}
            </span>
            <span style={{ color: '#6366f1' }} className="font-semibold">
              منفرد: {insights.soloCount}
              {insights.soloRate !== null ? ` (${insights.soloRate}%)` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Per-prayer breakdown showing exact solo & late counts per prayer */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {PRAYER_ORDER.map((key) => {
          const item = insights.perPrayer[key];
          return (
            <div
              key={key}
              className="p-2.5 rounded-xl border text-center space-y-1"
              style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {PRAYER_LABELS_AR[key].replace('صلاة ', '')}
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--success)' }}>
                وقتها: {item.onTime}
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--warning)' }}>
                بعد الوقت: {item.late}
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--accent)' }}>
                جماعة: {item.congregation}
              </div>
              <div className="text-[11px] tabular-nums font-semibold" style={{ color: '#6366f1' }}>
                منفرد: {item.solo}
              </div>
            </div>
          );
        })}
      </div>

      {(topSoloPrayers.length > 0 || topLatePrayers.length > 0) && (
        <div
          className="p-3 rounded-xl text-xs space-y-1"
          style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-secondary)' }}
        >
          {topSoloPrayers.length > 0 && (
            <div>
              • أكثر صلاة تكررت <strong>منفردًا</strong>:{' '}
              {topSoloPrayers
                .map(
                  (k) =>
                    `${PRAYER_LABELS_AR[k]} (${insights.perPrayer[k].solo})`
                )
                .join('، ')}
            </div>
          )}
          {topLatePrayers.length > 0 && (
            <div>
              • أكثر صلاة صُلّيت <strong>بعد الوقت</strong>:{' '}
              {topLatePrayers
                .map(
                  (k) =>
                    `${PRAYER_LABELS_AR[k]} (${insights.perPrayer[k].late})`
                )
                .join('، ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
