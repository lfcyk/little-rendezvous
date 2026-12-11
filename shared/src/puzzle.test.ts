/**
 * Exhaustively checks every layout: it must start unsolved, be solvable, and
 * never be solvable by one stranger alone.
 */
import assert from 'node:assert/strict';
import { LAYOUTS, traceBeam, createPuzzle, toggleItem, updatePresence, completePuzzle, itemWorld, layoutById, type Layout } from './puzzle.ts';
import { PLATES, STONES, SPAWNS, type Role } from './world.ts';

function configs(layout: Layout, only?: Role): Record<string, number>[] {
  const free = layout.items.filter((i) => !only || i.owner === only);
  const out: Record<string, number>[] = [];
  for (let mask = 0; mask < 1 << free.length; mask++) {
    const items: Record<string, number> = {};
    for (const it of layout.items) items[it.id] = it.initial;
    free.forEach((it, i) => (items[it.id] = (mask >> i) & 1));
    out.push(items);
  }
  return out;
}

for (const layout of LAYOUTS) {
  const init = Object.fromEntries(layout.items.map((i) => [i.id, i.initial]));
  assert.equal(traceBeam(layout, init).hit, false, `${layout.id} starts solved`);
  assert.ok(configs(layout).some((c) => traceBeam(layout, c).hit), `${layout.id} unsolvable`);
  for (const r of ['A', 'B'] as const) {
    assert.ok(!configs(layout, r).some((c) => traceBeam(layout, c).hit), `${layout.id} solvable by ${r} alone`);
  }
  const owners = new Set(layout.items.map((i) => i.owner));
  assert.equal(owners.size, 2);
  console.log(`✓ ${layout.id}: needs both strangers`);
}

// Walk a full round through the state machine.
{
  const s = createPuzzle('dawn', 0, false);
  const pos: Record<Role, { x: number; z: number }> = { A: { ...SPAWNS.A }, B: { ...SPAWNS.B } };
  pos.A = { x: PLATES.A.x, z: PLATES.A.z };
  updatePresence(s, pos);
  assert.equal(s.bridge, 'reaching');
  assert.equal(s.stage, 'bridge');
  pos.B = { x: PLATES.B.x, z: PLATES.B.z };
  updatePresence(s, pos);
  assert.equal(s.stage, 'light');

  const layout = layoutById('dawn');
  const solution = configs(layout).find((c) => traceBeam(layout, c).hit)!;
  // touching someone else's piece is refused
  const foreign = layout.items.find((i) => i.owner === 'B')!;
  assert.equal(toggleItem(s, 'A', foreign.id, itemWorld(foreign)).ok, false);
  // touching from afar is refused
  const mine = layout.items.find((i) => i.owner === 'A')!;
  assert.equal(toggleItem(s, 'A', mine.id, { x: 50, z: 50 }).ok, false);
  for (const it of layout.items) {
    if (s.items[it.id] !== solution[it.id]) {
      const r = toggleItem(s, it.owner, it.id, itemWorld(it));
      assert.ok(r.ok);
    }
  }
  assert.equal(s.stage, 'awaken');
  pos.A = STONES.A;
  updatePresence(s, pos);
  assert.equal(s.holding, false);
  pos.B = STONES.B;
  updatePresence(s, pos);
  assert.equal(s.holding, true);
  completePuzzle(s);
  assert.equal(s.stage, 'complete');
  console.log('✓ a full round plays through');
}
