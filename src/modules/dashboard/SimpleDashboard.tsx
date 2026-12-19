import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Flame,
  ListChecks,
  Plus,
  Settings2,
} from 'lucide-react';
import {
  buildLogIndex,
  computeHabitStreaks,
  findRecentUnloggedPrayerDates,
  getDailySummary,
} from '../../core/domain/analytics';
import {
  addDays,
  formatArabicDateFull,
  getGreetingArabic,
  getTodayKey,
} from '../../core/domain/date';
import { detectPrayerKey } from '../../core/domain/prayerTimes';
import {
  isHabitDueOnDate,
  sortHabitsForDisplay,
} from '../../core/domain/schedule';
import { useApp } from '../../core/state/AppContext';
import { Habit, PrayerCatchupResolution } from '../../core/types/domain';
import { EmptyState } from '../../shared/components/EmptyState';
import { CheckInDetailModal } from '../daily-tracking/CheckInDetailModal';
import { HabitRow } from '../daily-tracking/HabitRow';
import { PrayerCatchupModal } from '../daily-tracking/PrayerCatchupModal';

interface SimpleDashboardProps {
  selectedDate: string;
  onChangeDate: (dateKey: string) => void;
  onAddHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onOpenLibrary: () => void;
  onOpenManager: () => void;
}

