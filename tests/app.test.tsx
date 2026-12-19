import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createDefaultHabitLibrary,
  createDefaultSettings,
} from '../src/core/constants/defaults';
import { addDays, getTodayKey } from '../src/core/domain/date';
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

    // Fill duration habit via smart classification ("مذاكرة برمجة 30 دقيقة")
    const nameInput = screen.getByPlaceholderText(
      'مثال: صلاة الفجر، مذاكرة 20 دقيقة، قراءة 5 صفحات...'
    );
    fireEvent.change(nameInput, { target: { value: 'مذاكرة برمجة 30 دقيقة' } });

    await waitFor(() => {
      expect(screen.getByDisplayValue('30')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('إضافة للقائمة'));

    // Appears in today's list with 0 / 30 دقيقة
    await waitFor(() => {
      expect(screen.getByText('مذاكرة برمجة 30 دقيقة')).toBeInTheDocument();
      expect(screen.getByText('0 / 30 دقيقة')).toBeInTheDocument();
    });

    // Quick +1 step increments duration by 1 minute (not 5)
    fireEvent.click(screen.getByLabelText('زيادة'));
    await waitFor(() => {
      expect(screen.getByText('1 / 30 دقيقة')).toBeInTheDocument();
    });

    // Quick check-in (1-click checkbox completes it -> 100%)
    fireEvent.click(screen.getByLabelText('تسجيل مذاكرة برمجة 30 دقيقة'));
    await waitFor(() => {
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    // Edit habit goal from 30 -> 10 minutes via row options menu
    fireEvent.click(screen.getByLabelText('خيارات مذاكرة برمجة 30 دقيقة'));
    fireEvent.click(screen.getByText('تعديل العادة / الهدف'));
    const editTargetInput = screen.getByDisplayValue('30');
    fireEvent.change(editTargetInput, { target: { value: '10' } });
    fireEvent.click(screen.getByText('حفظ التعديلات'));

    await waitFor(() => {
      expect(screen.queryByText('حفظ التعديلات')).not.toBeInTheDocument();
    });

    // Dashboard stays cleanly focused on Today (no redundant Detailed toggle)
    expect(screen.queryByText('الوضع التفصيلي')).not.toBeInTheDocument();

    // Simulate closing and reopening the app (remount) -> data persists!
    unmount();
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('مذاكرة برمجة 30 دقيقة')).toBeInTheDocument();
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

    // Go back to Dashboard -> صلاة الفجر is there, check it off and record prayer insights
    fireEvent.click(screen.getAllByText('اليوم')[0]);
    await waitFor(() => {
      expect(screen.getByText('صلاة الفجر')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('تسجيل صلاة الفجر'));
    await waitFor(() => {
      expect(screen.getByText('في وقتها')).toBeInTheDocument();
      expect(screen.getByText('في جماعة')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('بعد الوقت'));
    fireEvent.click(screen.getByText('منفرد'));
    await waitFor(() => {
      expect(screen.getByText('✓ منفرد')).toHaveAttribute('aria-pressed', 'true');
    });

    // Test "Remaining Only" filter when all tasks are completed
    fireEvent.click(screen.getByText('المتبقية (0)'));
    await waitFor(() => {
      expect(screen.getByText('لا توجد مهام متبقية لليوم 🎉')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('عرض كل القائمة (1)'));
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
      expect(screen.getByText('رؤى الصلوات (Insights)')).toBeInTheDocument();
      expect(screen.getByText('مقارنة الأسبوع الحالي بالسابق')).toBeInTheDocument();
      expect(screen.getByText('أفضل العادات التزامًا')).toBeInTheDocument();
      // Default classic mode hides Daily Review tab and advanced pattern/AI sections
      expect(screen.queryByText('المراجعة اليومية')).not.toBeInTheDocument();
      expect(screen.queryByText('الأنماط المخفية واكتشافات البيانات')).not.toBeInTheDocument();
      expect(screen.queryByText('تحليل أسبوعي عميق بالذكاء الاصطناعي (اختياري)')).not.toBeInTheDocument();
    });

    // Navigate to Settings, toggle Dark theme, and switch Arabic Font
    fireEvent.click(screen.getAllByText('الإعدادات')[0]);
    await waitFor(() => {
      expect(screen.getByText('الإعدادات والتخصيص')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('داكن'));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
    fireEvent.click(screen.getByText('Cairo'));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-font')).toBe('cairo');
    });
    const savedSnapshot = await sharedMemAdapter.loadAll();
    expect(savedSnapshot.settings.fontFamily).toBe('cairo');
    expect(savedSnapshot.settings.theme).toBe('light');

    // Optional notifications section starts off by default with Web Push toggle
    expect(screen.getByText('الإشعارات والتذكيرات (اختياري)')).toBeInTheDocument();
    expect(screen.getByText('متوقف افتراضيًا')).toBeInTheDocument();
    expect(screen.getByText('تفعيل إشعارات هذا الجهاز (Web Push)')).toBeInTheDocument();

    // Switch Time Format from 24h -> 12h and confirm reminder preview updates to 9:00 م
    fireEvent.click(screen.getByText('12 ساعة'));
    await waitFor(() => {
      expect(screen.getByText('9:00 م')).toBeInTheDocument();
    });
    const updatedSnapshot = await sharedMemAdapter.loadAll();
    expect(updatedSnapshot.settings.timeFormat).toBe('12h');

    // Prayer-end rescue reminder starts OFF with 20m default, accepts 23m & shows web 5m snap options
    const prayerEndCheckbox = screen.getByLabelText('تفعيل تنبيه قبل انتهاء وقت الصلاة');
    expect(prayerEndCheckbox).not.toBeChecked();
    fireEvent.click(prayerEndCheckbox);

    const minsInput = screen.getByLabelText('عدد الدقائق قبل انتهاء وقت الصلاة');
    expect(minsInput).toHaveValue(20);
    fireEvent.change(minsInput, { target: { value: '23' } });

    await waitFor(() => {
      expect(screen.getByText('تقريب إلى 20 دقيقة')).toBeInTheDocument();
      expect(screen.getByText('تقريب إلى 25 دقيقة')).toBeInTheDocument();
    });
    const saved23 = await sharedMemAdapter.loadAll();
    expect(saved23.settings.prayerEndReminderEnabled).toBe(true);
    expect(saved23.settings.prayerEndReminderMinutes).toBe(23);

    fireEvent.click(screen.getByText('تقريب إلى 25 دقيقة'));
    await waitFor(() => {
      expect(minsInput).toHaveValue(25);
    });

    // Switch intelligence modes: patterns -> ai -> full
    fireEvent.click(screen.getByText('تحليل البيانات الذكي فقط'));
    await waitFor(() => {
      expect(screen.getAllByText('المراجعة اليومية').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByText('التحليلات')[0]);
    await waitFor(() => {
      expect(screen.getByText('الأنماط المخفية واكتشافات البيانات')).toBeInTheDocument();
      expect(screen.queryByText('تحليل أسبوعي عميق بالذكاء الاصطناعي (اختياري)')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByText('الإعدادات')[0]);
    fireEvent.click(screen.getByText('المساعد الذكي AI فقط'));
    fireEvent.click(screen.getAllByText('التحليلات')[0]);
    await waitFor(() => {
      expect(screen.queryByText('الأنماط المخفية واكتشافات البيانات')).not.toBeInTheDocument();
      expect(screen.getByText('تحليل أسبوعي عميق بالذكاء الاصطناعي (اختياري)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByText('الإعدادات')[0]);
    fireEvent.click(screen.getByText('الوضع الكامل الذكي'));
    fireEvent.click(screen.getAllByText('التحليلات')[0]);
    await waitFor(() => {
      expect(screen.getByText('الأنماط المخفية واكتشافات البيانات')).toBeInTheDocument();
      expect(screen.getByText('تحليل أسبوعي عميق بالذكاء الاصطناعي (اختياري)')).toBeInTheDocument();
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

  it('shows expired-window quick actions for habits with endTimeOfDay and marks missed cleanly', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('ابدأ ببناء يومك بهدوء')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByText('إضافة عادة أو مهمة')[0]);
    const nameInput = screen.getByPlaceholderText(
      'مثال: صلاة الفجر، مذاكرة 20 دقيقة، قراءة 5 صفحات...'
    );
    fireEvent.change(nameInput, { target: { value: 'أذكار الصباح' } });
    fireEvent.click(screen.getByText('تخصيص'));

    const reminderCheckbox = screen.getByLabelText(/تذكير بإشعار عند موعد هذه العادة/);
    expect(reminderCheckbox).not.toBeChecked();
    fireEvent.click(reminderCheckbox);
    expect(reminderCheckbox).toBeChecked();

    const endInput = screen.getByLabelText('ينتهي وقتها عند (اختياري)');
    fireEvent.change(endInput, { target: { value: '00:01' } });
    fireEvent.click(screen.getByText('إضافة للقائمة'));

    await waitFor(() => {
      expect(screen.getByText('أذكار الصباح')).toBeInTheDocument();
      expect(screen.getByText('انتهى وقتها (00:01)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('فاتت اليوم'));
    await waitFor(() => {
      expect(screen.getByText('غير مكتملة')).toBeInTheDocument();
      expect(screen.queryByText('انتهى وقتها (00:01)')).not.toBeInTheDocument();
      expect(screen.getByText('المتبقية (0)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('المتبقية (0)'));
    await waitFor(() => {
      expect(screen.queryByText('أذكار الصباح')).not.toBeInTheDocument();
      expect(screen.getByText('لا توجد مهام متبقية لليوم 🎉')).toBeInTheDocument();
    });
  });

  it('supports Daily Review sleep, expandable mood periods, 1-10 rating, anti-underestimation analysis, and persistence', async () => {
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText('ابدأ ببناء يومك بهدوء')).toBeInTheDocument();
    });

    // Create & complete a habit today so objective day analysis has real activity
    fireEvent.click(screen.getAllByText('إضافة عادة أو مهمة')[0]);
    fireEvent.change(
      screen.getByPlaceholderText('مثال: صلاة الفجر، مذاكرة 20 دقيقة، قراءة 5 صفحات...'),
      { target: { value: 'ورد يومي' } }
    );
    fireEvent.click(screen.getByText('إضافة للقائمة'));
    await waitFor(() => {
      expect(screen.getByText('ورد يومي')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText('تسجيل ورد يومي'));
    await waitFor(() => {
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    // Enable Full Smart Mode in Settings so Daily Review tab is visible
    fireEvent.click(screen.getAllByText('الإعدادات')[0]);
    fireEvent.click(screen.getByText('الوضع الكامل الذكي'));
    await waitFor(() => {
      expect(screen.getAllByText('المراجعة اليومية').length).toBeGreaterThan(0);
    });

    // Open Daily Review page
    fireEvent.click(screen.getAllByText('المراجعة اليومية')[0]);
    await waitFor(() => {
      expect(screen.getByText('تحليل «حقيقة يومك» بالبيانات')).toBeInTheDocument();
    });

    // Enter sleep & wake times -> calculates 7.5 hours across midnight
    fireEvent.change(screen.getByLabelText('وقت النوم'), {
      target: { value: '01:30' },
    });
    fireEvent.change(screen.getByLabelText('وقت الاستيقاظ'), {
      target: { value: '09:00' },
    });
    expect(screen.getByText('7.5 ساعة (نوم متوازن)')).toBeInTheDocument();

    // Expand mood by day periods and pick Morning = ممتاز
    fireEvent.click(screen.getByText('تفصيل المود على مدار اليوم'));
    fireEvent.click(screen.getByLabelText('الصباح: ممتاز'));

    // Self-rate day 4/10 despite 100% completion -> detects underestimation
    fireEvent.click(screen.getByLabelText('تقييم 4 من 10'));
    await waitFor(() => {
      expect(
        screen.getByText('أنت تقلّل من قيمة يومك — أداؤك الفعلي أفضل!')
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('حفظ المراجعة اليومية'));
    await waitFor(() => {
      expect(screen.getByText('محفوظة لهذا اليوم')).toBeInTheDocument();
    });

    // Remount and confirm Daily Review persisted cleanly
    unmount();
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('ورد يومي')).toBeInTheDocument();
    });
    fireEvent.click(screen.getAllByText('المراجعة اليومية')[0]);
    await waitFor(() => {
      expect(screen.getByText('7.5 ساعة (نوم متوازن)')).toBeInTheDocument();
      expect(screen.getByText('محفوظة لهذا اليوم')).toBeInTheDocument();
    });
  });

  it('shows contextual catch-up modal when checking today prayer with yesterday unlogged and tracks Qada in Analytics', async () => {
    const today = getTodayKey();
    const yesterday = addDays(today, -1);
    await sharedMemAdapter.saveHabit({
      id: 'h_asr_test',
      title: 'صلاة العصر',
      description: '',
      kind: 'habit',
      type: 'boolean',
      category: 'worship',
      icon: 'CloudSun',
      color: '#0f766e',
      targetValue: 1,
      targetUnit: 'مرة',
      scheduleType: 'daily',
      scheduleDays: [],
      weeklyTarget: 7,
      customIntervalDays: 1,
      startDate: yesterday,
      prayerKey: 'asr',
      autoPrayerTime: true,
      reminderEnabled: false,
      sortOrder: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('صلاة العصر')).toBeInTheDocument();
    });
    // Today view stays clean on open (no catchup popup before checking!)
    expect(
      screen.queryByText('لم تسجّل صلاة العصر في ذلك اليوم — هل صليتها؟')
    ).not.toBeInTheDocument();

    // Check off today's Asr -> contextual blurred catch-up popup opens for yesterday!
    fireEvent.click(screen.getByLabelText('تسجيل صلاة العصر'));
    await waitFor(() => {
      expect(
        screen.getByText('لم تسجّل صلاة العصر في ذلك اليوم — هل صليتها؟')
      ).toBeInTheDocument();
    });

    // Mark yesterday's Asr as missed (Qada)
    fireEvent.click(screen.getByText('فاتتني — أضف للقضاء'));
    await waitFor(() => {
      expect(
        screen.queryByText('لم تسجّل صلاة العصر في ذلك اليوم — هل صليتها؟')
      ).not.toBeInTheDocument();
    });

    // Navigate to Analytics -> Prayer Insights shows 1 Qada prayer & allows resolving it
    fireEvent.click(screen.getAllByText('التحليلات')[0]);
    await waitFor(() => {
      expect(screen.getByText('1 صلاة تحتاج قضاء')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('تم القضاء'));
    await waitFor(() => {
      expect(screen.getByText('لا توجد صلوات فائتة للقضاء ✓')).toBeInTheDocument();
    });
  });

  it('supports optional solo/congregation choice in catch-up modal and opt-in auto-Qada for unlogged prayers', async () => {
    const today = getTodayKey();
    const yesterday = addDays(today, -1);
    const twoDaysAgo = addDays(today, -2);
    await sharedMemAdapter.saveHabit({
      id: 'h_maghrib_test',
      title: 'صلاة المغرب',
      description: '',
      kind: 'habit',
      type: 'boolean',
      category: 'worship',
      icon: 'Sunset',
      color: '#0f766e',
      targetValue: 1,
      targetUnit: 'مرة',
      scheduleType: 'daily',
      scheduleDays: [],
      weeklyTarget: 7,
      customIntervalDays: 1,
      startDate: twoDaysAgo,
      prayerKey: 'maghrib',
      autoPrayerTime: true,
      reminderEnabled: false,
      sortOrder: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('صلاة المغرب')).toBeInTheDocument();
    });

    // Trigger catch-up popup
    fireEvent.click(screen.getByLabelText('تسجيل صلاة المغرب'));
    await waitFor(() => {
      expect(screen.getByText('كيف صليتها؟ (اختياري)')).toBeInTheDocument();
    });

    // Pick "منفرد" inside the catch-up modal then confirm "نعم، صليتها في وقتها" for yesterday
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'منفرد' }));
    fireEvent.click(within(dialog).getByText('نعم، صليتها في وقتها'));

    // Next pending date (twoDaysAgo) opens; dismiss it
    await waitFor(() => {
      expect(screen.getByText('راجع لاحقًا')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('راجع لاحقًا'));

    // Verify yesterday's log saved timing + congregation='solo'
    await waitFor(async () => {
      const { logs } = await sharedMemAdapter.loadAll();
      const yLog = logs.find(
        (l) => l.habitId === 'h_maghrib_test' && l.date === yesterday
      );
      expect(yLog?.status).toBe('completed');
      expect(yLog?.prayerTiming).toBe('on_time');
      expect(yLog?.prayerCongregation).toBe('solo');
    });

    // Enable opt-in Setting: count unlogged past obligatory prayers as Qada
    fireEvent.click(screen.getAllByText('الإعدادات')[0]);
    const autoQadaToggle = await screen.findByLabelText(
      'اعتبار الصلوات السابقة غير المسجّلة ضمن القضاء'
    );
    expect(autoQadaToggle).not.toBeChecked();
    fireEvent.click(autoQadaToggle);

    // Navigate to Analytics -> twoDaysAgo (still unlogged) now counts as 1 Qada prayer with "لم تُسجّل"
    fireEvent.click(screen.getAllByText('التحليلات')[0]);
    await waitFor(() => {
      expect(screen.getByText('1 صلاة تحتاج قضاء')).toBeInTheDocument();
      expect(screen.getByText('لم تُسجّل')).toBeInTheDocument();
    });
  });

  it('persists prayer timing and solo/congregation updates across remount (refresh)', async () => {
    const today = getTodayKey();
    await sharedMemAdapter.saveHabit({
      id: 'h_dhuhr_persist',
      title: 'صلاة الظهر',
      description: '',
      kind: 'habit',
      type: 'boolean',
      category: 'worship',
      icon: 'Sun',
      color: '#0f766e',
      targetValue: 1,
      targetUnit: 'مرة',
      scheduleType: 'daily',
      scheduleDays: [],
      weeklyTarget: 7,
      customIntervalDays: 1,
      startDate: today,
      prayerKey: 'dhuhr',
      autoPrayerTime: true,
      reminderEnabled: false,
      sortOrder: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    // Start with an initially "late" completed log (as inferred when checked off at night)
    await sharedMemAdapter.saveLog({
      id: `h_dhuhr_persist_${today}`,
      habitId: 'h_dhuhr_persist',
      date: today,
      status: 'completed',
      value: 1,
      targetSnapshot: 1,
      prayerTiming: 'late',
      updatedAt: new Date().toISOString(),
    });

    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(screen.getByText('صلاة الظهر')).toBeInTheDocument();
    });

    // User switches timing to "في وقتها" and performance to "منفرد"
    fireEvent.click(screen.getByRole('button', { name: 'في وقتها' }));
    fireEvent.click(screen.getByRole('button', { name: 'منفرد' }));

    await waitFor(async () => {
      const { logs } = await sharedMemAdapter.loadAll();
      const saved = logs.find((l) => l.id === `h_dhuhr_persist_${today}`);
      expect(saved?.prayerTiming).toBe('on_time');
      expect(saved?.prayerCongregation).toBe('solo');
    });

    // Simulate full browser refresh (unmount + remount)
    unmount();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('صلاة الظهر')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'في وقتها' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByRole('button', { name: '✓ منفرد' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
  });
});
