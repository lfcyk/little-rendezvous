/**
 * Every layout must start unsolved, be solvable by two strangers together,
 * and be impossible for either of them alone. Then each layout is played
 * through the real rules, exactly as the server would run it.
 */
import assert from 'node:assert/strict';
import {
  LAYOUTS,
  createPuzzle,
  interact,
  updatePresence,
  completePuzzle,
  itemWorld,
  layoutById,
  pickLayout,
  pushTarget,
  traceBeam,
} from './puzzle.ts';
import { solve, pushStance } from './solver.ts';
import { PLATES, STONES, SPAWNS, type Role, type Vec2 } from './world.ts';

const far: Vec2 = { x: 40, z: 40 };

for (const layout of LAYOUTS) {
  const s0 = createPuzzle(layout.id, 0, true);
  assert.equal(s0.beam.hit, false, `${layout.id} starts solved`);
  const both = solve(layout.id, ['A', 'B']);
  assert.ok(both, `${layout.id} is unsolvable`);
  for (const r of ['A', 'B'] as const) assert.equal(solve(layout.id, [r]), null, `${layout.id} is solvable by ${r} alone`);
  if (['hearth', 'chime', 'quarry', 'drift', 'tide'].includes(layout.id)) {
    assert.ok(both.actions.some((a) => a.type === 'push'), `${layout.id} should need a rock pushed`);
  }
  if (['chime', 'tide'].includes(layout.id)) assert.ok(both.actions.some((a) => a.type === 'press'), `${layout.id} needs the buttons`);
  if (layout.items.some((i) => i.kind === 'shard')) {
    const shards = layout.items.filter((i) => i.kind === 'shard').map((i) => i.id);
    // every shard has to be woken on the way: the light can't reach the crystal without it
    for (const id of shards) {
      const blind = { ...layout, id: `${layout.id}-blind`, items: layout.items.map((i) => (i.signal === id ? { ...i, signal: 'never' } : i)) };
      LAYOUTS.push(blind);
      assert.equal(solve(blind.id, ['A', 'B']), null, `${layout.id} can be solved without waking ${id}`);
      LAYOUTS.pop();
    }
  }
  if (layout.id === 'lumen') assert.ok(both.actions.some((a) => a.type === 'hold'), 'lumen needs someone on a floor button to wake the shard');
  const kinds = [...new Set(layout.items.map((i) => i.kind))].join(', ');
  console.log(`✓ ${layout.id}: needs both strangers (${both.actions.length} steps; ${kinds})`);
}

/** Play a layout through `interact`/`updatePresence` using the solver's plan. */
function playThrough(layoutId: string) {
  const s = createPuzzle(layoutId, 0, true);
  const layout = layoutById(layoutId);
  const plan = solve(layoutId, ['A', 'B'])!;
  const pos: Record<Role, Vec2> = { A: far, B: { x: -40, z: 40 } };
  let t = 10_000;
  for (const a of plan.actions) {
    if (s.stage !== 'light') break;
    t += 3000;
    if (a.type === 'toggle') {
      const it = layout.items.find((i) => i.id === a.id)!;
      pos[a.role] = itemWorld(it);
      assert.ok(interact(s, a.role, a.id, pos, t).ok, `${layoutId}: toggle ${a.id}`);
    } else if (a.type === 'press') {
      const buttons = layout.items.filter((i) => i.kind === 'button' && (i.group ?? i.id) === a.group);
      for (const [k, b] of buttons.entries()) {
        pos[b.owner!] = itemWorld(b);
        assert.ok(interact(s, b.owner!, b.id, pos, t + k * 500).ok, `${layoutId}: press ${b.id}`);
      }
    } else if (a.type === 'hold') {
      // step onto the floor buttons until the shard wakes, then step off again
      a.plates.forEach((id, k) => (pos[k === 0 ? 'A' : 'B'] = itemWorld(layout.items.find((i) => i.id === id)!)));
      const latched = Object.keys(s.latched).length;
      updatePresence(s, pos);
      assert.ok(Object.keys(s.latched).length > latched, `${layoutId}: holding ${a.plates} wakes a shard`);
      pos.A = far;
      pos.B = { x: -40, z: 40 };
      updatePresence(s, pos);
    } else {
      const r = s.rocks[a.id]!;
      pos.A = pushStance(r.gx, r.gz, a.dir);
      const res = interact(s, 'A', a.id, pos, t);
      assert.ok(res.ok, `${layoutId}: push ${a.id} ${a.dir} (${!res.ok && res.reason})`);
    }
  }
  // finally, people step onto the floor buttons the plan needs
  plan.standOn.forEach((id, k) => {
    const p = layout.items.find((i) => i.id === id)!;
    pos[k === 0 ? 'A' : 'B'] = itemWorld(p);
    updatePresence(s, pos);
  });
  assert.equal(s.stage, 'awaken', `${layoutId} should wake the crystal`);
  return s;
}

for (const layout of LAYOUTS) {
  playThrough(layout.id);
  console.log(`✓ ${layout.id}: plays through the real rules`);
}

