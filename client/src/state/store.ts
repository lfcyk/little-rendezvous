import { create } from 'zustand';
import type {
  ChoiceKind,
  ChoiceView,
  ClientMsg,
  EndReason,
  Friend,
  InviteStatus,
  PuzzleState,
  ServerMsg,
  SessionView,
} from '@lr/shared';
import { Connection } from '../net/connection.ts';
import { fxBus } from './bus.ts';
import { applyMatch, rt } from '../game/runtime.ts';
import { sound } from '../audio/sound.ts';

export type Screen = 'landing' | 'searching' | 'game';

export interface Ending {
  reason: EndReason;
  friend: Friend | null;
  byMe: boolean;
}

interface State {
  connected: boolean;
  me: { id: string; name: string } | null;
  friends: Friend[];
  screen: Screen;
  session: SessionView | null;
  puzzle: PuzzleState | null;
  partnerConnected: boolean;
  partnerName: string | null;
  choices: ChoiceView | null;
  /** set once the celebration has played and the choices may appear */
  showChoices: boolean;
  newFriend: Friend | null;
  ending: Ending | null;
  invites: { inviteId: string; from: Friend }[];
  outgoing: { inviteId: string; status: InviteStatus; friendId: string } | null;
  kicked: boolean;
  muted: boolean;
  saidGoodbye: boolean;

  findSomeone(): void;
  cancelSearch(): void;
  choose(kind: ChoiceKind): void;
  leaveSession(): void;
  goHome(): void;
  rename(name: string): void;
  inviteFriend(friendId: string): void;
  cancelInvite(): void;
  respondInvite(inviteId: string, accept: boolean): void;
  removeFriend(friendId: string): void;
  setMuted(m: boolean): void;
  setShowChoices(v: boolean): void;
  send(msg: ClientMsg): void;
}

let conn: Connection;

export const useStore = create<State>((set, get) => ({
  connected: false,
  me: null,
  friends: [],
  screen: 'landing',
  session: null,
  puzzle: null,
  partnerConnected: true,
  partnerName: null,
  choices: null,
  showChoices: false,
  newFriend: null,
  ending: null,
  invites: [],
  outgoing: null,
  kicked: false,
  muted: localStorage.getItem('lr.muted') === '1',
  saidGoodbye: false,

  send: (msg) => conn.send(msg),

  findSomeone() {
    sound.unlock();
    set({ screen: 'searching', ending: null, session: null, newFriend: null, saidGoodbye: false });
    conn.send({ t: 'queue.join' });
  },
  cancelSearch() {
    conn.send({ t: 'queue.leave' });
    set({ screen: 'landing' });
  },
  choose(kind) {
    if (kind === 'goodbye') set({ saidGoodbye: true });
    conn.send({ t: 'choice', kind });
  },
  leaveSession() {
    set({ saidGoodbye: true });
    conn.send({ t: 'leave' });
  },
  goHome() {
    set({ screen: 'landing', session: null, puzzle: null, ending: null, newFriend: null, showChoices: false });
  },
  rename(name) {
    conn.send({ t: 'rename', name });
  },
  inviteFriend(friendId) {
    sound.unlock();
    set({ outgoing: { inviteId: '', status: 'sent', friendId } });
    conn.send({ t: 'friend.invite', friendId });
  },
  cancelInvite() {
    conn.send({ t: 'invite.cancel' });
    set({ outgoing: null });
  },
  respondInvite(inviteId, accept) {
    sound.unlock();
    conn.send({ t: 'invite.respond', inviteId, accept });
    set({ invites: get().invites.filter((i) => i.inviteId !== inviteId) });
  },
  removeFriend(friendId) {
    conn.send({ t: 'friend.remove', friendId });
  },
  setMuted(m) {
    localStorage.setItem('lr.muted', m ? '1' : '0');
    sound.setMuted(m);
    set({ muted: m });
  },
  setShowChoices(v) {
    set({ showChoices: v });
  },
}));

function handle(msg: ServerMsg) {
  const set = useStore.setState;
  const get = useStore.getState;
  switch (msg.t) {
    case 'welcome':
      set({ me: { id: msg.user.id, name: msg.user.name }, friends: msg.friends, kicked: false });
      // after a reconnect, quietly rejoin the queue we were waiting in
      if (get().screen === 'searching') conn.send({ t: 'queue.join' });
      return;
    case 'queue':
      return;
    case 'match': {
      const s = msg.session;
      applyMatch(s);
      const fresh = !s.resumed;
      set({
        screen: 'game',
        session: s,
        puzzle: s.puzzle,
        partnerConnected: s.partner.connected,
        partnerName: s.partner.name,
        choices: s.choices,
        showChoices: s.puzzle.stage === 'complete' && s.resumed,
        ending: null,
        outgoing: null,
        invites: [],
        newFriend: fresh && s.puzzle.round === 0 ? null : get().newFriend,
      });
      if (fresh) sound.meet();
      return;
    }
    case 'state':
      set({ puzzle: msg.puzzle });
      return;
    case 'peer': {
      const p = rt.peer;
      p.tx = msg.x;
      p.tz = msg.z;
      p.try = msg.ry;
      p.lastMsgAt = performance.now();
      return;
    }
    case 'correct':
      rt.local.x = msg.x;
      rt.local.z = msg.z;
      rt.target = null;
      rt.pendingInteract = null;
      return;
    case 'fx':
      if (msg.kind === 'complete') rt.celebrateAt = performance.now();
      fxBus.emit(msg);
      sound.fx(msg, rt.role);
      return;
    case 'partner':
      set({ partnerConnected: msg.connected });
      return;
    case 'choices':
      set({ choices: msg.choices });
      return;
    case 'friendship':
      sound.friendship();
      set((s) => ({
        newFriend: msg.friend,
        partnerName: msg.friend.name,
        choices: s.choices ? { ...s.choices, friends: true, friendOffered: true } : s.choices,
      }));
      return;
    case 'session.end':
      set({ ending: { reason: msg.reason, friend: msg.friend, byMe: get().saidGoodbye }, showChoices: false });
      return;
    case 'friends':
      set({ friends: msg.list });
      return;
    case 'renamed':
      set((s) => ({ me: s.me ? { ...s.me, name: msg.name } : s.me }));
      return;
    case 'invite.received':
      sound.chime(880, 0.12);
      set((s) => ({ invites: [...s.invites.filter((i) => i.from.id !== msg.from.id), { inviteId: msg.inviteId, from: msg.from }] }));
      return;
    case 'invite.update':
      set((s) => (s.outgoing ? { outgoing: { ...s.outgoing, inviteId: msg.inviteId || s.outgoing.inviteId, status: msg.status } } : {}));
      return;
    case 'invite.gone':
      set((s) => ({ invites: s.invites.filter((i) => i.inviteId !== msg.inviteId) }));
      return;
    case 'kicked':
      set({ kicked: true });
      return;
    case 'error':
      console.warn('[server]', msg.message);
      return;
  }
}

conn = new Connection(handle, (connected) => useStore.setState({ connected }));
conn.start();
sound.setMuted(useStore.getState().muted);

export const sendMsg = (m: ClientMsg) => conn.send(m);

if (import.meta.env.DEV) (window as unknown as { __store: typeof useStore }).__store = useStore;
