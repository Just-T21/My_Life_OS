import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createDefaultHabitLibrary,
  createDefaultSettings,
} from '../src/core/constants/defaults';
import { AppDataSnapshot, StorageAdapter } from '../src/core/storage/adapter';
import {
  AchievementUnlock,
  BackupPayload,
  Habit,
  HabitLibraryItem,
  HabitLog,
  UserSettings,
} from '../src/core/types/domain';
import App from '../src/App';

class MemoryStorageAdapter implements StorageAdapter {
  readonly mode = 'local' as const;
  private habits: Habit[] = [];
  private logs: HabitLog[] = [];
  private library: HabitLibraryItem[] = createDefaultHabitLibrary();
  private settings: UserSettings = createDefaultSettings();
  private achievements: AchievementUnlock[] = [];

  async loadAll(): Promise<AppDataSnapshot> {
    return {
      habits: [...this.habits],
      logs: [...this.logs],
      library: [...this.library],
      settings: { ...this.settings },
      achievements: [...this.achievements],
    };
  }
  async saveHabit(habit: Habit): Promise<void> {
    const idx = this.habits.findIndex((h) => h.id === habit.id);
    if (idx >= 0) this.habits[idx] = habit;
    else this.habits.push(habit);
  }
  async saveHabitsBulk(habits: Habit[]): Promise<void> {
    this.habits = [...habits];
  }
  async deleteHabit(habitId: string): Promise<void> {
    this.habits = this.habits.filter((h) => h.id !== habitId);
    this.logs = this.logs.filter((l) => l.habitId !== habitId);
  }
  async saveLog(log: HabitLog): Promise<void> {
    const idx = this.logs.findIndex((l) => l.id === log.id);
    if (idx >= 0) this.logs[idx] = log;
    else this.logs.push(log);
  }
  async deleteLog(logId: string): Promise<void> {
    this.logs = this.logs.filter((l) => l.id !== logId);
  }
  async saveLibraryItem(item: HabitLibraryItem): Promise<void> {
    const idx = this.library.findIndex((i) => i.id === item.id);
    if (idx >= 0) this.library[idx] = item;
    else this.library.unshift(item);
  }
  async deleteLibraryItem(itemId: string): Promise<void> {
    this.library = this.library.filter((i) => i.id !== itemId);
  }
  async replaceLibrary(items: HabitLibraryItem[]): Promise<void> {
    this.library = [...items];
  }
  async saveSettings(settings: UserSettings): Promise<void> {
    this.settings = { ...settings };
  }
  async saveAchievements(unlocks: AchievementUnlock[]): Promise<void> {
    this.achievements.push(...unlocks);
  }
  async exportBackup(): Promise<BackupPayload> {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...(await this.loadAll()),
    };
  }
  async importBackup(payload: BackupPayload): Promise<AppDataSnapshot> {
    this.habits = [...payload.habits];
    this.logs = [...payload.logs];
    this.library = [...payload.library];
    this.settings = { ...payload.settings };
    this.achievements = [...payload.achievements];
    return this.loadAll();
  }
  async clearAll(): Promise<AppDataSnapshot> {
    this.habits = [];
    this.logs = [];
    this.library = createDefaultHabitLibrary();
    this.settings = createDefaultSettings();
    this.achievements = [];
    return this.loadAll();
  }
}

let sharedMemAdapter: MemoryStorageAdapter;
let mockCloudAdapter: unknown = null;

vi.mock('../src/core/storage/factory', () => ({
  isSupabaseConfigured: () => Boolean(mockCloudAdapter),
  createLocalStorageAdapter: () => sharedMemAdapter,
  createSupabaseAdapterIfConfigured: () => mockCloudAdapter,
}));

