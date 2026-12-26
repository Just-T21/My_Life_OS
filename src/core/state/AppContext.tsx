import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  createDefaultHabitLibrary,
  createDefaultSettings,
} from '../constants/defaults';
import { evaluateAchievements } from '../domain/achievements';
import { getTodayKey } from '../domain/date';
import { computeStatusFromValue } from '../domain/evaluation';
import {
  calculateSleepHours,
  extractDailyReviewsFromLogs,
  toDailyReviewLog,
} from '../domain/dailyReview';
import {
  detectPrayerKey,
  inferPrayerTimingForNow,
  isDuhaHabit,
} from '../domain/prayerTimes';
import { AppDataSnapshot, StorageAdapter } from '../storage/adapter';
import {
  createLocalStorageAdapter,
  createSupabaseAdapterIfConfigured,
} from '../storage/factory';
import { IndexedDbStorageAdapter } from '../storage/indexedDb';
import { OfflineFirstCloudAdapter } from '../storage/offlineFirstCloud';
import { SupabaseStorageAdapter } from '../storage/supabase';
import {
  AchievementUnlock,
  BackupPayload,
  CheckInStatus,
  DAILY_REVIEW_HABIT_ID,
  DailyReview,
  Habit,
  HabitLibraryItem,
  HabitLog,
  PrayerCongregation,
  PrayerTiming,
  ThemeMode,
  UserSettings,
} from '../types/domain';
import { HabitFormInput, LibraryItemFormInput } from '../validation/schemas';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface CloudAuthState {
  configured: boolean;
  email: string | null;
  connected: boolean;
}

