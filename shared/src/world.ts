/**
 * The geometry of the little world, shared by the client (for rendering and
 * local movement prediction) and the server (for validating movement).
 *
 * Coordinates are on the XZ plane; the sand sits at y = 0.
 *
 * Each stranger arrives in their own wide valley of dunes, west (A) and east
 * (B). Between them stands an old walled courtyard with a doorway on each
 * side. Its doors only open when both strangers stand on their plates.
 */

export type Role = 'A' | 'B';
export const ROLES: readonly Role[] = ['A', 'B'];
export const other = (r: Role): Role => (r === 'A' ? 'B' : 'A');

export interface Vec2 {
  x: number;
  z: number;
}

export const CELL = 1.8;

/** The courtyard inside the ruin; its wall stands just outside this circle. */
export const CENTER = { x: 0, z: 0, r: 7.2 };
export const WALL = { inner: 7.4, outer: 8.6, height: 3.4 };

/** The walkable sand on each side: wide valleys ringed by tall dunes. */
export const VALLEYS: Record<Role, { x: number; z: number; r: number }> = {
  A: { x: -21, z: 0, r: 9 },
  B: { x: 21, z: 0, r: 9 },
};

/** Paths from each valley, through a stone gate, into the courtyard (along z = 0). */
export const DOORWAYS: Record<Role, { x0: number; x1: number; halfWidth: number; door: number }> = {
  A: { x0: -12.4, x1: -6.6, halfWidth: 1.0, door: -12.0 },
  B: { x0: 6.6, x1: 12.4, halfWidth: 1.0, door: 12.0 },
};

/** Pressure plates, one in each valley, just in front of its doorway. */
export const PLATES: Record<Role, Vec2 & { r: number }> = {
  A: { x: -14.6, z: -2.8, r: 1.05 },
  B: { x: 14.6, z: -2.8, r: 1.05 },
};

/** Touch-stones that rise beside the crystal once the light reaches it. */
export const STONES: Record<Role, Vec2 & { r: number }> = {
  A: { x: -2.1, z: 0.25, r: 0.95 },
  B: { x: 2.1, z: 0.25, r: 0.95 },
};

export const SPAWNS: Record<Role, Vec2> = {
  A: { x: -23.5, z: 2.5 },
  B: { x: 23.5, z: 2.5 },
};

/** Where players stand at the start of a later round (doors already open). */
export const ROUND_SPAWNS: Record<Role, Vec2> = {
  A: { x: -5.6, z: 1.2 },
  B: { x: 5.6, z: 1.2 },
};

export const CRYSTAL = { x: 0, z: 0, r: 1.05 };

export const WALK_SPEED = 4.2; // units per second
export const INTERACT_RANGE = 2.5;

const inDisc = (p: Vec2, c: { x: number; z: number; r: number }, margin = 0.35) =>
  Math.hypot(p.x - c.x, p.z - c.z) <= c.r - margin;

const inDoorway = (p: Vec2, b: { x0: number; x1: number; halfWidth: number }) =>
  p.x >= b.x0 && p.x <= b.x1 && Math.abs(p.z) <= b.halfWidth - 0.2;

/**
 * Can a player of `role` stand at `p`?  Before the doors open, each player
 * is confined to their own valley. Afterwards the courtyard joins them.
 */
export function isWalkable(p: Vec2, role: Role, bridgesOpen: boolean): boolean {
  if (Math.hypot(p.x - CRYSTAL.x, p.z - CRYSTAL.z) < CRYSTAL.r) return false;
  if (!bridgesOpen) return inDisc(p, VALLEYS[role]);
  return (
    inDisc(p, VALLEYS.A) ||
    inDisc(p, VALLEYS.B) ||
    inDisc(p, CENTER) ||
    inDoorway(p, DOORWAYS.A) ||
    inDoorway(p, DOORWAYS.B)
  );
}

export const ROCK_RADIUS = 0.78;

/**
 * Can a player step from `from` to `to`? Rocks are solid, but a player who
 * somehow ends up inside one (after lag) may always walk out of it.
 */
export function canStep(from: Vec2, to: Vec2, role: Role, bridgesOpen: boolean, rocks: readonly Vec2[] = []): boolean {
  if (!isWalkable(to, role, bridgesOpen)) return false;
  for (const r of rocks) {
    const d = Math.hypot(to.x - r.x, to.z - r.z);
    if (d < ROCK_RADIUS && d < Math.hypot(from.x - r.x, from.z - r.z) - 1e-4) return false;
  }
  return true;
}

/**
 * Move from `from` toward `to`, sliding along walls and rocks if the direct
 * step is blocked. Used for client prediction; the server only validates.
 */
export function stepToward(from: Vec2, to: Vec2, role: Role, bridgesOpen: boolean, rocks: readonly Vec2[] = []): Vec2 {
  if (canStep(from, to, role, bridgesOpen, rocks)) return to;
  const xOnly = { x: to.x, z: from.z };
  if (canStep(from, xOnly, role, bridgesOpen, rocks)) return xOnly;
  const zOnly = { x: from.x, z: to.z };
  if (canStep(from, zOnly, role, bridgesOpen, rocks)) return zOnly;
  return from;
}

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
