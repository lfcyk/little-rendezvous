/**
 * The cooperative puzzle.
 *
 *  1. "bridge"   Each stranger starts on their own little island. A pressure
 *                plate on each island makes both bridges reach out, but they
 *                only lock when both plates are pressed at the same time.
 *  2. "light"    On the central island a beam of light leaves a lantern and
 *                must find its way to the sleeping crystal. It is guided by
 *                pieces, some of which only one stranger can touch:
 *                  mirror  turn it (owner only)
 *                  gate    sinks to let light through; either touched by its
 *                          owner, or driven by a signal from…
 *                  lever   flip it (owner only); it stays where you leave it
 *                  button  press it (owner only); buttons that share a group
 *                          must be pressed within a moment of each other,
 *                          and then whatever they drive stays open
 *                  plate   a floor button, held down by anyone standing on
 *                          it, or by a rock
 *                  rock    anyone can push it one cell, away from where they
 *                          stand; it blocks light and weighs down plates
 *                  shard   a little crystal that drinks the light; once lit
 *                          it stays awake and drives whatever it is wired to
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
export type ItemKind = 'mirror' | 'gate' | 'lever' | 'button' | 'plate' | 'rock' | 'shard';

export interface ItemDef {
  id: string;
  kind: ItemKind;
  /** who may touch it; plates, rocks and signal-driven gates belong to nobody */
  owner?: Role;
  /** starting cell (rocks move from here) */
  gx: number;
  gz: number;
  /** mirror: 0 = "/", 1 = "\"; owned gate: 1 = open; lever: 1 = flipped */
  initial?: number;
  /** gate: id of the lever, plate, shard or button group that opens it */
  signal?: string;
  /** gate: open when the signal is *off* */
  invert?: boolean;
  /** button: buttons sharing a group must be pressed together */
  group?: string;
}

export interface Layout {
  id: string;
  /** 1 gentle, 2 a little tricky, 3 hard: a first meeting starts gentle */
  difficulty: 1 | 2 | 3;
  source: { gx: number; gz: number; dir: Dir };
  items: ItemDef[];
}

/** How close (ms) the buttons of one group must be pressed together. */
export const BUTTON_WINDOW_MS = 1600;
/** A player this close to a floor plate's centre holds it down. */
export const FLOOR_RADIUS = 0.85;
export const PUSH_RANGE = 2.4;