interface AppContextValue {
  loading: boolean;
  error: string | null;
  storageMode: 'local' | 'supabase';
  cloudAuth: CloudAuthState;
  isOnline: boolean;
  pendingSyncCount: number;
  guestMode: boolean;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  habits: Habit[];
  logs: HabitLog[];
  dailyReviews: DailyReview[];
  library: HabitLibraryItem[];
  settings: UserSettings;
  achievements: AchievementUnlock[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, type?: ToastMessage['type']) => void;
  createHabit: (input: HabitFormInput) => Promise<Habit>;
  updateHabit: (id: string, input: Partial<HabitFormInput>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  togglePauseHabit: (id: string) => Promise<void>;
  reorderHabits: (orderedIds: string[]) => Promise<void>;
  checkInHabit: (
    habitId: string,
    dateKey: string,
    status: CheckInStatus,
    value?: number,
    note?: string,
    insightsOverride?: {
      prayerTiming?: PrayerTiming;
      prayerCongregation?: PrayerCongregation;
    }
  ) => Promise<void>;
  toggleQuickCheckIn: (habitId: string, dateKey: string) => Promise<void>;
  stepHabitValue: (habitId: string, dateKey: string, delta: number) => Promise<void>;
  updatePrayerInsights: (
    habitId: string,
    dateKey: string,
    insights: {
      prayerTiming?: PrayerTiming;
      prayerCongregation?: PrayerCongregation;
    }
  ) => Promise<void>;
  saveLibraryItem: (
    input: LibraryItemFormInput,
    existingId?: string
  ) => Promise<HabitLibraryItem>;
  deleteLibraryItem: (id: string) => Promise<void>;
  resetLibraryDefaults: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  exportBackup: () => Promise<BackupPayload>;
  importBackup: (payload: BackupPayload) => Promise<void>;
  clearAllData: () => Promise<void>;
  signInCloud: (email: string, password: string) => Promise<void>;
  signUpCloud: (email: string, password: string) => Promise<void>;
  signOutCloud: () => Promise<void>;
  syncCloudNow: () => Promise<void>;
  uploadLocalToCloud: () => Promise<void>;
  getSupabaseClient: () => SupabaseClient | null;
  saveDailyReview: (
    input: Omit<DailyReview, 'id' | 'updatedAt' | 'sleepHours'> & { date: string }
  ) => Promise<DailyReview>;
  deleteDailyReview: (dateKey: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

const DEVICE_THEME_STORAGE_KEY = 'my_life_os_device_theme';

function readDeviceTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(DEVICE_THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return 'light';
}

function writeDeviceTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(DEVICE_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const e = err as { message?: unknown; code?: unknown; hint?: unknown };
    const msg = typeof e.message === 'string' ? e.message : fallback;
    const code = typeof e.code === 'string' ? ` (${e.code})` : '';
    return `${msg}${code}`;
  }
  return fallback;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const localAdapterRef = useRef<StorageAdapter>(createLocalStorageAdapter());
  const supabaseAdapterRef = useRef<SupabaseStorageAdapter | null>(
    createSupabaseAdapterIfConfigured()
  );
  const offlineCloudAdapterRef = useRef<OfflineFirstCloudAdapter | null>(null);
  const lastCloudPullAtRef = useRef<number>(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const [activeAdapter, setActiveAdapter] = useState<StorageAdapter>(
    localAdapterRef.current
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  const getOrCreateCloudAdapter = useCallback(
    (supa: SupabaseStorageAdapter): StorageAdapter => {
      if (localAdapterRef.current instanceof IndexedDbStorageAdapter) {
        if (!offlineCloudAdapterRef.current) {
          offlineCloudAdapterRef.current = new OfflineFirstCloudAdapter(
            localAdapterRef.current,
            supa,
            (count) => setPendingSyncCount(count)
          );
        }
        return offlineCloudAdapterRef.current;
      }
      return supa;
    },
    []
  );
  const [cloudAuth, setCloudAuth] = useState<CloudAuthState>({
    configured: Boolean(supabaseAdapterRef.current),
    email: null,
    connected: false,
  });
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('my_life_os_guest_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const logsRef = useRef<HabitLog[]>([]);
  const [dailyReviews, setDailyReviews] = useState<DailyReview[]>([]);
  const [library, setLibrary] = useState<HabitLibraryItem[]>([]);
  const [settings, setSettings] = useState<UserSettings>(createDefaultSettings);
  const [deviceTheme, setDeviceTheme] = useState<ThemeMode>(readDeviceTheme);
  const [achievements, setAchievements] = useState<AchievementUnlock[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  // Sync per-device theme, accent, font & direction attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', deviceTheme);
    root.setAttribute('data-accent', settings.accentColor);
    root.setAttribute('data-font', settings.fontFamily ?? 'ibm');
    root.setAttribute('dir', settings.language === 'ar' ? 'rtl' : 'ltr');
    root.setAttribute('lang', settings.language);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        deviceTheme === 'dark' ? '#0b1220' : '#f8fafc'
      );
    }
  }, [deviceTheme, settings.accentColor, settings.fontFamily, settings.language]);

  const applySnapshot = useCallback((snapshot: AppDataSnapshot) => {
    const { habitLogs, dailyReviews: extractedReviews } =
      extractDailyReviewsFromLogs(snapshot.logs);
    setHabits(snapshot.habits);
    logsRef.current = habitLogs;
    setLogs(habitLogs);
    setDailyReviews(extractedReviews);
    setLibrary(snapshot.library);
    setSettings(snapshot.settings);
    setAchievements(snapshot.achievements);
  }, []);

  // Track online/offline connectivity and flush outbox automatically on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      const offlineCloud = offlineCloudAdapterRef.current;
      if (offlineCloud && cloudAuth.connected) {
        void offlineCloud.flushOutbox().then(({ flushed }) => {
          if (flushed > 0) {
            notify(`تمت مزامنة ${flushed} تغييرات مع السحابة تلقائيًا`);
          }
          return offlineCloud.loadAll().then((snapshot) => {
            applySnapshot(snapshot);
          });
        }).catch(() => {});
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [applySnapshot, cloudAuth.connected, notify]);

  const hydrateFromAdapter = useCallback(
    async (adapter: StorageAdapter) => {
      setLoading(true);
      setError(null);
      try {
        const snapshot = await adapter.loadAll();
        lastCloudPullAtRef.current = Date.now();
        applySnapshot(snapshot);
      } catch (err) {
        const msg = extractErrorMessage(err, 'تعذر تحميل البيانات المحفوظة');
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [applySnapshot]
  );

  useEffect(() => {
    let mounted = true;
    async function boot() {
      const supa = supabaseAdapterRef.current;
      if (supa) {
        try {
          const { data } = await supa.getClient().auth.getSession();
          if (mounted && data.session?.user) {
            const cloudAdapter = getOrCreateCloudAdapter(supa);
            const snapshot =
              cloudAdapter instanceof OfflineFirstCloudAdapter
                ? await cloudAdapter.loadAll({ reconcileMaxAgeMs: 5 * 60 * 1000 })
                : await cloudAdapter.loadAll();
            if (!mounted) return;
            lastCloudPullAtRef.current = Date.now();
            setCloudAuth({
              configured: true,
              email: data.session.user.email ?? null,
              connected: true,
            });
            setActiveAdapter(cloudAdapter);
            applySnapshot(snapshot);
            setLoading(false);
            return;
          }
        } catch (err) {
          if (mounted) {
            notify(
              `تعذر تحميل السحابة (${extractErrorMessage(err, 'خطأ غير معروف')}) — تم التشغيل محليًا مؤقتًا`,
              'error'
            );
            setCloudAuth({ configured: true, email: null, connected: false });
            setActiveAdapter(localAdapterRef.current);
          }
        }
      }
      if (mounted) {
        await hydrateFromAdapter(localAdapterRef.current);
      }
    }
    boot();
    return () => {
      mounted = false;
    };
  }, [applySnapshot, getOrCreateCloudAdapter, hydrateFromAdapter, notify]);

  const syncAchievementsAfterChange = useCallback(
    async (
      nextHabits: Habit[],
      nextLogs: HabitLog[],
      currentAchievements: AchievementUnlock[],
      weekStartsOn: 6 | 0 | 1
    ) => {
      const { newlyUnlocked } = evaluateAchievements(
        nextHabits,
        nextLogs,
        currentAchievements,
        getTodayKey(),
        weekStartsOn
      );
      if (newlyUnlocked.length > 0) {
        const merged = [...currentAchievements, ...newlyUnlocked];
        setAchievements(merged);
        await activeAdapter.saveAchievements(newlyUnlocked);
        notify(`إنجاز جديد مفتوح! استمر بهدوء وثبات.`, 'info');
      }
    },
    [activeAdapter, notify]
  );

  const createHabit = useCallback(
    async (input: HabitFormInput): Promise<Habit> => {
      const now = new Date().toISOString();
      const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
      const habit: Habit = {
        id: generateId('hab'),
        title: input.title,
        description: input.description ?? '',
        kind: input.kind,
        type: input.type,
        category: input.category,
        icon: input.icon,
        color: input.color,
        targetValue:
          input.type === 'boolean'
            ? 1
            : input.type === 'negative'
              ? Math.max(0, input.targetValue)
              : Math.max(1, input.targetValue),
        targetUnit:
          input.type === 'boolean'
            ? 'مرة'
            : input.targetUnit || (input.type === 'duration' ? 'دقيقة' : 'مرة'),
        scheduleType: input.kind === 'one_time' ? 'one_time' : input.scheduleType,
        scheduleDays: input.scheduleDays ?? [],
        weeklyTarget: input.weeklyTarget ?? 3,
        customIntervalDays: input.customIntervalDays ?? 2,
        dueDate:
          input.kind === 'one_time'
            ? input.dueDate || input.startDate
            : undefined,
        startDate: input.startDate,
        timeOfDay: input.timeOfDay || undefined,
        endTimeOfDay: input.endTimeOfDay || undefined,
        prayerKey:
          input.prayerKey ??
          detectPrayerKey({ title: input.title, prayerKey: input.prayerKey }),
        autoPrayerTime:
          input.autoPrayerTime ??
          Boolean(
            input.prayerKey ||
              detectPrayerKey({ title: input.title, prayerKey: input.prayerKey }) ||
              isDuhaHabit({ title: input.title })
          ),
        reminderEnabled: input.reminderEnabled ?? false,
        sortOrder: maxOrder + 1,
        status: input.status ?? 'active',
        createdAt: now,
        updatedAt: now,
      };
      const nextHabits = [...habits, habit];
      setHabits(nextHabits);
      await activeAdapter.saveHabit(habit);
      await syncAchievementsAfterChange(
        nextHabits,
        logs,
        achievements,
        settings.weekStartsOn
      );
      notify('تمت إضافة العادة بنجاح');
      return habit;
    },
    [
      achievements,
      activeAdapter,
      habits,
      logs,
      notify,
      settings.weekStartsOn,
      syncAchievementsAfterChange,
    ]
  );

  const updateHabit = useCallback(
    async (id: string, input: Partial<HabitFormInput>) => {
      const target = habits.find((h) => h.id === id);
      if (!target) return;
      const now = new Date().toISOString();
      const nextType = input.type ?? target.type;
      const nextKind = input.kind ?? target.kind;
      const updated: Habit = {
        ...target,
        ...input,
        kind: nextKind,
        type: nextType,
        scheduleType:
          nextKind === 'one_time'
            ? 'one_time'
            : input.scheduleType ?? target.scheduleType,
        targetValue:
          nextType === 'boolean'
            ? 1
            : input.targetValue !== undefined
              ? nextType === 'negative'
                ? Math.max(0, input.targetValue)
                : Math.max(1, input.targetValue)
              : target.targetValue,
        updatedAt: now,
      };
      const nextHabits = habits.map((h) => (h.id === id ? updated : h));
      setHabits(nextHabits);
      await activeAdapter.saveHabit(updated);
      notify('تم تحديث العادة');
    },
    [activeAdapter, habits, notify]
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      setHabits((prev) => prev.filter((h) => h.id !== id));
      const nextLogs = logsRef.current.filter((l) => l.habitId !== id);
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      await activeAdapter.deleteHabit(id);
      notify('تم حذف العادة');
    },
    [activeAdapter, notify]
  );

  const togglePauseHabit = useCallback(
    async (id: string) => {
      const target = habits.find((h) => h.id === id);
      if (!target) return;
      const nextStatus = target.status === 'active' ? 'paused' : 'active';
      const updated: Habit = {
        ...target,
        status: nextStatus,
        pausedAt: nextStatus === 'paused' ? new Date().toISOString() : undefined,
        updatedAt: new Date().toISOString(),
      };
      setHabits((prev) => prev.map((h) => (h.id === id ? updated : h)));
      await activeAdapter.saveHabit(updated);
      notify(
        nextStatus === 'paused'
          ? 'تم إيقاف العادة مؤقتًا'
          : 'تم استئناف العادة بنجاح'
      );
    },
    [activeAdapter, habits, notify]
  );

  const reorderHabits = useCallback(
    async (orderedIds: string[]) => {
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      const now = new Date().toISOString();
      const nextHabits = habits
        .map((h) => ({
          ...h,
          sortOrder: orderMap.get(h.id) ?? h.sortOrder,
          updatedAt: now,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      setHabits(nextHabits);
      await activeAdapter.saveHabitsBulk(nextHabits);
    },
    [activeAdapter, habits]
  );

  const checkInHabit = useCallback(
    async (
      habitId: string,
      dateKey: string,
      status: CheckInStatus,
      value?: number,
      note?: string,
      insightsOverride?: {
        prayerTiming?: PrayerTiming;
        prayerCongregation?: PrayerCongregation;
      }
    ) => {
      const habit = habits.find((h) => h.id === habitId);
      if (!habit) return;
      const logId = `${habitId}_${dateKey}`;

      if (status === 'unlogged') {
        const nextLogs = logsRef.current.filter((l) => l.id !== logId);
        logsRef.current = nextLogs;
        setLogs(nextLogs);
        await activeAdapter.deleteLog(logId);
        return;
      }

      const currentLogs = logsRef.current;
      const existing = currentLogs.find((l) => l.id === logId);
      const targetSnapshot =
        existing?.targetSnapshot !== undefined
          ? existing.targetSnapshot
          : habit.targetValue;

      const resolvedValue =
        value !== undefined
          ? value
          : status === 'completed'
            ? habit.type === 'negative'
              ? 0
              : habit.type === 'boolean'
                ? 1
                : targetSnapshot
            : 0;

      const newLog: HabitLog = {
        id: logId,
        habitId,
        date: dateKey,
        status,
        value: resolvedValue,
        targetSnapshot,
        prayerTiming: insightsOverride?.prayerTiming ?? existing?.prayerTiming,
        prayerCongregation:
          insightsOverride?.prayerCongregation ?? existing?.prayerCongregation,
        note: note ?? existing?.note,
        updatedAt: new Date().toISOString(),
      };

      const nextLogs = existing
        ? currentLogs.map((l) => (l.id === logId ? newLog : l))
        : [...currentLogs, newLog];

      logsRef.current = nextLogs;
      setLogs(nextLogs);
      await activeAdapter.saveLog(newLog);
      await syncAchievementsAfterChange(
        habits,
        nextLogs,
        achievements,
        settings.weekStartsOn
      );
    },
    [
      achievements,
      activeAdapter,
      habits,
      settings.weekStartsOn,
      syncAchievementsAfterChange,
    ]
  );

  const toggleQuickCheckIn = useCallback(
    async (habitId: string, dateKey: string) => {
      const habit = habits.find((h) => h.id === habitId);
      if (!habit) return;
      const existing = logsRef.current.find((l) => l.id === `${habitId}_${dateKey}`);
      if (existing && existing.status === 'completed') {
        await checkInHabit(habitId, dateKey, 'unlogged');
      } else {
        const value =
          habit.type === 'negative'
            ? 0
            : habit.type === 'boolean'
              ? 1
              : habit.targetValue;
        const prayerKey = detectPrayerKey(habit);
        const inferredTiming =
          prayerKey && !existing?.prayerTiming
            ? inferPrayerTimingForNow(
                prayerKey,
                dateKey,
                settings.prayerCity ?? 'cairo'
              )
            : undefined;
        await checkInHabit(
          habitId,
          dateKey,
          'completed',
          value,
          undefined,
          inferredTiming ? { prayerTiming: inferredTiming } : undefined
        );
      }
    },
    [checkInHabit, habits, settings.prayerCity]
  );

  const stepHabitValue = useCallback(
    async (habitId: string, dateKey: string, delta: number) => {
      const habit = habits.find((h) => h.id === habitId);
      if (!habit) return;
      const existing = logsRef.current.find((l) => l.id === `${habitId}_${dateKey}`);
      const currentVal = existing?.value ?? 0;
      const nextVal = Math.max(0, currentVal + delta);
      const target = existing?.targetSnapshot ?? habit.targetValue;
      const nextStatus = computeStatusFromValue(habit, nextVal, target);
      await checkInHabit(habitId, dateKey, nextStatus, nextVal);
    },
    [checkInHabit, habits]
  );

  const updatePrayerInsights = useCallback(
    async (
      habitId: string,
      dateKey: string,
      insights: {
        prayerTiming?: PrayerTiming;
        prayerCongregation?: PrayerCongregation;
      }
    ) => {
      const habit = habits.find((h) => h.id === habitId);
      if (!habit) return;
      const logId = `${habitId}_${dateKey}`;
      const currentLogs = logsRef.current;
      const existing = currentLogs.find((l) => l.id === logId);
      const newLog: HabitLog = existing
        ? {
            ...existing,
            ...insights,
            updatedAt: new Date().toISOString(),
          }
        : {
            id: logId,
            habitId,
            date: dateKey,
            status: 'completed',
            value: 1,
            targetSnapshot: habit.targetValue,
            ...insights,
            updatedAt: new Date().toISOString(),
          };
      const nextLogs = existing
        ? currentLogs.map((l) => (l.id === logId ? newLog : l))
        : [...currentLogs, newLog];

      logsRef.current = nextLogs;
      setLogs(nextLogs);
      await activeAdapter.saveLog(newLog);
    },
    [activeAdapter, habits]
  );

  const saveLibraryItem = useCallback(
    async (
      input: LibraryItemFormInput,
      existingId?: string
    ): Promise<HabitLibraryItem> => {
      const now = new Date().toISOString();
      const existing = existingId
        ? library.find((item) => item.id === existingId)
        : undefined;
      const item: HabitLibraryItem = {
        id: existing?.id ?? generateId('lib'),
        title: input.title,
        description: input.description ?? '',
        kind: input.kind,
        type: input.type,
        category: input.category,
        icon: input.icon,
        color: input.color,
        defaultTargetValue: input.defaultTargetValue,
        defaultTargetUnit: input.defaultTargetUnit,
        defaultScheduleType: input.defaultScheduleType,
        defaultScheduleDays: input.defaultScheduleDays,
        defaultWeeklyTarget: input.defaultWeeklyTarget,
        defaultCustomIntervalDays: input.defaultCustomIntervalDays,
        defaultTimeOfDay: input.defaultTimeOfDay || undefined,
        isDefault: existing?.isDefault ?? false,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      setLibrary((prev) =>
        existing
          ? prev.map((x) => (x.id === item.id ? item : x))
          : [item, ...prev]
      );
      await activeAdapter.saveLibraryItem(item);
      notify(existing ? 'تم تعديل عنصر المكتبة' : 'تمت إضافة العنصر إلى المكتبة');
      return item;
    },
    [activeAdapter, library, notify]
  );

  const deleteLibraryItem = useCallback(
    async (id: string) => {
      setLibrary((prev) => prev.filter((item) => item.id !== id));
      await activeAdapter.deleteLibraryItem(id);
      notify('تم حذف العنصر من المكتبة');
    },
    [activeAdapter, notify]
  );

  const resetLibraryDefaults = useCallback(async () => {
    const defaults = createDefaultHabitLibrary();
    setLibrary(defaults);
    await activeAdapter.replaceLibrary(defaults);
    notify('تمت استعادة مكتبة العادات الافتراضية');
  }, [activeAdapter, notify]);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      if (patch.theme) {
        writeDeviceTheme(patch.theme);
        setDeviceTheme(patch.theme);
      }
      const { theme: _ignoredTheme, ...cloudPatch } = patch;
      if (Object.keys(cloudPatch).length === 0) {
        return;
      }
      const updated: UserSettings = {
        ...settings,
        ...cloudPatch,
        updatedAt: new Date().toISOString(),
      };
      setSettings(updated);
      await activeAdapter.saveSettings(updated);
    },
    [activeAdapter, settings]
  );

  const exportBackup = useCallback(async () => {
    return activeAdapter.exportBackup();
  }, [activeAdapter]);

  const importBackup = useCallback(
    async (payload: BackupPayload) => {
      const snapshot = await activeAdapter.importBackup(payload);
      applySnapshot(snapshot);
      notify('تم استيراد النسخة الاحتياطية بنجاح');
    },
    [activeAdapter, applySnapshot, notify]
  );

  const clearAllData = useCallback(async () => {
    const snapshot = await activeAdapter.clearAll();
    writeDeviceTheme('light');
    setDeviceTheme('light');
    applySnapshot(snapshot);
    notify('تم مسح جميع البيانات وإعادة ضبط التطبيق', 'info');
  }, [activeAdapter, applySnapshot, notify]);

  const hydrateCloudOrMigrateLocal = useCallback(
    async (supa: SupabaseStorageAdapter) => {
      const cloudAdapter = getOrCreateCloudAdapter(supa);
      const cloudSnapshot = await cloudAdapter.loadAll();
      lastCloudPullAtRef.current = Date.now();
      if (cloudSnapshot.habits.length === 0 && cloudSnapshot.logs.length === 0) {
        const localBackup = await localAdapterRef.current.exportBackup();
        if (localBackup.habits.length > 0 || localBackup.logs.length > 0) {
          const migrated = await cloudAdapter.importBackup(localBackup);
          lastCloudPullAtRef.current = Date.now();
          applySnapshot(migrated);
          notify('تم رفع بياناتك المحلية إلى السحابة تلقائيًا');
          return cloudAdapter;
        }
      }
      applySnapshot(cloudSnapshot);
      return cloudAdapter;
    },
    [applySnapshot, getOrCreateCloudAdapter, notify]
  );

  // Auto-refresh on tab focus (throttled) + live Supabase Realtime subscription
  useEffect(() => {
    if (activeAdapter.mode !== 'supabase' || !cloudAuth.connected) return;
    const supa = supabaseAdapterRef.current;
    const FOCUS_SYNC_COOLDOWN_MS = 3 * 60 * 1000;

    const refreshFromCloud = (reconcileIds = false) => {
      if (inFlightRefreshRef.current) return;
      lastCloudPullAtRef.current = Date.now();
      const loadPromise =
        activeAdapter instanceof OfflineFirstCloudAdapter
          ? activeAdapter.loadAll(reconcileIds ? { reconcileIds: true } : undefined)
          : activeAdapter.loadAll();

      inFlightRefreshRef.current = loadPromise
        .then((snapshot) => {
          lastCloudPullAtRef.current = Date.now();
          applySnapshot(snapshot);
        })
        .catch(() => {})
        .finally(() => {
          inFlightRefreshRef.current = null;
        });
    };

    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCloudPullAtRef.current < FOCUS_SYNC_COOLDOWN_MS) {
        return;
      }
      refreshFromCloud(false);
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingReconcile = false;
    const scheduleRefresh = (payload?: { eventType?: string }) => {
      const lastLocalWrite = offlineCloudAdapterRef.current?.getLastCloudWriteAt() ?? 0;
      if (Date.now() - lastLocalWrite < 2500) {
        return;
      }
      if (payload?.eventType === 'DELETE') {
        pendingReconcile = true;
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const shouldReconcile = pendingReconcile;
        pendingReconcile = false;
        refreshFromCloud(shouldReconcile);
      }, 350);
    };

    const client = supa?.getClient();
    const channel = client
      ? client
          .channel('my-life-os-sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'habits' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'habit_logs' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'habit_library' },
            scheduleRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'user_settings' },
            scheduleRefresh
          )
          .subscribe()
      : null;

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (debounceTimer) clearTimeout(debounceTimer);
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [activeAdapter, applySnapshot, cloudAuth.connected]);

  const signInCloud = useCallback(
    async (email: string, password: string) => {
      const supa = supabaseAdapterRef.current;
      if (!supa) throw new Error('Supabase غير مهيأ في ملف .env');
      const { data, error: authErr } = await supa
        .getClient()
        .auth.signInWithPassword({ email, password });
      if (authErr) throw authErr;
      try {
        const cloudAdapter = await hydrateCloudOrMigrateLocal(supa);
        setCloudAuth({
          configured: true,
          email: data.user?.email ?? email,
          connected: true,
        });
        setActiveAdapter(cloudAdapter);
        notify('تم الاتصال بالمزامنة السحابية بنجاح');
      } catch (err) {
        setCloudAuth({ configured: true, email: null, connected: false });
        setActiveAdapter(localAdapterRef.current);
        throw new Error(extractErrorMessage(err, 'فشل قراءة الجداول من Supabase'));
      }
    },
    [hydrateCloudOrMigrateLocal, notify]
  );

  const signUpCloud = useCallback(
    async (email: string, password: string) => {
      const supa = supabaseAdapterRef.current;
      if (!supa) throw new Error('Supabase غير مهيأ في ملف .env');
      const { data, error: authErr } = await supa.getClient().auth.signUp({
        email,
        password,
      });
      if (authErr) throw authErr;
      if (data.session?.user) {
        try {
          const cloudAdapter = await hydrateCloudOrMigrateLocal(supa);
          setCloudAuth({
            configured: true,
            email: data.session.user.email ?? email,
            connected: true,
          });
          setActiveAdapter(cloudAdapter);
          notify('تم إنشاء الحساب وتفعيل المزامنة السحابية بنجاح');
          return;
        } catch (err) {
          setCloudAuth({ configured: true, email: null, connected: false });
          setActiveAdapter(localAdapterRef.current);
          throw new Error(extractErrorMessage(err, 'فشل قراءة الجداول من Supabase'));
        }
      }
      notify('تم إنشاء الحساب! تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.', 'info');
    },
    [hydrateCloudOrMigrateLocal, notify]
  );

  const enterGuestMode = useCallback(() => {
    try {
      window.localStorage.setItem('my_life_os_guest_mode', 'true');
    } catch {
      // Ignore storage errors in restricted environments
    }
    setGuestMode(true);
  }, []);

  const exitGuestMode = useCallback(() => {
    try {
      window.localStorage.removeItem('my_life_os_guest_mode');
    } catch {
      // Ignore storage errors
    }
    setGuestMode(false);
  }, []);

  const signOutCloud = useCallback(async () => {
    const supa = supabaseAdapterRef.current;
    if (supa) {
      await supa.getClient().auth.signOut();
    }
    if (localAdapterRef.current instanceof IndexedDbStorageAdapter) {
      await localAdapterRef.current.setSyncState(null);
    }
    try {
      window.localStorage.removeItem('my_life_os_guest_mode');
    } catch {
      // Ignore storage errors
    }
    setGuestMode(false);
    setCloudAuth((prev) => ({ ...prev, email: null, connected: false }));
    setActiveAdapter(localAdapterRef.current);
    await hydrateFromAdapter(localAdapterRef.current);
    notify('تم تسجيل الخروج', 'info');
  }, [hydrateFromAdapter, notify]);

  const syncCloudNow = useCallback(async () => {
    const supa = supabaseAdapterRef.current;
    if (!supa || !cloudAuth.connected) return;
    const cloudAdapter = getOrCreateCloudAdapter(supa);
    if (cloudAdapter instanceof OfflineFirstCloudAdapter) {
      setLoading(true);
      setError(null);
      try {
        const snapshot = await cloudAdapter.loadAll({ forceFull: true });
        lastCloudPullAtRef.current = Date.now();
        applySnapshot(snapshot);
      } catch (err) {
        setError(extractErrorMessage(err, 'تعذر المزامنة مع السحابة'));
      } finally {
        setLoading(false);
      }
    } else {
      await hydrateFromAdapter(cloudAdapter);
    }
    notify('تمت المزامنة مع السحابة بنجاح');
  }, [applySnapshot, cloudAuth.connected, getOrCreateCloudAdapter, hydrateFromAdapter, notify]);

  const uploadLocalToCloud = useCallback(async () => {
    const supa = supabaseAdapterRef.current;
    if (!supa || !cloudAuth.connected) return;
    const cloudAdapter = getOrCreateCloudAdapter(supa);
    const localBackup = await localAdapterRef.current.exportBackup();
    const migrated = await cloudAdapter.importBackup(localBackup);
    applySnapshot(migrated);
    notify('تم رفع البيانات المحلية إلى السحابة');
  }, [applySnapshot, cloudAuth.connected, getOrCreateCloudAdapter, notify]);

  const getSupabaseClient = useCallback(() => {
    return supabaseAdapterRef.current?.getClient() ?? null;
  }, []);

  const saveDailyReview = useCallback(
    async (
      input: Omit<DailyReview, 'id' | 'updatedAt' | 'sleepHours'> & {
        date: string;
      }
    ) => {
      const id = `${DAILY_REVIEW_HABIT_ID}_${input.date}`;
      const review: DailyReview = {
        ...input,
        id,
        sleepHours: calculateSleepHours(input.bedTime, input.wakeTime),
        reflectionNote: input.reflectionNote?.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      setDailyReviews((prev) => {
        const next = prev.filter((r) => r.date !== review.date);
        return [review, ...next].sort((a, b) => b.date.localeCompare(a.date));
      });
      await activeAdapter.saveLog(toDailyReviewLog(review));
      notify('تم حفظ المراجعة اليومية بنجاح');
      return review;
    },
    [activeAdapter, notify]
  );

  const deleteDailyReview = useCallback(
    async (dateKey: string) => {
      const id = `${DAILY_REVIEW_HABIT_ID}_${dateKey}`;
      setDailyReviews((prev) => prev.filter((r) => r.date !== dateKey));
      await activeAdapter.deleteLog(id);
      notify('تم حذف مراجعة هذا اليوم', 'info');
    },
    [activeAdapter, notify]
  );

  const effectiveSettings = useMemo<UserSettings>(
    () => ({
      ...settings,
      theme: deviceTheme,
    }),
    [deviceTheme, settings]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      loading,
      error,
      storageMode: activeAdapter.mode,
      cloudAuth,
      isOnline,
      pendingSyncCount,
      guestMode,
      enterGuestMode,
      exitGuestMode,
      habits,
      logs,
      dailyReviews,
      library,
      settings: effectiveSettings,
      achievements,
      toasts,
      dismissToast,
      notify,
      createHabit,
      updateHabit,
      deleteHabit,
      togglePauseHabit,
      reorderHabits,
      checkInHabit,
      toggleQuickCheckIn,
      stepHabitValue,
      updatePrayerInsights,
      saveLibraryItem,
      deleteLibraryItem,
      resetLibraryDefaults,
      updateSettings,
      exportBackup,
      importBackup,
      clearAllData,
      signInCloud,
      signUpCloud,
      signOutCloud,
      syncCloudNow,
      uploadLocalToCloud,
      getSupabaseClient,
      saveDailyReview,
      deleteDailyReview,
    }),
    [
      achievements,
      activeAdapter.mode,
      checkInHabit,
      clearAllData,
      cloudAuth,
      createHabit,
      dailyReviews,
      deleteDailyReview,
      deleteHabit,
      deleteLibraryItem,
      dismissToast,
      enterGuestMode,
      error,
      exitGuestMode,
      exportBackup,
      getSupabaseClient,
      guestMode,
      habits,
      importBackup,
      isOnline,
      library,
      loading,
      logs,
      notify,
      pendingSyncCount,
      reorderHabits,
      resetLibraryDefaults,
      saveDailyReview,
      saveLibraryItem,
      effectiveSettings,
      signInCloud,
      signOutCloud,
      signUpCloud,
      stepHabitValue,
      syncCloudNow,
      togglePauseHabit,
      toggleQuickCheckIn,
      toasts,
      updateHabit,
      updatePrayerInsights,
      updateSettings,
      uploadLocalToCloud,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
