import React from 'react';
import { Habit } from '../../core/types/domain';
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
  return (
    <SimpleDashboard
      selectedDate={selectedDate}
      onChangeDate={onChangeDate}
      onAddHabit={onAddHabit}
      onEditHabit={onEditHabit}
      onOpenLibrary={onOpenLibrary}
      onOpenManager={onOpenManager}
    />
  );
};
