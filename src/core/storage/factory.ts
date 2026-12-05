import { StorageAdapter } from './adapter';
import { IndexedDbStorageAdapter } from './indexedDb';
import { SupabaseStorageAdapter } from './supabase';

export function isSupabaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  );
}

export function createLocalStorageAdapter(): StorageAdapter {
  return new IndexedDbStorageAdapter();
}

export function createSupabaseAdapterIfConfigured(): SupabaseStorageAdapter | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return null;
  return new SupabaseStorageAdapter(url, key);
}
