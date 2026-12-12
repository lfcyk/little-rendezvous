import { randomUUID } from 'node:crypto';
import {
  HOLD_MS,
  LAYOUTS,
  pickLayout,
  ROUND_SPAWNS,
  SPAWNS,
  WALK_SPEED,
  bridgesOpen,
  completePuzzle,
  createPuzzle,
  dist,
  canStep,
  rockPositions,
  other,
  interact,
  updatePresence,
  type ChoiceKind,
  type ChoiceView,
  type EndReason,
  type Pose,
  type PuzzleEvent,
  type PuzzleState,
  type Role,
  type ServerMsg,
  type SessionView,
} from '@lr/shared';

export const RECONNECT_GRACE_MS = 30_000;
export const IDLE_EXPIRE_MS = 15 * 60_000;
const ITEM_COOLDOWN_MS = 300;

/** Optionally restrict the layouts in play, e.g. LR_LAYOUTS=hearth,chime */
const ALLOWED = (process.env.LR_LAYOUTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const PLAYABLE = ALLOWED.length ? LAYOUTS.filter((l) => ALLOWED.includes(l.id)) : LAYOUTS;

export interface Seat {
  userId: string;
  name: string;
  connected: boolean;
  disconnectedAt: number | null;
  pose: Pose;
  lastMoveAt: number;
  lastSeq: number;
  friendOffered: boolean;
  again: boolean;
}

export interface SessionHooks {
  send(userId: string, msg: ServerMsg): void;
  ended(session: Session, reason: EndReason): void;
  friendsMade(session: Session): Promise<void>;
  completed(session: Session): void;
}

/**
 * One rendezvous between two people. The session owns the authoritative
 * puzzle state: clients send intentions (moves, touches), the session
 * validates them and broadcasts the result.
 */
export class Session {
  readonly id = randomUUID();
  readonly seats: Record<Role, Seat>;
  puzzle: PuzzleState;
  friends: boolean;
  ended = false;
  lastActivity = Date.now();
  /** layouts this pair has played, in order */
  private played: string[] = [];
  private holdSince: number | null = null;
  private cooldowns = new Map<string, number>();

  constructor(
    a: { id: string; name: string },
    b: { id: string; name: string },
    alreadyFriends: boolean,
    private hooks: SessionHooks,
  ) {
    const now = Date.now();
    const seat = (u: { id: string; name: string }, r: Role): Seat => ({
      userId: u.id,
      name: u.name,
      connected: true,
      disconnectedAt: null,
      pose: { x: SPAWNS[r].x, z: SPAWNS[r].z, ry: 0 },
      lastMoveAt: now,
      lastSeq: 0,
      friendOffered: false,
      again: false,
    });
    this.seats = { A: seat(a, 'A'), B: seat(b, 'B') };
    this.friends = alreadyFriends;
    const first = pickLayout(PLAYABLE, 0, this.played);
    this.played.push(first.id);
    this.puzzle = createPuzzle(first.id, 0, false);
  }

  roleOf(userId: string): Role | null {
    if (this.seats.A.userId === userId) return 'A';
    if (this.seats.B.userId === userId) return 'B';
    return null;
  }

  private sendTo(role: Role, msg: ServerMsg) {
    const seat = this.seats[role];
    if (seat.connected) this.hooks.send(seat.userId, msg);
  }

  private broadcast(msg: ServerMsg) {
    this.sendTo('A', msg);
    this.sendTo('B', msg);
  }

  choicesFor(role: Role): ChoiceView {
    const me = this.seats[role];
    const them = this.seats[other(role)];
    return { friendOffered: me.friendOffered, again: me.again, partnerWantsAgain: them.again, friends: this.friends };
  }

  view(role: Role, resumed: boolean): SessionView {
    const partner = this.seats[other(role)];
    return {
      id: this.id,
      role,
      partner: {
        connected: partner.connected,
        name: this.friends ? partner.name : null,
        friendId: this.friends ? partner.userId : null,
      },
      puzzle: this.puzzle,
      poses: { A: this.seats.A.pose, B: this.seats.B.pose },
      resumed,
      choices: this.choicesFor(role),
    };
  }

  start() {
    this.sendTo('A', { t: 'match', session: this.view('A', false) });
    this.sendTo('B', { t: 'match', session: this.view('B', false) });
  }

  // ---- connection lifecycle ----

  disconnected(role: Role) {
    const seat = this.seats[role];
    seat.connected = false;
    seat.disconnectedAt = Date.now();
    this.sendTo(other(role), { t: 'partner', connected: false });
  }

  reconnected(role: Role) {
    const seat = this.seats[role];
    seat.connected = true;
    seat.disconnectedAt = null;
    seat.lastMoveAt = Date.now();
    this.sendTo(role, { t: 'match', session: this.view(role, true) });
    this.sendTo(other(role), { t: 'partner', connected: true });
  }

  // ---- gameplay ----

  private emit(events: PuzzleEvent[]) {
    if (!events.length) return;
    for (const e of events) {
      switch (e.kind) {
        case 'plate':
        case 'stone':
          this.broadcast({ t: 'fx', kind: e.kind, role: e.role, on: e.on });
          break;
        case 'toggle':
        case 'press':
        case 'push':
          this.broadcast({ t: 'fx', kind: e.kind, role: e.role, id: e.id });
          break;
        case 'latch':
          this.broadcast({ t: 'fx', kind: 'latch', id: e.id });
          break;
        case 'floor':
          this.broadcast({ t: 'fx', kind: 'floor', id: e.id, on: e.on });
          break;
        case 'hold':
          this.holdSince = e.on ? Date.now() : null;
          this.broadcast({ t: 'fx', kind: 'hold', on: e.on });
          break;
        default:
          this.broadcast({ t: 'fx', kind: e.kind });
      }
    }
    this.broadcast({ t: 'state', puzzle: this.puzzle });
  }

  move(role: Role, x: number, z: number, ry: number) {
    if (![x, z, ry].every(Number.isFinite)) return;
    const seat = this.seats[role];
    const now = Date.now();
    const dt = Math.min(Math.max(now - seat.lastMoveAt, 40), 1000) / 1000;
    const allowed = WALK_SPEED * dt * 1.6 + 0.6;
    const target = { x, z };
    if (dist(seat.pose, target) > allowed || !canStep(seat.pose, target, role, bridgesOpen(this.puzzle), rockPositions(this.puzzle))) {
      this.sendTo(role, { t: 'correct', x: seat.pose.x, z: seat.pose.z });
      return;
    }
    seat.pose = { x, z, ry };
    seat.lastMoveAt = now;
    this.lastActivity = now;
    this.sendTo(other(role), { t: 'peer', x, z, ry });
    this.emit(updatePresence(this.puzzle, { A: this.seats.A.pose, B: this.seats.B.pose }));
  }

  interact(role: Role, id: string, seq: number) {
    const seat = this.seats[role];
    if (!Number.isInteger(seq) || seq <= seat.lastSeq) return; // duplicate or replayed
    seat.lastSeq = seq;
    const now = Date.now();
    if ((this.cooldowns.get(id) ?? 0) > now) return;
    const result = interact(this.puzzle, role, id, { A: this.seats.A.pose, B: this.seats.B.pose }, now);
    if (!result.ok) {
      this.sendTo(role, { t: 'fx', kind: 'refused', id, role });
      return;
    }
    this.cooldowns.set(id, now + ITEM_COOLDOWN_MS);
    this.lastActivity = now;
    this.emit(result.events);
  }

  async choose(role: Role, kind: ChoiceKind) {
    if (kind === 'goodbye') return this.end('goodbye');
    if (this.puzzle.stage !== 'complete') return;
    const seat = this.seats[role];
    this.lastActivity = Date.now();
    if (kind === 'friend' && !seat.friendOffered) {
      seat.friendOffered = true;
      if (!this.friends && this.seats.A.friendOffered && this.seats.B.friendOffered) {
        this.friends = true;
        await this.hooks.friendsMade(this);
      }
    }
    if (kind === 'again') seat.again = true;
    if (this.seats.A.again && this.seats.B.again) return this.nextRound();
    this.sendTo('A', { t: 'choices', choices: this.choicesFor('A') });
    this.sendTo('B', { t: 'choices', choices: this.choicesFor('B') });
  }

  private nextRound() {
    const round = this.puzzle.round + 1;
    const layout = pickLayout(PLAYABLE, round, this.played);
    this.played.push(layout.id);
    this.puzzle = createPuzzle(layout.id, round, true);
    this.holdSince = null;
    this.cooldowns.clear();
    for (const r of ['A', 'B'] as const) {
      const s = this.seats[r];
      s.again = false;
      s.pose = { x: ROUND_SPAWNS[r].x, z: ROUND_SPAWNS[r].z, ry: 0 };
      s.lastMoveAt = Date.now();
    }
    this.sendTo('A', { t: 'match', session: this.view('A', false) });
    this.sendTo('B', { t: 'match', session: this.view('B', false) });
  }

  /** Called a few times a second by the hub. */
  tick(now: number) {
    if (this.ended) return;
    if (this.puzzle.holding && this.holdSince && now - this.holdSince >= HOLD_MS) {
      const events = completePuzzle(this.puzzle);
      if (events.length) {
        this.emit(events);
        this.hooks.completed(this);
      }
    }
    for (const r of ['A', 'B'] as const) {
      const s = this.seats[r];
      if (!s.connected && s.disconnectedAt && now - s.disconnectedAt > RECONNECT_GRACE_MS) {
        return this.end('disconnected');
      }
    }
    if (now - this.lastActivity > IDLE_EXPIRE_MS) this.end('expired');
  }

  end(reason: EndReason) {
    if (this.ended) return;
    this.ended = true;
    this.hooks.ended(this, reason);
  }
}
