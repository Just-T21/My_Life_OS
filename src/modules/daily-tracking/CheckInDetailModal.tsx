import React, { useEffect, useState } from 'react';
import { formatArabicDateFull } from '../../core/domain/date';
import {
  computeStatusFromValue,
  getEffectiveTarget,
  getStatusLabelArabic,
} from '../../core/domain/evaluation';
import { detectPrayerKey } from '../../core/domain/prayerTimes';
import { useApp } from '../../core/state/AppContext';
import {
  CheckInStatus,
  Habit,
  HabitLog,
  PrayerCongregation,
  PrayerTiming,
} from '../../core/types/domain';
import { Modal } from '../../shared/components/Modal';

interface CheckInDetailModalProps {
  open: boolean;
  onClose: () => void;
  habit: Habit | null;
  log?: HabitLog;
  dateKey: string;
}

const ALL_STATUSES: CheckInStatus[] = [
  'completed',
  'partial',
  'skipped',
  'incomplete',
  'unlogged',
];

export const CheckInDetailModal: React.FC<CheckInDetailModalProps> = ({
  open,
  onClose,
  habit,
  log,
  dateKey,
}) => {
  const { checkInHabit, updatePrayerInsights } = useApp();
  const [status, setStatus] = useState<CheckInStatus>('unlogged');
  const [value, setValue] = useState<number>(0);
  const [note, setNote] = useState<string>('');
  const [prayerTiming, setPrayerTiming] = useState<PrayerTiming | undefined>(
    undefined
  );
  const [prayerCongregation, setPrayerCongregation] = useState<
    PrayerCongregation | undefined
  >(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !habit) return;
    setStatus(log?.status ?? 'unlogged');
    setValue(log?.value ?? 0);
    setNote(log?.note ?? '');
    setPrayerTiming(log?.prayerTiming);
    setPrayerCongregation(log?.prayerCongregation);
  }, [habit, log, open]);

  if (!habit) return null;
  const target = getEffectiveTarget(habit, log);
  const isPrayerHabit = Boolean(detectPrayerKey(habit));

  const handleValueChange = (nextVal: number) => {
    const clean = Math.max(0, nextVal);
    setValue(clean);
    setStatus(computeStatusFromValue(habit, clean, target));
  };

  const handleStatusPick = (nextStatus: CheckInStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'completed') {
      if (habit.type === 'boolean') setValue(1);
      else if (habit.type === 'negative') setValue(Math.min(value, target));
      else if (value < target) setValue(target);
    } else if (nextStatus === 'incomplete' || nextStatus === 'unlogged') {
      if (habit.type !== 'negative') setValue(0);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await checkInHabit(habit.id, dateKey, status, value, note.trim() || undefined);
      if (isPrayerHabit && status === 'completed') {
        await updatePrayerInsights(habit.id, dateKey, {
          prayerTiming,
          prayerCongregation,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={habit.title}
      subtitle={`سجل يوم ${formatArabicDateFull(dateKey)}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {habit.type !== 'boolean' && (
          <div className="p-3.5 rounded-xl border space-y-2.5" style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}>
            <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              <span>
                {habit.type === 'negative'
                  ? 'عدد مرات حدوث السلوك'
                  : habit.type === 'duration'
                    ? `المدة المنجزة (${habit.targetUnit})`
                    : `التقدم المحرز (${habit.targetUnit})`}
              </span>
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {habit.type === 'negative' ? `الحد: ${target}` : `الهدف: ${target}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {habit.type === 'duration' && (
                <button
                  type="button"
                  onClick={() => handleValueChange(value - 5)}
                  className="px-2.5 h-10 rounded-xl font-bold text-xs border cursor-pointer tabular-nums"
                  style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface)' }}
                >
                  -5
                </button>
              )}
              <button
                type="button"
                onClick={() => handleValueChange(value - 1)}
                className="w-10 h-10 rounded-xl font-bold text-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface)' }}
              >
                -
              </button>
              <input
                type="number"
                min={0}
                value={value}
                onChange={(e) => handleValueChange(Number(e.target.value))}
                className="flex-1 text-center py-2 rounded-xl border text-base font-bold tabular-nums outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={() => handleValueChange(value + 1)}
                className="w-10 h-10 rounded-xl font-bold text-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface)' }}
              >
                +
              </button>
              {habit.type === 'duration' && (
                <button
                  type="button"
                  onClick={() => handleValueChange(value + 5)}
                  className="px-2.5 h-10 rounded-xl font-bold text-xs border cursor-pointer tabular-nums"
                  style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface)' }}
                >
                  +5
                </button>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
            الحالة
          </label>
          <div className="grid grid-cols-2 gap-2">
            {ALL_STATUSES.map((s) => {
              const active = status === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleStatusPick(s)}
                  className="py-2 px-3 rounded-xl text-xs font-semibold border text-right cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {getStatusLabelArabic(s)}
                </button>
              );
            })}
          </div>
        </div>

        {isPrayerHabit && status === 'completed' && (
          <div
            className="p-3 rounded-xl border space-y-2.5"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}
          >
            <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              تفاصيل الصلاة (للإحصائيات فقط — لا تؤثر على السكور)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setPrayerTiming(prayerTiming === 'on_time' ? undefined : 'on_time')
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor:
                    prayerTiming === 'on_time' ? 'var(--success-soft)' : 'var(--bg-surface)',
                  borderColor:
                    prayerTiming === 'on_time' ? 'var(--success)' : 'var(--border-color)',
                  color:
                    prayerTiming === 'on_time' ? 'var(--success)' : 'var(--text-secondary)',
                }}
              >
                في وقتها
              </button>
              <button
                type="button"
                onClick={() =>
                  setPrayerTiming(prayerTiming === 'late' ? undefined : 'late')
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor:
                    prayerTiming === 'late' ? 'var(--warning-soft)' : 'var(--bg-surface)',
                  borderColor:
                    prayerTiming === 'late' ? 'var(--warning)' : 'var(--border-color)',
                  color:
                    prayerTiming === 'late' ? 'var(--warning)' : 'var(--text-secondary)',
                }}
              >
                بعد الوقت
              </button>
              <button
                type="button"
                onClick={() =>
                  setPrayerCongregation(
                    prayerCongregation === 'congregation' ? undefined : 'congregation'
                  )
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor:
                    prayerCongregation === 'congregation'
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface)',
                  borderColor:
                    prayerCongregation === 'congregation'
                      ? 'var(--accent)'
                      : 'var(--border-color)',
                  color:
                    prayerCongregation === 'congregation'
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                }}
              >
                في جماعة
              </button>
              <button
                type="button"
                onClick={() =>
                  setPrayerCongregation(
                    prayerCongregation === 'solo' ? undefined : 'solo'
                  )
                }
                aria-pressed={prayerCongregation === 'solo'}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor:
                    prayerCongregation === 'solo'
                      ? 'rgba(99, 102, 241, 0.14)'
                      : 'var(--bg-surface)',
                  borderColor:
                    prayerCongregation === 'solo' ? '#6366f1' : 'var(--border-color)',
                  color:
                    prayerCongregation === 'solo' ? '#6366f1' : 'var(--text-secondary)',
                }}
              >
                {prayerCongregation === 'solo' ? '✓ منفرد' : 'منفرد'}
              </button>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            ملاحظة سريعة (اختياري)
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="أي ملاحظة عن يومك في هذه العادة..."
            className="w-full px-3 py-2 rounded-xl text-sm border outline-none resize-none"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ السجل'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
