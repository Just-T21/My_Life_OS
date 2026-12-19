import React, { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Save,
  Smile,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  calculateSleepHours,
  DAY_PERIOD_OPTIONS,
  deriveOverallMoodFromPeriods,
  evaluateObjectiveDayPerformance,
  getMoodOption,
  MOOD_OPTIONS,
} from '../../core/domain/dailyReview';
import {
  addDays,
  formatArabicDateFull,
  formatTimeForDisplay,
  getTodayKey,
} from '../../core/domain/date';
import { useApp } from '../../core/state/AppContext';
import { DailyReview, DayPeriodKey, MoodLevel } from '../../core/types/domain';

function getRatingFeedbackLabel(rating?: number): string {
  if (!rating) return 'اختر رقمًا من 1 إلى 10';
  if (rating <= 3) return 'يوم صعب أو مرهق';
  if (rating <= 5) return 'يوم دون المعتاد';
  if (rating <= 7) return 'يوم جيد ومتوازن';
  if (rating <= 9) return 'يوم قوي ومثمر';
  return 'يوم استثنائي!';
}

function getSleepBadgeInfo(hours?: number): {
  label: string;
  color: string;
  bg: string;
} | null {
  if (hours === undefined) return null;
  if (hours < 6) {
    return {
      label: `${hours} ساعة (نوم قليل)`,
      color: '#b45309',
      bg: 'rgba(245, 158, 11, 0.14)',
    };
  }
  if (hours <= 9) {
    return {
      label: `${hours} ساعة (نوم متوازن)`,
      color: '#047857',
      bg: 'rgba(16, 185, 129, 0.14)',
    };
  }
  return {
    label: `${hours} ساعة (نوم طويل)`,
    color: 'var(--accent)',
    bg: 'var(--accent-soft)',
  };
}

