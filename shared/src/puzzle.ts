/**
 * The cooperative puzzle.
 *
 *  1. "bridge"   Each stranger starts on their own little island. A pressure
 *                plate on each island makes both bridges reach out, but they
 *                only lock when both plates are pressed at the same time.
 *  2. "light"    On the central island a beam of light leaves a lantern and
 *                must find its way to the sleeping crystal. Mirrors turn and
 *                gates sink, but each player can only touch the pieces that
 *                share their colour, and the path always needs both.
 *  3. "awaken"   The crystal drinks the light. Two touch-stones rise beside it;
 *                both strangers stand on them together for a moment.
 *  4. "complete" The little world celebrates.
 *
 * Everything here is pure so the server can run it authoritatively and the
 * tests can check every layout really needs two people.
 */

import { CELL, CRYSTAL, INTERACT_RANGE, PLATES, STONES, dist, type Role, type Vec2 } from './world.ts';

export type Stage = 'bridge' | 'light' | 'awaken' | 'complete';
export type Dir = readonly [number, number];

export interface ItemDef {
  id: string;
  kind: 'mirror' | 'gate';
  owner: Role;
  gx: number;
  gz: number;
  /** mirror: 0 = "/", 1 = "\"; gate: 0 = raised (blocks), 1 = sunk (open) */
  initial: number;
}

export interface Layout {
  id: string;
  source: { gx: number; gz: number; dir: Dir };
  items: ItemDef[];
}

export const LAYOUTS: Layout[] = [
  {
    id: 'dawn',
    source: { gx: -2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: -2, initial: 0 },
      { id: 'g1', kind: 'gate', owner: 'B', gx: -1, gz: -2, initial: 0 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 2, gz: -2, initial: 0 },
      { id: 'g2', kind: 'gate', owner: 'A', gx: 2, gz: -1, initial: 0 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 2, gz: 1, initial: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 0, gz: 1, initial: 0 },
      { id: 'm5', kind: 'mirror', owner: 'A', gx: -1, gz: 2, initial: 0 },
    ],
  },
  {
    id: 'dusk',
    source: { gx: 2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'B', gx: 2, gz: -2, initial: 1 },
      { id: 'g1', kind: 'gate', owner: 'A', gx: 1, gz: -2, initial: 0 },
      { id: 'm2', kind: 'mirror', owner: 'A', gx: -2, gz: -2, initial: 1 },
      { id: 'g2', kind: 'gate', owner: 'B', gx: -2, gz: -1, initial: 0 },
      { id: 'm3', kind: 'mirror', owner: 'B', gx: -2, gz: 1, initial: 0 },
      { id: 'm4', kind: 'mirror', owner: 'A', gx: 0, gz: 1, initial: 1 },
      { id: 'm5', kind: 'mirror', owner: 'B', gx: 1, gz: 2, initial: 1 },
    ],
  },
  {
    id: 'bloom',
    source: { gx: -3, gz: 2, dir: [1, 0] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: 2, initial: 1 },
      { id: 'g1', kind: 'gate', owner: 'B', gx: -2, gz: 1, initial: 0 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: -2, gz: -2, initial: 1 },
      { id: 'g2', kind: 'gate', owner: 'A', gx: -1, gz: -2, initial: 0 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 0, gz: -2, initial: 0 },
      { id: 'g3', kind: 'gate', owner: 'B', gx: 0, gz: -1, initial: 0 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 2, gz: 2, initial: 0 },
    ],
  },
];

export const layoutById = (id: string): Layout => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0]!;

export const gridToWorld = (gx: number, gz: number): Vec2 => ({ x: gx * CELL, z: gz * CELL });

export const itemWorld = (item: ItemDef): Vec2 => gridToWorld(item.gx, item.gz);

export interface Beam {
  /** world-space polyline [x, z] from the lantern to wherever the light ends */
  points: [number, number][];
  hit: boolean;
  /** ids of the pieces the light has touched, in order */
  touched: string[];
}

const GRID_MAX = 2;

/** Follow the light from the lantern through the mirrors and gates. */
export function traceBeam(layout: Layout, items: Record<string, number>): Beam {
  const byCell = new Map<string, ItemDef>();
  for (const it of layout.items) byCell.set(`${it.gx},${it.gz}`, it);

  let { gx, gz } = layout.source;
  let [dx, dz] = layout.source.dir;
  const start = gridToWorld(gx, gz);
  const points: [number, number][] = [[start.x, start.z]];
  const touched: string[] = [];

  for (let step = 0; step < 64; step++) {
    gx += dx;
    gz += dz;
    const w = gridToWorld(gx, gz);
    if (gx === 0 && gz === 0) {
      // stop at the crystal's skin rather than its heart
      points.push([w.x - dx * CRYSTAL.r * 0.8, w.z - dz * CRYSTAL.r * 0.8]);
      return { points, hit: true, touched };
    }
    if (Math.abs(gx) > GRID_MAX || Math.abs(gz) > GRID_MAX) {
      points.push([w.x, w.z]);
      return { points, hit: false, touched };
    }
    const it = byCell.get(`${gx},${gz}`);
    if (!it) continue;
    const state = items[it.id] ?? it.initial;
    if (it.kind === 'gate') {
      if (state === 1) {
        touched.push(it.id);
        continue;
      }
      points.push([w.x - dx * CELL * 0.18, w.z - dz * CELL * 0.18]);
      return { points, hit: false, touched };
    }
    // mirror
    touched.push(it.id);
    points.push([w.x, w.z]);
    [dx, dz] = state === 0 ? [-dz, -dx] : [dz, dx];
  }
  return { points, hit: false, touched };
}