export const LAYOUTS: Layout[] = [
  {
    // mirrors and gates, each touched by their owner
    id: 'dawn',
    difficulty: 1,
    source: { gx: -2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: -2, initial: 0 },
      { id: 'g1', kind: 'gate', owner: 'B', gx: -1, gz: -2 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 2, gz: -2, initial: 0 },
      { id: 'g2', kind: 'gate', owner: 'A', gx: 2, gz: -1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 2, gz: 1, initial: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 0, gz: 1, initial: 0 },
      { id: 'm5', kind: 'mirror', owner: 'A', gx: -1, gz: 2, initial: 0 },
    ],
  },
  {
    // a lever across the island, a floor button, and a rock in the way
    id: 'hearth',
    difficulty: 2,
    source: { gx: -2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: -2, initial: 0 },
      { id: 'g1', kind: 'gate', gx: -1, gz: -2, signal: 'l1' },
      { id: 'l1', kind: 'lever', owner: 'B', gx: 0, gz: -3 },
      { id: 'r2', kind: 'rock', gx: 1, gz: -2 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 2, gz: -2, initial: 0 },
      { id: 'g2', kind: 'gate', gx: 2, gz: -1, signal: 'p1' },
      { id: 'p1', kind: 'plate', gx: -2, gz: 0 },
      { id: 'r1', kind: 'rock', gx: -2, gz: 2 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 2, gz: 1, initial: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 0, gz: 1, initial: 0 },
    ],
  },
  {
    id: 'dusk',
    difficulty: 1,
    source: { gx: 2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'B', gx: 2, gz: -2, initial: 1 },
      { id: 'g1', kind: 'gate', owner: 'A', gx: 1, gz: -2 },
      { id: 'm2', kind: 'mirror', owner: 'A', gx: -2, gz: -2, initial: 1 },
      { id: 'g2', kind: 'gate', owner: 'B', gx: -2, gz: -1 },
      { id: 'm3', kind: 'mirror', owner: 'B', gx: -2, gz: 1, initial: 0 },
      { id: 'm4', kind: 'mirror', owner: 'A', gx: 0, gz: 1, initial: 1 },
      { id: 'm5', kind: 'mirror', owner: 'B', gx: 1, gz: 2, initial: 1 },
    ],
  },
  {
    // two buttons far apart that must be pressed together, a lever, a rock
    id: 'chime',
    difficulty: 2,
    source: { gx: 2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'B', gx: 2, gz: -2, initial: 1 },
      { id: 'g1', kind: 'gate', gx: 1, gz: -2, signal: 'bell' },
      { id: 'b1', kind: 'button', owner: 'A', gx: -1, gz: -3, group: 'bell' },
      { id: 'b2', kind: 'button', owner: 'B', gx: 3, gz: -1, group: 'bell' },
      { id: 'm2', kind: 'mirror', owner: 'A', gx: -2, gz: -2, initial: 1 },
      { id: 'g2', kind: 'gate', gx: -2, gz: -1, signal: 'l1' },
      { id: 'l1', kind: 'lever', owner: 'B', gx: -3, gz: -1 },
      { id: 'm3', kind: 'mirror', owner: 'B', gx: -2, gz: 1, initial: 0 },
      { id: 'r1', kind: 'rock', gx: -1, gz: 1 },
      { id: 'm4', kind: 'mirror', owner: 'A', gx: 0, gz: 1, initial: 1 },
    ],
  },
  {
    id: 'bloom',
    difficulty: 1,
    source: { gx: -3, gz: 2, dir: [1, 0] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: 2, initial: 1 },
      { id: 'g1', kind: 'gate', owner: 'B', gx: -2, gz: 1 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: -2, gz: -2, initial: 1 },
      { id: 'g2', kind: 'gate', owner: 'A', gx: -1, gz: -2 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 0, gz: -2, initial: 0 },
      { id: 'g3', kind: 'gate', owner: 'B', gx: 0, gz: -1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 2, gz: 2, initial: 0 },
    ],
  },
  {
    // three floor buttons and only two of you: rocks have to help
    id: 'quarry',
    difficulty: 3,
    source: { gx: -3, gz: 2, dir: [1, 0] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: 2, initial: 1 },
      { id: 'g1', kind: 'gate', gx: -2, gz: 1, signal: 'p1' },
      { id: 'p1', kind: 'plate', gx: 1, gz: 2 },
      { id: 'r1', kind: 'rock', gx: 0, gz: 2 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: -2, gz: -2, initial: 1 },
      { id: 'g2', kind: 'gate', gx: -1, gz: -2, signal: 'p2' },
      { id: 'p2', kind: 'plate', gx: 2, gz: 1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 0, gz: -2, initial: 0 },
      { id: 'g3', kind: 'gate', gx: 0, gz: -1, signal: 'p3' },
      { id: 'p3', kind: 'plate', gx: -1, gz: 2 },
      { id: 'r2', kind: 'rock', gx: 2, gz: 2 },
      { id: 'l1', kind: 'lever', owner: 'A', gx: 2, gz: -2 },
      { id: 'g4', kind: 'gate', gx: 1, gz: -2, signal: 'l1', invert: true },
    ],
  },
  {
    // gentle: mirrors and gates, with one mirror that leads nowhere
    id: 'ember',
    difficulty: 1,
    source: { gx: -2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: 1 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: -1, gz: 1, initial: 1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: -1, gz: -1 },
      { id: 'm4', kind: 'mirror', owner: 'A', gx: 2, gz: -1 },
      { id: 'm5', kind: 'mirror', owner: 'B', gx: 2, gz: 1, initial: 1 },
      { id: 'm6', kind: 'mirror', owner: 'B', gx: 0, gz: 1 },
      { id: 'g1', kind: 'gate', owner: 'B', gx: -2, gz: -2 },
      { id: 'g2', kind: 'gate', owner: 'B', gx: 1, gz: -1 },
      { id: 'm7', kind: 'mirror', owner: 'B', gx: 0, gz: 2 },
    ],
  },
  {
    // a rock sits in the light's road, and a lever across the courtyard
    id: 'drift',
    difficulty: 2,
    source: { gx: -2, gz: -3, dir: [0, 1] },
    items: [
      { id: 'g1', kind: 'gate', owner: 'B', gx: -2, gz: -2 },
      { id: 'r1', kind: 'rock', gx: -2, gz: -1 },
      { id: 'g2', kind: 'gate', gx: -2, gz: 0, signal: 'l1' },
      { id: 'l1', kind: 'lever', owner: 'A', gx: 1, gz: -3 },
      { id: 'm1', kind: 'mirror', owner: 'B', gx: -2, gz: 2 },
      { id: 'm2', kind: 'mirror', owner: 'A', gx: -1, gz: 2, initial: 1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: -1, gz: -1, initial: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 0, gz: -1 },
    ],
  },
  {
    // a long winding path, a lever and one mirror that leads nowhere
    id: 'lattice',
    difficulty: 2,
    source: { gx: -2, gz: 3, dir: [0, -1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: 2, initial: 1 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 0, gz: 2, initial: 1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 0, gz: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: -2, gz: 1 },
      { id: 'm5', kind: 'mirror', owner: 'A', gx: -2, gz: -1, initial: 1 },
      { id: 'm6', kind: 'mirror', owner: 'B', gx: 0, gz: -1 },
      { id: 'g1', kind: 'gate', owner: 'B', gx: -1, gz: -1 },
      { id: 'l2', kind: 'lever', owner: 'B', gx: 1, gz: -3 },
      { id: 'g2', kind: 'gate', gx: -1, gz: 2, signal: 'l2' },
      { id: 'm7', kind: 'mirror', owner: 'B', gx: 0, gz: -2 },
    ],
  },
  {
    // buttons pressed together, and more floor buttons than people
    id: 'tide',
    difficulty: 3,
    source: { gx: -2, gz: 3, dir: [0, -1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -2, gz: 2, initial: 1 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 0, gz: 2, initial: 1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 0, gz: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: -2, gz: 1 },
      { id: 'm5', kind: 'mirror', owner: 'A', gx: -2, gz: -1, initial: 1 },
      { id: 'm6', kind: 'mirror', owner: 'B', gx: 0, gz: -1 },
      { id: 'b1a', kind: 'button', owner: 'A', gx: -3, gz: -1, group: 'bell1' },
      { id: 'b1b', kind: 'button', owner: 'B', gx: -1, gz: 3, group: 'bell1' },
      { id: 'g1', kind: 'gate', gx: -1, gz: -1, signal: 'bell1' },
      { id: 'p2', kind: 'plate', gx: 2, gz: -1 },
      { id: 'g2', kind: 'gate', gx: -1, gz: 1, signal: 'p2' },
      { id: 'r2', kind: 'rock', gx: 1, gz: -2 },
      { id: 'p3', kind: 'plate', gx: 1, gz: -1 },
      { id: 'g3', kind: 'gate', gx: -1, gz: 2, signal: 'p3' },
      { id: 'r3', kind: 'rock', gx: 1, gz: 1 },
      { id: 'p4', kind: 'plate', gx: 2, gz: 2 },
      { id: 'g4', kind: 'gate', gx: -2, gz: 0, signal: 'p4' },
    ],
  },
  {
    // first wake the shard with a detour, then turn the light home
    id: 'glimmer',
    difficulty: 2,
    source: { gx: -1, gz: 3, dir: [0, -1] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: -1, gz: 2, initial: 1 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 0, gz: 2, initial: 1 },
      { id: 'm3', kind: 'mirror', owner: 'A', gx: 0, gz: 1 },
      { id: 'm4', kind: 'mirror', owner: 'B', gx: 2, gz: 1, initial: 1 },
      { id: 'm5', kind: 'mirror', owner: 'A', gx: 2, gz: -1 },
      { id: 'm6', kind: 'mirror', owner: 'B', gx: 0, gz: -1, initial: 1 },
      { id: 's1', kind: 'shard', gx: -2, gz: 1 },
      { id: 'g1', kind: 'gate', gx: 1, gz: -1, signal: 's1' },
      { id: 'g2', kind: 'gate', owner: 'A', gx: 1, gz: 1 },
    ],
  },
  {
    // someone stands on a floor button so the light can wake the shard
    id: 'lumen',
    difficulty: 3,
    source: { gx: 3, gz: -1, dir: [-1, 0] },
    items: [
      { id: 'm1', kind: 'mirror', owner: 'A', gx: 1, gz: -1, initial: 1 },
      { id: 'm2', kind: 'mirror', owner: 'B', gx: 1, gz: -2 },
      { id: 'm3', kind: 'mirror', owner: 'B', gx: -1, gz: -2, initial: 1 },
      { id: 'm4', kind: 'mirror', owner: 'A', gx: -1, gz: 1 },
      { id: 'm5', kind: 'mirror', owner: 'B', gx: 0, gz: 1, initial: 1 },
      { id: 's1', kind: 'shard', gx: 1, gz: 2 },
      { id: 'g1', kind: 'gate', gx: 0, gz: -2, signal: 's1' },
      { id: 'l2', kind: 'lever', owner: 'B', gx: 2, gz: -2 },
      { id: 'g2', kind: 'gate', gx: -1, gz: -1, signal: 'l2' },
      { id: 'p3', kind: 'plate', gx: 0, gz: -1 },
      { id: 'g3', kind: 'gate', gx: 2, gz: -1, signal: 'p3' },
      { id: 'r3', kind: 'rock', gx: -2, gz: -1 },
    ],
  },
];

