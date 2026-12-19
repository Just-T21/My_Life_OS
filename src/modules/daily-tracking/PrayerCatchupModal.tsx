import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, History, Users, XCircle } from 'lucide-react';
import {
  addDays,
  formatArabicDateFull,
  getTodayKey,
} from '../../core/domain/date';
import {
  Habit,
  PrayerCatchupResolution,
  PrayerCongregation,
} from '../../core/types/domain';
import { Modal } from '../../shared/components/Modal';

interface PrayerCatchupModalProps {
  open: boolean;
  habit: Habit | null;
  unloggedDates: string[];
  onResolveDate: (
    habit: Habit,
    dateKey: string,
    resolution: PrayerCatchupResolution
  ) => Promise<void>;
  onDismissDate: (habitId: string, dateKey: string) => void;
  onClose: () => void;
}

export const PrayerCatchupModal: React.FC<PrayerCatchupModalProps> = ({
  open,
  habit,
  unloggedDates,
  onResolveDate,
  onDismissDate,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [congregation, setCongregation] = useState<PrayerCongregation | undefined>(
    undefined
  );
  const today = getTodayKey();
  const yesterday = addDays(today, -1);

  const targetDate = unloggedDates[0] ?? '';

  useEffect(() => {
    setCongregation(undefined);
  }, [habit?.id, targetDate, open]);

  if (!open || !habit || unloggedDates.length === 0) return null;

  const isYesterday = targetDate === yesterday;
  const dateDisplay = isYesterday
    ? `أمس (${formatArabicDateFull(targetDate)})`
    : formatArabicDateFull(targetDate);

  const handleAction = async (resolution: PrayerCatchupResolution) => {
    setBusy(true);
    try {
      await onResolveDate(habit, targetDate, resolution);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${habit.title} — يوم سابق لم يُسجّل`}
      subtitle={
        unloggedDates.length > 1
          ? `1 من ${unloggedDates.length} أيام غير مسجلة مؤخرًا`
          : undefined
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div
          className="p-3.5 rounded-xl border space-y-1.5"
          style={{
            backgroundColor: 'var(--warning-soft)',
            borderColor: 'var(--warning)',
          }}
        >
          <div
            className="text-xs font-bold flex items-center gap-1.5"
            style={{ color: 'var(--warning)' }}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>{dateDisplay}</span>
          </div>
          <p
            className="text-sm font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            لم تسجّل {habit.title} في ذلك اليوم — هل صليتها؟
          </p>
        </div>

        <div className="space-y-1.5">
          <div
            className="text-[11px] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            كيف صليتها؟ (اختياري)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'congregation', label: 'في جماعة' },
                { value: 'solo', label: 'منفرد' },
              ] as const
            ).map((opt) => {
              const active = congregation === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() =>
                    setCongregation((prev) =>
                      prev === opt.value ? undefined : opt.value
                    )
                  }
                  className="py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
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
                  {opt.value === 'congregation' && <Users className="w-3.5 h-3.5" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void handleAction({
                type: 'completed',
                timing: 'on_time',
                congregation,
              })
            }
            className="w-full py-2.5 px-3.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--success-soft)',
              borderColor: 'var(--success)',
              color: 'var(--success)',
            }}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>نعم، صليتها في وقتها</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void handleAction({
                type: 'completed',
                timing: 'late',
                congregation,
              })
            }
            className="w-full py-2.5 px-3.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--warning-soft)',
              borderColor: 'var(--warning)',
              color: 'var(--warning)',
            }}
          >
            <Clock className="w-4 h-4" />
            <span>صليتها بعد الوقت</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction({ type: 'missed' })}
            className="w-full py-2.5 px-3.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--danger-soft)',
              borderColor: 'var(--danger)',
              color: 'var(--danger)',
            }}
          >
            <XCircle className="w-4 h-4" />
            <span>فاتتني — أضف للقضاء</span>
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => onDismissDate(habit.id, targetDate)}
          className="w-full py-2 text-xs font-semibold cursor-pointer hover:opacity-80"
          style={{ color: 'var(--text-muted)' }}
        >
          راجع لاحقًا
        </button>
      </div>
    </Modal>
  );
};
