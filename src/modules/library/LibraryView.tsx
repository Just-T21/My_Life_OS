import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { CATEGORY_META, HABIT_TYPE_META } from '../../core/constants/defaults';
import { formatTimeForDisplay, getTodayKey } from '../../core/domain/date';
import {
  PRAYER_CITIES,
  detectPrayerKey,
  getCityPrayerTimes,
} from '../../core/domain/prayerTimes';
import { useApp } from '../../core/state/AppContext';
import { HabitCategory, HabitLibraryItem } from '../../core/types/domain';
import { EmptyState } from '../../shared/components/EmptyState';
import { HabitIcon } from '../../shared/components/IconResolver';
import { LibraryItemFormModal } from './LibraryItemFormModal';

interface LibraryViewProps {
  onAdoptTemplate: (item: HabitLibraryItem) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({ onAdoptTemplate }) => {
  const { library, settings, deleteLibraryItem, resetLibraryDefaults } = useApp();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HabitCategory | 'all'>('all');
  const [editingTemplate, setEditingTemplate] = useState<HabitLibraryItem | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const filtered = useMemo(() => {
    return library.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [library, search, selectedCategory]);

  const categories: (HabitCategory | 'all')[] = [
    'all',
    'worship',
    'health',
    'fitness',
    'learning',
    'reading',
    'productivity',
    'self_care',
    'sleep',
    'relationships',
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            مكتبة العادات الجاهزة
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            اختر عادة وعدّل تفاصيلها قبل إضافتها، أو خصّص عناصر المكتبة نفسها بالإضافة والتعديل والحذف
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void resetLibraryDefaults()}
            className="px-3 py-2 rounded-xl text-xs font-medium border flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
            title="استعادة القوالب الافتراضية"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setTemplateModalOpen(true);
            }}
            className="btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة للمكتبة</span>
          </button>
        </div>
      </div>

      {/* Search & Category Chips */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في مكتبة العادات..."
            className="w-full pr-10 pl-4 py-2.5 rounded-xl text-sm border outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const label = cat === 'all' ? 'الكل' : CATEGORY_META[cat].label;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="w-6 h-6" />}
          title="لا توجد عناصر مطابقة"
          description="جرّب تغيير البحث أو أضف قالبًا جديدًا إلى مكتبتك."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map((item) => (
            <div key={item.id} className="card-surface p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${item.color}1a`,
                    color: item.color,
                  }}
                >
                  <HabitIcon name={item.icon} className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                      {item.title}
                    </h3>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {CATEGORY_META[item.category].label}
                    </span>
                  </div>
                  <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                    {item.description || 'بدون وصف'}
                  </p>
                  <div className="flex items-center gap-2 mt-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    <span>{HABIT_TYPE_META[item.type].shortLabel}</span>
                    {(() => {
                      const pKey = detectPrayerKey({
                        title: item.title,
                        prayerKey: item.prayerKey,
                      });
                      const cityId = settings.prayerCity ?? 'cairo';
                      const cityShort = (PRAYER_CITIES[cityId] ?? PRAYER_CITIES.cairo).label.split('،')[0];
                      const timeFormat = settings.timeFormat ?? '24h';
                      const rawTime = pKey
                        ? getCityPrayerTimes(getTodayKey(), cityId)[pKey]
                        : item.defaultTimeOfDay;
                      const formattedTime = formatTimeForDisplay(rawTime, timeFormat);
                      const timeText = formattedTime
                        ? pKey
                          ? `${formattedTime} (${cityShort})`
                          : formattedTime
                        : undefined;
                      return timeText ? (
                        <>
                          <span>•</span>
                          <span className="tabular-nums">{timeText}</span>
                        </>
                      ) : null;
                    })()}
                    {item.type !== 'boolean' && (
                      <>
                        <span>•</span>
                        <span className="tabular-nums">
                          الهدف: {item.defaultTargetValue} {item.defaultTargetUnit}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center justify-between pt-2.5 border-t"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplate(item);
                      setTemplateModalOpen(true);
                    }}
                    title="تعديل في المكتبة"
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteLibraryItem(item.id)}
                    title="حذف من المكتبة"
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onAdoptTemplate(item)}
                  className="btn-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة ليومي</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <LibraryItemFormModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        editingItem={editingTemplate}
      />
    </div>
  );
};