/**
 * Choose the layout for a round: a first meeting starts gentle, and each
 * "one more adventure" gets a little harder, without repeating a layout
 * until every one in the pool has been played.
 */
export function pickLayout(pool: readonly Layout[], round: number, played: readonly string[], rand: () => number = Math.random): Layout {
  const want = Math.min(3, round + 1);
  let fresh = pool.filter((l) => !played.includes(l.id));
  if (!fresh.length) fresh = pool.filter((l) => l.id !== played.at(-1));
  if (!fresh.length) fresh = [...pool];
  const gap = (l: Layout) => Math.abs(l.difficulty - want);
  const best = Math.min(...fresh.map(gap));
  const choices = fresh.filter((l) => gap(l) === best);
  return choices[Math.floor(rand() * choices.length)] ?? choices[0]!;
}

export const layoutById = (id: string): Layout => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0]!;

export const gridToWorld = (gx: number, gz: number): Vec2 => ({ x: gx * CELL, z: gz * CELL });

/** Where a piece is now (rocks move; everything else stays put). */
export function itemWorld(item: ItemDef, s?: Pick<PuzzleState, 'rocks'>): Vec2 {
  const r = item.kind === 'rock' ? s?.rocks[item.id] : undefined;
  return r ? gridToWorld(r.gx, r.gz) : gridToWorld(item.gx, item.gz);
}

