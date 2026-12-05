import React from 'react';
import { BarChart2, LayoutList } from 'lucide-react';
import { useApp } from '../../core/state/AppContext';
import { Habit } from '../../core/types/domain';
import { DetailedDashboard } from './DetailedDashboard';
import { SimpleDashboard } from './SimpleDashboard';

interface DashboardViewProps {
  selectedDate: string;
  onChangeDate: (dateKey: string) => void;
  onAddHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onOpenLibrary: () => void;
  onOpenManager: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedDate,
  onChangeDate,
  onAddHabit,
  onEditHabit,
  onOpenLibrary,
  onOpenManager,
}) => {
  const { settings, updateSettings } = useApp();
  const mode = settings.dashboardMode;

  return (
    <div className="space-y-4">
      {/* Simple <-> Detailed Mode Switcher */}
      <div className="flex items-center justify-end">
        <div
          className="inline-flex p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
          }}
        >
          <button
            type="button"
            onClick={() => void updateSettings({ dashboardMode: 'simple' })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: mode === 'simple' ? 'var(--accent)' : 'transparent',
              color: mode === 'simple' ? 'var(--accent-fg)' : 'var(--text-secondary)',
            }}
          >
            <LayoutList className="w-3.5 h-3.5" />
            <span>الوضع البسيط</span>
          </button>
          <button
            type="button"
            onClick={() => void updateSettings({ dashboardMode: 'detailed' })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: mode === 'detailed' ? 'var(--accent)' : 'transparent',
              color: mode === 'detailed' ? 'var(--accent-fg)' : 'var(--text-secondary)',
            }}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>الوضع التفصيلي</span>
          </button>
        </div>
      </div>

      {mode === 'simple' ? (
        <SimpleDashboard
          selectedDate={selectedDate}
          onChangeDate={onChangeDate}
          onAddHabit={onAddHabit}
          onEditHabit={onEditHabit}
          onOpenLibrary={onOpenLibrary}
          onOpenManager={onOpenManager}
        />
      ) : (
        <DetailedDashboard />
      )}
    </div>
  );
};
