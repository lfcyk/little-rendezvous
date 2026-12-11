/**
 * Messages exchanged over the WebSocket. Every message is a JSON object with a
 * `t` (type) field. There is deliberately no way to send text to the other
 * player: strangers communicate only through what they do in the world.
 */
import type { PuzzleState } from './puzzle.ts';
import type { Role } from './world.ts';

export interface Friend {
  id: string;
  name: string;
  online: boolean;
  busy: boolean;
}

export interface Pose {
  x: number;
  z: number;
  ry: number;
}

export interface SessionView {
  id: string;
  role: Role;
  partner: { connected: boolean; /** only known when you are already friends */ name: string | null; friendId: string | null };
  puzzle: PuzzleState;
  poses: Record<Role, Pose>;
  resumed: boolean;
  /** choices after completing */
  choices: ChoiceView;
}

export interface ChoiceView {
  friendOffered: boolean;
  again: boolean;
  partnerWantsAgain: boolean;
  friends: boolean;
}

export type ChoiceKind = 'friend' | 'again' | 'goodbye';

export type EndReason = 'goodbye' | 'left' | 'disconnected' | 'expired';

export type FxKind =
  | 'plate'
  | 'bridges-lock'
  | 'toggle'
  | 'press'
  | 'latch'
  | 'push'
  | 'floor'
  | 'beam-grow'
  | 'awaken'
  | 'stone'
  | 'hold'
  | 'complete'
  | 'refused';

export type ClientMsg =
  | { t: 'hello'; token?: string }
  | { t: 'queue.join' }
  | { t: 'queue.leave' }
  | { t: 'move'; x: number; z: number; ry: number }
  | { t: 'interact'; id: string; seq: number }
  | { t: 'choice'; kind: ChoiceKind }
  | { t: 'leave' }
  | { t: 'rename'; name: string }
  | { t: 'friend.invite'; friendId: string }
  | { t: 'friend.remove'; friendId: string }
  | { t: 'invite.respond'; inviteId: string; accept: boolean }
  | { t: 'invite.cancel' };

export type InviteStatus = 'sent' | 'declined' | 'expired' | 'busy' | 'offline' | 'cancelled';

export type ServerMsg =
  | { t: 'welcome'; user: { id: string; name: string; token: string }; friends: Friend[] }
  | { t: 'queue'; searching: boolean }
  | { t: 'match'; session: SessionView }
  | { t: 'state'; puzzle: PuzzleState }
  | { t: 'peer'; x: number; z: number; ry: number }
  | { t: 'correct'; x: number; z: number }
  | { t: 'fx'; kind: FxKind; role?: Role; id?: string; on?: boolean }
  | { t: 'partner'; connected: boolean }
  | { t: 'choices'; choices: ChoiceView }
  | { t: 'friendship'; friend: Friend }
  | { t: 'session.end'; reason: EndReason; friend: Friend | null }
  | { t: 'friends'; list: Friend[] }
  | { t: 'renamed'; name: string }
  | { t: 'invite.received'; inviteId: string; from: Friend }
  | { t: 'invite.update'; inviteId: string; status: InviteStatus; friendName?: string }
  | { t: 'invite.gone'; inviteId: string }
  | { t: 'kicked' }
  | { t: 'error'; message: string };

export const MAX_NAME = 28;
