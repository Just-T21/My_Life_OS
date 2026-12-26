import {
  AchievementUnlock,
  BackupPayload,
  Habit,
  HabitLibraryItem,
  HabitLog,
  UserSettings,
} from '../types/domain';
import { AppDataSnapshot, StorageAdapter } from './adapter';
import { IndexedDbStorageAdapter, SyncMutation } from './indexedDb';
import { SupabaseStorageAdapter } from './supabase';

let seqCounter = 0;
function nextMutationId(): string {
  seqCounter = (seqCounter + 1) % 10000;
  return `${Date.now().toString().padStart(15, '0')}_${String(seqCounter).padStart(4, '0')}`;
}

function isNetworkOrOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('fetch') ||
    lower.includes('offline') ||
    lower.includes('timeout')
  );
}

const FULL_SYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_RECONCILE_INTERVAL_MS = 30 * 60 * 1000;

export interface CloudSyncOptions {
  forceFull?: boolean;
  reconcileIds?: boolean;
  reconcileMaxAgeMs?: number;
}

/**
 * Offline-First Cloud Storage Adapter:
 * - Reads/writes locally to IndexedDB immediately (works 100% offline with zero latency).
 * - Mirrors mutations to Supabase when online; queues them in IndexedDB outbox when offline.
 * - Uses incremental delta sync (`updated_at > lastSync`) to minimize cloud egress after initial load.
 */
export class OfflineFirstCloudAdapter implements StorageAdapter {
  readonly mode = 'supabase' as const;
  private flushing = false;
  private lastCloudWriteAt = 0;

  constructor(
    private local: IndexedDbStorageAdapter,
    private cloud: SupabaseStorageAdapter,
    private onPendingCountChange?: (count: number) => void
  ) {}

  getLastCloudWriteAt(): number {
    return this.lastCloudWriteAt;
  }

  async getPendingCount(): Promise<number> {
    const items = await this.local.getOutbox();
    return items.length;
  }

  private async notifyPendingCount(): Promise<number> {
    const count = await this.getPendingCount();
    this.onPendingCountChange?.(count);
    return count;
  }

  async flushOutbox(): Promise<{ flushed: number; remaining: number }> {
    if (this.flushing) {
      return { flushed: 0, remaining: await this.getPendingCount() };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { flushed: 0, remaining: await this.getPendingCount() };
    }

    this.flushing = true;
    let flushed = 0;
    try {
      const queue = await this.local.getOutbox();
      for (const item of queue) {
        try {
          await this.replayMutation(item);
          await this.local.removeOutboxItem(item.id);
          flushed++;
        } catch (err) {
          if (isNetworkOrOfflineError(err)) {
            break;
          }
          // Non-network error (e.g. deleted row or constraint) — drop stale item so queue never jams
          await this.local.removeOutboxItem(item.id);
        }
      }
      const remaining = await this.notifyPendingCount();
      return { flushed, remaining };
    } finally {
      this.flushing = false;
    }
  }

  private async replayMutation(item: SyncMutation): Promise<void> {
    switch (item.op) {
      case 'saveHabit':
        return this.cloud.saveHabit(item.payload);
      case 'saveHabitsBulk':
        return this.cloud.saveHabitsBulk(item.payload);
      case 'deleteHabit':
        return this.cloud.deleteHabit(item.habitId);
      case 'saveLog':
        return this.cloud.saveLog(item.payload);
      case 'deleteLog':
        return this.cloud.deleteLog(item.logId);
      case 'saveLibraryItem':
        return this.cloud.saveLibraryItem(item.payload);
      case 'deleteLibraryItem':
        return this.cloud.deleteLibraryItem(item.itemId);
      case 'replaceLibrary':
        return this.cloud.replaceLibrary(item.payload);
      case 'saveSettings':
        return this.cloud.saveSettings(item.payload);
      case 'saveAchievements':
        return this.cloud.saveAchievements(item.payload);
    }
  }

  private async writeThrough(
    localOp: () => Promise<void>,
    cloudOp: () => Promise<void>,
    mutation: SyncMutation
  ): Promise<void> {
    await localOp();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const count = await this.local.enqueueOutbox(mutation);
      this.onPendingCountChange?.(count);
      return;
    }