export const rockPositions = (s: Pick<PuzzleState, 'rocks'>): Vec2[] =>
  Object.values(s.rocks).map((r) => gridToWorld(r.gx, r.gz));

export interface Beam {
  /** world-space polyline [x, z] from the lantern to wherever the light ends */
  points: [number, number][];
  hit: boolean;
  /** ids of the pieces the light has touched, in order */
  touched: string[];
  /** the shard the light ends on, if any */
  shard?: string;
}

/**
 * Light the shards: whenever the light ends on a sleeping shard it wakes and
 * stays awake, which may open a gate and send the light somewhere new.
 * Mutates `s` and returns the beam and the shards that woke, in order.
 */
export function wakeShards(layout: Layout, s: MechState): { beam: Beam; woke: string[] } {
  const woke: string[] = [];
  let beam = traceBeam(layout, s);
  while (beam.shard && !s.latched[beam.shard]) {
    s.latched[beam.shard] = true;
    woke.push(beam.shard);
    beam = traceBeam(layout, s);
  }
  return { beam, woke };
}

/** The parts of the state that decide where light goes. */
export type MechState = Pick<PuzzleState, 'items' | 'rocks' | 'floor' | 'latched'>;

/** Is the lever / plate / shard / button group with this id switched on? */
export function signalOn(layout: Layout, s: MechState, signal: string): boolean {
  const src = layout.items.find((i) => i.id === signal);
  if (src?.kind === 'lever') return s.items[signal] === 1;
  if (src?.kind === 'plate') return !!s.floor[signal];
  return !!s.latched[signal];
}

