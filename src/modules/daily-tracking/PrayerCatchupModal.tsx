import React, { useState } from 'react';
import { CheckCircle2, Clock, History, XCircle } from 'lucide-react';
import {
  addDays,
  formatArabicDateFull,
  getTodayKey,
} from '../../core/domain/date';
import { Habit, PrayerTiming } from '../../core/types/domain';
import { Modal } from '../../shared/components/Modal';

interface PrayerCatchupModalProps {
  open: boolean;
  habit: Habit | null;
  unloggedDates: string[];
  onResolveDate: (
    habit: Habit,
    dateKey: string,
    resolution: { type: 'completed'; timing: PrayerTiming } | { type: 'missed' }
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
  const today = getTodayKey();
  const yesterday = addDays(today, -1);

  if (!open || !habit || unloggedDates.length === 0) return null;

  const targetDate = unloggedDates[0];
  const isYesterday = targetDate === yesterday;
  const dateDisplay = isYesterday
    ? `أمس (${formatArabicDateFull(targetDate)})`
    : formatArabicDateFull(targetDate);

  const handleAction = async (
    resolution: { type: 'completed'; timing: PrayerTiming } | { type: 'missed' }
  ) => {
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

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction({ type: 'completed', timing: 'on_time' })}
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
            onClick={() => void handleAction({ type: 'completed', timing: 'late' })}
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
