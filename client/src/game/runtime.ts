import type { Role, SessionView, Vec2 } from '@lr/shared';

/**
 * Per-frame mutable game state. Kept outside React so 60fps movement never
 * triggers re-renders; components read it inside useFrame.
 */
export const rt = {
  role: 'A' as Role,
  sessionId: '',
  local: { x: 0, z: 0, ry: 0 },
  moving: false,
  lastInputAt: 0,
  target: null as Vec2 | null,
  pendingInteract: null as string | null,
  /** for rocks: where to stand before pushing */
  pendingStance: null as Vec2 | null,
  keys: new Set<string>(),
  /** the camera's yaw, so the keys walk the way the screen faces */
  camYaw: 0,
  peer: { x: 0, z: 0, ry: 0, tx: 0, tz: 0, try: 0, moving: false, lastMsgAt: 0 },
  seq: 0,
  /** performance.now() when the current round started / the celebration began */
  roundStartedAt: 0,
  celebrateAt: 0,
  /** local "tap" marker */
  tapAt: 0,
  tap: { x: 0, z: 0 },
};

export function applyMatch(s: SessionView) {
  const isNewSession = rt.sessionId !== s.id;
  rt.role = s.role;
  rt.sessionId = s.id;
  const me = s.poses[s.role];
  const them = s.poses[s.role === 'A' ? 'B' : 'A'];
  rt.local = { ...me };
  rt.target = null;
  rt.pendingInteract = null;
  rt.pendingStance = null;
  rt.peer = { ...rt.peer, x: them.x, z: them.z, ry: them.ry, tx: them.x, tz: them.z, try: them.ry };
  if (!s.resumed) {
    rt.roundStartedAt = performance.now();
    rt.celebrateAt = 0;
  } else if (isNewSession) {
    rt.roundStartedAt = performance.now() - 10_000;
    rt.celebrateAt = s.puzzle.stage === 'complete' ? performance.now() - 20_000 : 0;
  }
}

if (import.meta.env.DEV) (window as unknown as { __rt: typeof rt }).__rt = rt;
