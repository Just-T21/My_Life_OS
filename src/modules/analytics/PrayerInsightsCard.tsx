import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Clock, History, Users } from 'lucide-react';
import {
  PrayerInsightsSummary,
  PrayerQadaSummary,
} from '../../core/domain/analytics';
import { formatArabicDayMonth } from '../../core/domain/date';
import { PRAYER_LABELS_AR } from '../../core/domain/prayerTimes';
import {
  PrayerCatchupResolution,
  PrayerCongregation,
  PrayerKey,
  PrayerTiming,
} from '../../core/types/domain';

interface PrayerInsightsCardProps {
  insights: PrayerInsightsSummary;
  qada?: PrayerQadaSummary;
  countUnloggedAsQada?: boolean;
  onResolveQada?: (
    habitId: string,
    dateKey: string,
    timing?: PrayerTiming,
    congregation?: PrayerCongregation
  ) => Promise<void>;
  onResolveUnlogged?: (
    habitId: string,
    dateKey: string,
    resolution: PrayerCatchupResolution
  ) => Promise<void>;
}

const PRAYER_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PrayerInsightsCard: React.FC<PrayerInsightsCardProps> = ({
  insights,
  qada,
  countUnloggedAsQada = false,
  onResolveQada,
  onResolveUnlogged,
}) => {
  const [showUnloggedPast, setShowUnloggedPast] = useState(false);
  const [selectedCongregation, setSelectedCongregation] = useState<
    PrayerCongregation | undefined
  >(undefined);

  const hasQadaSection = Boolean(
    qada && (qada.totalMissed > 0 || qada.totalUnloggedPast > 0)
  );
  if (insights.totalCompletedPrayers === 0 && !hasQadaSection) return null;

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

      {/* Qada (Confirmed Missed Prayers) & Past Unlogged Prayers */}
      {qada && (
        <div
          className="pt-3 border-t space-y-3"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <History className="w-4 h-4" style={{ color: 'var(--danger)' }} />
              <span>سجل القضاء (صلوات فاتتك)</span>
            </div>
            <span
              className="text-[11px] px-2.5 py-0.5 rounded-full font-bold tabular-nums"
              style={{
                backgroundColor:
                  qada.totalMissed > 0 ? 'var(--danger-soft)' : 'var(--success-soft)',
                color: qada.totalMissed > 0 ? 'var(--danger)' : 'var(--success)',
              }}
            >
              {qada.totalMissed > 0
                ? `${qada.totalMissed} صلاة تحتاج قضاء`
                : 'لا توجد صلوات فائتة للقضاء ✓'}
            </span>
          </div>

          {(qada.totalMissed > 0 || qada.totalUnloggedPast > 0) && (
            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
              <span style={{ color: 'var(--text-secondary)' }}>
                تحديد اختياري عند التسجيل أو القضاء:
              </span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { value: 'congregation', label: 'في جماعة' },
                    { value: 'solo', label: 'منفرد' },
                  ] as const
                ).map((opt) => {
                  const active = selectedCongregation === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedCongregation((prev) =>
                          prev === opt.value ? undefined : opt.value
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-soft)'
                          : 'var(--bg-app)',
                        borderColor: active
                          ? 'var(--accent)'
                          : 'var(--border-color)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.value === 'congregation' && <Users className="w-3 h-3" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {qada.totalMissed > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {PRAYER_ORDER.filter((k) => qada.missedByPrayer[k] > 0).map((k) => (
                  <span
                    key={k}
                    className="text-[11px] px-2.5 py-1 rounded-lg border font-semibold tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-app)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {PRAYER_LABELS_AR[k]}: {qada.missedByPrayer[k]}
                  </span>
                ))}
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pl-1">
                {qada.missedEntries.map((entry) => (
                  <div
                    key={`${entry.habitId}_${entry.date}`}
                    className="p-2.5 rounded-xl border flex items-center justify-between gap-2 flex-wrap text-xs"
                    style={{
                      backgroundColor: 'var(--bg-app)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold">{entry.title}</span>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        • {formatArabicDayMonth(entry.date)}
                      </span>
                      {entry.source === 'unlogged' && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                          style={{
                            backgroundColor: 'var(--warning-soft)',
                            color: 'var(--warning)',
                          }}
                        >
                          لم تُسجّل
                        </span>
                      )}
                    </div>
                    {onResolveQada && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.source === 'unlogged' && (
                          <button
                            type="button"
                            onClick={() =>
                              void onResolveQada(
                                entry.habitId,
                                entry.date,
                                'on_time',
                                selectedCongregation
                              )
                            }
                            className="px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              border: '1px solid var(--border-color)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span>في وقتها</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void onResolveQada(
                              entry.habitId,
                              entry.date,
                              'late',
                              selectedCongregation
                            )
                          }
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--success-soft)',
                            color: 'var(--success)',
                          }}
                        >
                          <Check className="w-3 h-3" />
                          <span>تم القضاء</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!countUnloggedAsQada && qada.totalUnloggedPast > 0 && (
            <div
              className="p-3 rounded-xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
              }}
            >
              <button
                type="button"
                aria-expanded={showUnloggedPast}
                onClick={() => setShowUnloggedPast((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
              >
                <span style={{ color: 'var(--warning)' }}>
                  صلوات من أيام سابقة لم تُسجّل ({qada.totalUnloggedPast}) — هل صليتها؟
                </span>
                {showUnloggedPast ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showUnloggedPast && (
                <div className="space-y-1.5 pt-1 max-h-64 overflow-y-auto pl-1">
                  {qada.unloggedPastEntries.slice(0, 15).map((entry) => (
                    <div
                      key={`${entry.habitId}_${entry.date}`}
                      className="p-2 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                      }}
                    >
                      <div>
                        <span className="font-bold">{entry.title}</span>
                        <span className="mr-1.5" style={{ color: 'var(--text-muted)' }}>
                          ({formatArabicDayMonth(entry.date)})
                        </span>
                      </div>
                      {onResolveUnlogged && (
                        <div className="flex items-center gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              void onResolveUnlogged(entry.habitId, entry.date, {
                                type: 'completed',
                                timing: 'on_time',
                                congregation: selectedCongregation,
                              })
                            }
                            className="px-2 py-1 rounded-md font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--success-soft)',
                              color: 'var(--success)',
                            }}
                          >
                            في وقتها
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onResolveUnlogged(entry.habitId, entry.date, {
                                type: 'completed',
                                timing: 'late',
                                congregation: selectedCongregation,
                              })
                            }
                            className="px-2 py-1 rounded-md font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--warning-soft)',
                              color: 'var(--warning)',
                            }}
                          >
                            بعد الوقت
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onResolveUnlogged(entry.habitId, entry.date, {
                                type: 'missed',
                              })
                            }
                            className="px-2 py-1 rounded-md font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--danger-soft)',
                              color: 'var(--danger)',
                            }}
                          >
                            فاتتني (قضاء)
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
