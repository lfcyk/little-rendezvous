/**
 * Network test for the mechanism layouts (levers, buttons, floor buttons,
 * rocks, shards): two WebSocket clients play each of them through the real server,
 * walking around rocks and the crystal like players would.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import {
  CRYSTAL,
  DOORWAYS,
  ROCK_RADIUS,
  PLATES,
  STONES,
  LAYOUTS,
  gridToWorld,
  itemWorld,
  layoutById,
  pushStance,
  solve,
  type ClientMsg,
  type PuzzleState,
  type Role,
  type ServerMsg,
  type Vec2,
} from '@lr/shared';

/** every layout with something more than mirrors and owned gates */
const LAYOUT_IDS = process.env.ONLY ? process.env.ONLY.split(',') : LAYOUTS.filter((l) => l.items.some((i) => i.kind !== 'mirror' && !(i.kind === 'gate' && !i.signal))).map((l) => l.id);
const PORT = 19000 + Math.floor(Math.random() * 1000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Player {
  ws!: WebSocket;
  inbox: ServerMsg[] = [];
  role: Role = 'A';
  pos: Vec2 = { x: 0, z: 0 };
  puzzle!: PuzzleState;
  seq = 0;
  constructor(public label: string) {}
  async connect() {
    this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMsg;
      this.inbox.push(m);
      if (m.t === 'match') {
        this.role = m.session.role;
        this.pos = { ...m.session.poses[this.role] };
        this.puzzle = m.session.puzzle;
      }
      if (m.t === 'state') this.puzzle = m.puzzle;
      if (m.t === 'correct') throw new Error(`${this.label} corrected at ${m.x.toFixed(2)},${m.z.toFixed(2)} wanted ${JSON.stringify(this.pos)} rocks ${JSON.stringify(this.puzzle.rocks)} role ${this.role}`);
    });
    await new Promise((r) => this.ws.once('open', r));
    this.send({ t: 'hello' });
    await this.wait('welcome');
  }
  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m));
  }
  async wait<T extends ServerMsg['t']>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true, ms = 5000) {
    const start = Date.now();
    while (Date.now() - start < ms) {
      const i = this.inbox.findIndex((m) => m.t === t && pred(m as Extract<ServerMsg, { t: T }>));
      if (i >= 0) return this.inbox.splice(i, 1)[0] as Extract<ServerMsg, { t: T }>;
      await sleep(10);
    }
    throw new Error(`${this.label} timed out waiting for ${t}`);
  }
  /** a grid search around the crystal and rocks, through gaps a person could walk */
  route(from: Vec2, to: Vec2): Vec2[] {
    const STEP = 0.3;
    const rocks = Object.values(this.puzzle.rocks).map((r) => gridToWorld(r.gx, r.gz));
    const key = (i: number, j: number) => `${i},${j}`;
    const at = (i: number, j: number): Vec2 => ({ x: from.x + i * STEP, z: from.z + j * STEP });
    const near = (p: Vec2) => Math.hypot(p.x - to.x, p.z - to.z) <= STEP;
    const free = (p: Vec2) =>
      Math.hypot(p.x, p.z) <= 6.7 &&
      Math.hypot(p.x, p.z) >= CRYSTAL.r + 0.2 &&
      rocks.every((r) => Math.hypot(p.x - r.x, p.z - r.z) >= ROCK_RADIUS + 0.12 || Math.hypot(to.x - r.x, to.z - r.z) < ROCK_RADIUS);
    if (Math.hypot(to.x, to.z) > 6.7 || Math.hypot(from.x, from.z) > 6.7) return [to];
    const prev = new Map<string, string | null>([[key(0, 0), null]]);
    const queue: [number, number][] = [[0, 0]];
    while (queue.length) {
      const [i, j] = queue.shift()!;
      if (near(at(i, j))) {
        const path: Vec2[] = [to];
        for (let k: string | null | undefined = prev.get(key(i, j)); k; k = prev.get(k)) {
          const [a, b] = k.split(',').map(Number) as [number, number];
          path.unshift(at(a, b));
        }
        return path;
      }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const n = key(i + di, j + dj);
        if (prev.has(n) || Math.abs(i + di) > 50 || Math.abs(j + dj) > 50 || !free(at(i + di, j + dj))) continue;
        prev.set(n, key(i, j));
        queue.push([i + di, j + dj]);
      }
    }
    throw new Error(`${this.label} found no way from ${JSON.stringify(from)} to ${JSON.stringify(to)}`);
  }
  async walkTo(target: Vec2) {
    const legs: Vec2[] = [];
    const side = this.role === 'A' ? -1 : 1;
    if (Math.abs(this.pos.x) > 7.2 && Math.abs(target.x) <= 7.2) {
      legs.push({ x: (this.role === 'A' ? DOORWAYS.A.x0 : DOORWAYS.B.x1) - side * 0.6, z: 0 }, { x: side * 6.2, z: 0 });
    }
    let cur = this.pos;
    for (const p of [...legs, target]) {
      for (const q of this.route(cur, p)) {
        while (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) > 0.01) {
          const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
          const k = Math.min(1, 0.5 / d);
          this.pos = { x: this.pos.x + (q.x - this.pos.x) * k, z: this.pos.z + (q.z - this.pos.z) * k };
          this.send({ t: 'move', x: this.pos.x, z: this.pos.z, ry: 0 });
          await sleep(40);
        }
      }
      cur = p;
    }
  }
}

