import React, { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  CheckCircle2,
  Compass,
  Info,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatArabicDayMonth } from '../../core/domain/date';
import {
  HiddenPatternInsight,
  HiddenPatternsReport,
} from '../../core/domain/patternInsights';
import { useApp } from '../../core/state/AppContext';
import { IntelligenceMode } from '../../core/types/domain';

interface HiddenPatternsSectionProps {
  report: HiddenPatternsReport;
  mode: Exclude<IntelligenceMode, 'classic'>;
}

interface AiStatusState {
  checked: boolean;
  available: boolean;
  configured: boolean;
  isAdmin: boolean;
  cooldownDaysLeft: number;
}

function toneColors(tone: HiddenPatternInsight['tone']) {
  switch (tone) {
    case 'positive':
      return {
        border: 'color-mix(in srgb, var(--success) 40%, var(--border-color))',
        badgeBg: 'var(--success-soft)',
        badgeColor: 'var(--success)',
        barLeft: 'var(--success)',
        barRight: 'var(--text-muted)',
      };
    case 'warning':
      return {
        border: 'color-mix(in srgb, var(--warning) 45%, var(--border-color))',
        badgeBg: 'var(--warning-soft)',
        badgeColor: 'var(--warning)',
        barLeft: 'var(--warning)',
        barRight: 'var(--accent)',
      };
    default:
      return {
        border: 'color-mix(in srgb, var(--accent) 40%, var(--border-color))',
        badgeBg: 'var(--accent-soft)',
        badgeColor: 'var(--accent)',
        barLeft: 'var(--accent)',
        barRight: 'var(--text-muted)',
      };
  }
}