export function gateOpen(layout: Layout, s: MechState, gate: ItemDef): boolean {
  if (gate.signal) return signalOn(layout, s, gate.signal) !== !!gate.invert;
  return s.items[gate.id] === 1;
}

const GRID_MAX = 2;

/** Follow the light from the lantern through mirrors, gates and rocks. */
export function traceBeam(layout: Layout, s: MechState): Beam {
  const byCell = new Map<string, ItemDef>();
  for (const it of layout.items) if (it.kind !== 'rock' && it.kind !== 'plate') byCell.set(`${it.gx},${it.gz}`, it);
  const rockCells = new Set(Object.values(s.rocks).map((r) => `${r.gx},${r.gz}`));

  let { gx, gz } = layout.source;
  let [dx, dz] = layout.source.dir;
  const start = gridToWorld(gx, gz);
  const points: [number, number][] = [[start.x, start.z]];
  const touched: string[] = [];
  const stopBefore = (w: Vec2, k: number) => points.push([w.x - dx * CELL * k, w.z - dz * CELL * k]);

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
    if (rockCells.has(`${gx},${gz}`)) {
      stopBefore(w, 0.36);
      return { points, hit: false, touched };
    }
    const it = byCell.get(`${gx},${gz}`);
    if (!it) continue;
    if (it.kind === 'gate') {
      if (gateOpen(layout, s, it)) {
        touched.push(it.id);
        continue;
      }
      stopBefore(w, 0.18);
      return { points, hit: false, touched };
    }
    if (it.kind === 'shard') {
      touched.push(it.id);
      stopBefore(w, 0.3);
      return { points, hit: false, touched, shard: it.id };
    }
    if (it.kind === 'mirror') {
      touched.push(it.id);
      points.push([w.x, w.z]);
      [dx, dz] = (s.items[it.id] ?? 0) === 0 ? [-dz, -dx] : [dz, dx];
      continue;
    }
    // levers and buttons are solid
    stopBefore(w, 0.3);
    return { points, hit: false, touched };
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
  /** mirrors, owned gates and levers */
  items: Record<string, number>;
  rocks: Record<string, { gx: number; gz: number }>;
  /** floor buttons currently held down */
  floor: Record<string, boolean>;
  /** button groups that have been pressed together */
  latched: Record<string, boolean>;
  /** last press time (server clock, ms) of each button */
  pressed: Record<string, number>;
  beam: Beam;
  stones: Record<Role, boolean>;
  /** both strangers are standing on the stones; the crystal is charging */
  holding: boolean;
}

export const HOLD_MS = 1400;

