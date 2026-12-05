import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react';
import {
  buildLogIndex,
  getDailySummary,
} from '../../core/domain/analytics';
import {
  addDays,
  formatArabicDateFull,
  formatArabicMonthYear,
  getArabicDayShort,
  getDayOfWeek,
  getMonthDays,
  getTodayKey,
  getWeekDays,
} from '../../core/domain/date';
import {
  evaluateHabitDay,
  getStatusLabelArabic,
} from '../../core/domain/evaluation';
import { isHabitDueOnDate } from '../../core/domain/schedule';
import { useApp } from '../../core/state/AppContext';
import { CheckInStatus, Habit } from '../../core/types/domain';
import { HabitIcon } from '../../shared/components/IconResolver';
import { CheckInDetailModal } from '../daily-tracking/CheckInDetailModal';

export const CalendarView: React.FC = () => {
  const { habits, logs, settings, toggleQuickCheckIn } = useApp();
  const today = getTodayKey();
  const todayDate = new Date();

  const [viewMode, setViewMode] = useState<'monthly' | 'weekly'>('monthly');
  const [cursorYear, setCursorYear] = useState(todayDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(todayDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [habitFilter, setHabitFilter] = useState<string>('all');
  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);

  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);

  const filteredHabits = useMemo(() => {
    if (habitFilter === 'all') return habits;
    return habits.filter((h) => h.id === habitFilter);
  }, [habits, habitFilter]);

  const weekdayHeaders = useMemo(() => {
    const start = settings.weekStartsOn;
    return Array.from({ length: 7 }, (_, i) => (start + i) % 7);
  }, [settings.weekStartsOn]);

  const monthCells = useMemo(() => {
    const days = getMonthDays(cursorYear, cursorMonth);
    if (days.length === 0) return [];
    const firstDow = getDayOfWeek(days[0]);
    const leadingEmpty = (firstDow - settings.weekStartsOn + 7) % 7;
    return [
      ...Array.from({ length: leadingEmpty }, () => null),
      ...days,
    ];
  }, [cursorMonth, cursorYear, settings.weekStartsOn]);

  const weekDays = useMemo(
    () => getWeekDays(selectedDate, settings.weekStartsOn),
    [selectedDate, settings.weekStartsOn]
  );

  const goPrevMonth = () => {
    if (cursorMonth === 0) {
      setCursorMonth(11);
      setCursorYear((y) => y - 1);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (cursorMonth === 11) {
      setCursorMonth(0);
      setCursorYear((y) => y + 1);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  const getDayBadgeInfo = (dateKey: string) => {
    const due = filteredHabits.filter((h) => isHabitDueOnDate(h, dateKey));
    if (due.length === 0) {
      return {
        tone: 'rest' as const,
        label: 'راحة',
        rate: null,
        dotColor: 'transparent',
      };
    }

    if (habitFilter !== 'all' && due.length === 1) {
      const h = due[0];
      const evalRes = evaluateHabitDay(h, logIndex.get(`${h.id}_${dateKey}`));
      const toneMap: Record<CheckInStatus, { bg: string; color: string }> = {
        completed: { bg: 'var(--success-soft)', color: 'var(--success)' },
        partial: { bg: 'var(--warning-soft)', color: 'var(--warning)' },
        incomplete: { bg: 'var(--danger-soft)', color: 'var(--danger)' },
        skipped: { bg: 'var(--skip-soft)', color: 'var(--skip)' },
        unlogged: { bg: 'var(--bg-subtle)', color: 'var(--text-muted)' },
      };
      return {
        tone: evalRes.status,
        label: getStatusLabelArabic(evalRes.status),
        rate: Math.round(evalRes.progressRatio * 100),
        dotColor: toneMap[evalRes.status].color,
        style: toneMap[evalRes.status],
      };
    }

    const summary = getDailySummary(filteredHabits, logIndex, dateKey);
    if (summary.completedCount === summary.dueCount && summary.dueCount > 0) {
      return {
        tone: 'completed' as const,
        label: 'مكتمل',
        rate: 100,
        dotColor: 'var(--success)',
      };
    }
    if (summary.completedCount > 0 || summary.partialCount > 0) {
      return {
        tone: 'partial' as const,
        label: `${summary.completionRate}%`,
        rate: summary.completionRate,
        dotColor: 'var(--warning)',
      };
    }
    if (summary.incompleteCount > 0) {
      return {
        tone: 'incomplete' as const,
        label: 'غير مكتمل',
        rate: 0,
        dotColor: 'var(--danger)',
      };
    }
    if (summary.skippedCount === summary.dueCount) {
      return {
        tone: 'skipped' as const,
        label: 'تخطي',
        rate: null,
        dotColor: 'var(--skip)',
      };
    }
    return {
      tone: 'unlogged' as const,
      label: 'غير مسجل',
      rate: null,
      dotColor: 'var(--border-strong)',
    };
  };

  const selectedDueHabits = useMemo(
    () => filteredHabits.filter((h) => isHabitDueOnDate(h, selectedDate)),
    [filteredHabits, selectedDate]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            التقويم وسجل الأيام
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            اضغط على أي يوم لمراجعة حالته أو تعديل سجلاته مباشرة
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={habitFilter}
            onChange={(e) => setHabitFilter(e.target.value)}
            aria-label="تصفية حسب العادة"
            className="px-3 py-2 rounded-xl text-xs font-medium border outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="all">جميع العادات</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </select>

          <div
            className="inline-flex p-1 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: viewMode === 'monthly' ? 'var(--accent)' : 'transparent',
                color: viewMode === 'monthly' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              شهري
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: viewMode === 'weekly' ? 'var(--accent)' : 'transparent',
                color: viewMode === 'weekly' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              أسبوعي
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Card */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={
              viewMode === 'monthly'
                ? goPrevMonth
                : () => setSelectedDate(addDays(selectedDate, -7))
            }
            aria-label="الفترة السابقة"
            className="p-2 rounded-xl border cursor-pointer"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <h2 className="text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            {viewMode === 'monthly'
              ? formatArabicMonthYear(cursorYear, cursorMonth)
              : `أسبوع ${formatArabicDateFull(weekDays[0])}`}
          </h2>

          <button
            type="button"
            onClick={
              viewMode === 'monthly'
                ? goNextMonth
                : () => setSelectedDate(addDays(selectedDate, 7))
            }
            aria-label="الفترة التالية"
            className="p-2 rounded-xl border cursor-pointer"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {weekdayHeaders.map((dow) => (
            <div
              key={dow}
              className="text-[11px] font-semibold py-1"
              style={{ color: 'var(--text-muted)' }}
            >
              {getArabicDayShort(dow)}
            </div>
          ))}
        </div>

        {viewMode === 'monthly' ? (
          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((dateKey, idx) => {
              if (!dateKey) {
                return <div key={`empty_${idx}`} className="h-12 sm:h-14" />;
              }
              const dayNum = Number(dateKey.slice(8, 10));
              const isSelected = dateKey === selectedDate;
              const isTodayCell = dateKey === today;
              const info = getDayBadgeInfo(dateKey);

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  className="h-12 sm:h-14 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer relative"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: isSelected
                      ? 'var(--accent)'
                      : isTodayCell
                        ? 'var(--border-strong)'
                        : 'var(--border-color)',
                  }}
                >
                  <span
                    className="text-xs font-bold tabular-nums"
                    style={{
                      color: isSelected ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    {dayNum}
                  </span>
                  {info.tone !== 'rest' && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: info.dotColor }}
                      title={info.label}
                    />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-2">
            {weekDays.map((dateKey) => {
              const dayNum = Number(dateKey.slice(8, 10));
              const isSelected = dateKey === selectedDate;
              const info = getDayBadgeInfo(dateKey);
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  className="py-3 px-1 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: isSelected ? 'var(--accent)' : 'var(--border-color)',
                  }}
                >
                  <span className="text-sm font-bold tabular-nums">{dayNum}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: info.dotColor }}
                  />
                  <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {info.rate !== null ? `${info.rate}%` : info.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Legend */}
        <div
          className="flex flex-wrap items-center gap-4 pt-2 border-t text-[11px]"
          style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--success)' }} />
            مكتمل
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--warning)' }} />
            جزئي
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--danger)' }} />
            غير مكتمل
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--skip)' }} />
            تخطي
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
            لم يتم التسجيل
          </span>
        </div>
      </div>

      {/* Selected Day Inspector & Inline Editor */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              تفاصيل {formatArabicDateFull(selectedDate)}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              اضغط على مربع الحالة للتعديل الفوري أو على زر التفاصيل لتسجيل رقم أو ملاحظة
            </p>
          </div>
        </div>

        {selectedDueHabits.length === 0 ? (
          <p className="text-sm py-4 text-center" style={{ color: 'var(--text-muted)' }}>
            لا توجد عادات مطلوبة في هذا اليوم.
          </p>
        ) : (
          <div className="space-y-2">
            {selectedDueHabits.map((habit) => {
              const log = logIndex.get(`${habit.id}_${selectedDate}`);
              const evalRes = evaluateHabitDay(habit, log);
              const completed = evalRes.status === 'completed';
              const partial = evalRes.status === 'partial';
              const skipped = evalRes.status === 'skipped';

              return (
                <div
                  key={habit.id}
                  className="p-3 rounded-xl border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => void toggleQuickCheckIn(habit.id, selectedDate)}
                      className="w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: completed
                          ? 'var(--success)'
                          : partial
                            ? 'var(--warning-soft)'
                            : skipped
                              ? 'var(--skip-soft)'
                              : 'transparent',
                        borderColor: completed
                          ? 'var(--success)'
                          : partial
                            ? 'var(--warning)'
                            : skipped
                              ? 'var(--skip)'
                              : 'var(--border-strong)',
                        color: completed
                          ? '#fff'
                          : partial
                            ? 'var(--warning)'
                            : skipped
                              ? 'var(--skip)'
                              : 'transparent',
                      }}
                    >
                      {completed ? (
                        <Check className="w-4 h-4 stroke-[3]" />
                      ) : partial ? (
                        <Minus className="w-4 h-4 stroke-[3]" />
                      ) : skipped ? (
                        <SkipForward className="w-3.5 h-3.5" />
                      ) : null}
                    </button>

                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${habit.color}1a`, color: habit.color }}
                    >
                      <HabitIcon name={habit.icon} className="w-4 h-4" />
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{habit.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {getStatusLabelArabic(evalRes.status)}
                        {habit.type !== 'boolean' && ` • ${evalRes.displayProgressText}`}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDetailHabit(habit)}
                    className="p-2 rounded-lg border text-xs flex items-center gap-1 cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-color)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CheckInDetailModal
        open={Boolean(detailHabit)}
        onClose={() => setDetailHabit(null)}
        habit={detailHabit}
        log={detailHabit ? logIndex.get(`${detailHabit.id}_${selectedDate}`) : undefined}
        dateKey={selectedDate}
      />
    </div>
  );
};
