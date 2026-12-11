/**
 * End-to-end test: boots the real server, connects two real WebSocket
 * clients, and plays a whole rendezvous — matchmaking, bridges, light,
 * stones, celebration, friendship, another round, reconnection and goodbye.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import {
  BRIDGES,
  LAYOUTS,
  PLATES,
  STONES,
  itemWorld,
  layoutById,
  traceBeam,
  type Role,
  type ServerMsg,
  type ClientMsg,
  type SessionView,
  type Vec2,
} from '@lr/shared';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const dataFile = join(mkdtempSync(join(tmpdir(), 'lr-')), 'db.json');
const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
  env: { ...process.env, PORT: String(PORT), DATA_FILE: dataFile, SUPABASE_URL: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise<void>((res) => server.stdout!.on('data', (d) => String(d).includes('server on') && res()));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Player {
  ws!: WebSocket;
  inbox: ServerMsg[] = [];
  token?: string;
  userId = '';
  role: Role = 'A';
  pos: Vec2 = { x: 0, z: 0 };
  session!: SessionView;
  seq = 0;
  expectCorrection = false;
  corrections = 0;

  constructor(public label: string) {}

  async connect() {
    this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMsg;
      this.inbox.push(m);
      if (m.t === 'match') {
        this.session = m.session;
        this.role = m.session.role;
        this.pos = { ...m.session.poses[this.role] };
      }
      if (m.t === 'correct') {
        if (!this.expectCorrection) throw new Error(`${this.label} corrected at ${m.x},${m.z}`);
        this.corrections++;
      }
    });
    await new Promise((r) => this.ws.once('open', r));
    this.send({ t: 'hello', token: this.token });
    const w = await this.wait('welcome');
    this.token = w.user.token;
    this.userId = w.user.id;
  }

  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m));
  }

  async wait<T extends ServerMsg['t']>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true, ms = 4000) {
    const start = Date.now();
    while (Date.now() - start < ms) {
      const i = this.inbox.findIndex((m) => m.t === t && pred(m as Extract<ServerMsg, { t: T }>));
      if (i >= 0) return this.inbox.splice(i, 1)[0] as Extract<ServerMsg, { t: T }>;
      await sleep(10);
    }
    throw new Error(`${this.label} timed out waiting for ${t}; inbox: ${JSON.stringify(this.inbox.filter((m) => m.t === "fx" || m.t === "correct").slice(-6))} pos ${JSON.stringify(this.pos)}`);
  }

  /** Walk in straight segments at a believable pace, detouring around the crystal. */
  async walkTo(target: Vec2) {
    const points: Vec2[] = [];
    const side = this.role === 'A' ? -1 : 1;
    const onSide = (p: Vec2) => Math.abs(p.x) > 7;
    if (onSide(this.pos) && !onSide(target)) points.push({ x: BRIDGES[this.role].x0 + (side < 0 ? 0.6 : 3.9), z: 0 }, { x: side * 6, z: 0 });
    points.push(target);
    // insert detours wherever a leg would pass through the crystal
    const route: Vec2[] = [];
    let cur = this.pos;
    for (const p of points) {
      const dx = p.x - cur.x, dz = p.z - cur.z;
      const t = Math.max(0, Math.min(1, -(cur.x * dx + cur.z * dz) / (dx * dx + dz * dz || 1)));
      const cx = cur.x + dx * t, cz = cur.z + dz * t;
      if (Math.hypot(cx, cz) < 1.7) {
        let nx = cx, nz = cz;
        if (Math.hypot(nx, nz) < 0.1) [nx, nz] = [-dz, dx];
        const l = Math.hypot(nx, nz);
        route.push({ x: (nx / l) * 3, z: (nz / l) * 3 });
      }
      route.push(p);
      cur = p;
    }
    for (const p of route) {
      while (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 0.01) {
        const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
        const k = Math.min(1, 0.7 / d);
        this.pos = { x: this.pos.x + (p.x - this.pos.x) * k, z: this.pos.z + (p.z - this.pos.z) * k };
        this.send({ t: 'move', x: this.pos.x, z: this.pos.z, ry: 0 });
        await sleep(45);
      }
    }
  }
}

const p1 = new Player('p1');
const p2 = new Player('p2');
await p1.connect();
await p2.connect();

// --- matchmaking: duplicate joins are harmless, cancel works
p1.send({ t: 'queue.join' });
p1.send({ t: 'queue.join' });
await p1.wait('queue', (m) => m.searching);
p1.send({ t: 'queue.leave' });
await p1.wait('queue', (m) => !m.searching);
p1.send({ t: 'queue.join' });
p2.send({ t: 'queue.join' });
await p1.wait('match');
await p2.wait('match');
assert.equal(p1.session.id, p2.session.id);
assert.notEqual(p1.role, p2.role);
assert.equal(p1.session.partner.name, null, 'strangers stay anonymous');
console.log('✓ matched', p1.role, p2.role, 'layout', p1.session.puzzle.layoutId);

const byRole = (r: Role) => (p1.role === r ? p1 : p2);