export type BridgeState = 'retracted' | 'reaching' | 'locked';

export interface PuzzleState {
  stage: Stage;
  layoutId: string;
  round: number;
  plates: Record<Role, boolean>;
  bridge: BridgeState;
  items: Record<string, number>;
  beam: Beam;
  stones: Record<Role, boolean>;
  /** both strangers are standing on the stones; the crystal is charging */
  holding: boolean;
}

export const HOLD_MS = 1400;

export function createPuzzle(layoutId: string, round: number, bridgesOpen: boolean): PuzzleState {
  const layout = layoutById(layoutId);
  const items: Record<string, number> = {};
  for (const it of layout.items) items[it.id] = it.initial;
  return {
    stage: bridgesOpen ? 'light' : 'bridge',
    layoutId: layout.id,
    round,
    plates: { A: false, B: false },
    bridge: bridgesOpen ? 'locked' : 'retracted',
    items,
    beam: traceBeam(layout, items),
    stones: { A: false, B: false },
    holding: false,
  };
}

export const bridgesOpen = (s: PuzzleState) => s.bridge === 'locked';

export type PuzzleEvent =
  | { kind: 'plate'; role: Role; on: boolean }
  | { kind: 'bridges-lock' }
  | { kind: 'toggle'; role: Role; id: string }
  | { kind: 'beam-grow'; length: number }
  | { kind: 'awaken' }
  | { kind: 'stone'; role: Role; on: boolean }
  | { kind: 'hold'; on: boolean }
  | { kind: 'complete' };

/**
 * Re-evaluate plates and stones after someone moved.
 * Mutates `s`; returns what happened so the server can broadcast it.
 */
export function updatePresence(s: PuzzleState, positions: Record<Role, Vec2>): PuzzleEvent[] {
  const events: PuzzleEvent[] = [];
  if (s.stage === 'bridge') {
    for (const r of ['A', 'B'] as const) {
      const on = dist(positions[r], PLATES[r]) <= PLATES[r].r;
      if (on !== s.plates[r]) {
        s.plates[r] = on;
        events.push({ kind: 'plate', role: r, on });
      }
    }
    if (s.plates.A && s.plates.B) {
      s.bridge = 'locked';
      s.stage = 'light';
      events.push({ kind: 'bridges-lock' });
    } else {
      s.bridge = s.plates.A || s.plates.B ? 'reaching' : 'retracted';
    }
  }
  if (s.stage === 'awaken') {
    for (const r of ['A', 'B'] as const) {
      const on = dist(positions[r], STONES[r]) <= STONES[r].r;
      if (on !== s.stones[r]) {
        s.stones[r] = on;
        events.push({ kind: 'stone', role: r, on });
      }
    }
    const holding = s.stones.A && s.stones.B;
    if (holding !== s.holding) {
      s.holding = holding;
      events.push({ kind: 'hold', on: holding });
    }
  }
  return events;
}

export type ToggleResult = { ok: true; events: PuzzleEvent[] } | { ok: false; reason: string };

/** A player reaches out and touches one of the pieces. */
export function toggleItem(s: PuzzleState, role: Role, id: string, pos: Vec2): ToggleResult {
  if (s.stage !== 'light') return { ok: false, reason: 'not-now' };
  const layout = layoutById(s.layoutId);
  const item = layout.items.find((i) => i.id === id);
  if (!item) return { ok: false, reason: 'unknown-item' };
  if (item.owner !== role) return { ok: false, reason: 'not-yours' };
  if (dist(pos, itemWorld(item)) > INTERACT_RANGE + 0.3) return { ok: false, reason: 'too-far' };

  s.items[id] = s.items[id] === 1 ? 0 : 1;
  const before = s.beam.touched.length;
  s.beam = traceBeam(layout, s.items);
  const events: PuzzleEvent[] = [{ kind: 'toggle', role, id }];
  if (s.beam.touched.length > before) events.push({ kind: 'beam-grow', length: s.beam.touched.length });
  if (s.beam.hit) {
    s.stage = 'awaken';
    events.push({ kind: 'awaken' });
  }
  return { ok: true, events };
}

/** Called by the server's tick once both have held the stones long enough. */
export function completePuzzle(s: PuzzleState): PuzzleEvent[] {
  if (s.stage !== 'awaken' || !s.holding) return [];
  s.stage = 'complete';
  s.holding = false;
  return [{ kind: 'complete' }];
}
