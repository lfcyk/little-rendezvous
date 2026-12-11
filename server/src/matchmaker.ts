/**
 * A small FIFO matchmaking queue. Pairs the longest-waiting strangers, but
 * avoids re-pairing two people who just met unless they have both been
 * waiting a while and nobody else is around.
 */

const RECENT_MS = 15 * 60_000;
const PATIENCE_MS = 8_000;

interface Waiting {
  userId: string;
  since: number;
}

export class Matchmaker {
  private waiting: Waiting[] = [];
  private recent = new Map<string, number>();

  private key(a: string, b: string) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  has(userId: string) {
    return this.waiting.some((w) => w.userId === userId);
  }

  /** Returns false if they were already waiting (duplicate join). */
  join(userId: string, now = Date.now()): boolean {
    if (this.has(userId)) return false;
    this.waiting.push({ userId, since: now });
    return true;
  }

  leave(userId: string) {
    const before = this.waiting.length;
    this.waiting = this.waiting.filter((w) => w.userId !== userId);
    return this.waiting.length !== before;
  }

  get size() {
    return this.waiting.length;
  }

  rememberPair(a: string, b: string, now = Date.now()) {
    this.recent.set(this.key(a, b), now);
  }

  private metRecently(a: string, b: string, now: number) {
    const t = this.recent.get(this.key(a, b));
    return t !== undefined && now - t < RECENT_MS;
  }

  /** Form as many pairs as possible. Paired players are removed from the queue. */
  pairUp(now = Date.now()): [string, string][] {
    for (const [k, t] of this.recent) if (now - t >= RECENT_MS) this.recent.delete(k);

    const pairs: [string, string][] = [];
    const taken = new Set<string>();
    for (let i = 0; i < this.waiting.length; i++) {
      const a = this.waiting[i]!;
      if (taken.has(a.userId)) continue;
      let fallback: Waiting | null = null;
      let chosen: Waiting | null = null;
      for (let j = i + 1; j < this.waiting.length; j++) {
        const b = this.waiting[j]!;
        if (taken.has(b.userId) || b.userId === a.userId) continue;
        if (!this.metRecently(a.userId, b.userId, now)) {
          chosen = b;
          break;
        }
        fallback ??= b;
      }
      if (!chosen && fallback && now - a.since > PATIENCE_MS && now - fallback.since > PATIENCE_MS) {
        chosen = fallback;
      }
      if (chosen) {
        taken.add(a.userId);
        taken.add(chosen.userId);
        pairs.push([a.userId, chosen.userId]);
      }
    }
    this.waiting = this.waiting.filter((w) => !taken.has(w.userId));
    return pairs;
  }
}
