import { openDB, IDBPDatabase } from 'idb';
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

const DB_NAME = 'my-life-os-db';
const DB_VERSION = 1;

const STORES = {
  habits: 'habits',
  logs: 'logs',
  library: 'library',
  settings: 'settings',
  achievements: 'achievements',
  meta: 'meta',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

export class IndexedDbStorageAdapter implements StorageAdapter {
  readonly mode = 'local' as const;
  private dbPromise: Promise<IDBPDatabase> | null = null;

  private getDb(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(STORES.habits)) {
            db.createObjectStore(STORES.habits, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.logs)) {
            const logStore = db.createObjectStore(STORES.logs, { keyPath: 'id' });
            logStore.createIndex('by_habit', 'habitId');
            logStore.createIndex('by_date', 'date');
          }
          if (!db.objectStoreNames.contains(STORES.library)) {
            db.createObjectStore(STORES.library, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.settings)) {
            db.createObjectStore(STORES.settings, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.achievements)) {
            db.createObjectStore(STORES.achievements, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.meta)) {
            db.createObjectStore(STORES.meta, { keyPath: 'key' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  async loadAll(): Promise<AppDataSnapshot> {
    const db = await this.getDb();

    const [habits, logs, existingLibrary, existingSettings, achievements, seededFlag] =
      await Promise.all([
        db.getAll(STORES.habits) as Promise<Habit[]>,
        db.getAll(STORES.logs) as Promise<HabitLog[]>,
        db.getAll(STORES.library) as Promise<HabitLibraryItem[]>,
        db.get(STORES.settings, 'default') as Promise<UserSettings | undefined>,
        db.getAll(STORES.achievements) as Promise<AchievementUnlock[]>,
        db.get(STORES.meta, 'library_seeded') as Promise<{ key: string; value: boolean } | undefined>,
      ]);

    let library = existingLibrary;
    if (!seededFlag) {
      library = createDefaultHabitLibrary();
      const tx = db.transaction([STORES.library, STORES.meta], 'readwrite');
      for (const item of library) {
        await tx.objectStore(STORES.library).put(item);
      }
      await tx.objectStore(STORES.meta).put({ key: 'library_seeded', value: true });
      await tx.done;
    }

    let settings = existingSettings;
    if (!settings) {
      settings = createDefaultSettings();
      await db.put(STORES.settings, settings);
    }

    return {
      habits: habits.sort((a, b) => a.sortOrder - b.sortOrder),
      logs,
      library,
      settings,
      achievements,
    };
  }

  async saveHabit(habit: Habit): Promise<void> {
    const db = await this.getDb();
    await db.put(STORES.habits, habit);
  }

  async saveHabitsBulk(habits: Habit[]): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORES.habits, 'readwrite');
    for (const h of habits) {
      await tx.store.put(h);
    }
    await tx.done;
  }

  async deleteHabit(habitId: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction([STORES.habits, STORES.logs], 'readwrite');
    await tx.objectStore(STORES.habits).delete(habitId);
    const logIndex = tx.objectStore(STORES.logs).index('by_habit');
    let cursor = await logIndex.openCursor(habitId);
    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
    await tx.done;
  }

  async saveLog(log: HabitLog): Promise<void> {
    const db = await this.getDb();
    await db.put(STORES.logs, log);
  }

  async deleteLog(logId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete(STORES.logs, logId);
  }

  async saveLibraryItem(item: HabitLibraryItem): Promise<void> {
    const db = await this.getDb();
    await db.put(STORES.library, item);
  }

  async deleteLibraryItem(itemId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete(STORES.library, itemId);
  }

  async replaceLibrary(items: HabitLibraryItem[]): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction([STORES.library, STORES.meta], 'readwrite');
    await tx.objectStore(STORES.library).clear();
    for (const item of items) {
      await tx.objectStore(STORES.library).put(item);
    }
    await tx.objectStore(STORES.meta).put({ key: 'library_seeded', value: true });
    await tx.done;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    const db = await this.getDb();
    await db.put(STORES.settings, settings);
  }

  async saveAchievements(unlocks: AchievementUnlock[]): Promise<void> {
    if (unlocks.length === 0) return;
    const db = await this.getDb();
    const tx = db.transaction(STORES.achievements, 'readwrite');
    for (const u of unlocks) {
      await tx.store.put(u);
    }
    await tx.done;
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
    const db = await this.getDb();
    const storeNames: StoreName[] = [
      STORES.habits,
      STORES.logs,
      STORES.library,
      STORES.settings,
      STORES.achievements,
      STORES.meta,
    ];
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      await tx.objectStore(name).clear();
    }
    for (const h of payload.habits) await tx.objectStore(STORES.habits).put(h);
    for (const l of payload.logs) await tx.objectStore(STORES.logs).put(l);
    for (const item of payload.library) await tx.objectStore(STORES.library).put(item);
    await tx.objectStore(STORES.settings).put(payload.settings);
    for (const a of payload.achievements) await tx.objectStore(STORES.achievements).put(a);
    await tx.objectStore(STORES.meta).put({ key: 'library_seeded', value: true });
    await tx.done;

    return this.loadAll();
  }

  async clearAll(): Promise<AppDataSnapshot> {
    const db = await this.getDb();
    const storeNames: StoreName[] = [
      STORES.habits,
      STORES.logs,
      STORES.library,
      STORES.settings,
      STORES.achievements,
      STORES.meta,
    ];
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      await tx.objectStore(name).clear();
    }
    await tx.done;
    return this.loadAll();
  }
}
