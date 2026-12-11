import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { MAX_NAME, other, randomName, type ClientMsg, type EndReason, type Friend, type ServerMsg } from '@lr/shared';
import { Matchmaker } from './matchmaker.ts';
import { Session } from './session.ts';
import { newToken, type Guest, type Store } from './store/index.ts';

interface Conn {
  ws: WebSocket;
  user: Guest | null;
  alive: boolean;
  chain: Promise<void>;
  /** simple flood protection */
  budget: number;
}

interface Invite {
  id: string;
  from: string;
  to: string;
  expires: number;
}

const INVITE_MS = 60_000;
const MSG_BUDGET = 80; // messages per second, refilled each second

/**
 * Owns every live connection and routes messages between the matchmaker,
 * sessions and the friend system.
 */
export class Hub {
  private conns = new Map<string, Conn>(); // userId -> active connection
  private sessionOf = new Map<string, Session>();
  private invites = new Map<string, Invite>();
  private queue = new Matchmaker();
  private timers: NodeJS.Timeout[] = [];

  constructor(private store: Store) {
    this.timers.push(setInterval(() => this.tick(), 200));
    this.timers.push(setInterval(() => this.matchTick(), 750));
    this.timers.push(setInterval(() => this.heartbeat(), 15_000));
    this.timers.push(
      setInterval(() => {
        for (const c of this.conns.values()) c.budget = MSG_BUDGET;
      }, 1000),
    );
  }

  stop() {
    this.timers.forEach(clearInterval);
  }

  stats() {
    return { online: this.conns.size, waiting: this.queue.size, sessions: new Set(this.sessionOf.values()).size };
  }

  // ---------------------------------------------------------------- sockets

  accept(ws: WebSocket) {
    const conn: Conn = { ws, user: null, alive: true, chain: Promise.resolve(), budget: MSG_BUDGET };
    ws.on('pong', () => (conn.alive = true));
    ws.on('message', (raw) => {
      if (--conn.budget < 0) return;
      let msg: ClientMsg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      conn.chain = conn.chain
        .then(() => this.handle(conn, msg))
        .catch((err) => {
          console.error('[hub] handler error', err);
          this.raw(conn, { t: 'error', message: 'Something went quietly wrong.' });
        });
    });
    ws.on('close', () => {
      conn.chain = conn.chain.then(() => this.closed(conn));
    });
    ws.on('error', () => ws.terminate());
  }

  private heartbeat() {
    for (const c of this.conns.values()) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }

  private raw(conn: Conn, msg: ServerMsg) {
    if (conn.ws.readyState === conn.ws.OPEN) conn.ws.send(JSON.stringify(msg));
  }

  send = (userId: string, msg: ServerMsg) => {
    const c = this.conns.get(userId);
    if (c) this.raw(c, msg);
  };

  private async closed(conn: Conn) {
    const user = conn.user;
    if (!user || this.conns.get(user.id) !== conn) return; // replaced by a newer tab
    this.conns.delete(user.id);
    this.queue.leave(user.id); // abandoned queue entries vanish immediately
    for (const inv of [...this.invites.values()]) {
      if (inv.from === user.id) this.dropInvite(inv, 'cancelled');
    }
    const s = this.sessionOf.get(user.id);
    if (s) {
      const role = s.roleOf(user.id);
      if (role) s.disconnected(role);
    }
    await this.pushPresence(user.id);
  }

  // --------------------------------------------------------------- messages

