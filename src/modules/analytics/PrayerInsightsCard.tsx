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

  return (
    <div className="card-surface p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            رؤى الصلوات (Insights)
          </h3>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            مؤشر شخصي لمتابعة الأداء في الوقت والجماعة — لا يؤثر على نسبة إنجازك أو السلسلة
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
              <span>الصلاة في وقتها</span>
            </span>
            <span className="tabular-nums font-bold" style={{ color: 'var(--success)' }}>
              {insights.onTimeRate !== null ? `${insights.onTimeRate}%` : '—'}
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${insights.onTimeRate ?? 0}%`,
                backgroundColor: 'var(--success)',
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span>في وقتها: {insights.onTimeCount}</span>
            <span>بعد الوقت: {insights.lateCount}</span>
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
              <span>الصلاة في جماعة</span>
            </span>
            <span className="tabular-nums font-bold" style={{ color: 'var(--accent)' }}>
              {insights.congregationRate !== null ? `${insights.congregationRate}%` : '—'}
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${insights.congregationRate ?? 0}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span>في جماعة: {insights.congregationCount}</span>
            <span>منفرد: {insights.soloCount}</span>
          </div>
        </div>
      </div>

      {/* Per-prayer quick chips */}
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
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--accent)' }}>
                جماعة: {item.congregation}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