export const DailyReviewView: React.FC = () => {
  const { habits, logs, dailyReviews, settings, saveDailyReview, deleteDailyReview } =
    useApp();
  const today = getTodayKey();
  const [dateKey, setDateKey] = useState(today);

  const savedReview = useMemo(
    () => dailyReviews.find((r) => r.date === dateKey),
    [dailyReviews, dateKey]
  );

  const [bedTime, setBedTime] = useState('');
  const [wakeTime, setWakeTime] = useState('');
  const [overallMood, setOverallMood] = useState<MoodLevel | undefined>(undefined);
  const [moodPeriods, setMoodPeriods] = useState<
    Partial<Record<DayPeriodKey, MoodLevel>>
  >({});
  const [showMoodPeriods, setShowMoodPeriods] = useState(false);
  const [selfRating, setSelfRating] = useState<number | undefined>(undefined);
  const [reflectionNote, setReflectionNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (savedReview) {
      setBedTime(savedReview.bedTime ?? '');
      setWakeTime(savedReview.wakeTime ?? '');
      setOverallMood(savedReview.overallMood);
      const periods = savedReview.moodPeriods ?? {};
      setMoodPeriods(periods);
      setShowMoodPeriods(Object.keys(periods).length > 0);
      setSelfRating(savedReview.selfRating);
      setReflectionNote(savedReview.reflectionNote ?? '');
    } else {
      setBedTime('');
      setWakeTime('');
      setOverallMood(undefined);
      setMoodPeriods({});
      setShowMoodPeriods(false);
      setSelfRating(undefined);
      setReflectionNote('');
    }
  }, [savedReview, dateKey]);

  const sleepHours = useMemo(
    () => calculateSleepHours(bedTime || undefined, wakeTime || undefined),
    [bedTime, wakeTime]
  );
  const sleepBadge = getSleepBadgeInfo(sleepHours);

  const draftReview: DailyReview = useMemo(
    () => ({
      id: savedReview?.id ?? `__daily_review__${dateKey}`,
      date: dateKey,
      bedTime: bedTime || undefined,
      wakeTime: wakeTime || undefined,
      sleepHours,
      overallMood,
      moodPeriods: Object.keys(moodPeriods).length > 0 ? moodPeriods : undefined,
      selfRating,
      reflectionNote: reflectionNote.trim() || undefined,
      updatedAt: savedReview?.updatedAt ?? new Date().toISOString(),
    }),
    [
      bedTime,
      dateKey,
      moodPeriods,
      overallMood,
      reflectionNote,
      savedReview?.id,
      savedReview?.updatedAt,
      selfRating,
      sleepHours,
      wakeTime,
    ]
  );

  const analysis = useMemo(
    () =>
      evaluateObjectiveDayPerformance({
        dateKey,
        habits,
        logs,
        review: draftReview,
      }),
    [dateKey, draftReview, habits, logs]
  );

  const handleSelectPeriodMood = (period: DayPeriodKey, mood: MoodLevel) => {
    const nextPeriods: Partial<Record<DayPeriodKey, MoodLevel>> = {
      ...moodPeriods,
    };
    if (nextPeriods[period] === mood) {
      delete nextPeriods[period];
    } else {
      nextPeriods[period] = mood;
    }
    setMoodPeriods(nextPeriods);
    const derived = deriveOverallMoodFromPeriods(nextPeriods);
    if (derived) {
      setOverallMood(derived);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveDailyReview({
        date: dateKey,
        bedTime: bedTime || undefined,
        wakeTime: wakeTime || undefined,
        overallMood,
        moodPeriods:
          Object.keys(moodPeriods).length > 0 ? moodPeriods : undefined,
        selfRating,
        reflectionNote: reflectionNote.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const recentReviews = useMemo(() => dailyReviews.slice(0, 7), [dailyReviews]);

  const verdictStyle = useMemo(() => {
    switch (analysis.verdict) {
      case 'underestimated':
        return {
          bg: 'rgba(16, 185, 129, 0.1)',
          border: '#10b981',
          accent: '#047857',
        };
      case 'aligned':
        return {
          bg: 'var(--accent-soft)',
          border: 'var(--accent)',
          accent: 'var(--accent)',
        };
      case 'generous':
        return {
          bg: 'rgba(59, 130, 246, 0.08)',
          border: '#3b82f6',
          accent: '#1d4ed8',
        };
      default:
        return {
          bg: 'var(--bg-app)',
          border: 'var(--border-color)',
          accent: 'var(--text-primary)',
        };
    }
  }, [analysis.verdict]);

  return (
    <div className="space-y-5">
      {/* Header & Date Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">المراجعة اليومية</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            سجّل نومك ومودك وتقييمك، وقارن إحساسك بالأداء الفعلي ليومك
          </p>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setDateKey((d) => addDays(d, -1))}
            aria-label="اليوم السابق"
            className="p-2 rounded-xl border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span
            className="px-3 py-1.5 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            {formatArabicDateFull(dateKey)}
          </span>
          <button
            type="button"
            onClick={() => setDateKey((d) => (d < today ? addDays(d, 1) : d))}
            disabled={dateKey >= today}
            aria-label="اليوم التالي"
            className="p-2 rounded-xl border cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {dateKey !== today && (
            <button
              type="button"
              onClick={() => setDateKey(today)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              اليوم
            </button>
          )}
        </div>
      </div>

      {/* 1. Sleep Card */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <BedDouble className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>النوم</span>
          </h2>
          {sleepBadge && (
            <span
              className="text-xs px-2.5 py-1 rounded-full font-semibold"
              style={{ backgroundColor: sleepBadge.bg, color: sleepBadge.color }}
            >
              {sleepBadge.label}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="sleep-bed-time"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              وقت النوم
            </label>
            <input
              id="sleep-bed-time"
              type="time"
              value={bedTime}
              onChange={(e) => setBedTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
            {settings.timeFormat === '12h' && bedTime && (
              <span className="text-[11px] mt-1 block tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {formatTimeForDisplay(bedTime, '12h')}
              </span>
            )}
          </div>

          <div>
            <label
              htmlFor="sleep-wake-time"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              وقت الاستيقاظ
            </label>
            <input
              id="sleep-wake-time"
              type="time"
              value={wakeTime}
              onChange={(e) => setWakeTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
            {settings.timeFormat === '12h' && wakeTime && (
              <span className="text-[11px] mt-1 block tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {formatTimeForDisplay(wakeTime, '12h')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Mood Card (Overall + Expandable Day Periods) */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Smile className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>المود (الحالة النفسية)</span>
          </h2>
          <button
            type="button"
            aria-expanded={showMoodPeriods}
            onClick={() => setShowMoodPeriods((prev) => !prev)}
            className="text-xs font-semibold px-2.5 py-1 rounded-xl border inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: showMoodPeriods ? 'var(--accent-soft)' : 'var(--bg-app)',
              borderColor: showMoodPeriods ? 'var(--accent)' : 'var(--border-color)',
              color: showMoodPeriods ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <span>تفصيل المود على مدار اليوم</span>
            {showMoodPeriods ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
            المود العام لليوم
          </span>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {MOOD_OPTIONS.map((opt) => {
              const selected = overallMood === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setOverallMood((prev) => (prev === opt.id ? undefined : opt.id))
                  }
                  className="py-2 px-1 rounded-xl border flex flex-col items-center gap-1 text-xs font-semibold transition-all cursor-pointer"
                  style={{
                    backgroundColor: selected ? opt.softBg : 'var(--bg-app)',
                    borderColor: selected ? opt.color : 'var(--border-color)',
                    color: selected ? opt.color : 'var(--text-secondary)',
                  }}
                >
                  <span className="text-base sm:text-lg leading-none">{opt.emoji}</span>
                  <span className="text-[11px]">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {showMoodPeriods && (
          <div
            className="pt-3 mt-2 border-t space-y-3"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              اختياري: حدد حالتك في كل فترة وسيتم حساب المود العام تلقائيًا (ويمكنك تعديله يدويًا في أي وقت).
            </div>
            {DAY_PERIOD_OPTIONS.map((period) => {
              const periodMood = moodPeriods[period.id];
              return (
                <div key={period.id} className="space-y-1.5">
                  <span
                    className="text-xs font-semibold block"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {period.label}
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {MOOD_OPTIONS.map((opt) => {
                      const active = periodMood === opt.id;
                      return (
                        <button
                          key={`${period.id}_${opt.id}`}
                          type="button"
                          aria-label={`${period.label}: ${opt.label}`}
                          aria-pressed={active}
                          onClick={() => handleSelectPeriodMood(period.id, opt.id)}
                          className="py-1.5 px-1 rounded-lg border flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: active ? opt.softBg : 'var(--bg-app)',
                            borderColor: active ? opt.color : 'var(--border-color)',
                            color: active ? opt.color : 'var(--text-muted)',
                          }}
                        >
                          <span>{opt.emoji}</span>
                          <span className="hidden sm:inline">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Self Rating 1-10 + Save */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold">تقييمك الشخصي ليومك (من 1 إلى 10)</h2>
          <span className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            {selfRating ? `${selfRating} / 10 — ${getRatingFeedbackLabel(selfRating)}` : 'لم يُحدد بعد'}
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
            const selected = selfRating === num;
            return (
              <button
                key={num}
                type="button"
                aria-label={`تقييم ${num} من 10`}
                aria-pressed={selected}
                onClick={() => setSelfRating((prev) => (prev === num ? undefined : num))}
                className="py-2 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                style={{
                  backgroundColor: selected ? 'var(--accent)' : 'var(--bg-app)',
                  borderColor: selected ? 'var(--accent)' : 'var(--border-color)',
                  color: selected ? 'var(--accent-fg)' : 'var(--text-primary)',
                }}
              >
                {num}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={reflectionNote}
          onChange={(e) => setReflectionNote(e.target.value)}
          placeholder="كلمة سريعة عن يومك أو سبب تقييمك (اختياري)..."
          maxLength={240}
          className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm border outline-none"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)',
          }}
        />

        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
          {savedReview ? (
            <button
              type="button"
              onClick={() => void deleteDailyReview(dateKey)}
              className="px-3 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                borderColor: 'var(--border-color)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح مراجعة اليوم</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="btn-primary px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ المراجعة اليومية'}</span>
          </button>
        </div>
      </div>

      {/* 4. Reality Check / Objective Data Analysis */}
      <div
        className="card-surface p-4 sm:p-5 space-y-3 border"
        style={{
          backgroundColor: verdictStyle.bg,
          borderColor: verdictStyle.border,
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2
            className="text-sm font-bold flex items-center gap-2"
            style={{ color: verdictStyle.accent }}
          >
            <Sparkles className="w-4 h-4" />
            <span>تحليل «حقيقة يومك» بالبيانات</span>
          </h2>
          {savedReview && (
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              محفوظة لهذا اليوم
            </span>
          )}
        </div>

        {analysis.hasHabitsData && (
          <div className="grid grid-cols-2 gap-2.5">
            <div
              className="p-3 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                تقييمك الشخصي
              </div>
              <div className="text-lg sm:text-xl font-bold mt-0.5">
                {analysis.selfRating !== null ? `${analysis.selfRating} / 10` : '—'}
              </div>
            </div>

            <div
              className="p-3 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                التقييم الموضوعي الفعلي
              </div>
              <div
                className="text-lg sm:text-xl font-bold mt-0.5"
                style={{ color: verdictStyle.accent }}
              >
                {analysis.objectiveScore !== null ? `${analysis.objectiveScore} / 10` : '—'}
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <div className="text-sm font-bold" style={{ color: verdictStyle.accent }}>
            {analysis.headline}
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {analysis.summary}
          </p>
        </div>

        {analysis.evidences.length > 0 && (
          <ul className="space-y-1 pt-1">
            {analysis.evidences.map((ev, idx) => (
              <li
                key={idx}
                className="text-xs flex items-start gap-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span style={{ color: verdictStyle.accent }}>•</span>
                <span>{ev}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 5. Recent Saved Reviews */}
      {recentReviews.length > 0 && (
        <div className="card-surface p-4 sm:p-5 space-y-2.5">
          <h2 className="text-sm font-bold">آخر المراجعات المسجلة</h2>
          <div className="space-y-2">
            {recentReviews.map((rev) => {
              const moodInfo = getMoodOption(rev.overallMood);
              const revAnalysis = evaluateObjectiveDayPerformance({
                dateKey: rev.date,
                habits,
                logs,
                review: rev,
              });
              const activeRow = rev.date === dateKey;
              return (
                <button
                  key={rev.date}
                  type="button"
                  onClick={() => setDateKey(rev.date)}
                  className="w-full p-2.5 rounded-xl border text-right flex items-center justify-between gap-2 flex-wrap cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeRow ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: activeRow ? 'var(--accent)' : 'var(--border-color)',
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span>{moodInfo ? moodInfo.emoji : '📝'}</span>
                    <span>{formatArabicDateFull(rev.date)}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {rev.sleepHours !== undefined && <span>نوم: {rev.sleepHours}س</span>}
                    {rev.selfRating !== undefined && (
                      <span>تقييمك: {rev.selfRating}/10</span>
                    )}
                    {revAnalysis.objectiveScore !== null && (
                      <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                        الفعلي: {revAnalysis.objectiveScore}/10
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