export const SimpleDashboard: React.FC<SimpleDashboardProps> = ({
  selectedDate,
  onChangeDate,
  onAddHabit,
  onEditHabit,
  onOpenLibrary,
  onOpenManager,
}) => {
  const {
    habits,
    logs,
    settings,
    updateSettings,
    toggleQuickCheckIn,
    stepHabitValue,
    updatePrayerInsights,
    checkInHabit,
    togglePauseHabit,
    deleteHabit,
    reorderHabits,
  } = useApp();

  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<'all' | 'remaining'>('all');
  const [catchupState, setCatchupState] = useState<{
    habit: Habit;
    dates: string[];
  } | null>(null);
  const [dismissedCatchup, setDismissedCatchup] = useState<Set<string>>(
    () => new Set()
  );

  const today = getTodayKey();
  const isToday = selectedDate === today;
  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);

  const dueHabits = useMemo(() => {
    const filtered = habits.filter((h) => isHabitDueOnDate(h, selectedDate));
    return sortHabitsForDisplay(
      filtered,
      settings.sortMode,
      selectedDate,
      settings.prayerCity ?? 'cairo'
    );
  }, [habits, selectedDate, settings.prayerCity, settings.sortMode]);

  const displayedHabits = useMemo(() => {
    if (listFilter === 'all') return dueHabits;
    return dueHabits.filter((h) => {
      const log = logIndex.get(`${h.id}_${selectedDate}`);
      return !log || log.status === 'unlogged' || log.status === 'partial';
    });
  }, [dueHabits, listFilter, logIndex, selectedDate]);

  const summary = useMemo(
    () => getDailySummary(habits, logIndex, selectedDate),
    [habits, logIndex, selectedDate]
  );

  const streakSummary = useMemo(() => {
    const activeHabits = habits.filter((h) => h.status === 'active');
    let bestCurrent = 0;
    const perHabit = new Map<string, number>();
    for (const h of activeHabits) {
      const s = computeHabitStreaks(h, logIndex, today);
      perHabit.set(h.id, s.currentStreak);
      if (s.currentStreak > bestCurrent) bestCurrent = s.currentStreak;
    }
    return { bestCurrent, perHabit };
  }, [habits, logIndex, today]);

  const toggleSortMode = () => {
    void updateSettings({
      sortMode: settings.sortMode === 'manual' ? 'time' : 'manual',
    });
  };

  const moveHabitRelative = async (habitId: string, direction: -1 | 1) => {
    const visibleIds = dueHabits.map((h) => h.id);
    const idx = visibleIds.indexOf(habitId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= visibleIds.length) return;

    const swapped = [...visibleIds];
    [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];

    const hiddenIds = habits
      .filter((h) => !visibleIds.includes(h.id))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((h) => h.id);

    await reorderHabits([...swapped, ...hiddenIds]);
  };

  const handleDropOn = async (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      return;
    }
    const visibleIds = dueHabits.map((h) => h.id);
    const fromIdx = visibleIds.indexOf(draggingId);
    const toIdx = visibleIds.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggingId(null);
      return;
    }

    const nextVisible = [...visibleIds];
    const [moved] = nextVisible.splice(fromIdx, 1);
    nextVisible.splice(toIdx, 0, moved);

    const hiddenIds = habits
      .filter((h) => !visibleIds.includes(h.id))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((h) => h.id);

    setDraggingId(null);
    await reorderHabits([...nextVisible, ...hiddenIds]);
  };

  const handleToggleQuickWithCatchup = async (habit: Habit) => {
    const existing = logIndex.get(`${habit.id}_${selectedDate}`);
    const willCompleteToday =
      isToday &&
      existing?.status !== 'completed' &&
      Boolean(detectPrayerKey(habit));

    await toggleQuickCheckIn(habit.id, selectedDate);

    if (willCompleteToday) {
      const pendingDates = findRecentUnloggedPrayerDates(
        habit,
        logIndex,
        today,
        3
      ).filter((d) => !dismissedCatchup.has(`${habit.id}_${d}`));
      if (pendingDates.length > 0) {
        setCatchupState({ habit, dates: pendingDates });
      }
    }
  };

  const handleResolveCatchup = async (
    habit: Habit,
    dateKey: string,
    resolution: PrayerCatchupResolution
  ) => {
    if (resolution.type === 'completed') {
      await checkInHabit(habit.id, dateKey, 'completed', 1, undefined, {
        prayerTiming: resolution.timing,
        ...(resolution.congregation
          ? { prayerCongregation: resolution.congregation }
          : {}),
      });
    } else {
      await checkInHabit(habit.id, dateKey, 'incomplete', 0);
    }
    setCatchupState((prev) => {
      if (!prev) return null;
      const nextDates = prev.dates.filter((d) => d !== dateKey);
      return nextDates.length > 0 ? { ...prev, dates: nextDates } : null;
    });
  };

  const handleDismissCatchupDate = (habitId: string, dateKey: string) => {
    setDismissedCatchup((prev) => {
      const next = new Set(prev);
      next.add(`${habitId}_${dateKey}`);
      return next;
    });
    setCatchupState((prev) => {
      if (!prev) return null;
      const nextDates = prev.dates.filter((d) => d !== dateKey);
      return nextDates.length > 0 ? { ...prev, dates: nextDates } : null;
    });
  };

  const greeting = getGreetingArabic();
  const displayName = settings.userName.trim() ? `، ${settings.userName.trim()}` : '';

  return (
    <div className="space-y-5">
      {/* Greeting & Date Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {greeting}
            {displayName}
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {formatArabicDateFull(selectedDate)}
          </p>
        </div>

        {/* Simple Date Switcher (replaces annoying yesterday modal!) */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border self-start sm:self-auto"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
        >
          <button
            type="button"
            onClick={() => onChangeDate(addDays(selectedDate, -1))}
            aria-label="اليوم السابق"
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDate(today)}
            className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: isToday ? 'var(--accent-soft)' : 'transparent',
              color: isToday ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {isToday ? 'اليوم' : 'العودة لليوم'}
          </button>
          <button
            type="button"
            onClick={() => onChangeDate(addDays(selectedDate, 1))}
            disabled={selectedDate >= today}
            aria-label="اليوم التالي"
            className="p-1.5 rounded-lg disabled:opacity-35 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Calm Progress Summary Card */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {isToday ? 'نسبة إنجاز اليوم' : 'نسبة إنجاز هذا اليوم'}
            </span>
            <div className="flex items-baseline gap-2">
              <span
                className="text-3xl font-bold tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {summary.completionRate}%
              </span>
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                ({summary.completedCount} مكتمل • {summary.remainingCount} متبقي)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-xl"
              style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
            >
              <Flame className="w-4 h-4" />
              <div className="text-xs">
                <div className="font-bold tabular-nums">
                  {streakSummary.bestCurrent} يوم
                </div>
                <div className="text-[10px] opacity-85">أطول سلسلة نشطة</div>
              </div>
            </div>
          </div>
        </div>

        <div
          className="h-2.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${summary.completionRate}%`,
              backgroundColor:
                summary.completionRate === 100 ? 'var(--success)' : 'var(--accent)',
            }}
          />
        </div>
      </div>

      {/* List Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            قائمة اليوم ({dueHabits.length})
          </h2>
          {habits.length > 0 && (
            <button
              type="button"
              onClick={onOpenManager}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer hover:opacity-85"
              style={{
                borderColor: 'var(--border-color)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>إدارة الكل ({habits.length})</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {dueHabits.length > 0 && (
            <div
              className="inline-flex p-0.5 rounded-xl border"
              style={{
                borderColor: 'var(--border-color)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <button
                type="button"
                onClick={() => setListFilter('all')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    listFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    listFilter === 'all' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setListFilter('remaining')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer tabular-nums"
                style={{
                  backgroundColor:
                    listFilter === 'remaining' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    listFilter === 'remaining' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                المتبقية ({summary.remainingCount})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={toggleSortMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <ArrowDownUp className="w-3.5 h-3.5" />
            <span>
              {settings.sortMode === 'manual' ? 'ترتيب يدوي' : 'مرتب حسب الوقت'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--accent)',
            }}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>المكتبة</span>
          </button>
        </div>
      </div>

      {/* Unified Habits & Tasks Checklist */}
      {dueHabits.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="w-6 h-6" />}
          title={
            habits.length === 0
              ? 'ابدأ ببناء يومك بهدوء'
              : 'لا توجد عادات مجدولة لهذا اليوم'
          }
          description={
            habits.length === 0
              ? 'أضف صلواتك أو عاداتك اليومية من الصفر، أو اختر بسرعة من مكتبة العادات الجاهزة.'
              : 'كل العادات الحالية إما في يوم راحة أو متوقفة مؤقتًا.'
          }
          action={
            <>
              <button
                type="button"
                onClick={onAddHabit}
                className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة عادة أو مهمة</span>
              </button>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="px-4 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer"
                style={{
                  borderColor: 'var(--border-color)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <BookMarked className="w-4 h-4" />
                <span>اختيار من المكتبة</span>
              </button>
            </>
          }
        />
      ) : displayedHabits.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="w-6 h-6" />}
          title="لا توجد مهام متبقية لليوم 🎉"
          description="كل العادات والصلوات لهذا اليوم تم حسمها (مكتملة، متخطاة، أو منتهية)."
          action={
            <button
              type="button"
              onClick={() => setListFilter('all')}
              className="px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{
                borderColor: 'var(--border-color)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              عرض كل القائمة ({dueHabits.length})
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {displayedHabits.map((habit, index) => {
            const log = logIndex.get(`${habit.id}_${selectedDate}`);
            return (
              <HabitRow
                key={habit.id}
                habit={habit}
                log={log}
                streak={streakSummary.perHabit.get(habit.id) ?? 0}
                dateKey={selectedDate}
                prayerCity={settings.prayerCity ?? 'cairo'}
                timeFormat={settings.timeFormat ?? '24h'}
                manualSortEnabled={settings.sortMode === 'manual'}
                canMoveUp={index > 0}
                canMoveDown={index < displayedHabits.length - 1}
                onToggleQuick={() => void handleToggleQuickWithCatchup(habit)}
                onStepValue={(delta) => void stepHabitValue(habit.id, selectedDate, delta)}
                onUpdatePrayerInsights={(insights) =>
                  void updatePrayerInsights(habit.id, selectedDate, insights)
                }
                onMarkIncomplete={() =>
                  void checkInHabit(habit.id, selectedDate, 'incomplete')
                }
                onSkip={() => void checkInHabit(habit.id, selectedDate, 'skipped')}
                onOpenDetail={() => setDetailHabit(habit)}
                onEditHabit={() => onEditHabit(habit)}
                onTogglePause={() => void togglePauseHabit(habit.id)}
                onDeleteHabit={() => void deleteHabit(habit.id)}
                onMoveUp={() => void moveHabitRelative(habit.id, -1)}
                onMoveDown={() => void moveHabitRelative(habit.id, 1)}
                isDragging={draggingId === habit.id}
                onDragStart={() => setDraggingId(habit.id)}
                onDragOver={(e) => {
                  if (settings.sortMode === 'manual') e.preventDefault();
                }}
                onDrop={() => void handleDropOn(habit.id)}
              />
            );
          })}
        </div>
      )}

      <CheckInDetailModal
        open={Boolean(detailHabit)}
        onClose={() => setDetailHabit(null)}
        habit={detailHabit}
        log={detailHabit ? logIndex.get(`${detailHabit.id}_${selectedDate}`) : undefined}
        dateKey={selectedDate}
      />

      <PrayerCatchupModal
        open={Boolean(catchupState)}
        habit={catchupState?.habit ?? null}
        unloggedDates={catchupState?.dates ?? []}
        onResolveDate={handleResolveCatchup}
        onDismissDate={handleDismissCatchupDate}
        onClose={() => {
          if (catchupState && catchupState.dates.length > 0) {
            handleDismissCatchupDate(
              catchupState.habit.id,
              catchupState.dates[0]
            );
          } else {
            setCatchupState(null);
          }
        }}
      />
    </div>
  );
};