export function createPuzzle(layoutId: string, round: number, bridgesOpen: boolean): PuzzleState {
  const layout = layoutById(layoutId);
  const items: Record<string, number> = {};
  const rocks: PuzzleState['rocks'] = {};
  const floor: Record<string, boolean> = {};
  for (const it of layout.items) {
    if (it.kind === 'mirror' || it.kind === 'lever' || (it.kind === 'gate' && !it.signal)) items[it.id] = it.initial ?? 0;
    if (it.kind === 'rock') rocks[it.id] = { gx: it.gx, gz: it.gz };
    if (it.kind === 'plate') floor[it.id] = false;
  }
  const s: PuzzleState = {
    stage: bridgesOpen ? 'light' : 'bridge',
    layoutId: layout.id,
    round,
    plates: { A: false, B: false },
    bridge: bridgesOpen ? 'locked' : 'retracted',
    items,
    rocks,
    floor,
    latched: {},
    pressed: {},
    beam: { points: [], hit: false, touched: [] },
    stones: { A: false, B: false },
    holding: false,
  };
  for (const it of layout.items) if (it.kind === 'plate') s.floor[it.id] = rockOn(s, it);
  s.beam = wakeShards(layout, s).beam;
  return s;
}

export const bridgesOpen = (s: PuzzleState) => s.bridge === 'locked';

export type PuzzleEvent =
  | { kind: 'plate'; role: Role; on: boolean }
  | { kind: 'bridges-lock' }
  | { kind: 'toggle'; role: Role; id: string }
  | { kind: 'press'; role: Role; id: string }
  | { kind: 'latch'; id: string }
  | { kind: 'push'; role: Role; id: string }
  | { kind: 'floor'; id: string; on: boolean }
  | { kind: 'beam-grow'; length: number }
  | { kind: 'awaken' }
  | { kind: 'stone'; role: Role; on: boolean }
  | { kind: 'hold'; on: boolean }
  | { kind: 'complete' };

const rockOn = (s: Pick<PuzzleState, 'rocks'>, plate: ItemDef) =>
  Object.values(s.rocks).some((r) => r.gx === plate.gx && r.gz === plate.gz);

/** Recompute which floor buttons are held, by rocks or by people. */
function updateFloor(s: PuzzleState, layout: Layout, positions: Record<Role, Vec2>, events: PuzzleEvent[]) {
  for (const p of layout.items) {
    if (p.kind !== 'plate') continue;
    const w = itemWorld(p);
    const on = rockOn(s, p) || dist(positions.A, w) <= FLOOR_RADIUS || dist(positions.B, w) <= FLOOR_RADIUS;
    if (on !== !!s.floor[p.id]) {
      s.floor[p.id] = on;
      events.push({ kind: 'floor', id: p.id, on });
    }
  }
}

/** Re-trace the light; wake the crystal if it arrives. */
function relight(s: PuzzleState, layout: Layout, events: PuzzleEvent[]) {
  const before = s.beam.touched.length;
  const { beam, woke } = wakeShards(layout, s);
  for (const id of woke) events.push({ kind: 'latch', id });
  s.beam = beam;
  if (s.beam.touched.length > before) events.push({ kind: 'beam-grow', length: s.beam.touched.length });
  if (s.beam.hit && s.stage === 'light') {
    s.stage = 'awaken';
    events.push({ kind: 'awaken' });
  }
}

/**
 * Re-evaluate plates, floor buttons and stones after someone moved.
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
  if (s.stage === 'light') {
    const layout = layoutById(s.layoutId);
    const n = events.length;
    updateFloor(s, layout, positions, events);
    if (events.length > n) relight(s, layout, events);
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

/** Cells a rock may never be pushed into: the crystal, the stones' cells and the bridge landings. */
const FORBIDDEN = new Set(['0,0', '1,0', '-1,0', '3,0', '-3,0']);