    try {
      await this.flushOutbox();
      this.lastCloudWriteAt = Date.now();
      await cloudOp();
      this.lastCloudWriteAt = Date.now();
      await this.notifyPendingCount();
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        const count = await this.local.enqueueOutbox(mutation);
        this.onPendingCountChange?.(count);
        return;
      }
      throw err;
    }
  }

  async loadAll(options?: CloudSyncOptions): Promise<AppDataSnapshot> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await this.notifyPendingCount();
      return this.local.loadAll();
    }

    try {
      await this.flushOutbox();
      const remaining = await this.getPendingCount();
      this.onPendingCountChange?.(remaining);

      if (remaining > 0) {
        return this.local.loadAll();
      }

      const userId = await this.cloud.getCurrentUserId();
      const syncState = await this.local.getSyncState();
      const nowMs = Date.now();
      const lastSyncMs = syncState?.lastSyncAt ? Date.parse(syncState.lastSyncAt) : NaN;

      const needsFullSync =
        Boolean(options?.forceFull) ||
        !syncState ||
        syncState.userId !== userId ||
        !Number.isFinite(lastSyncMs) ||
        nowMs - lastSyncMs > FULL_SYNC_MAX_AGE_MS;

      if (needsFullSync) {
        const syncStartedAt = new Date().toISOString();
        const cloudSnapshot = await this.cloud.loadAll();
        await this.local.cacheSnapshot(cloudSnapshot);
        await this.local.setSyncState({
          userId,
          lastSyncAt: syncStartedAt,
          lastReconcileAt: syncStartedAt,
        });
        return cloudSnapshot;
      }

      const syncStartedAt = new Date().toISOString();
      const reconcileMaxAge = options?.reconcileMaxAgeMs ?? DEFAULT_RECONCILE_INTERVAL_MS;
      const lastReconcileMs = syncState.lastReconcileAt
        ? Date.parse(syncState.lastReconcileAt)
        : NaN;
      const shouldReconcile =
        Boolean(options?.reconcileIds) ||
        !Number.isFinite(lastReconcileMs) ||
        nowMs - lastReconcileMs > reconcileMaxAge;

      const delta = await this.cloud.loadDelta(syncState.lastSyncAt);
      const remoteIds = shouldReconcile ? await this.cloud.fetchRemoteIds() : undefined;

      const hasChanges =
        delta.habits.length > 0 ||
        delta.logs.length > 0 ||
        delta.library.length > 0 ||
        Boolean(delta.settings) ||
        delta.achievements.length > 0 ||
        Boolean(remoteIds);

      const snapshot = hasChanges
        ? await this.local.applyDelta({
            habits: delta.habits,
            logs: delta.logs,
            library: delta.library,
            settings: delta.settings,
            achievements: delta.achievements,
            validRemoteIds: remoteIds,
          })
        : await this.local.loadAll();

      await this.local.setSyncState({
        userId,
        lastSyncAt: syncStartedAt,
        lastReconcileAt: shouldReconcile ? syncStartedAt : syncState.lastReconcileAt,
      });

      return snapshot;
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        await this.notifyPendingCount();
        return this.local.loadAll();
      }
      throw err;
    }
  }

  async saveHabit(habit: Habit): Promise<void> {
    return this.writeThrough(
      () => this.local.saveHabit(habit),
      () => this.cloud.saveHabit(habit),
      { id: nextMutationId(), op: 'saveHabit', payload: habit }
    );
  }

  async saveHabitsBulk(habits: Habit[]): Promise<void> {
    return this.writeThrough(
      () => this.local.saveHabitsBulk(habits),
      () => this.cloud.saveHabitsBulk(habits),
      { id: nextMutationId(), op: 'saveHabitsBulk', payload: habits }
    );
  }

  async deleteHabit(habitId: string): Promise<void> {
    return this.writeThrough(
      () => this.local.deleteHabit(habitId),
      () => this.cloud.deleteHabit(habitId),
      { id: nextMutationId(), op: 'deleteHabit', habitId }
    );
  }

  async saveLog(log: HabitLog): Promise<void> {
    return this.writeThrough(
      () => this.local.saveLog(log),
      () => this.cloud.saveLog(log),
      { id: nextMutationId(), op: 'saveLog', payload: log }
    );
  }

  async deleteLog(logId: string): Promise<void> {
    return this.writeThrough(
      () => this.local.deleteLog(logId),
      () => this.cloud.deleteLog(logId),
      { id: nextMutationId(), op: 'deleteLog', logId }
    );
  }

  async saveLibraryItem(item: HabitLibraryItem): Promise<void> {
    return this.writeThrough(
      () => this.local.saveLibraryItem(item),
      () => this.cloud.saveLibraryItem(item),
      { id: nextMutationId(), op: 'saveLibraryItem', payload: item }
    );
  }

  async deleteLibraryItem(itemId: string): Promise<void> {
    return this.writeThrough(
      () => this.local.deleteLibraryItem(itemId),
      () => this.cloud.deleteLibraryItem(itemId),
      { id: nextMutationId(), op: 'deleteLibraryItem', itemId }
    );
  }

  async replaceLibrary(items: HabitLibraryItem[]): Promise<void> {
    return this.writeThrough(
      () => this.local.replaceLibrary(items),
      () => this.cloud.replaceLibrary(items),
      { id: nextMutationId(), op: 'replaceLibrary', payload: items }
    );
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    return this.writeThrough(
      () => this.local.saveSettings(settings),
      () => this.cloud.saveSettings(settings),
      { id: nextMutationId(), op: 'saveSettings', payload: settings }
    );
  }

  async saveAchievements(unlocks: AchievementUnlock[]): Promise<void> {
    if (unlocks.length === 0) return;
    return this.writeThrough(
      () => this.local.saveAchievements(unlocks),
      () => this.cloud.saveAchievements(unlocks),
      { id: nextMutationId(), op: 'saveAchievements', payload: unlocks }
    );
  }

  async exportBackup(): Promise<BackupPayload> {
    return this.local.exportBackup();
  }

  async importBackup(payload: BackupPayload): Promise<AppDataSnapshot> {
    await this.local.clearOutbox();
    await this.local.importBackup(payload);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('استيراد النسخة السحابية يتطلب اتصالاً بالإنترنت');
    }
    const cloudSnap = await this.cloud.importBackup(payload);
    const userId = await this.cloud.getCurrentUserId();
    const nowIso = new Date().toISOString();
    await this.local.setSyncState({ userId, lastSyncAt: nowIso, lastReconcileAt: nowIso });
    await this.notifyPendingCount();
    return cloudSnap;
  }

  async clearAll(): Promise<AppDataSnapshot> {
    await this.local.clearOutbox();
    await this.local.clearAll();
    const cloudSnap = await this.cloud.clearAll();
    const userId = await this.cloud.getCurrentUserId();
    const nowIso = new Date().toISOString();
    await this.local.setSyncState({ userId, lastSyncAt: nowIso, lastReconcileAt: nowIso });
    await this.notifyPendingCount();
    return cloudSnap;
  }
}