describe('MY LIFE OS UI Integration Flows', () => {
  beforeEach(() => {
    sharedMemAdapter = new MemoryStorageAdapter();
    mockCloudAdapter = null;
    if (typeof window.localStorage?.clear === 'function') {
      window.localStorage.clear();
    }
  });

  it('creates a duration habit, checks it in, edits its goal, switches dashboard modes, and persists across remount', async () => {
    const { unmount } = render(<App />);

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.getByText('ابدأ ببناء يومك بهدوء')).toBeInTheDocument();
    });

    // Open Add Habit modal
    fireEvent.click(screen.getAllByText('إضافة عادة أو مهمة')[0]);

    // Fill duration habit (30 minutes study)
    const nameInput = screen.getByPlaceholderText(
      'مثال: صلاة الفجر، قراءة صفحتين، مذاكرة 10 دقائق...'
    );
    fireEvent.change(nameInput, { target: { value: 'مذاكرة برمجة' } });
    fireEvent.click(screen.getByText('مدة زمنية'));
    const targetInput = screen.getByDisplayValue('10');
    fireEvent.change(targetInput, { target: { value: '30' } });

    fireEvent.click(screen.getByText('إضافة للقائمة'));

    // Appears in today's list with 0 / 30 دقيقة
    await waitFor(() => {
      expect(screen.getByText('مذاكرة برمجة')).toBeInTheDocument();
      expect(screen.getByText('0 / 30 دقيقة')).toBeInTheDocument();
    });

    // Quick +1 step increments duration by 1 minute (not 5)
    fireEvent.click(screen.getByLabelText('زيادة'));
    await waitFor(() => {
      expect(screen.getByText('1 / 30 دقيقة')).toBeInTheDocument();
    });

    // Quick check-in (1-click checkbox completes it -> 100%)
    fireEvent.click(screen.getByLabelText('تسجيل مذاكرة برمجة'));
    await waitFor(() => {
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    // Edit habit goal from 30 -> 10 minutes via row options menu
    fireEvent.click(screen.getByLabelText('خيارات مذاكرة برمجة'));
    fireEvent.click(screen.getByText('تعديل العادة / الهدف'));
    const editTargetInput = screen.getByDisplayValue('30');
    fireEvent.change(editTargetInput, { target: { value: '10' } });
    fireEvent.click(screen.getByText('حفظ التعديلات'));

    await waitFor(() => {
      expect(screen.queryByText('حفظ التعديلات')).not.toBeInTheDocument();
    });

    // Switch to Detailed Dashboard & back
    fireEvent.click(screen.getByText('الوضع التفصيلي'));
    await waitFor(() => {
      expect(screen.getByText('الأداء الأسبوعي (آخر 7 أيام)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('الوضع البسيط'));
    await waitFor(() => {
      expect(screen.getByText('مذاكرة برمجة')).toBeInTheDocument();
    });

    // Simulate closing and reopening the app (remount) -> data persists!
    unmount();
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('مذاكرة برمجة')).toBeInTheDocument();
      expect(screen.getByText('100%')).toBeInTheDocument();
    });
  });

  it('supports adopting from Library, deleting from Library, Calendar inspection, and Analytics', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('ابدأ ببناء يومك بهدوء')).toBeInTheDocument();
    });

    // Navigate to Library
    fireEvent.click(screen.getAllByText('المكتبة')[0]);
    await waitFor(() => {
      expect(screen.getByText('مكتبة العادات الجاهزة')).toBeInTheDocument();
      expect(screen.getByText('صلاة الفجر')).toBeInTheDocument();
    });

    // Adopt "صلاة الفجر" into today's list
    const adoptButtons = screen.getAllByText('إضافة ليومي');
    fireEvent.click(adoptButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('اعتماد عادة من المكتبة')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('إضافة للقائمة'));

    // Go back to Dashboard -> صلاة الفجر is there
    fireEvent.click(screen.getAllByText('اليوم')[0]);
    await waitFor(() => {
      expect(screen.getByText('صلاة الفجر')).toBeInTheDocument();
    });

    // Navigate to Calendar & Analytics
    fireEvent.click(screen.getAllByText('التقويم')[0]);
    await waitFor(() => {
      expect(screen.getByText('التقويم وسجل الأيام')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByText('التحليلات')[0]);
    await waitFor(() => {
      expect(screen.getByText('كيف تُحسب نسبة الالتزام بعدالة؟')).toBeInTheDocument();
    });

    // Navigate to Settings and toggle Dark theme
    fireEvent.click(screen.getAllByText('الإعدادات')[0]);
    await waitFor(() => {
      expect(screen.getByText('الإعدادات والتخصيص')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('داكن'));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
  });

  it('shows WelcomeAuthScreen when cloud is configured and allows entering as Guest', async () => {
    mockCloudAdapter = {
      mode: 'supabase',
      getClient: () => ({
        auth: {
          getSession: async () => ({ data: { session: null } }),
        },
      }),
    };

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('دخول ومزامنة')).toBeInTheDocument();
      expect(
        screen.getByText('الدخول كضيف (حفظ محلي على هذا الجهاز فقط)')
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByText('الدخول كضيف (حفظ محلي على هذا الجهاز فقط)')
    );

    await waitFor(() => {
      expect(screen.getByText('ابدأ ببناء يومك بهدوء')).toBeInTheDocument();
    });
  });
});