export const HiddenPatternsSection: React.FC<HiddenPatternsSectionProps> = ({
  report,
  mode,
}) => {
  const { cloudAuth, getSupabaseClient, dailyReviews, notify } = useApp();
  const showPatterns = mode === 'patterns' || mode === 'full';
  const showAi = mode === 'ai' || mode === 'full';

  const [aiStatus, setAiStatus] = useState<AiStatusState>({
    checked: false,
    available: false,
    configured: false,
    isAdmin: false,
    cooldownDaysLeft: 0,
  });
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDigest, setAiDigest] = useState<string | null>(null);
  const [aiProviderLabel, setAiProviderLabel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const client = getSupabaseClient();
    if (!client || !cloudAuth.connected) {
      setAiStatus({
        checked: true,
        available: false,
        configured: false,
        isAdmin: false,
        cooldownDaysLeft: 0,
      });
      return;
    }

    void client.functions
      .invoke('ai-analyst', { body: { action: 'status' } })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data || typeof data !== 'object') {
          setAiStatus({
            checked: true,
            available: false,
            configured: false,
            isAdmin: false,
            cooldownDaysLeft: 0,
          });
          return;
        }
        setAiStatus({
          checked: true,
          available: true,
          configured: Boolean(data.configured),
          isAdmin: Boolean(data.isAdmin),
          cooldownDaysLeft: Number(data.cooldownDaysLeft ?? 0),
        });
      })
      .catch(() => {
        if (active) {
          setAiStatus((prev) => ({ ...prev, checked: true, available: false }));
        }
      });

    return () => {
      active = false;
    };
  }, [cloudAuth.connected, getSupabaseClient]);

  const handleRunAiDigest = async () => {
    const client = getSupabaseClient();
    if (!client || !cloudAuth.connected) {
      notify('سجّل الدخول بحسابك السحابي لتشغيل التحليل العميق', 'error');
      return;
    }
    if (!privacyConsent) {
      notify('يرجى الموافقة على إرسال ملخص الأنماط أولاً', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const recentNotes = dailyReviews
        .slice(0, 14)
        .filter((r) => r.reflectionNote || r.overallMood || r.sleepHours !== undefined)
        .map((r) => ({
          date: r.date,
          sleepHours: r.sleepHours,
          mood: r.overallMood,
          selfRating: r.selfRating,
          note: r.reflectionNote,
        }));

      const { data, error } = await client.functions.invoke('ai-analyst', {
        body: {
          action: 'analyze',
          activeDaysCount: report.activeDaysCount,
          insights: report.insights.map((i) => ({
            title: i.title,
            summary: i.summary,
            sampleSize: i.sampleSize,
          })),
          recentReviews: recentNotes,
        },
      });

      if (error) {
        throw new Error(error.message || 'تعذر الاتصال بخدمة التحليل الذكي');
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      setAiDigest(String(data?.analysis ?? ''));
      setAiProviderLabel(data?.provider ? String(data.provider) : null);
      if (!aiStatus.isAdmin) {
        setAiStatus((prev) => ({ ...prev, cooldownDaysLeft: 7 }));
      }
      notify('تم إنشاء التحليل العميق بنجاح');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر تشغيل التحليل', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {showPatterns && (
        <>
          {/* 1. Conflict-Free Statistical Hidden Patterns */}
          <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm sm:text-base font-bold">
              الأنماط المخفية واكتشافات البيانات
            </h2>
          </div>
          <span
            className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--bg-app)',
              color: 'var(--text-muted)',
            }}
          >
            {report.activeDaysCount} يومًا فعالاً • {report.reviewedDaysCount} مراجعة
          </span>
        </div>

        {report.insights.length === 0 ? (
          <div
            className="p-4 rounded-xl border text-xs space-y-2"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="font-bold flex items-center gap-1.5">
              <Activity className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>محرك الأنماط ينتظر عيّنة إحصائية كافية</span>
            </div>
            <p style={{ color: 'var(--text-muted)' }}>
              حتى لا يعرض التطبيق استنتاجات سطحية أو متعارضة، يشترط المحرك وجود 4 إلى 8 أيام متقابلة على الأقل لكل مقارنة (الدومينو، عتبة النوم، التفويت المتكرر، أو التقييم الذاتي). استمر في التسجيل بانتظام في «اليوم» و«المراجعة اليومية» وستظهر الاكتشافات تلقائيًا.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {report.insights.map((ins) => {
              const c = toneColors(ins.tone);
              return (
                <div
                  key={ins.id}
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: c.border,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold leading-snug">
                      {ins.title}
                    </h3>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0"
                      style={{ backgroundColor: c.badgeBg, color: c.badgeColor }}
                    >
                      ثقة {ins.confidenceLabel} ({ins.sampleSize})
                    </span>
                  </div>

                  {/* Visual Comparison Bars */}
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span style={{ color: 'var(--text-muted)' }}>
                        {ins.leftMetricLabel}
                      </span>
                      <span className="font-bold tabular-nums">
                        {ins.leftMetricValue}
                      </span>
                    </div>
                    {ins.leftMetricPct !== undefined && (
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, Math.min(100, ins.leftMetricPct))}%`,
                            backgroundColor: c.barLeft,
                          }}
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span style={{ color: 'var(--text-muted)' }}>
                        {ins.rightMetricLabel}
                      </span>
                      <span className="font-bold tabular-nums">
                        {ins.rightMetricValue}
                      </span>
                    </div>
                    {ins.rightMetricPct !== undefined && (
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, Math.min(100, ins.rightMetricPct))}%`,
                            backgroundColor: c.barRight,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {ins.summary}
                  </p>

                  <div
                    className="pt-2 border-t text-[11px] font-medium flex items-start gap-1.5"
                    style={{
                      borderColor: 'var(--border-color)',
                      color: 'var(--accent)',
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{ins.actionHint}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Self Rating vs Objective Score & Sleep Timeline */}
      {report.reviewTimeline.length > 0 && (
        <div className="card-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-sm font-bold">
              تقييمك الشخصي مقابل الأداء الفعلي وساعات النوم
            </h3>
            {(report.sleepComparison.healthyAvgRate !== null ||
              report.sleepComparison.shortAvgRate !== null) && (
              <div className="flex items-center gap-2 text-[11px]">
                {report.sleepComparison.healthyAvgRate !== null && (
                  <span
                    className="px-2 py-0.5 rounded-full font-semibold"
                    style={{
                      backgroundColor: 'var(--success-soft)',
                      color: 'var(--success)',
                    }}
                  >
                    نوم ≥ 7س: {report.sleepComparison.healthyAvgRate}%
                  </span>
                )}
                {report.sleepComparison.shortAvgRate !== null && (
                  <span
                    className="px-2 py-0.5 rounded-full font-semibold"
                    style={{
                      backgroundColor: 'var(--warning-soft)',
                      color: 'var(--warning)',
                    }}
                  >
                    نوم &lt; 6س: {report.sleepComparison.shortAvgRate}%
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2">
            {report.reviewTimeline.slice(-7).map((pt) => (
              <div
                key={pt.date}
                className="p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <div className="flex items-center gap-2 font-semibold">
                  <span>{formatArabicDayMonth(pt.date)}</span>
                  {pt.sleepHours !== undefined && (
                    <span
                      className="text-[11px] font-normal px-2 py-0.5 rounded-lg"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      نوم {pt.sleepHours}س
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 text-[11px] tabular-nums">
                  <span>
                    تقييمك:{' '}
                    <strong>
                      {pt.selfRating !== null ? `${pt.selfRating}/10` : '—'}
                    </strong>
                  </span>
                  <span style={{ color: 'var(--accent)' }}>
                    الفعلي:{' '}
                    <strong>
                      {pt.objectiveScore !== null ? `${pt.objectiveScore}/10` : '—'}
                    </strong>
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    الإنجاز: {pt.completionRate}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}

      {/* 3. Optional Deep AI Weekly Analyst (+ Admin Quota) */}
      {showAi && (
        <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h3 className="text-sm font-bold">
              تحليل أسبوعي عميق بالذكاء الاصطناعي (اختياري)
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {aiStatus.isAdmin && (
              <span
                className="text-[11px] px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin • وصول مفتوح</span>
              </span>
            )}
            <span
              className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold"
              style={{
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-muted)',
              }}
            >
              {report.readyForAiDigest
                ? 'جاهز (14+ يومًا)'
                : `${report.activeDaysCount} / 14 يومًا`}
            </span>
          </div>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          يربط الملاحظات النصية من «المراجعة اليومية» بالأنماط الحسابية المكتشفة ليقدّم قراءة عميقة وخطوتين عمليتين للأسبوع القادم. متاح اختياريًا بعد جمع 14 يومًا فعّالاً (مرة أسبوعيًا للمستخدم العادي، وبلا حد للـ Admin).
        </p>

        {!cloudAuth.connected ? (
          <div
            className="p-3 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-muted)' }}
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>سجّل الدخول بحسابك السحابي لاستخدام التحليل العميق عبر الخادم.</span>
          </div>
        ) : !report.readyForAiDigest ? (
          <div
            className="p-3 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-muted)' }}
          >
            <Info className="w-4 h-4 shrink-0" />
            <span>
              يفتح التحليل العميق بعد تسجيل <strong>14 يومًا</strong> فعّالاً على الأقل ({report.activeDaysCount}/14) لضمان دقة التحليل وعدم الاعتماد على بيانات ناقصة.
            </span>
          </div>
        ) : aiStatus.checked && (!aiStatus.available || !aiStatus.configured) ? (
          <div
            className="p-3 rounded-xl text-xs flex items-start gap-2"
            style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-muted)' }}
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              جاهز للتفعيل على الخادم في أي وقت: ارفع دالة <code>ai-analyst</code> على Supabase وأضف <code>GEMINI_API_KEY</code> أو <code>GROQ_API_KEY</code> مع <code>ADMIN_EMAILS</code> في Secrets.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <label
              className="p-2.5 rounded-xl border flex items-start gap-2.5 text-xs cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-secondary)',
              }}
            >
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(e) => setPrivacyConsent(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
              />
              <span>
                موافقة الخصوصية: أوافق على إرسال ملخص الأرقام والملاحظات اليومية (بدون الاسم أو البريد) إلى مزود الـ AI المختار لتوليد هذا التحليل.
              </span>
            </label>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              {!aiStatus.isAdmin && aiStatus.cooldownDaysLeft > 0 ? (
                <span className="text-xs" style={{ color: 'var(--warning)' }}>
                  متبقي {aiStatus.cooldownDaysLeft} أيام حتى التحليل الأسبوعي القادم.
                </span>
              ) : (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {aiStatus.isAdmin
                    ? 'حساب Admin: يمكنك التشغيل أكثر من مرة أسبوعيًا.'
                    : 'الحد المجاني: تحليل عميق واحد كل 7 أيام.'}
                </span>
              )}

              <button
                type="button"
                onClick={() => void handleRunAiDigest()}
                disabled={
                  aiLoading ||
                  !privacyConsent ||
                  (!aiStatus.isAdmin && aiStatus.cooldownDaysLeft > 0)
                }
                className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiLoading ? 'جاري التحليل العميق...' : 'توليد التحليل العميق الآن'}</span>
              </button>
            </div>
          </div>
        )}

        {aiDigest && (
          <div
            className="p-3.5 rounded-xl border space-y-2 text-xs leading-relaxed whitespace-pre-line"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="font-bold flex items-center justify-between gap-2">
              <span>خلاصة التحليل العميق</span>
              {aiProviderLabel && (
                <span className="text-[10px] opacity-75">{aiProviderLabel}</span>
              )}
            </div>
            <div>{aiDigest}</div>
          </div>
        )}
        </div>
      )}
    </div>
  );
};
