import React, { useEffect, useState } from 'react';
import { CATEGORY_META, HABIT_TYPE_META } from '../../core/constants/defaults';
import { useApp } from '../../core/state/AppContext';
import {
  HabitCategory,
  HabitLibraryItem,
  HabitType,
  ScheduleType,
} from '../../core/types/domain';
import { libraryItemFormSchema } from '../../core/validation/schemas';
import {
  HABIT_COLOR_OPTIONS,
  HABIT_ICON_OPTIONS,
  HabitIcon,
} from '../../shared/components/IconResolver';
import { Modal } from '../../shared/components/Modal';

interface LibraryItemFormModalProps {
  open: boolean;
  onClose: () => void;
  editingItem?: HabitLibraryItem | null;
}

export const LibraryItemFormModal: React.FC<LibraryItemFormModalProps> = ({
  open,
  onClose,
  editingItem,
}) => {
  const { saveLibraryItem } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<HabitType>('boolean');
  const [category, setCategory] = useState<HabitCategory>('health');
  const [icon, setIcon] = useState('Sparkles');
  const [color, setColor] = useState('#0f766e');
  const [defaultTargetValue, setDefaultTargetValue] = useState(1);
  const [defaultTargetUnit, setDefaultTargetUnit] = useState('مرة');
  const [defaultScheduleType, setDefaultScheduleType] =
    useState<ScheduleType>('daily');
  const [defaultWeeklyTarget, setDefaultWeeklyTarget] = useState(3);
  const [defaultTimeOfDay, setDefaultTimeOfDay] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingItem) {
      setTitle(editingItem.title);
      setDescription(editingItem.description);
      setType(editingItem.type);
      setCategory(editingItem.category);
      setIcon(editingItem.icon);
      setColor(editingItem.color);
      setDefaultTargetValue(editingItem.defaultTargetValue);
      setDefaultTargetUnit(editingItem.defaultTargetUnit);
      setDefaultScheduleType(editingItem.defaultScheduleType);
      setDefaultWeeklyTarget(editingItem.defaultWeeklyTarget);
      setDefaultTimeOfDay(editingItem.defaultTimeOfDay || '');
    } else {
      setTitle('');
      setDescription('');
      setType('boolean');
      setCategory('health');
      setIcon('Sparkles');
      setColor('#0f766e');
      setDefaultTargetValue(1);
      setDefaultTargetUnit('مرة');
      setDefaultScheduleType('daily');
      setDefaultWeeklyTarget(3);
      setDefaultTimeOfDay('');
    }
  }, [editingItem, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = libraryItemFormSchema.safeParse({
      title,
      description,
      kind: 'habit',
      type,
      category,
      icon,
      color,
      defaultTargetValue: Number(defaultTargetValue),
      defaultTargetUnit: defaultTargetUnit.trim() || 'مرة',
      defaultScheduleType,
      defaultScheduleDays: [],
      defaultWeeklyTarget: Number(defaultWeeklyTarget),
      defaultCustomIntervalDays: 2,
      defaultTimeOfDay: defaultTimeOfDay.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى مراجعة البيانات');
      return;
    }
    await saveLibraryItem(parsed.data, editingItem?.id);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? 'تعديل عنصر في المكتبة' : 'إضافة قالب جديد للمكتبة'}
      subtitle="يمكنك تعديل قوالب المكتبة أو إضافة قوالب جديدة خاصة بك"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            className="p-2.5 rounded-xl text-xs"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
            الاسم *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
            الوصف
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              التصنيف
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as HabitCategory)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              {(Object.keys(CATEGORY_META) as HabitCategory[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              النوع
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as HabitType)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              {(Object.keys(HABIT_TYPE_META) as HabitType[]).map((t) => (
                <option key={t} value={t}>
                  {HABIT_TYPE_META[t].shortLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        {type !== 'boolean' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                الهدف الافتراضي
              </label>
              <input
                type="number"
                min={type === 'negative' ? 0 : 1}
                value={defaultTargetValue}
                onChange={(e) => setDefaultTargetValue(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl text-sm border outline-none tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                الوحدة
              </label>
              <input
                type="text"
                value={defaultTargetUnit}
                onChange={(e) => setDefaultTargetUnit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              التكرار الافتراضي
            </label>
            <select
              value={defaultScheduleType}
              onChange={(e) => setDefaultScheduleType(e.target.value as ScheduleType)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="daily">يوميًا</option>
              <option value="weekly_count">مرات أسبوعيًا</option>
              <option value="specific_days">أيام محددة</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              الوقت الافتراضي
            </label>
            <input
              type="time"
              value={defaultTimeOfDay}
              onChange={(e) => setDefaultTimeOfDay(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {HABIT_ICON_OPTIONS.slice(0, 12).map((opt) => (
              <button
                key={opt.name}
                type="button"
                onClick={() => setIcon(opt.name)}
                className="w-8 h-8 rounded-lg flex items-center justify-center border cursor-pointer"
                style={{
                  backgroundColor: icon === opt.name ? `${color}22` : 'var(--bg-app)',
                  borderColor: icon === opt.name ? color : 'var(--border-color)',
                  color: icon === opt.name ? color : 'var(--text-secondary)',
                }}
              >
                <HabitIcon name={opt.name} className="w-4 h-4" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {HABIT_COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="w-6 h-6 rounded-full cursor-pointer"
                style={{
                  backgroundColor: c,
                  outline: color === c ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="btn-primary px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
          >
            حفظ
          </button>
        </div>
      </form>
    </Modal>
  );
};
