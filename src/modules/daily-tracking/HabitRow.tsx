import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Edit3,
  Flame,
  GripVertical,
  Minus,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Plus,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { formatTimeForDisplay } from '../../core/domain/date';
import {
  evaluateHabitDay,
  getStatusLabelArabic,
} from '../../core/domain/evaluation';
import {
  PRAYER_CITIES,
  isHabitWindowExpired,
  resolveHabitTimeForDate,
} from '../../core/domain/prayerTimes';
import { getHabitScheduleLabel } from '../../core/domain/schedule';
import {
  Habit,
  HabitLog,
  PrayerCityId,
  PrayerCongregation,
  PrayerTiming,
  TimeFormat,
} from '../../core/types/domain';
import { HabitIcon } from '../../shared/components/IconResolver';

interface HabitRowProps {
  habit: Habit;
  log?: HabitLog;
  streak: number;
  dateKey: string;
  prayerCity?: PrayerCityId;
  timeFormat?: TimeFormat;
  manualSortEnabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleQuick: () => void;
  onStepValue: (delta: number) => void;
  onUpdatePrayerInsights?: (insights: {
    prayerTiming?: PrayerTiming;
    prayerCongregation?: PrayerCongregation;
  }) => void;
  onMarkIncomplete: () => void;
  onSkip: () => void;
  onOpenDetail: () => void;
  onEditHabit: () => void;
  onTogglePause: () => void;
  onDeleteHabit: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: () => void;
  isDragging?: boolean;
}

