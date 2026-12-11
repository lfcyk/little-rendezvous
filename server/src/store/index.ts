import { resolve } from 'node:path';
import { FileStore } from './fileStore.ts';
import { SupabaseStore } from './supabaseStore.ts';
import type { Store } from './types.ts';

export type { Store, Guest } from './types.ts';
export { newToken } from './token.ts';

export function createStore(): Store {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return new SupabaseStore(url, key);
  return new FileStore(resolve(process.env.DATA_FILE ?? 'data/db.json'));
}
