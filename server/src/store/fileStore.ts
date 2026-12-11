import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { orderPair, type Guest, type Store } from './types.ts';
import { hashToken } from './token.ts';

interface Data {
  guests: Record<string, Guest & { tokenHash: string; createdAt: string }>;
  friendships: { a: string; b: string; createdAt: string }[];
  encounters: { a: string; b: string; layoutId: string; completed: boolean; at: string }[];
}

/** A tiny JSON-file store: perfect for local development and small deployments. */
export class FileStore implements Store {
  readonly kind = 'file';
  private data: Data;
  private byToken = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private path: string) {
    this.data = existsSync(path)
      ? (JSON.parse(readFileSync(path, 'utf8')) as Data)
      : { guests: {}, friendships: [], encounters: [] };
    this.data.encounters ??= [];
    for (const g of Object.values(this.data.guests)) this.byToken.set(g.tokenHash, g.id);
  }

  private save() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      mkdirSync(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.data, null, 1));
      renameSync(tmp, this.path);
    }, 200);
  }

  async guestByToken(token: string) {
    const id = this.byToken.get(hashToken(token));
    const g = id ? this.data.guests[id] : undefined;
    return g ? { id: g.id, name: g.name } : null;
  }

  async createGuest(token: string, name: string) {
    const id = randomUUID();
    const tokenHash = hashToken(token);
    this.data.guests[id] = { id, name, tokenHash, createdAt: new Date().toISOString() };
    this.byToken.set(tokenHash, id);
    this.save();
    return { id, name };
  }

  async renameGuest(id: string, name: string) {
    const g = this.data.guests[id];
    if (g) {
      g.name = name;
      this.save();
    }
  }

  async guestsByIds(ids: string[]) {
    return ids.flatMap((id) => {
      const g = this.data.guests[id];
      return g ? [{ id: g.id, name: g.name }] : [];
    });
  }

  async friendIds(id: string) {
    return this.data.friendships.flatMap((f) => (f.a === id ? [f.b] : f.b === id ? [f.a] : []));
  }

  async areFriends(x: string, y: string) {
    const [a, b] = orderPair(x, y);
    return this.data.friendships.some((f) => f.a === a && f.b === b);
  }

  async addFriendship(x: string, y: string) {
    if (await this.areFriends(x, y)) return;
    const [a, b] = orderPair(x, y);
    this.data.friendships.push({ a, b, createdAt: new Date().toISOString() });
    this.save();
  }

  async removeFriendship(x: string, y: string) {
    const [a, b] = orderPair(x, y);
    this.data.friendships = this.data.friendships.filter((f) => !(f.a === a && f.b === b));
    this.save();
  }

  async recordEncounter(x: string, y: string, layoutId: string, completed: boolean) {
    const [a, b] = orderPair(x, y);
    this.data.encounters.push({ a, b, layoutId, completed, at: new Date().toISOString() });
    if (this.data.encounters.length > 5000) this.data.encounters.splice(0, 1000);
    this.save();
  }
}
