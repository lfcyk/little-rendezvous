export interface Guest {
  id: string;
  name: string;
}

/**
 * Persistence for guest identities and friendships. Two implementations:
 * a local JSON file (zero setup) and Supabase/PostgreSQL (production).
 */
export interface Store {
  readonly kind: string;
  /** Look up a guest by the secret token their browser keeps. */
  guestByToken(token: string): Promise<Guest | null>;
  createGuest(token: string, name: string): Promise<Guest>;
  renameGuest(id: string, name: string): Promise<void>;
  guestsByIds(ids: string[]): Promise<Guest[]>;
  friendIds(id: string): Promise<string[]>;
  areFriends(a: string, b: string): Promise<boolean>;
  addFriendship(a: string, b: string): Promise<void>;
  removeFriendship(a: string, b: string): Promise<void>;
  /** Remember that two people shared a rendezvous (for a future history view). */
  recordEncounter(a: string, b: string, layoutId: string, completed: boolean): Promise<void>;
}

/** Friendships are stored once, with the smaller id first. */
export const orderPair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);
