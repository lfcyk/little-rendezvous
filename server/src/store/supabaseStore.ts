import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { orderPair, type Guest, type Store } from './types.ts';
import { hashToken } from './token.ts';

/**
 * Supabase / PostgreSQL persistence. The server talks to Supabase with the
 * service-role key; browsers never touch the database directly.
 * Schema: supabase/migrations/001_init.sql
 */
export class SupabaseStore implements Store {
  readonly kind = 'supabase';
  private db: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  private check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
    if (res.error) throw new Error(`supabase ${what}: ${res.error.message}`);
    return res.data;
  }

  async guestByToken(token: string): Promise<Guest | null> {
    const res = await this.db.from('guests').select('id,name').eq('token_hash', hashToken(token)).maybeSingle();
    return this.check(res, 'guestByToken');
  }

  async createGuest(token: string, name: string): Promise<Guest> {
    const res = await this.db
      .from('guests')
      .insert({ token_hash: hashToken(token), name })
      .select('id,name')
      .single();
    const guest = this.check(res, 'createGuest');
    if (!guest) throw new Error('supabase createGuest: no row returned');
    return guest;
  }

  async renameGuest(id: string, name: string) {
    this.check(await this.db.from('guests').update({ name }).eq('id', id), 'renameGuest');
  }

  async guestsByIds(ids: string[]): Promise<Guest[]> {
    if (!ids.length) return [];
    return this.check(await this.db.from('guests').select('id,name').in('id', ids), 'guestsByIds') ?? [];
  }

  async friendIds(id: string): Promise<string[]> {
    const rows = this.check(
      await this.db.from('friendships').select('user_a,user_b').or(`user_a.eq.${id},user_b.eq.${id}`),
      'friendIds',
    ) as { user_a: string; user_b: string }[] | null;
    return (rows ?? []).map((r) => (r.user_a === id ? r.user_b : r.user_a));
  }

  async areFriends(x: string, y: string) {
    const [a, b] = orderPair(x, y);
    const rows = this.check(
      await this.db.from('friendships').select('user_a').eq('user_a', a).eq('user_b', b).limit(1),
      'areFriends',
    );
    return (rows ?? []).length > 0;
  }

  async addFriendship(x: string, y: string) {
    const [a, b] = orderPair(x, y);
    this.check(
      await this.db.from('friendships').upsert({ user_a: a, user_b: b }, { onConflict: 'user_a,user_b', ignoreDuplicates: true }),
      'addFriendship',
    );
  }

  async removeFriendship(x: string, y: string) {
    const [a, b] = orderPair(x, y);
    this.check(await this.db.from('friendships').delete().eq('user_a', a).eq('user_b', b), 'removeFriendship');
  }

  async recordEncounter(x: string, y: string, layoutId: string, completed: boolean) {
    const [a, b] = orderPair(x, y);
    this.check(
      await this.db.from('encounters').insert({ user_a: a, user_b: b, layout_id: layoutId, completed }),
      'recordEncounter',
    );
  }
}