  private async handle(conn: Conn, msg: ClientMsg) {
    if (msg.t === 'hello') return this.hello(conn, msg.token);
    const user = conn.user;
    if (!user || this.conns.get(user.id) !== conn) return;
    const session = this.sessionOf.get(user.id);
    const role = session?.roleOf(user.id) ?? null;

    switch (msg.t) {
      case 'queue.join': {
        if (session) return this.raw(conn, { t: 'match', session: session.view(role!, true) });
        this.queue.join(user.id);
        this.raw(conn, { t: 'queue', searching: true });
        return this.matchTick();
      }
      case 'queue.leave':
        this.queue.leave(user.id);
        return this.raw(conn, { t: 'queue', searching: false });
      case 'move':
        if (session && role) session.move(role, msg.x, msg.z, msg.ry);
        return;
      case 'interact':
        if (session && role && typeof msg.id === 'string') session.interact(role, msg.id, msg.seq);
        return;
      case 'choice':
        if (session && role && ['friend', 'again', 'goodbye'].includes(msg.kind)) await session.choose(role, msg.kind);
        return;
      case 'leave':
        if (session) session.end('left');
        return;
      case 'rename':
        return this.rename(conn, user, msg.name);
      case 'friend.invite':
        return this.invite(user, String(msg.friendId));
      case 'friend.remove':
        await this.store.removeFriendship(user.id, String(msg.friendId));
        await this.sendFriends(user.id);
        await this.sendFriends(String(msg.friendId));
        return;
      case 'invite.respond':
        return this.respond(user, String(msg.inviteId), !!msg.accept);
      case 'invite.cancel':
        for (const inv of [...this.invites.values()]) if (inv.from === user.id) this.dropInvite(inv, 'cancelled');
        return;
    }
  }

  private async hello(conn: Conn, token?: string) {
    if (conn.user) return;
    let guest = typeof token === 'string' && token.length >= 16 ? await this.store.guestByToken(token) : null;
    if (!guest) {
      token = newToken();
      guest = await this.store.createGuest(token, randomName());
    }
    conn.user = guest;

    const previous = this.conns.get(guest.id);
    if (previous && previous !== conn) {
      this.raw(previous, { t: 'kicked' });
      previous.user = null; // its close event must not tear anything down
      previous.ws.close();
    }
    this.conns.set(guest.id, conn);
    this.raw(conn, { t: 'welcome', user: { id: guest.id, name: guest.name, token: token! }, friends: await this.friendList(guest.id) });

    const s = this.sessionOf.get(guest.id);
    if (s) {
      const role = s.roleOf(guest.id);
      if (role) s.reconnected(role);
    }
    await this.pushPresence(guest.id);
  }

