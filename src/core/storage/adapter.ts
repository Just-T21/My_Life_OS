import {
  AchievementUnlock,
  BackupPayload,
  Habit,
  HabitLibraryItem,
  HabitLog,
  UserSettings,
} from '../types/domain';

export interface AppDataSnapshot {
  habits: Habit[];
  logs: HabitLog[];
  library: HabitLibraryItem[];
  settings: UserSettings;
  achievements: AchievementUnlock[];
}

export interface StorageAdapter {
  readonly mode: 'local' | 'supabase';
  loadAll(): Promise<AppDataSnapshot>;
  saveHabit(habit: Habit): Promise<void>;
  saveHabitsBulk(habits: Habit[]): Promise<void>;
  deleteHabit(habitId: string): Promise<void>;
  saveLog(log: HabitLog): Promise<void>;
  deleteLog(logId: string): Promise<void>;
  saveLibraryItem(item: HabitLibraryItem): Promise<void>;
  deleteLibraryItem(itemId: string): Promise<void>;
  replaceLibrary(items: HabitLibraryItem[]): Promise<void>;
  saveSettings(settings: UserSettings): Promise<void>;
  saveAchievements(unlocks: AchievementUnlock[]): Promise<void>;
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<AppDataSnapshot>;
  clearAll(): Promise<AppDataSnapshot>;
}
