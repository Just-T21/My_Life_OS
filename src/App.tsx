import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getTodayKey } from './core/domain/date';
import { AppProvider, useApp } from './core/state/AppContext';
import { Habit, HabitLibraryItem } from './core/types/domain';
import { AchievementsView } from './modules/achievements/AchievementsView';
import { AnalyticsView } from './modules/analytics/AnalyticsView';
import { WelcomeAuthScreen } from './modules/auth/WelcomeAuthScreen';
import { CalendarView } from './modules/calendar/CalendarView';
import { DailyReviewView } from './modules/daily-review/DailyReviewView';
import { DashboardView } from './modules/dashboard/DashboardView';
import { HabitFormModal } from './modules/habits/HabitFormModal';
import { HabitsManagerModal } from './modules/habits/HabitsManagerModal';
import { LibraryView } from './modules/library/LibraryView';
import { SettingsView } from './modules/settings/SettingsView';
import { AppLayout, AppTab } from './shared/components/AppLayout';
import { ToastContainer } from './shared/components/ToastContainer';

const AppShell: React.FC = () => {
  const { loading, error, cloudAuth, guestMode, settings } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const intelligenceMode = settings.intelligenceMode ?? 'classic';
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayKey());

  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [templateItem, setTemplateItem] = useState<HabitLibraryItem | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    const onSwUpdate = (e: Event) => {
      const custom = e as CustomEvent<ServiceWorkerRegistration>;
      setSwRegistration(custom.detail ?? null);
    };
    window.addEventListener('sw-update-available', onSwUpdate);
    return () => window.removeEventListener('sw-update-available', onSwUpdate);
  }, []);

  const applySwUpdate = () => {
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  };

  const openCreateHabit = () => {
    setEditingHabit(null);
    setTemplateItem(null);
    setHabitModalOpen(true);
  };

  const openEditHabit = (habit: Habit) => {
    setEditingHabit(habit);
    setTemplateItem(null);
    setHabitModalOpen(true);
  };

  const openAdoptTemplate = (item: HabitLibraryItem) => {
    setEditingHabit(null);
    setTemplateItem(item);
    setHabitModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div
            className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center font-bold animate-pulse"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            OS
          </div>
          <p className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
            جاري تحميل MY LIFE OS...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card-surface p-6 max-w-md text-center space-y-3">
          <h1 className="text-base font-bold" style={{ color: 'var(--danger)' }}>
            تعذر تشغيل التطبيق
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {error}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  if (cloudAuth.configured && !cloudAuth.connected && !guestMode) {
    return (
      <>
        <WelcomeAuthScreen />
        <ToastContainer />
      </>
    );
  }

  return (
    <AppLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onQuickAdd={openCreateHabit}
    >
      {swRegistration && (
        <div
          className="mb-4 p-3 rounded-xl border flex items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="font-semibold">يتوفر تحديث جديد للتطبيق</span>
          <button
            type="button"
            onClick={applySwUpdate}
            className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث الآن</span>
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <DashboardView
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          onAddHabit={openCreateHabit}
          onEditHabit={openEditHabit}
          onOpenLibrary={() => setActiveTab('library')}
          onOpenManager={() => setManagerOpen(true)}
        />
      )}
      {activeTab === 'daily_review' && intelligenceMode !== 'classic' && <DailyReviewView />}
      {activeTab === 'daily_review' && intelligenceMode === 'classic' && (
        <DashboardView
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          onAddHabit={openCreateHabit}
          onEditHabit={openEditHabit}
          onOpenLibrary={() => setActiveTab('library')}
          onOpenManager={() => setManagerOpen(true)}
        />
      )}
      {activeTab === 'calendar' && <CalendarView />}
      {activeTab === 'analytics' && <AnalyticsView />}
      {activeTab === 'library' && (
        <LibraryView onAdoptTemplate={openAdoptTemplate} />
      )}
      {activeTab === 'achievements' && <AchievementsView />}
      {activeTab === 'settings' && <SettingsView />}

      <HabitFormModal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        editingHabit={editingHabit}
        templateItem={templateItem}
      />

      <HabitsManagerModal
        open={managerOpen}
        onClose={() => setManagerOpen(false)}
        onEditHabit={openEditHabit}
      />

      <ToastContainer />
    </AppLayout>
  );
};

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="card-surface p-6 max-w-md text-center space-y-3">
            <h1 className="text-base font-bold" style={{ color: 'var(--danger)' }}>
              حدث خطأ غير متوقع
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              تحديث الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