  private async rename(conn: Conn, user: Guest, name: unknown) {
    const clean = String(name ?? '')
      .replace(/[\u0000-\u001f\u007f<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME);
    if (!clean) return;
    user.name = clean;
    await this.store.renameGuest(user.id, clean);
    this.raw(conn, { t: 'renamed', name: clean });
    await this.pushPresence(user.id);
  }

  // ------------------------------------------------------------ matchmaking

  private matchTick() {
    for (const [a, b] of this.queue.pairUp()) {
      const ua = this.conns.get(a)?.user;
      const ub = this.conns.get(b)?.user;
      if (!ua || !ub || this.sessionOf.has(a) || this.sessionOf.has(b)) {
        // someone vanished between joining and pairing: put the other back
        if (ua && !this.sessionOf.has(a)) this.queue.join(a);
        if (ub && !this.sessionOf.has(b)) this.queue.join(b);
        continue;
      }
      void this.startSession(ua, ub);
    }
  }

  private async startSession(a: Guest, b: Guest) {
    this.queue.leave(a.id);
    this.queue.leave(b.id);
    const friends = await this.store.areFriends(a.id, b.id);
    if (this.sessionOf.has(a.id) || this.sessionOf.has(b.id)) return;
    this.queue.leave(a.id);
    this.queue.leave(b.id);
    const [first, second] = Math.random() < 0.5 ? [a, b] : [b, a];
    const session = new Session(first, second, friends, {
      send: this.send,
      ended: (s, reason) => this.sessionEnded(s, reason),
      friendsMade: (s) => this.friendsMade(s),
      completed: (s) => void this.store.recordEncounter(s.seats.A.userId, s.seats.B.userId, s.puzzle.layoutId, true).catch(console.error),
    });
    this.sessionOf.set(a.id, session);
    this.sessionOf.set(b.id, session);
    this.queue.rememberPair(a.id, b.id);
    for (const inv of [...this.invites.values()]) {
      if ([a.id, b.id].includes(inv.from) || [a.id, b.id].includes(inv.to)) this.dropInvite(inv, 'busy');
    }
    session.start();
    await Promise.all([this.pushPresence(a.id), this.pushPresence(b.id)]);
  }

  private sessionEnded(s: Session, reason: EndReason) {
    for (const r of ['A', 'B'] as const) {
      const me = s.seats[r];
      const them = s.seats[other(r)];
      if (this.sessionOf.get(me.userId) === s) this.sessionOf.delete(me.userId);
      const friend: Friend | null = s.friends
        ? { id: them.userId, name: them.name, online: this.conns.has(them.userId), busy: false }
        : null;
      this.send(me.userId, { t: 'session.end', reason, friend });
      void this.pushPresence(me.userId);
    }
  }

  private async friendsMade(s: Session) {
    const { A, B } = s.seats;
    await this.store.addFriendship(A.userId, B.userId);
    const asFriend = (x: typeof A): Friend => ({ id: x.userId, name: x.name, online: true, busy: true });
    this.send(A.userId, { t: 'friendship', friend: asFriend(B) });
    this.send(B.userId, { t: 'friendship', friend: asFriend(A) });
    await Promise.all([this.sendFriends(A.userId), this.sendFriends(B.userId)]);
  }

  private tick() {
    const now = Date.now();
    for (const s of new Set(this.sessionOf.values())) s.tick(now);
    for (const inv of [...this.invites.values()]) if (inv.expires < now) this.dropInvite(inv, 'expired');
  }

  // ---------------------------------------------------------------- friends

  private async friendList(userId: string): Promise<Friend[]> {
    const ids = await this.store.friendIds(userId);
    const guests = await this.store.guestsByIds(ids);
    return guests
      .map((g) => ({ id: g.id, name: g.name, online: this.conns.has(g.id), busy: this.sessionOf.has(g.id) }))
      .sort((x, y) => Number(y.online) - Number(x.online) || x.name.localeCompare(y.name));
  }

  private async sendFriends(userId: string) {
    if (!this.conns.has(userId)) return;
    this.send(userId, { t: 'friends', list: await this.friendList(userId) });
  }

  /** Tell someone's online friends that their presence changed. */
  private async pushPresence(userId: string) {
    const ids = await this.store.friendIds(userId);
    await Promise.all(ids.filter((id) => this.conns.has(id)).map((id) => this.sendFriends(id)));
  }

  private async invite(user: Guest, friendId: string) {
    const update = (status: 'offline' | 'busy' | 'sent', inviteId = '') =>
      this.send(user.id, { t: 'invite.update', inviteId, status });
    if (this.sessionOf.has(user.id)) return update('busy');
    if (!(await this.store.areFriends(user.id, friendId))) return;
    if (!this.conns.has(friendId)) return update('offline');
    if (this.sessionOf.has(friendId)) return update('busy');
    for (const inv of [...this.invites.values()]) if (inv.from === user.id) this.dropInvite(inv, 'cancelled');
    const inv: Invite = { id: randomUUID(), from: user.id, to: friendId, expires: Date.now() + INVITE_MS };
    this.invites.set(inv.id, inv);
    this.send(friendId, {
      t: 'invite.received',
      inviteId: inv.id,
      from: { id: user.id, name: user.name, online: true, busy: false },
    });
    this.send(user.id, { t: 'invite.update', inviteId: inv.id, status: 'sent' });
  }

  private dropInvite(inv: Invite, status: 'cancelled' | 'expired' | 'busy' | 'declined') {
    if (!this.invites.delete(inv.id)) return;
    this.send(inv.from, { t: 'invite.update', inviteId: inv.id, status });
    this.send(inv.to, { t: 'invite.gone', inviteId: inv.id });
  }

  private async respond(user: Guest, inviteId: string, accept: boolean) {
    const inv = this.invites.get(inviteId);
    if (!inv || inv.to !== user.id) return this.send(user.id, { t: 'invite.gone', inviteId });
    if (!accept) return this.dropInvite(inv, 'declined');
    this.invites.delete(inv.id);
    const from = this.conns.get(inv.from)?.user;
    if (!from || this.sessionOf.has(from.id) || this.sessionOf.has(user.id)) {
      this.send(user.id, { t: 'invite.gone', inviteId });
      if (from) this.send(from.id, { t: 'invite.update', inviteId, status: 'busy' });
      return;
    }
    await this.startSession(from, user);
  }
}