export const HabitRow: React.FC<HabitRowProps> = ({
  habit,
  log,
  streak,
  dateKey,
  prayerCity = 'cairo',
  timeFormat = '24h',
  manualSortEnabled,
  canMoveUp,
  canMoveDown,
  onToggleQuick,
  onStepValue,
  onUpdatePrayerInsights,
  onMarkIncomplete,
  onSkip,
  onOpenDetail,
  onEditHabit,
  onTogglePause,
  onDeleteHabit,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOver,
  onDrop,
  isDragging,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const evalResult = evaluateHabitDay(habit, log);
  const isCompleted = evalResult.status === 'completed';
  const isPartial = evalResult.status === 'partial';
  const isSkipped = evalResult.status === 'skipped';
  const isIncomplete = evalResult.status === 'incomplete';

  const stepAmount = 1;
  const resolvedTime = resolveHabitTimeForDate(habit, dateKey, prayerCity);
  const windowCheck = isHabitWindowExpired(habit, dateKey, prayerCity);
  const cityShortName = (PRAYER_CITIES[prayerCity] ?? PRAYER_CITIES.cairo).label.split('،')[0];

  return (
    <div
      draggable={manualSortEnabled}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`card-surface relative transition-all ${isDragging ? 'opacity-50 scale-[0.99]' : ''}`}
      style={{
        borderColor: isCompleted
          ? 'color-mix(in srgb, var(--success) 35%, var(--border-color))'
          : 'var(--border-color)',
      }}
    >
      <div className="p-3.5 sm:p-4 flex items-center gap-3">
        {/* Drag Handle (Desktop & visual cue in Manual mode) */}
        {manualSortEnabled && (
          <div
            className="hidden sm:flex items-center cursor-grab active:cursor-grabbing opacity-40 hover:opacity-80"
            title="اسحب لإعادة الترتيب"
            style={{ color: 'var(--text-muted)' }}
          >
            <GripVertical className="w-4 h-4" />
          </div>
        )}

        {/* Primary Checkbox (1-click check/uncheck!) */}
        <button
          type="button"
          onClick={onToggleQuick}
          aria-label={`تسجيل ${habit.title}`}
          aria-pressed={isCompleted}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer"
          style={{
            backgroundColor: isCompleted
              ? 'var(--success)'
              : isPartial
                ? 'var(--warning-soft)'
                : isIncomplete
                  ? 'var(--danger-soft)'
                  : isSkipped
                    ? 'var(--skip-soft)'
                    : 'transparent',
            borderColor: isCompleted
              ? 'var(--success)'
              : isPartial
                ? 'var(--warning)'
                : isIncomplete
                  ? 'var(--danger)'
                  : isSkipped
                    ? 'var(--skip)'
                    : 'var(--border-strong)',
            color: isCompleted
              ? '#ffffff'
              : isPartial
                ? 'var(--warning)'
                : isIncomplete
                  ? 'var(--danger)'
                  : isSkipped
                    ? 'var(--skip)'
                    : 'transparent',
          }}
        >
          {isCompleted ? (
            <Check className="w-4 h-4 stroke-[3]" />
          ) : isPartial ? (
            <Minus className="w-4 h-4 stroke-[3]" />
          ) : isIncomplete ? (
            <X className="w-4 h-4 stroke-[3]" />
          ) : isSkipped ? (
            <SkipForward className="w-3.5 h-3.5" />
          ) : null}
        </button>

        {/* Icon Badge */}
        <div
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: `${habit.color}1a`,
            color: habit.color,
          }}
        >
          <HabitIcon name={habit.icon} className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>

        {/* Title & Metadata */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`font-semibold text-sm sm:text-[15px] truncate ${
                isCompleted || isSkipped ? 'line-through opacity-75' : ''
              }`}
              style={{ color: 'var(--text-primary)' }}
            >
              {habit.title}
            </span>

            {habit.kind === 'one_time' && (
              <span
                className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                مهمة اليوم
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 mt-1 flex-wrap text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {resolvedTime.timeOfDay && (
              <span
                className="inline-flex items-center gap-1 tabular-nums"
                title={
                  resolvedTime.isAutoCairoPrayer
                    ? `مضبوط تلقائيًا على مواقيت ${cityShortName} اليومية`
                    : undefined
                }
              >
                <Clock className="w-3 h-3" />
                {formatTimeForDisplay(resolvedTime.timeOfDay, timeFormat)}
                {resolvedTime.endTimeOfDay &&
                  ` – ${formatTimeForDisplay(resolvedTime.endTimeOfDay, timeFormat)}`}
                {resolvedTime.isAutoCairoPrayer && (
                  <span className="text-[10px] opacity-80">({cityShortName})</span>
                )}
              </span>
            )}

            {habit.type !== 'boolean' ? (
              <button
                type="button"
                onClick={onOpenDetail}
                className="tabular-nums font-medium hover:underline cursor-pointer"
                style={{
                  color: isCompleted
                    ? 'var(--success)'
                    : isPartial
                      ? 'var(--warning)'
                      : 'var(--text-secondary)',
                }}
              >
                {evalResult.displayProgressText}
              </button>
            ) : (
              <span>{getHabitScheduleLabel(habit)}</span>
            )}

            {(isSkipped || isIncomplete) && (
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style={{
                  backgroundColor: isSkipped ? 'var(--skip-soft)' : 'var(--danger-soft)',
                  color: isSkipped ? 'var(--skip)' : 'var(--danger)',
                }}
              >
                {getStatusLabelArabic(evalResult.status)}
              </span>
            )}
          </div>

          {/* Slim progress bar for numeric/duration/negative */}
          {habit.type !== 'boolean' && (
            <div
              className="mt-2 h-1.5 w-full max-w-xs rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.round(evalResult.progressRatio * 100)}%`,
                  backgroundColor: isCompleted
                    ? 'var(--success)'
                    : isPartial
                      ? 'var(--warning)'
                      : habit.color,
                }}
              />
            </div>
          )}
        </div>

        {/* Right Controls: Quick Stepper + Streak + Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          {habit.type !== 'boolean' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onStepValue(-stepAmount)}
                aria-label="إنقاص"
                className="w-7 h-7 rounded-lg flex items-center justify-center border text-xs cursor-pointer"
                style={{
                  borderColor: 'var(--border-color)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onStepValue(stepAmount)}
                aria-label="زيادة"
                className="w-7 h-7 rounded-lg flex items-center justify-center border text-xs cursor-pointer"
                style={{
                  borderColor: 'var(--border-color)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {streak > 0 && (
            <div
              className="hidden xs:inline-flex sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold tabular-nums"
              style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
              title="سلسلة الإنجاز الحالية"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{streak}</span>
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`خيارات ${habit.title}`}
              className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMenuOpen(false)}
                />
                <div
                  className="absolute left-0 top-9 z-40 w-48 rounded-xl p-1.5 border text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    boxShadow: 'var(--shadow-elevated)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDetail();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:opacity-80 text-right cursor-pointer"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>تسجيل تفصيلي / ملاحظة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onMarkIncomplete();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:opacity-80 text-right cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>لم تُنفّذ / فاتت اليوم</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSkip();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:opacity-80 text-right cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>تخطي هذا اليوم</span>
                  </button>

                  {manualSortEnabled && (
                    <>
                      <button
                        type="button"
                        disabled={!canMoveUp}
                        onClick={() => {
                          setMenuOpen(false);
                          onMoveUp();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg disabled:opacity-40 text-right cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>تحريك لأعلى</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canMoveDown}
                        onClick={() => {
                          setMenuOpen(false);
                          onMoveDown();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg disabled:opacity-40 text-right cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>تحريك لأسفل</span>
                      </button>
                    </>
                  )}

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-color)' }} />

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditHabit();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-right cursor-pointer"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>تعديل العادة / الهدف</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTogglePause();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-right cursor-pointer"
                    style={{ color: 'var(--warning)' }}
                  >
                    {habit.status === 'active' ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>إيقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>استئناف العادة</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDeleteHabit();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-right cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف نهائي</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Expired Time-Window Quick Actions (e.g. Duha prayer after its window ends) */}
      {evalResult.status === 'unlogged' && windowCheck.expired && (
        <div
          className="px-3.5 sm:px-4 pb-3 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <span style={{ color: 'var(--warning)' }} className="font-semibold">
            انتهى وقتها ({formatTimeForDisplay(windowCheck.endTimeOfDay, timeFormat)})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMarkIncomplete}
              className="px-2.5 py-1 rounded-lg font-semibold border cursor-pointer inline-flex items-center gap-1"
              style={{
                backgroundColor: 'var(--danger-soft)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <X className="w-3 h-3" />
              <span>فاتت اليوم</span>
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="px-2.5 py-1 rounded-lg font-semibold border cursor-pointer inline-flex items-center gap-1"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-secondary)',
              }}
            >
              <SkipForward className="w-3 h-3" />
              <span>تخطي</span>
            </button>
          </div>
        </div>
      )}

      {/* Optional Prayer Insights Strip (purely informational, never affects score) */}
      {resolvedTime.prayerKey && isCompleted && onUpdatePrayerInsights && (
        <div
          className="px-3.5 sm:px-4 pb-3 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span style={{ color: 'var(--text-muted)' }}>التوقيت:</span>
            <button
              type="button"
              onClick={() =>
                onUpdatePrayerInsights({
                  prayerTiming: log?.prayerTiming === 'on_time' ? undefined : 'on_time',
                })
              }
              aria-pressed={log?.prayerTiming === 'on_time'}
              className="px-2.5 py-1 rounded-lg font-medium border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  log?.prayerTiming === 'on_time' ? 'var(--success-soft)' : 'var(--bg-app)',
                borderColor:
                  log?.prayerTiming === 'on_time' ? 'var(--success)' : 'var(--border-color)',
                color:
                  log?.prayerTiming === 'on_time' ? 'var(--success)' : 'var(--text-secondary)',
              }}
            >
              في وقتها
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdatePrayerInsights({
                  prayerTiming: log?.prayerTiming === 'late' ? undefined : 'late',
                })
              }
              aria-pressed={log?.prayerTiming === 'late'}
              className="px-2.5 py-1 rounded-lg font-medium border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  log?.prayerTiming === 'late' ? 'var(--warning-soft)' : 'var(--bg-app)',
                borderColor:
                  log?.prayerTiming === 'late' ? 'var(--warning)' : 'var(--border-color)',
                color:
                  log?.prayerTiming === 'late' ? 'var(--warning)' : 'var(--text-secondary)',
              }}
            >
              بعد الوقت
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span style={{ color: 'var(--text-muted)' }}>الأداء:</span>
            <button
              type="button"
              onClick={() =>
                onUpdatePrayerInsights({
                  prayerCongregation:
                    log?.prayerCongregation === 'congregation' ? undefined : 'congregation',
                })
              }
              aria-pressed={log?.prayerCongregation === 'congregation'}
              className="px-2.5 py-1 rounded-lg font-medium border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  log?.prayerCongregation === 'congregation'
                    ? 'var(--accent-soft)'
                    : 'var(--bg-app)',
                borderColor:
                  log?.prayerCongregation === 'congregation'
                    ? 'var(--accent)'
                    : 'var(--border-color)',
                color:
                  log?.prayerCongregation === 'congregation'
                    ? 'var(--accent)'
                    : 'var(--text-secondary)',
              }}
            >
              في جماعة
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdatePrayerInsights({
                  prayerCongregation: log?.prayerCongregation === 'solo' ? undefined : 'solo',
                })
              }
              aria-pressed={log?.prayerCongregation === 'solo'}
              className="px-2.5 py-1 rounded-lg font-medium border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  log?.prayerCongregation === 'solo'
                    ? 'rgba(99, 102, 241, 0.14)'
                    : 'var(--bg-app)',
                borderColor:
                  log?.prayerCongregation === 'solo' ? '#6366f1' : 'var(--border-color)',
                color:
                  log?.prayerCongregation === 'solo' ? '#6366f1' : 'var(--text-secondary)',
                fontWeight: log?.prayerCongregation === 'solo' ? 700 : 500,
              }}
            >
              {log?.prayerCongregation === 'solo' ? '✓ منفرد' : 'منفرد'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
