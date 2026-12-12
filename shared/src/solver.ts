/**
 * A breadth-first solver over everything the strangers can do to a layout:
 * turn and flip what they own, press button groups, push rocks, and stand on
 * floor buttons (for a moment, to wake a shard, or at the very end). Used by the tests to prove every layout is solvable together
 * and impossible alone.
 */
import { createPuzzle, gridToWorld, layoutById, pushTarget, traceBeam, wakeShards, type Dir, type Layout, type MechState } from './puzzle.ts';
import type { Role } from './world.ts';

export type Action =
  | { type: 'toggle'; id: string; role: Role }
  | { type: 'press'; group: string }
  | { type: 'push'; id: string; dir: Dir }
  /** stand on these floor buttons for a moment, until a shard wakes */
  | { type: 'hold'; plates: string[] };

export interface Plan {
  actions: Action[];
  /** floor buttons people must be standing on at the end */
  standOn: string[];
}

const DIRS: Dir[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function subsets<T>(xs: T[], max: number): T[][] {
  const out: T[][] = [[]];
  for (const x of xs) {
    for (const s of out.slice()) if (s.length < max) out.push([...s, x]);
  }
  return out;
}

/** Which floor buttons, held by up to `people` players, would let the light through? */
function hitWith(layout: Layout, s: MechState, people: number): string[] | null {
  const free = layout.items.filter((i) => i.kind === 'plate' && !s.floor[i.id]).map((i) => i.id);
  for (const held of subsets(free, people)) {
    const floor = { ...s.floor };
    for (const id of held) floor[id] = true;
    if (traceBeam(layout, { ...s, floor }).hit) return held;
  }
  return null;
}

const keyOf = (s: MechState) => JSON.stringify([s.items, s.rocks, s.latched]);

export function solve(layoutId: string, roles: Role[], start?: MechState): Plan | null {
  const layout = layoutById(layoutId);
  const people = roles.length;
  const init = start ?? createPuzzle(layoutId, 0, true);
  const first: MechState = structuredClone({ items: init.items, rocks: init.rocks, floor: init.floor, latched: init.latched });
  const queue: { s: MechState; actions: Action[] }[] = [{ s: first, actions: [] }];
  const seen = new Set([keyOf(first)]);

  while (queue.length) {
    const { s, actions } = queue.shift()!;
    const held = hitWith(layout, s, people);
    if (held) return { actions, standOn: held };

    const next: { s: MechState; a: Action }[] = [];
    for (const it of layout.items) {
      if ((it.kind === 'mirror' || it.kind === 'lever' || (it.kind === 'gate' && !it.signal)) && it.owner && roles.includes(it.owner)) {
        const n = structuredClone(s);
        n.items[it.id] = n.items[it.id] === 1 ? 0 : 1;
        next.push({ s: n, a: { type: 'toggle', id: it.id, role: it.owner } });
      }
      if (it.kind === 'rock') {
        for (const dir of DIRS) {
          const to = pushTarget(layout, s, it.id, dir);
          if (!to) continue;
          const n = structuredClone(s);
          n.rocks[it.id] = to;
          for (const p of layout.items) {
            if (p.kind === 'plate') n.floor[p.id] = Object.values(n.rocks).some((r) => r.gx === p.gx && r.gz === p.gz);
          }
          next.push({ s: n, a: { type: 'push', id: it.id, dir } });
        }
      }
    }
    // people standing on floor buttons for a moment, just long enough to wake a shard
    if (layout.items.some((i) => i.kind === 'shard')) {
      const free = layout.items.filter((i) => i.kind === 'plate' && !s.floor[i.id]).map((i) => i.id);
      for (const held of subsets(free, people)) {
        if (!held.length) continue;
        const n = structuredClone(s);
        for (const id of held) n.floor[id] = true;
        if (!wakeShards(layout, n).woke.length) continue;
        for (const id of held) n.floor[id] = false;
        next.push({ s: n, a: { type: 'hold', plates: held } });
      }
    }
    const groups = new Map<string, Role[]>();
    for (const b of layout.items) if (b.kind === 'button') groups.set(b.group ?? b.id, [...(groups.get(b.group ?? b.id) ?? []), b.owner!]);
    for (const [group, owners] of groups) {
      if (s.latched[group] || !owners.every((o) => roles.includes(o))) continue;
      const n = structuredClone(s);
      n.latched[group] = true;
      next.push({ s: n, a: { type: 'press', group } });
    }

    for (const { s: n, a } of next) {
      wakeShards(layout, n);
      const k = keyOf(n);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ s: n, actions: [...actions, a] });
    }
  }
  return null;
}

/** Where to stand to push a rock (currently at gx,gz) in `dir`. */
export function pushStance(gx: number, gz: number, dir: Dir) {
  const w = gridToWorld(gx, gz);
  return { x: w.x - dir[0] * 1.35, z: w.z - dir[1] * 1.35 };
}
