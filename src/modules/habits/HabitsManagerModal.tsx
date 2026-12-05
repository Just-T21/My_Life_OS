import React, { useState } from 'react';
import { Edit3, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { CATEGORY_META, HABIT_TYPE_META } from '../../core/constants/defaults';
import { getHabitScheduleLabel } from '../../core/domain/schedule';
import { useApp } from '../../core/state/AppContext';
import { Habit } from '../../core/types/domain';
import { HabitIcon } from '../../shared/components/IconResolver';
import { Modal } from '../../shared/components/Modal';

interface HabitsManagerModalProps {
  open: boolean;
  onClose: () => void;
  onEditHabit: (habit: Habit) => void;
}

export const HabitsManagerModal: React.FC<HabitsManagerModalProps> = ({
  open,
  onClose,
  onEditHabit,
}) => {
  const { habits, togglePauseHabit, deleteHabit } = useApp();
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');

  const filtered = habits.filter((h) => {
    if (filter === 'all') return true;
    return h.status === filter;
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="إدارة جميع العادات والمهام"
      subtitle="استعرض العادات النشطة والمتوقفة مؤقتًا وقم بتعديلها أو استئنافها"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: `الكل (${habits.length})` },
              {
                id: 'active',
                label: `نشطة (${habits.filter((h) => h.status === 'active').length})`,
              },
              {
                id: 'paused',
                label: `متوقفة (${habits.filter((h) => h.status === 'paused').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border"
              style={{
                backgroundColor:
                  filter === tab.id ? 'var(--accent-soft)' : 'var(--bg-app)',
                borderColor:
                  filter === tab.id ? 'var(--accent)' : 'var(--border-color)',
                color:
                  filter === tab.id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            لا توجد عناصر في هذا التصنيف حاليًا.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pl-1">
            {filtered.map((habit) => (
              <div
                key={habit.id}
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                  opacity: habit.status === 'paused' ? 0.72 : 1,
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${habit.color}1a`,
                      color: habit.color,
                    }}
                  >
                    <HabitIcon name={habit.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                        {habit.title}
                      </span>
                      {habit.status === 'paused' && (
                        <span
                          className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                          style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
                        >
                          متوقفة
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] mt-0.5 flex items-center gap-2 flex-wrap" style={{ color: 'var(--text-muted)' }}>
                      <span>{CATEGORY_META[habit.category].label}</span>
                      <span>•</span>
                      <span>{HABIT_TYPE_META[habit.type].shortLabel}</span>
                      <span>•</span>
                      <span>{getHabitScheduleLabel(habit)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditHabit(habit);
                    }}
                    title="تعديل"
                    className="p-2 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void togglePauseHabit(habit.id)}
                    title={habit.status === 'active' ? 'إيقاف مؤقت' : 'استئناف'}
                    className="p-2 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: habit.status === 'active' ? 'var(--warning)' : 'var(--success)' }}
                  >
                    {habit.status === 'active' ? (
                      <PauseCircle className="w-4 h-4" />
                    ) : (
                      <PlayCircle className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteHabit(habit.id)}
                    title="حذف"
                    className="p-2 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