// Mechanism details.
{
  // buttons pressed too far apart do not latch; together they do
  const s = createPuzzle('chime', 0, true);
  const L = layoutById('chime');
  const b1 = L.items.find((i) => i.id === 'b1')!;
  const b2 = L.items.find((i) => i.id === 'b2')!;
  const pos = { A: itemWorld(b1), B: itemWorld(b2) };
  interact(s, 'A', 'b1', pos, 1000);
  interact(s, 'B', 'b2', pos, 5000);
  assert.equal(s.latched.bell, undefined, 'late press must not latch');
  interact(s, 'A', 'b1', pos, 5800);
  assert.equal(s.latched.bell, true, 'presses together latch');
  // pressing someone else's button is refused
  assert.equal(interact(s, 'B', 'b1', { A: far, B: itemWorld(b1) }, 6000).ok, false);

  // rocks: pushed away from you, never into forbidden cells or onto people
  const h = createPuzzle('hearth', 0, true);
  const HL = layoutById('hearth');
  const r1 = h.rocks.r1!; // (-2, 2)
  assert.equal(pushTarget(HL, h, 'r1', [0, 1]), null, 'off the island');
  const stance = pushStance(r1.gx, r1.gz, [0, -1]);
  const blockedBy = { x: -3.6, z: 1.8 }; // B standing in the target cell
  assert.equal(interact(h, 'A', 'r1', { A: stance, B: blockedBy }, 1).ok, false, 'cannot push onto a person');
  assert.ok(interact(h, 'A', 'r1', { A: stance, B: far }, 2).ok);
  assert.deepEqual(h.rocks.r1, { gx: -2, gz: 1 });
  assert.equal(interact(h, 'A', 'r1', { A: far, B: far }, 3).ok, false, 'too far to push');
  // a floor button is held by a person, and released when they leave
  const p1 = itemWorld(HL.items.find((i) => i.id === 'p1')!);
  updatePresence(h, { A: p1, B: far });
  assert.equal(h.floor.p1, true);
  updatePresence(h, { A: far, B: far });
  assert.equal(h.floor.p1, false);
  // a rock in the light's way stops it
  const blocked = traceBeam(HL, { ...h, items: { ...h.items, m1: 1, l1: 1 } });
  assert.ok(!blocked.touched.includes('m2'));
  console.log('✓ buttons, rocks and floor buttons behave');
}

// Shards wake when the light ends on them, and stay awake.
{
  const L = layoutById('glimmer');
  const s = createPuzzle('glimmer', 0, true);
  const shard = L.items.find((i) => i.kind === 'shard')!;
  const gate = L.items.find((i) => i.signal === shard.id)!;
  assert.equal(s.latched[shard.id], undefined, 'the shard starts asleep');
  assert.equal(interact(s, 'A', shard.id, { A: itemWorld(shard), B: far }, 0).ok, false, 'shards cannot be touched');
  const plan = solve('glimmer', ['A', 'B'])!;
  let woke = -1;
  plan.actions.forEach((a, k) => {
    if (a.type !== 'toggle') return;
    const it = L.items.find((i) => i.id === a.id)!;
    const res = interact(s, a.role, a.id, { A: a.role === 'A' ? itemWorld(it) : far, B: a.role === 'B' ? itemWorld(it) : far }, k * 1000);
    assert.ok(res.ok);
    if (res.events.some((e) => e.kind === 'latch' && e.id === shard.id)) woke = k;
  });
  assert.ok(woke >= 0, 'the light wakes the shard on the way');
  assert.notEqual(s.beam.shard, shard.id, 'the light moved on');
  assert.equal(s.latched[shard.id], true, 'and the shard stays awake');
  assert.ok(s.beam.touched.includes(gate.id), 'holding its gate open');
  assert.equal(s.stage, 'awaken');
  console.log('✓ shards wake in the light and stay awake');
}

// A whole round, bridges to celebration.
{
  const s = createPuzzle('dawn', 0, false);
  const pos: Record<Role, Vec2> = { A: { ...SPAWNS.A }, B: { ...SPAWNS.B } };
  pos.A = { x: PLATES.A.x, z: PLATES.A.z };
  updatePresence(s, pos);
  assert.equal(s.bridge, 'reaching');
  pos.B = { x: PLATES.B.x, z: PLATES.B.z };
  updatePresence(s, pos);
  assert.equal(s.stage, 'light');
  const L = layoutById('dawn');
  const foreign = L.items.find((i) => i.owner === 'B')!;
  assert.equal(interact(s, 'A', foreign.id, { A: itemWorld(foreign), B: far }, 0).ok, false, 'not yours');
  const plan = solve('dawn', ['A', 'B'])!;
  for (const a of plan.actions) {
    if (a.type !== 'toggle') continue;
    pos[a.role] = itemWorld(L.items.find((i) => i.id === a.id)!);
    assert.ok(interact(s, a.role, a.id, pos, 0).ok);
  }
  assert.equal(s.stage, 'awaken');
  pos.A = STONES.A;
  updatePresence(s, pos);
  pos.B = STONES.B;
  updatePresence(s, pos);
  assert.equal(s.holding, true);
  completePuzzle(s);
  assert.equal(s.stage, 'complete');
  console.log('✓ a full round plays through');
}

// Rounds start gentle and get harder, without repeats.
{
  const played: string[] = [];
  const tiers: number[] = [];
  for (let round = 0; round < LAYOUTS.length; round++) {
    const l = pickLayout(LAYOUTS, round, played);
    assert.ok(!played.includes(l.id), `${l.id} repeated before the pool ran out`);
    played.push(l.id);
    tiers.push(l.difficulty);
  }
  assert.deepEqual(tiers.slice(0, 3), [1, 2, 3], 'gentle, then tricky, then hard');
  const next = pickLayout(LAYOUTS, LAYOUTS.length, played);
  assert.notEqual(next.id, played.at(-1), 'never the same layout twice in a row');
  const only = [layoutById('chime')];
  assert.equal(pickLayout(only, 4, ['chime']).id, 'chime', 'a pool of one still plays');
  for (const d of [1, 2, 3]) assert.ok(LAYOUTS.filter((l) => l.difficulty === d).length >= 3, `enough layouts at difficulty ${d}`);
  console.log('✓ rounds start gentle and grow harder');
}