for (const id of LAYOUT_IDS) {
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    env: { ...process.env, PORT: String(PORT), DATA_FILE: join(mkdtempSync(join(tmpdir(), 'lr-')), 'db.json'), SUPABASE_URL: '', LR_LAYOUTS: id },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((res) => server.stdout!.on('data', (d) => String(d).includes('server on') && res()));

  const p1 = new Player('p1');
  const p2 = new Player('p2');
  await p1.connect();
  await p2.connect();
  p1.send({ t: 'queue.join' });
  p2.send({ t: 'queue.join' });
  await p1.wait('match');
  await p2.wait('match');
  const by = (r: Role) => (p1.role === r ? p1 : p2);
  await Promise.all([by('A').walkTo(PLATES.A), by('B').walkTo(PLATES.B)]);
  await p1.wait('fx', (m) => m.kind === 'bridges-lock');

  const layout = layoutById(id);
  const plan = solve(id, ['A', 'B'], p1.puzzle)!;
  for (const a of plan.actions) {
    if (a.type === 'toggle') {
      const p = by(a.role);
      await p.walkTo(itemWorld(layout.items.find((i) => i.id === a.id)!));
      await sleep(350); // a piece just touched rests for a moment before it moves again
      p.send({ t: 'interact', id: a.id, seq: ++p.seq });
      await p.wait('fx', (m) => m.kind === 'toggle' && m.id === a.id);
    } else if (a.type === 'press') {
      const buttons = layout.items.filter((i) => i.kind === 'button' && i.group === a.group);
      // each walks to their own button, then they press at (nearly) the same moment
      await Promise.all(buttons.map((b) => by(b.owner!).walkTo(itemWorld(b))));
      for (const b of buttons) by(b.owner!).send({ t: 'interact', id: b.id, seq: ++by(b.owner!).seq });
      await p1.wait('fx', (m) => m.kind === 'latch' && m.id === a.group);
    } else if (a.type === 'hold') {
      // step onto the floor buttons and wait there until the light wakes a shard
      await Promise.all(a.plates.map((pid, k) => by(k === 0 ? 'A' : 'B').walkTo(itemWorld(layout.items.find((i) => i.id === pid)!))));
      const shard = await p1.wait('fx', (m) => m.kind === 'latch');
      assert.equal(layout.items.find((i) => i.id === shard.id)?.kind, 'shard');
    } else {
      const p = by('A');
      const r = p.puzzle.rocks[a.id]!;
      // the other stranger steps well out of the way
      await p.walkTo(pushStance(r.gx, r.gz, a.dir));
      p.send({ t: 'interact', id: a.id, seq: ++p.seq });
      await p.wait('fx', (m) => m.kind === 'push' && m.id === a.id);
    }
  }
  // stand on whatever floor buttons are still needed
  await Promise.all(plan.standOn.map((pid, k) => by(k === 0 ? 'A' : 'B').walkTo(itemWorld(layout.items.find((i) => i.id === pid)!))));
  await p1.wait('fx', (m) => m.kind === 'awaken', 8000);
  await Promise.all([by('A').walkTo(STONES.A), by('B').walkTo(STONES.B)]);
  await p1.wait('fx', (m) => m.kind === 'complete', 5000);
  // the fx and the new state arrive one after the other; wait for p2's copy too
  await p2.wait('state', (m) => m.puzzle.stage === 'complete', 2000);
  const kinds = plan.actions.map((a) => a.type).join(' ');
  assert.equal(p2.puzzle.stage, 'complete');
  console.log(`✓ ${id} solved over the network (${kinds}${plan.standOn.length ? ` + standing on ${plan.standOn.join(', ')}` : ''})`);
  p1.ws.close();
  p2.ws.close();
  server.kill();
  await sleep(300);
}
console.log('mechanisms good ✿');
process.exit(0);