/** Where a rock would end up if pushed one cell in `dir`, or null if it can't move. */
export function pushTarget(layout: Layout, s: Pick<PuzzleState, 'rocks'>, rockId: string, dir: Dir): { gx: number; gz: number } | null {
  const r = s.rocks[rockId];
  if (!r) return null;
  const gx = r.gx + dir[0];
  const gz = r.gz + dir[1];
  if (Math.abs(gx) > 3 || Math.abs(gz) > 3 || Math.hypot(gx, gz) * CELL > 6.0) return null;
  if (FORBIDDEN.has(`${gx},${gz}`)) return null;
  if (layout.source.gx === gx && layout.source.gz === gz) return null;
  if (layout.items.some((i) => i.kind !== 'plate' && i.kind !== 'rock' && i.gx === gx && i.gz === gz)) return null;
  if (Object.entries(s.rocks).some(([id, o]) => id !== rockId && o.gx === gx && o.gz === gz)) return null;
  return { gx, gz };
}

/** The direction a player at `pos` pushes a rock at `rock`: straight away from them. */
export function pushDir(pos: Vec2, rock: Vec2): Dir | null {
  const dx = rock.x - pos.x;
  const dz = rock.z - pos.z;
  if (Math.hypot(dx, dz) < 0.35) return null;
  return Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
}

export type InteractResult = { ok: true; events: PuzzleEvent[] } | { ok: false; reason: string };

/** A player reaches out and touches, flips, presses or pushes a piece. */
export function interact(s: PuzzleState, role: Role, id: string, positions: Record<Role, Vec2>, now: number): InteractResult {
  if (s.stage !== 'light') return { ok: false, reason: 'not-now' };
  const layout = layoutById(s.layoutId);
  const item = layout.items.find((i) => i.id === id);
  if (!item) return { ok: false, reason: 'unknown-item' };
  const pos = positions[role];
  const where = itemWorld(item, s);
  const events: PuzzleEvent[] = [];

  if (item.kind === 'rock') {
    if (dist(pos, where) > PUSH_RANGE) return { ok: false, reason: 'too-far' };
    const dir = pushDir(pos, where);
    const to = dir && pushTarget(layout, s, id, dir);
    if (!to) return { ok: false, reason: 'stuck' };
    const tw = gridToWorld(to.gx, to.gz);
    const other = positions[role === 'A' ? 'B' : 'A'];
    if (dist(other, tw) < 0.95) return { ok: false, reason: 'someone-there' };
    s.rocks[id] = to;
    events.push({ kind: 'push', role, id });
    updateFloor(s, layout, positions, events);
    relight(s, layout, events);
    return { ok: true, events };
  }

  if (item.kind === 'plate') return { ok: false, reason: 'step-on-it' };
  if (item.kind === 'shard') return { ok: false, reason: 'needs-light' };
  if (item.kind === 'gate' && item.signal) return { ok: false, reason: 'driven-elsewhere' };
  if (item.owner !== role) return { ok: false, reason: 'not-yours' };
  if (dist(pos, where) > INTERACT_RANGE + 0.3) return { ok: false, reason: 'too-far' };

  if (item.kind === 'button') {
    s.pressed[id] = now;
    events.push({ kind: 'press', role, id });
    const group = item.group ?? id;
    const members = layout.items.filter((i) => i.kind === 'button' && (i.group ?? i.id) === group);
    if (!s.latched[group] && members.every((m) => now - (s.pressed[m.id] ?? -Infinity) <= BUTTON_WINDOW_MS)) {
      s.latched[group] = true;
      events.push({ kind: 'latch', id: group });
    }
  } else {
    s.items[id] = s.items[id] === 1 ? 0 : 1;
    events.push({ kind: 'toggle', role, id });
  }
  relight(s, layout, events);
  return { ok: true, events };
}

/** Called by the server's tick once both have held the stones long enough. */
export function completePuzzle(s: PuzzleState): PuzzleEvent[] {
  if (s.stage !== 'awaken' || !s.holding) return [];
  s.stage = 'complete';
  s.holding = false;
  return [{ kind: 'complete' }];
}