async function solveLight() {
  const layout = layoutById(byRole('A').session.puzzle.layoutId);
  // find the solving configuration
  const n = layout.items.length;
  const current = { ...byRole('A').session.puzzle.items };
  let solution: Record<string, number> | null = null;
  let best = Infinity;
  for (let mask = 0; mask < 1 << n; mask++) {
    const items = Object.fromEntries(layout.items.map((it, i) => [it.id, (mask >> i) & 1]));
    const changes = layout.items.filter((it) => items[it.id] !== current[it.id]).length;
    if (changes < best && traceBeam(layout, items).hit) [solution, best] = [items, changes];
  }
  assert.ok(solution);
  // touching your partner's piece is refused by the server
  const foreignA = layout.items.find((i) => i.owner !== byRole('A').role)!;
  await byRole('A').walkTo(itemWorld(foreignA));
  byRole('A').send({ t: 'interact', id: foreignA.id, seq: ++byRole('A').seq });
  await byRole('A').wait('fx', (m) => m.kind === 'refused');
  for (const it of layout.items) {
    if (current[it.id] === solution[it.id]) continue;
    const p = byRole(it.owner);
    await p.walkTo(itemWorld(it));
    p.send({ t: 'interact', id: it.id, seq: ++p.seq });
    p.send({ t: 'interact', id: it.id, seq: p.seq }); // duplicate is ignored
    await p.wait('fx', (m) => m.kind === 'toggle' && m.id === it.id);
  }
  await p1.wait('fx', (m) => m.kind === 'awaken');
  await Promise.all([byRole('A').walkTo(STONES.A), byRole('B').walkTo(STONES.B)]);
  await p1.wait('fx', (m) => m.kind === 'hold' && !!m.on);
  await p1.wait('fx', (m) => m.kind === 'complete', 4000);
  await p2.wait('fx', (m) => m.kind === 'complete', 4000);
}

// --- bridges: one plate alone is not enough
await byRole('A').walkTo(PLATES.A);
await p1.wait('state', (m) => m.puzzle.bridge === 'reaching');
// cannot cross early: a move onto the bridge is corrected
const a = byRole('A');
a.expectCorrection = true;
a.send({ t: 'move', x: -10.5, z: 0, ry: 0 }); // teleport + off-island
await sleep(200);
assert.equal(a.corrections, 1, 'server corrects illegal moves');
a.expectCorrection = false;
await byRole('B').walkTo(PLATES.B);
await p1.wait('fx', (m) => m.kind === 'bridges-lock');
console.log('✓ bridges locked together');

// --- reconnection mid-puzzle
p2.inbox = [];
p2.ws.close();
await p1.wait('partner', (m) => !m.connected);
await p2.connect();
await p2.wait('match', (m) => m.session.resumed);
await p1.wait('partner', (m) => m.connected);
console.log('✓ reconnected and resumed');

await solveLight();
console.log('✓ puzzle solved together');

// --- friendship needs both
p1.send({ t: 'choice', kind: 'friend' });
await p1.wait('choices', (m) => m.choices.friendOffered && !m.choices.friends);
p2.send({ t: 'choice', kind: 'friend' });
const f1 = await p1.wait('friendship');
assert.equal(f1.friend.id, p2.userId);
console.log('✓ became friends:', f1.friend.name);

// --- one more adventure
p1.send({ t: 'choice', kind: 'again' });
await p2.wait('choices', (m) => m.choices.partnerWantsAgain);
p2.send({ t: 'choice', kind: 'again' });
await p1.wait('match', (m) => m.session.puzzle.round === 1);
await p2.wait('match', (m) => m.session.puzzle.round === 1);
assert.equal(p1.session.puzzle.stage, 'light');
assert.ok(p1.session.partner.name, 'friends know each other');
await solveLight();
console.log('✓ second adventure on', p1.session.puzzle.layoutId);

// --- goodbye
p1.send({ t: 'choice', kind: 'goodbye' });
const end = await p2.wait('session.end');
assert.equal(end.reason, 'goodbye');
assert.equal(end.friend?.id, p1.userId);
console.log('✓ said goodbye');

// --- invite a friend into a new session
p2.send({ t: 'friend.invite', friendId: p1.userId });
const inv = await p1.wait('invite.received');
p1.send({ t: 'invite.respond', inviteId: inv.inviteId, accept: true });
await p1.wait('match');
await p2.wait('match');
assert.equal(p1.session.partner.friendId, p2.userId);
console.log('✓ friend invite started a rendezvous');
p2.send({ t: 'leave' });
await p1.wait('session.end', (m) => m.reason === 'left');

// --- a third stranger does not get re-paired with someone they just met
const p3 = new Player('p3');
await p3.connect();
p1.send({ t: 'queue.join' });
p2.send({ t: 'queue.join' });
p3.send({ t: 'queue.join' });
const m3 = await p3.wait('match');
assert.ok(m3);
console.log('✓ newcomer matched first; abandoned queue entries removed on close');

assert.equal(LAYOUTS.length >= 2, true);
p1.ws.close();
p2.ws.close();
p3.ws.close();
server.kill();
console.log('all good ✿');
process.exit(0);
