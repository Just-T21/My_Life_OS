import React from 'react';
import {
  Award,
  BarChart3,
  BookMarked,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Cloud,
  CloudOff,
  HardDrive,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import { useApp } from '../../core/state/AppContext';

export type AppTab =
  | 'dashboard'
  | 'daily_review'
  | 'calendar'
  | 'analytics'
  | 'library'
  | 'achievements'
  | 'settings';

interface AppLayoutProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onQuickAdd: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  mobileLabel?: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'اليوم', icon: CheckSquare },
  { id: 'daily_review', label: 'المراجعة اليومية', mobileLabel: 'المراجعة', icon: ClipboardCheck },
  { id: 'calendar', label: 'التقويم', icon: CalendarDays },
  { id: 'analytics', label: 'التحليلات', icon: BarChart3 },
  { id: 'library', label: 'المكتبة', icon: BookMarked },
  { id: 'achievements', label: 'الإنجازات', icon: Award },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
];

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeTab,
  onTabChange,
  onQuickAdd,
  children,
}) => {
  const { settings, updateSettings, storageMode, isOnline, pendingSyncCount } = useApp();
  const intelligenceMode = settings.intelligenceMode ?? 'classic';
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.id !== 'daily_review' || intelligenceMode !== 'classic'
  );

  const toggleTheme = () => {
    void updateSettings({
      theme: settings.theme === 'light' ? 'dark' : 'light',
    });
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 md:right-0 z-30 p-4 border-l"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div className="flex items-center justify-between mb-6 px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              OS
            </div>
            <div>
              <div className="font-bold text-sm tracking-wide" style={{ color: 'var(--text-primary)' }}>
                MY LIFE OS
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                نظام العادات والإنتاجية
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onQuickAdd}
          className="btn-primary w-full py-2.5 px-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 mb-5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة عادة أو مهمة</span>
        </button>

        <nav className="flex-1 flex flex-col gap-1" aria-label="التنقل الرئيسي">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div
          className="pt-4 mt-4 border-t flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            {storageMode === 'supabase' ? (
              !isOnline ? (
                <>
                  <CloudOff className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
                  <span>
                    غير متصل{pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
                  </span>
                </>
              ) : pendingSyncCount > 0 ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
                  <span>مزامنة ({pendingSyncCount})</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
                  <span>مزامنة سحابية</span>
                </>
              )
            ) : (
              <>
                <HardDrive className="w-3.5 h-3.5" />
                <span>حفظ محلي</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="تبديل المظهر"
            className="p-2 rounded-lg transition-colors cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            {settings.theme === 'light' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="md:hidden sticky top-0 z-30 px-4 py-3 border-b flex items-center justify-between backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 90%, transparent)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            OS
          </div>
          <span className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
            MY LIFE OS
          </span>
        </div>

        <div className="flex items-center gap-2">
          {storageMode === 'supabase' && (!isOnline || pendingSyncCount > 0) && (
            <span
              className="px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1"
              style={{
                backgroundColor: 'var(--warning-soft)',
                color: 'var(--warning)',
              }}
              title="التغييرات محفوظة محليًا وستتم مزامنتها فور عودة الإنترنت"
            >
              <CloudOff className="w-3 h-3" />
              <span>{pendingSyncCount > 0 ? pendingSyncCount : 'أوفلاين'}</span>
            </span>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="تبديل المظهر"
            className="p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            {settings.theme === 'light' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onQuickAdd}
            className="btn-primary px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:mr-64 pb-24 md:pb-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t grid ${
          visibleNavItems.length === 6 ? 'grid-cols-6' : 'grid-cols-7'
        } px-1 py-1.5 backdrop-blur-md`}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 95%, transparent)',
          borderColor: 'var(--border-color)',
        }}
        aria-label="التنقل السفلي"
      >
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium cursor-pointer"
              style={{
                color: active ? 'var(--accent)' : 'var(--text-muted)',
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <Icon className="w-4 h-4" />
              <span>{item.mobileLabel ?? item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
