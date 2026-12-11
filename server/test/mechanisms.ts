/**
 * Network test for the mechanism layouts (levers, buttons, floor buttons,
 * rocks): two WebSocket clients play each of them through the real server,
 * walking around rocks and the crystal like players would.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import {
  DOORWAYS,
  PLATES,
  STONES,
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

const LAYOUT_IDS = ['hearth', 'chime', 'quarry'];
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
      if (m.t === 'correct') throw new Error(`${this.label} corrected at ${m.x.toFixed(2)},${m.z.toFixed(2)}`);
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
  obstacles(): { c: Vec2; r: number }[] {
    const rocks = Object.values(this.puzzle.rocks).map((r) => ({ c: gridToWorld(r.gx, r.gz), r: 1.15 }));
    return [{ c: { x: 0, z: 0 }, r: 1.6 }, ...rocks];
  }
  /** straight legs, with a detour around anything in the way */
  route(from: Vec2, to: Vec2, depth = 0): Vec2[] {
    if (depth > 4) return [to];
    for (const { c, r } of this.obstacles()) {
      if (Math.hypot(to.x - c.x, to.z - c.z) < r * 0.6) continue; // walking up to it on purpose
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((c.x - from.x) * dx + (c.z - from.z) * dz) / L2));
      const px = from.x + dx * t;
      const pz = from.z + dz * t;
      const d = Math.hypot(px - c.x, pz - c.z);
      if (t > 0 && t < 1 && d < r) {
        let nx = px - c.x;
        let nz = pz - c.z;
        if (Math.hypot(nx, nz) < 0.05) [nx, nz] = [-dz, dx];
        const l = Math.hypot(nx, nz);
        const via = { x: c.x + (nx / l) * (r + 0.6), z: c.z + (nz / l) * (r + 0.6) };
        return [...this.route(from, via, depth + 1), ...this.route(via, to, depth + 1)];
      }
    }
    return [to];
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
      p.send({ t: 'interact', id: a.id, seq: ++p.seq });
      await p.wait('fx', (m) => m.kind === 'toggle' && m.id === a.id);
    } else if (a.type === 'press') {
      const buttons = layout.items.filter((i) => i.kind === 'button' && i.group === a.group);
      // each walks to their own button, then they press at (nearly) the same moment
      await Promise.all(buttons.map((b) => by(b.owner!).walkTo(itemWorld(b))));
      for (const b of buttons) by(b.owner!).send({ t: 'interact', id: b.id, seq: ++by(b.owner!).seq });
      await p1.wait('fx', (m) => m.kind === 'latch' && m.id === a.group);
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
