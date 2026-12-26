import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  createDefaultHabitLibrary,
  createDefaultSettings,
} from '../constants/defaults';
import {
  AchievementUnlock,
  BackupPayload,
  Habit,
  HabitLibraryItem,
  HabitLog,
  UserSettings,
} from '../types/domain';
import { AppDataSnapshot, StorageAdapter } from './adapter';

export interface CloudDeltaPayload {
  habits: Habit[];
  logs: HabitLog[];
  library: HabitLibraryItem[];
  settings?: UserSettings;
  achievements: AchievementUnlock[];
}

export interface CloudRemoteIds {
  habitIds: Set<string>;
  logIds: Set<string>;
  libraryIds: Set<string>;
  achievementIds: Set<string>;
}

/**
 * Cloud storage adapter powered by Supabase (PostgreSQL + Auth + RLS).
 * Activated automatically when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured
 * and a user is authenticated.
 */
export class SupabaseStorageAdapter implements StorageAdapter {
  readonly mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  getClient(): SupabaseClient {
    return this.client;
  }

  private async requireUserId(): Promise<string> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new Error('يرجى تسجيل الدخول للمزامنة السحابية');
    }
    return data.user.id;
  }

  async getCurrentUserId(): Promise<string> {
    return this.requireUserId();
  }

  async loadDelta(sinceIso: string): Promise<CloudDeltaPayload> {
    const userId = await this.requireUserId();
    const parsed = Date.parse(sinceIso);
    // 5-second skew buffer prevents missing concurrent writes near the sync boundary
    const bufferedSince = Number.isFinite(parsed)
      ? new Date(Math.max(0, parsed - 5000)).toISOString()
      : sinceIso;

    const [habitsRes, logsRes, libRes, settingsRes, achRes] = await Promise.all([
      this.client
        .from('habits')
        .select('payload')
        .eq('user_id', userId)
        .gt('updated_at', bufferedSince),
      this.client
        .from('habit_logs')
        .select('payload')
        .eq('user_id', userId)
        .gt('updated_at', bufferedSince),
      this.client
        .from('habit_library')
        .select('payload')
        .eq('user_id', userId)
        .gt('updated_at', bufferedSince),
      this.client
        .from('user_settings')
        .select('payload')
        .eq('user_id', userId)
        .gt('updated_at', bufferedSince)
        .maybeSingle(),
      this.client
        .from('achievements')
        .select('payload')
        .eq('user_id', userId)
        .gt('unlocked_at', bufferedSince),
    ]);

    if (habitsRes.error) throw habitsRes.error;
    if (logsRes.error) throw logsRes.error;
    if (libRes.error) throw libRes.error;
    if (settingsRes.error) throw settingsRes.error;
    if (achRes.error) throw achRes.error;

    return {
      habits: (habitsRes.data ?? []).map((r) => r.payload as Habit),
      logs: (logsRes.data ?? []).map((r) => r.payload as HabitLog),
      library: (libRes.data ?? []).map((r) => r.payload as HabitLibraryItem),
      settings: (settingsRes.data?.payload as UserSettings | undefined) ?? undefined,
      achievements: (achRes.data ?? []).map((r) => r.payload as AchievementUnlock),
    };
  }

  async fetchRemoteIds(): Promise<CloudRemoteIds> {
    const userId = await this.requireUserId();
    const [habitsRes, logsRes, libRes, achRes] = await Promise.all([
      this.client.from('habits').select('id').eq('user_id', userId),
      this.client.from('habit_logs').select('id').eq('user_id', userId),
      this.client.from('habit_library').select('id').eq('user_id', userId),
      this.client.from('achievements').select('id').eq('user_id', userId),
    ]);

    if (habitsRes.error) throw habitsRes.error;
    if (logsRes.error) throw logsRes.error;
    if (libRes.error) throw libRes.error;
    if (achRes.error) throw achRes.error;

    return {
      habitIds: new Set((habitsRes.data ?? []).map((r) => r.id as string)),
      logIds: new Set((logsRes.data ?? []).map((r) => r.id as string)),
      libraryIds: new Set((libRes.data ?? []).map((r) => r.id as string)),
      achievementIds: new Set((achRes.data ?? []).map((r) => r.id as string)),
    };
  }

  async loadAll(): Promise<AppDataSnapshot> {
    const userId = await this.requireUserId();

    const [habitsRes, logsRes, libRes, settingsRes, achRes] = await Promise.all([
      this.client.from('habits').select('payload').eq('user_id', userId),
      this.client.from('habit_logs').select('payload').eq('user_id', userId),
      this.client.from('habit_library').select('payload').eq('user_id', userId),
      this.client.from('user_settings').select('payload').eq('user_id', userId).maybeSingle(),
      this.client.from('achievements').select('payload').eq('user_id', userId),
    ]);

    if (habitsRes.error) throw habitsRes.error;
    if (logsRes.error) throw logsRes.error;
    if (libRes.error) throw libRes.error;
    if (settingsRes.error) throw settingsRes.error;
    if (achRes.error) throw achRes.error;

    const habits = (habitsRes.data ?? [])
      .map((r) => r.payload as Habit)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const logs = (logsRes.data ?? []).map((r) => r.payload as HabitLog);
    let library = (libRes.data ?? []).map((r) => r.payload as HabitLibraryItem);
    let settings = settingsRes.data?.payload as UserSettings | undefined;
    const achievements = (achRes.data ?? []).map((r) => r.payload as AchievementUnlock);

    if (library.length === 0) {
      library = createDefaultHabitLibrary();
      await this.replaceLibrary(library);
    }

    if (!settings) {
      settings = createDefaultSettings();
      await this.saveSettings(settings);
    }

    return { habits, logs, library, settings, achievements };
  }

  async saveHabit(habit: Habit): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client.from('habits').upsert({
      id: habit.id,
      user_id: userId,
      payload: habit,
      updated_at: habit.updatedAt,
    });
    if (error) throw error;
  }

  async saveHabitsBulk(habits: Habit[]): Promise<void> {
    if (habits.length === 0) return;
    const userId = await this.requireUserId();
    const rows = habits.map((habit) => ({
      id: habit.id,
      user_id: userId,
      payload: habit,
      updated_at: habit.updatedAt,
    }));
    const { error } = await this.client.from('habits').upsert(rows);
    if (error) throw error;
  }

  async deleteHabit(habitId: string): Promise<void> {
    const userId = await this.requireUserId();
    const { error: logErr } = await this.client
      .from('habit_logs')
      .delete()
      .eq('user_id', userId)
      .eq('habit_id', habitId);
    if (logErr) throw logErr;

    const { error } = await this.client
      .from('habits')
      .delete()
      .eq('user_id', userId)
      .eq('id', habitId);
    if (error) throw error;
  }

  async saveLog(log: HabitLog): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client.from('habit_logs').upsert({
      id: log.id,
      user_id: userId,
      habit_id: log.habitId,
      log_date: log.date,
      payload: log,
      updated_at: log.updatedAt,
    });
    if (error) throw error;
  }

  async deleteLog(logId: string): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client
      .from('habit_logs')
      .delete()
      .eq('user_id', userId)
      .eq('id', logId);
    if (error) throw error;
  }

  async saveLibraryItem(item: HabitLibraryItem): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client.from('habit_library').upsert({
      id: item.id,
      user_id: userId,
      payload: item,
      updated_at: item.updatedAt,
    });
    if (error) throw error;
  }

  async deleteLibraryItem(itemId: string): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client
      .from('habit_library')
      .delete()
      .eq('user_id', userId)
      .eq('id', itemId);
    if (error) throw error;
  }

  async replaceLibrary(items: HabitLibraryItem[]): Promise<void> {
    const userId = await this.requireUserId();
    await this.client.from('habit_library').delete().eq('user_id', userId);
    if (items.length === 0) return;
    const rows = items.map((item) => ({
      id: item.id,
      user_id: userId,
      payload: item,
      updated_at: item.updatedAt,
    }));
    const { error } = await this.client.from('habit_library').upsert(rows);
    if (error) throw error;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client.from('user_settings').upsert({
      user_id: userId,
      payload: settings,
      updated_at: settings.updatedAt,
    });
    if (error) throw error;
  }

  async saveAchievements(unlocks: AchievementUnlock[]): Promise<void> {
    if (unlocks.length === 0) return;
    const userId = await this.requireUserId();
    const rows = unlocks.map((u) => ({
      id: u.id,
      user_id: userId,
      payload: u,
      unlocked_at: u.unlockedAt,
    }));
    const { error } = await this.client.from('achievements').upsert(rows);
    if (error) throw error;
  }

  async exportBackup(): Promise<BackupPayload> {
    const snapshot = await this.loadAll();
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...snapshot,
    };
  }

  async importBackup(payload: BackupPayload): Promise<AppDataSnapshot> {
    await this.clearAll();
    await this.saveHabitsBulk(payload.habits);
    for (const log of payload.logs) await this.saveLog(log);
    await this.replaceLibrary(payload.library);
    await this.saveSettings(payload.settings);
    await this.saveAchievements(payload.achievements);
    return this.loadAll();
  }

  async clearAll(): Promise<AppDataSnapshot> {
    const userId = await this.requireUserId();
    await Promise.all([
      this.client.from('habit_logs').delete().eq('user_id', userId),
      this.client.from('habits').delete().eq('user_id', userId),
      this.client.from('habit_library').delete().eq('user_id', userId),
      this.client.from('achievements').delete().eq('user_id', userId),
      this.client.from('user_settings').delete().eq('user_id', userId),
    ]);
    return this.loadAll();
  }
}
