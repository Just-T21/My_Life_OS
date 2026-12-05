import React, { useEffect, useState } from 'react';
import { Bell, Info } from 'lucide-react';
import {
  CATEGORY_META,
  HABIT_TYPE_META,
} from '../../core/constants/defaults';
import { getArabicDayShort, getTodayKey } from '../../core/domain/date';
import {
  detectPrayerKey,
  getCairoPrayerTimes,
} from '../../core/domain/prayerTimes';
import { useApp } from '../../core/state/AppContext';
import {
  Habit,
  HabitCategory,
  HabitKind,
  HabitLibraryItem,
  HabitType,
  PrayerKey,
  ScheduleType,
} from '../../core/types/domain';
import { habitFormSchema } from '../../core/validation/schemas';
import {
  HABIT_COLOR_OPTIONS,
  HABIT_ICON_OPTIONS,
  HabitIcon,
} from '../../shared/components/IconResolver';
import { Modal } from '../../shared/components/Modal';

interface HabitFormModalProps {
  open: boolean;
  onClose: () => void;
  editingHabit?: Habit | null;
  templateItem?: HabitLibraryItem | null;
}

export const HabitFormModal: React.FC<HabitFormModalProps> = ({
  open,
  onClose,
  editingHabit,
  templateItem,
}) => {
  const { createHabit, updateHabit } = useApp();
  const today = getTodayKey();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<HabitKind>('habit');
  const [type, setType] = useState<HabitType>('boolean');
  const [category, setCategory] = useState<HabitCategory>('productivity');
  const [icon, setIcon] = useState('CheckCircle2');
  const [color, setColor] = useState('#0f766e');
  const [targetValue, setTargetValue] = useState(1);
  const [targetUnit, setTargetUnit] = useState('مرة');
  const [scheduleType, setScheduleType] = useState<ScheduleType>('daily');
  const [scheduleDays, setScheduleDays] = useState<number[]>([6, 1, 3]);
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [customIntervalDays, setCustomIntervalDays] = useState(2);
  const [startDate, setStartDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [timeOfDay, setTimeOfDay] = useState('');
  const [prayerKey, setPrayerKey] = useState<PrayerKey | undefined>(undefined);
  const [autoPrayerTime, setAutoPrayerTime] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [status, setStatus] = useState<'active' | 'paused'>('active');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (editingHabit) {
      setTitle(editingHabit.title);
      setDescription(editingHabit.description);
      setKind(editingHabit.kind);
      setType(editingHabit.type);
      setCategory(editingHabit.category);
      setIcon(editingHabit.icon);
      setColor(editingHabit.color);
      setTargetValue(editingHabit.targetValue);
      setTargetUnit(editingHabit.targetUnit);
      setScheduleType(editingHabit.scheduleType);
      setScheduleDays(editingHabit.scheduleDays);
      setWeeklyTarget(editingHabit.weeklyTarget);
      setCustomIntervalDays(editingHabit.customIntervalDays);
      setStartDate(editingHabit.startDate);
      setDueDate(editingHabit.dueDate || editingHabit.startDate);
      const detected = detectPrayerKey(editingHabit);
      setPrayerKey(detected);
      const isAuto = Boolean(detected && editingHabit.autoPrayerTime !== false);
      setAutoPrayerTime(isAuto);
      setTimeOfDay(
        isAuto && detected
          ? getCairoPrayerTimes(today)[detected]
          : editingHabit.timeOfDay || ''
      );
      setReminderEnabled(editingHabit.reminderEnabled);
      setStatus(editingHabit.status);
    } else if (templateItem) {
      setTitle(templateItem.title);
      setDescription(templateItem.description);
      setKind(templateItem.kind);
      setType(templateItem.type);
      setCategory(templateItem.category);
      setIcon(templateItem.icon);
      setColor(templateItem.color);
      setTargetValue(templateItem.defaultTargetValue);
      setTargetUnit(templateItem.defaultTargetUnit);
      setScheduleType(templateItem.defaultScheduleType);
      setScheduleDays(
        templateItem.defaultScheduleDays.length > 0
          ? templateItem.defaultScheduleDays
          : [6, 1, 3]
      );
      setWeeklyTarget(templateItem.defaultWeeklyTarget);
      setCustomIntervalDays(templateItem.defaultCustomIntervalDays);
      setStartDate(today);
      setDueDate(today);
      const detected = detectPrayerKey({
        title: templateItem.title,
        prayerKey: templateItem.prayerKey,
      });
      setPrayerKey(detected);
      setAutoPrayerTime(Boolean(detected));
      setTimeOfDay(
        detected
          ? getCairoPrayerTimes(today)[detected]
          : templateItem.defaultTimeOfDay || ''
      );
      setReminderEnabled(false);
      setStatus('active');
    } else {
      setTitle('');
      setDescription('');
      setKind('habit');
      setType('boolean');
      setCategory('productivity');
      setIcon('CheckCircle2');
      setColor('#0f766e');
      setTargetValue(1);
      setTargetUnit('مرة');
      setScheduleType('daily');
      setScheduleDays([6, 1, 3]);
      setWeeklyTarget(3);
      setCustomIntervalDays(2);
      setStartDate(today);
      setDueDate(today);
      setPrayerKey(undefined);
      setAutoPrayerTime(false);
      setTimeOfDay('');
      setReminderEnabled(false);
      setStatus('active');
    }
  }, [editingHabit, open, templateItem, today]);

  const handleTypeChange = (nextType: HabitType) => {
    setType(nextType);
    if (nextType === 'boolean') {
      setTargetValue(1);
      setTargetUnit('مرة');
    } else if (nextType === 'numeric') {
      if (targetValue <= 1) setTargetValue(2);
      if (targetUnit === 'دقيقة' || targetUnit === 'مرة') setTargetUnit('صفحة');
    } else if (nextType === 'duration') {
      if (targetValue <= 2) setTargetValue(10);
      setTargetUnit('دقيقة');
    } else if (nextType === 'negative') {
      setTargetValue(1);
      setTargetUnit('مرة');
    }
  };

  const toggleDay = (day: number) => {
    setScheduleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = habitFormSchema.safeParse({
      title,
      description,
      kind,
      type,
      category,
      icon,
      color,
      targetValue: Number(targetValue),
      targetUnit: targetUnit.trim() || 'مرة',
      scheduleType: kind === 'one_time' ? 'one_time' : scheduleType,
      scheduleDays,
      weeklyTarget: Number(weeklyTarget),
      customIntervalDays: Number(customIntervalDays),
      dueDate: kind === 'one_time' ? dueDate : undefined,
      startDate,
      timeOfDay: timeOfDay.trim() || undefined,
      prayerKey,
      autoPrayerTime,
      reminderEnabled,
      status,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'يرجى مراجعة البيانات المدخلة');
      return;
    }

    setSubmitting(true);
    try {
      if (editingHabit) {
        await updateHabit(editingHabit.id, parsed.data);
      } else {
        await createHabit(parsed.data);
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'حدث خطأ أثناء الحفظ');
    } finally {
      setSubmitting(false);
    }
  };

  const dayOrder = [6, 0, 1, 2, 3, 4, 5];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingHabit
          ? 'تعديل العادة / المهمة'
          : templateItem
            ? 'اعتماد عادة من المكتبة'
            : 'إضافة عادة أو مهمة جديدة'
      }
      subtitle={
        templateItem
          ? 'يمكنك تعديل أي تفاصيل قبل إضافتها إلى يومك'
          : 'صمّمها ببساطة لتناسب روتينك اليومي'
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            className="p-3 rounded-xl text-xs font-medium"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {formError}
          </div>
        )}

        {/* Habit vs One-time Task */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          <button
            type="button"
            onClick={() => {
              setKind('habit');
              if (scheduleType === 'one_time') setScheduleType('daily');
            }}
            className="py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: kind === 'habit' ? 'var(--bg-surface)' : 'transparent',
              color: kind === 'habit' ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: kind === 'habit' ? 'var(--shadow-card)' : 'none',
            }}
          >
            عادة متكررة
          </button>
          <button
            type="button"
            onClick={() => setKind('one_time')}
            className="py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: kind === 'one_time' ? 'var(--bg-surface)' : 'transparent',
              color: kind === 'one_time' ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: kind === 'one_time' ? 'var(--shadow-card)' : 'none',
            }}
          >
            مهمة ليوم واحد
          </button>
        </div>

        {/* Title & Description */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              الاسم *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: صلاة الفجر، قراءة صفحتين، مذاكرة 10 دقائق..."
              className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              وصف مختصر (اختياري)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="لماذا تهمك هذه العادة أو كيف تنفذها؟"
              className="w-full px-3.5 py-2 rounded-xl text-sm outline-none border"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        {/* Habit Type */}
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            نوع القياس والتسجيل
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.keys(HABIT_TYPE_META) as HabitType[]).map((t) => {
              const selected = type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className="p-2.5 rounded-xl text-right border transition-all cursor-pointer"
                  style={{
                    backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: selected ? 'var(--accent)' : 'var(--border-color)',
                    color: selected ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <div className="text-xs font-bold">{HABIT_TYPE_META[t].shortLabel}</div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
            {HABIT_TYPE_META[type].description}
          </p>
        </div>

        {/* Target value & unit (when not boolean) */}
        {type !== 'boolean' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border" style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                {type === 'negative' ? 'الحد الأقصى المسموح يوميًا' : 'الهدف المستهدف'}
              </label>
              <input
                type="number"
                min={type === 'negative' ? 0 : 1}
                step={1}
                value={targetValue}
                onChange={(e) => setTargetValue(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg text-sm border outline-none tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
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
                value={targetUnit}
                onChange={(e) => setTargetUnit(e.target.value)}
                placeholder={type === 'duration' ? 'دقيقة' : 'صفحة / كوب / مرة'}
                className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        )}

        {/* Schedule */}
        {kind === 'habit' ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                معدل التكرار
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'daily', label: 'يوميًا' },
                    { id: 'specific_days', label: 'أيام محددة' },
                    { id: 'weekly_count', label: 'مرات أسبوعيًا' },
                    { id: 'custom', label: 'كل N أيام' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScheduleType(item.id)}
                    className="py-2 px-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{
                      backgroundColor:
                        scheduleType === item.id ? 'var(--accent-soft)' : 'var(--bg-app)',
                      borderColor:
                        scheduleType === item.id ? 'var(--accent)' : 'var(--border-color)',
                      color:
                        scheduleType === item.id ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {scheduleType === 'specific_days' && (
              <div className="flex flex-wrap gap-1.5">
                {dayOrder.map((dayIdx) => {
                  const active = scheduleDays.includes(dayIdx);
                  return (
                    <button
                      key={dayIdx}
                      type="button"
                      onClick={() => toggleDay(dayIdx)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-app)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                        color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {getArabicDayShort(dayIdx)}
                    </button>
                  );
                })}
              </div>
            )}

            {scheduleType === 'weekly_count' && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  عدد المرات المطلوبة أسبوعيًا:
                </span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={weeklyTarget}
                  onChange={(e) => setWeeklyTarget(Number(e.target.value))}
                  className="w-20 px-3 py-1.5 rounded-lg text-sm border tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            )}

            {scheduleType === 'custom' && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  تتكرر كل:
                </span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={customIntervalDays}
                  onChange={(e) => setCustomIntervalDays(Number(e.target.value))}
                  className="w-20 px-3 py-1.5 rounded-lg text-sm border tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  أيام من تاريخ البداية
                </span>
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              تاريخ المهمة
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                setStartDate(e.target.value);
              }}
              className="w-full px-3.5 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        )}

        {/* Category, Start Date, Time */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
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
              {(Object.keys(CATEGORY_META) as HabitCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
          </div>

          {kind === 'habit' && (
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                تاريخ البداية
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              {autoPrayerTime && prayerKey
                ? 'الوقت (تلقائي حسب القاهرة)'
                : 'الوقت المفضل (للترتيب)'}
            </label>
            <input
              type="time"
              value={timeOfDay}
              disabled={Boolean(autoPrayerTime && prayerKey)}
              onChange={(e) => setTimeOfDay(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none disabled:opacity-70"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        {prayerKey && (
          <div
            className="p-3 rounded-xl border flex items-center justify-between gap-3"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--accent-soft)' }}
          >
            <div>
              <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                ضبط تلقائي على مواقيت القاهرة اليومية
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                يتحدث وقت الصلاة يوميًا تلقائيًا حسب توقيت القاهرة (الهيئة المصرية للمساحة).
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoPrayerTime}
              onChange={(e) => {
                const checked = e.target.checked;
                setAutoPrayerTime(checked);
                if (checked) {
                  setTimeOfDay(getCairoPrayerTimes(today)[prayerKey]);
                }
              }}
              className="w-4 h-4 accent-[var(--accent)] cursor-pointer shrink-0"
            />
          </div>
        )}

        {/* Icon & Color */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              الأيقونة
            </label>
            <div className="flex flex-wrap gap-1.5">
              {HABIT_ICON_OPTIONS.map((opt) => {
                const selected = icon === opt.name;
                return (
                  <button
                    key={opt.name}
                    type="button"
                    onClick={() => setIcon(opt.name)}
                    title={opt.label}
                    className="w-8 h-8 rounded-lg flex items-center justify-center border cursor-pointer"
                    style={{
                      backgroundColor: selected ? `${color}22` : 'var(--bg-app)',
                      borderColor: selected ? color : 'var(--border-color)',
                      color: selected ? color : 'var(--text-secondary)',
                    }}
                  >
                    <HabitIcon name={opt.name} className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              اللون
            </label>
            <div className="flex flex-wrap gap-2">
              {HABIT_COLOR_OPTIONS.map((c) => {
                const selected = color === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="w-7 h-7 rounded-full cursor-pointer transition-transform"
                    style={{
                      backgroundColor: c,
                      transform: selected ? 'scale(1.18)' : 'scale(1)',
                      outline: selected ? `2px solid var(--text-primary)` : 'none',
                      outlineOffset: '2px',
                    }}
                    aria-label={`اختيار لون ${c}`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Reminder & Status */}
        <div className="p-3 rounded-xl border space-y-2" style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-app)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                تفضيل التذكير لهذه العادة
              </span>
            </div>
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
            />
          </div>
          <p className="text-[11px] flex items-start gap-1.5" style={{ color: 'var(--text-muted)' }}>
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              يُحفظ وقت التذكير وتفضيله للترتيب التلقائي والتطوير المستقبلي. إرسال إشعارات خارج التطبيق يتطلب ربط خدمة Web Push وصلاحية إشعارات المتصفح.
            </span>
          </p>
        </div>

        {editingHabit && (
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              حالة العادة
            </span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'paused')}
              className="px-3 py-1.5 rounded-lg text-xs border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="active">نشطة</option>
              <option value="paused">متوقفة مؤقتًا</option>
            </select>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
          >
            {submitting
              ? 'جاري الحفظ...'
              : editingHabit
                ? 'حفظ التعديلات'
                : 'إضافة للقائمة'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
