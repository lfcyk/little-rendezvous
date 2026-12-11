import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CENTER, DOORWAYS, PLATES, VALLEYS, WALL, type Role } from '@lr/shared';
import { useStore } from '../state/store.ts';
import { celebration, mulberry } from './Environment.tsx';
import { PAL, ROLE_COLOR, ROLE_GLOW, ROLE_SOFT } from './palette.ts';
import { rt } from './runtime.ts';

/* ------------------------------------------------------------------------ */
/* the shape of the land                                                     */
/* ------------------------------------------------------------------------ */

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
/** Sharp-crested dunes: ridged noise, stretched across the wind. */
const ridged = (x: number, z: number) => {
  const n = 1 - Math.abs(noise(x, z) * 2 - 1);
  return n * n;
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far a point is from the sand anyone can walk on (negative = on it). */
function distToPlayable(x: number, z: number) {
  let d = Math.hypot(x, z) - WALL.outer;
  for (const v of Object.values(VALLEYS)) d = Math.min(d, Math.hypot(x - v.x, z - v.z) - (v.r + 0.4));
  // the paths from the gates to the courtyard
  const px = Math.abs(x);
  const bx = Math.max(WALL.inner - px, px - 12.8, 0);
  const bz = Math.max(Math.abs(z) - 1.7, 0);
  if (px > WALL.inner - 0.5 && px < 13.2) d = Math.min(d, Math.hypot(bx, bz) - 0.001);
  return d;
}

/**
 * Height of the sand. Flat where people walk, low dunes ringing each valley,
 * and big wind-carved dunes rolling off to the horizon.
 */
export function sandHeight(x: number, z: number) {
  const d = distToPlayable(x, z);
  if (d <= 0) return 0;
  const near = (0.8 + 1.0 * noise(x * 0.09 + 3, z * 0.09)) * smooth(0, 4.5, d) * (1 - 0.5 * smooth(6, 20, d));
  // dunes stretched across the wind (which blows from the west)
  const u = x * 0.6 + z * 0.8;
  const v = -x * 0.8 + z * 0.6;
  const far =
    ridged(u * 0.012, v * 0.03) * 13 + ridged(u * 0.03 + 7, v * 0.07) * 3.6 + noise(x * 0.12, z * 0.12) * 0.6;
  return near + far * smooth(6, 90, d);
}

/** A grid that is fine near the middle of the world and coarse at the horizon. */
function buildSand() {
  const N = 300;
  const S = 420;
  const A = 0.11;
  const map = (u: number) => S * (A * u + (1 - A) * u * u * u);
  const pos = new Float32Array((N + 1) * (N + 1) * 3);
  const col = new Float32Array((N + 1) * (N + 1) * 3);
  const uv = new Float32Array((N + 1) * (N + 1) * 2);
  const low = new THREE.Color('#f0c7ab');
  const high = new THREE.Color('#fde9d3');
  const flat = new THREE.Color('#f8dfc6');
  const c = new THREE.Color();
  let i = 0;
  for (let r = 0; r <= N; r++) {
    const z = map((r / N) * 2 - 1);
    for (let q = 0; q <= N; q++, i++) {
      const x = map((q / N) * 2 - 1);
      const h = sandHeight(x, z);
      pos.set([x, h - 0.02, z], i * 3);
      uv.set([(x * 0.6 + z * 0.8) / 2.4, (-x * 0.8 + z * 0.6) / 6], i * 2);
      if (h < 0.01) c.copy(flat);
      else c.copy(low).lerp(high, Math.min(1, h / 7));
      col.set([c.r, c.g, c.b], i * 3);
    }
  }
  const idx = new Uint32Array(N * N * 6);
  let k = 0;
  for (let r = 0; r < N; r++)
    for (let q = 0; q < N; q++) {
      const a = r * (N + 1) + q;
      idx.set([a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2], k);
      k += 6;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

/** Wind ripples in the sand, as a tiling normal map. */
function buildRipples() {
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const wobble = Math.sin((y / S) * Math.PI * 2) * 0.04 + Math.sin((y / S) * Math.PI * 2 * 3 + 1) * 0.01;
      const phase = (x / S + wobble) * Math.PI * 2 * 5;
      // ripples are asymmetric: gentle windward slope, steep lee face
      const slope = Math.cos(phase) * 0.55 + Math.cos(phase * 2) * 0.18;
      const i = (y * S + x) * 4;
      data[i] = 128 + slope * 90;
      data[i + 1] = 128;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

function Sand() {
  const geo = useMemo(buildSand, []);
  const ripples = useMemo(buildRipples, []);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.92} metalness={0} normalMap={ripples} normalScale={new THREE.Vector2(0.13, 0.13)} />
    </mesh>
  );
}

/* ------------------------------------------------------------------------ */
/* the ruin in the middle                                                    */
/* ------------------------------------------------------------------------ */

const STONE = '#ecd3bd';
const STONE_DARK = '#d9b9a6';

/**
 * The ring wall. It still stands tall at the back, but has crumbled to knee
 * height at the front, so you can always see in.
 */
function CourtyardWall() {
  const blocks = useMemo(() => {
    const rand = mulberry(41);
    const out: { x: number; z: number; ry: number; h: number; w: number; tilt: number; c: string }[] = [];
    const N = 44;
    const mid = (WALL.inner + WALL.outer) / 2;
    const gap = Math.asin(1.5 / mid);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / N;
      // leave the two openings (east and west)
      const fromEast = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (fromEast < gap || Math.PI - fromEast < gap) continue;
      const back = Math.max(0, -Math.sin(a)); // z < 0
      if (back === 0 && rand() < 0.28) continue; // gaps where the front has crumbled away
      const h = 0.35 + back ** 1.4 * 2.6 + rand() * 0.5 * (0.4 + back);
      out.push({
        x: Math.cos(a) * mid,
        z: Math.sin(a) * mid,
        ry: -a,
        h: rand() < 0.12 ? h * 0.4 : h,
        w: ((Math.PI * 2 * mid) / N) * 0.97,
        tilt: (rand() - 0.5) * 0.04,
        c: rand() < 0.3 ? STONE_DARK : STONE,
      });
    }
    // fallen blocks scattered just outside
    const fallen = [...Array(14)].map(() => {
      const a = rand() * Math.PI * 2;
      const r = WALL.outer + 0.6 + rand() * 2.4;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.35 + rand() * 0.45, ry: rand() * 3, rx: rand() * 0.5 };
    }).filter((f) => Math.abs(f.z) > 2.2);
    return { out, fallen };
  }, []);
  return (
    <group>
      {blocks.out.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 0.1, b.z]} rotation={[0, b.ry, b.tilt]} castShadow receiveShadow>
          <boxGeometry args={[WALL.outer - WALL.inner, b.h, b.w]} />
          <meshStandardMaterial color={b.c} roughness={0.95} />
        </mesh>
      ))}
      {blocks.fallen.map((f, i) => (
        <mesh key={`f${i}`} position={[f.x, f.s * 0.3, f.z]} rotation={[f.rx, f.ry, 0]} scale={f.s} castShadow receiveShadow>
          <boxGeometry args={[1.2, 0.8, 0.9]} />
          <meshStandardMaterial color={STONE} roughness={0.95} />
        </mesh>
      ))}
      {/* the paved floor, worn into soft rings */}
      <mesh position-y={0.005} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[WALL.inner, 64]} />
        <meshStandardMaterial color={PAL.topCenter} roughness={0.85} />
      </mesh>
      {[3.0, 5.2].map((r) => (
        <mesh key={r} position-y={0.012} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[r, r + 0.07, 72]} />
          <meshBasicMaterial color="#e8cdb8" transparent opacity={0.7} depthWrite={false} />
        </mesh>
      ))}
      <Flowers />
    </group>
  );
}

/** Little flowers around the courtyard's edge that open when the crystal wakes. */
function Flowers() {
  const flowers = useMemo(() => {
    const rand = mulberry(77);
    return [...Array(26)]
      .map(() => {
        const a = rand() * Math.PI * 2;
        const r = CENTER.r - 0.15 - rand() * 0.5;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, c: ['#f6b6c8', '#fbd3a6', '#cdbdf6', '#f7a9a0'][Math.floor(rand() * 4)]!, s: 0.7 + rand() * 0.5 };
      })
      .filter((f) => Math.abs(f.z) > 1.4);
  }, []);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const c = celebration();
    group.current?.children.forEach((g, i) => g.scale.setScalar(flowers[i]!.s * (0.25 + c * 0.85)));
  });
  return (
    <group ref={group}>
      {flowers.map((f, i) => (
        <group key={i} position={[f.x, 0, f.z]}>
          <mesh position-y={0.18}>
            <cylinderGeometry args={[0.02, 0.025, 0.36, 5]} />
            <meshStandardMaterial color="#a9c7a1" />
          </mesh>
          <mesh position-y={0.4}>
            <icosahedronGeometry args={[0.13, 0]} />
            <meshStandardMaterial color={f.c} flatShading emissive={f.c} emissiveIntensity={0.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Half-buried paving from each gate to the courtyard. */
function Path({ role }: { role: Role }) {
  const d = DOORWAYS[role];
  const slabs = useMemo(() => {
    const rand = mulberry(role === 'A' ? 5 : 9);
    const from = role === 'A' ? d.x0 + 0.5 : d.x1 - 0.5;
    const to = role === 'A' ? -WALL.inner : WALL.inner;
    const n = 6;
    return [...Array(n)].map((_, i) => ({
      x: from + ((to - from) * (i + 0.5)) / n,
      z: (rand() - 0.5) * 0.25,
      ry: (rand() - 0.5) * 0.12,
      w: Math.abs(to - from) / n - 0.08,
    }));
  }, [role, d]);
  return (
    <group>
      {slabs.map((s, i) => (
        <mesh key={i} position={[s.x, 0.0, s.z]} rotation-y={s.ry} receiveShadow>
          <boxGeometry args={[s.w, 0.08, d.halfWidth * 2]} />
          <meshStandardMaterial color={i % 2 ? '#efd8c3' : '#f3dfcc'} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A stone gate standing in the pass between the dunes. Its door sinks into
 * the sand once both strangers stand on their plates.
 */
function Gate({ role }: { role: Role }) {
  const bridge = useStore((s) => s.puzzle?.bridge ?? 'retracted');
  const d = DOORWAYS[role];
  const door = useRef<THREE.Group>(null);
  const glyph = useRef<THREE.MeshStandardMaterial>(null);
  const dust = useRef<THREE.Mesh>(null);
  const sinkStarted = useRef(0);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (bridge === 'locked' && !sinkStarted.current) sinkStarted.current = performance.now();
    if (bridge !== 'locked') sinkStarted.current = 0;
    if (door.current) {
      const y = bridge === 'locked' ? -3.4 : bridge === 'reaching' ? 0.18 : 0;
      door.current.position.y = THREE.MathUtils.damp(door.current.position.y, y, bridge === 'locked' ? 1.1 : 5, dt);
      door.current.position.z = bridge === 'reaching' || (bridge === 'locked' && door.current.position.y > -3) ? Math.sin(t * 38) * 0.015 : 0;
    }
    if (glyph.current) {
      const target = bridge === 'locked' ? 0 : bridge === 'reaching' ? 1.8 + Math.sin(t * 6) * 0.5 : 0.5 + Math.sin(t * 1.4) * 0.15;
      glyph.current.emissiveIntensity = THREE.MathUtils.damp(glyph.current.emissiveIntensity, target, 5, dt);
    }
    if (dust.current) {
      const age = sinkStarted.current ? (performance.now() - sinkStarted.current) / 2600 : 1;
      dust.current.visible = age < 1;
      dust.current.scale.set(1 + age * 1.5, 1 + age * 0.8, 1 + age * 1.5);
      (dust.current.material as THREE.MeshBasicMaterial).opacity = (1 - age) * 0.45;
    }
  });

  const h = 3.1;
  const w = d.halfWidth * 2 + 0.1;
  return (
    <group position={[d.door, 0, 0]}>
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * (d.halfWidth + 0.45)]}>
          <mesh position-y={h / 2 + 0.2} castShadow receiveShadow>
            <boxGeometry args={[0.8, h + 0.4, 0.7]} />
            <meshStandardMaterial color={STONE} roughness={0.95} />
          </mesh>
          <mesh position-y={1.4}>
            <boxGeometry args={[0.84, 0.12, 0.74]} />
            <meshStandardMaterial color={ROLE_COLOR[role]} emissive={ROLE_GLOW[role]} emissiveIntensity={0.3} />
          </mesh>
        </group>
      ))}
      <mesh position-y={h + 0.65} castShadow>
        <boxGeometry args={[1.0, 0.5, w + 1.9]} />
        <meshStandardMaterial color={STONE_DARK} roughness={0.95} />
      </mesh>
      {/* the door, which sinks into the sand */}
      <group ref={door}>
        <mesh position-y={h / 2} castShadow receiveShadow>
          <boxGeometry args={[0.38, h, w]} />
          <meshStandardMaterial color={ROLE_SOFT[role]} roughness={0.8} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.2, h / 2, 0]} rotation-y={(s * Math.PI) / 2}>
            <ringGeometry args={[0.38, 0.5, 6]} />
            <meshStandardMaterial ref={s === -1 ? glyph : undefined} color={ROLE_COLOR[role]} emissive={ROLE_GLOW[role]} emissiveIntensity={0.5} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      <mesh ref={dust} position-y={0.6} visible={false}>
        <sphereGeometry args={[1.4, 12, 8]} />
        <meshBasicMaterial color="#f6e0c9" transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

function Plate({ role }: { role: Role }) {
  const pressed = useStore((s) => s.puzzle?.plates[role] ?? false);
  const done = useStore((s) => s.puzzle?.bridge === 'locked');
  const p = PLATES[role];
  const disc = useRef<THREE.Group>(null);
  const ring = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }, dt) => {
    if (disc.current) disc.current.position.y = THREE.MathUtils.damp(disc.current.position.y, pressed ? -0.04 : 0.02, 8, dt);
    if (ring.current) {
      const target = done ? 0.8 : pressed ? 2.2 : 0.5 + Math.sin(clock.elapsedTime * 1.6) * 0.25;
      ring.current.emissiveIntensity = THREE.MathUtils.damp(ring.current.emissiveIntensity, target, 6, dt);
    }
  });
  return (
    <group position={[p.x, 0, p.z]}>
      <group ref={disc}>
        <mesh receiveShadow>
          <cylinderGeometry args={[p.r, p.r * 1.04, 0.12, 40]} />
          <meshStandardMaterial color={ROLE_SOFT[role]} roughness={0.6} />
        </mesh>
        <mesh position-y={0.065} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[p.r * 0.62, p.r * 0.74, 40]} />
          <meshStandardMaterial ref={ring} color={ROLE_COLOR[role]} emissive={ROLE_GLOW[role]} emissiveIntensity={0.5} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* far away                                                                  */
/* ------------------------------------------------------------------------ */

/** Ancient leaning pillars and broken arches scattered across the dunes, for scale. */
function Monuments() {
  const items = useMemo(() => {
    const rand = mulberry(303);
    const out: { kind: 'pillar' | 'arch' | 'slab'; x: number; z: number; y: number; s: number; ry: number; lean: number }[] = [];
    let tries = 0;
    while (out.length < 26 && tries++ < 400) {
      const a = rand() * Math.PI * 2;
      const r = 40 + rand() ** 0.8 * 150;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 - 20;
      if (distToPlayable(x, z) < 14) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 18)) continue;
      const k = rand();
      out.push({
        kind: k < 0.55 ? 'pillar' : k < 0.8 ? 'arch' : 'slab',
        x,
        z,
        y: sandHeight(x, z) - 1.2,
        s: 1.4 + rand() * 2.2 + r / 90,
        ry: rand() * Math.PI,
        lean: (rand() - 0.5) * 0.3,
      });
    }
    return out;
  }, []);
  return (
    <group>
      {items.map((m, i) => (
        <group key={i} position={[m.x, m.y, m.z]} rotation={[0, m.ry, m.lean]} scale={m.s}>
          {m.kind === 'pillar' && (
            <>
              <mesh position-y={3} castShadow>
                <cylinderGeometry args={[0.55, 0.7, 6, 7]} />
                <meshStandardMaterial color={STONE} roughness={1} flatShading />
              </mesh>
              <mesh position-y={6.2}>
                <boxGeometry args={[1.6, 0.4, 1.6]} />
                <meshStandardMaterial color={STONE_DARK} roughness={1} flatShading />
              </mesh>
            </>
          )}
          {m.kind === 'arch' && (
            <>
              {[-1.6, 1.6].map((x) => (
                <mesh key={x} position={[x, 2.5, 0]} castShadow>
                  <boxGeometry args={[0.9, 5, 0.9]} />
                  <meshStandardMaterial color={STONE} roughness={1} flatShading />
                </mesh>
              ))}
              <mesh position={[0.4, 5.3, 0]} rotation-z={-0.08}>
                <boxGeometry args={[3.6, 0.8, 1.0]} />
                <meshStandardMaterial color={STONE_DARK} roughness={1} flatShading />
              </mesh>
            </>
          )}
          {m.kind === 'slab' && (
            <mesh position-y={1.8} rotation-x={0.25} castShadow>
              <boxGeometry args={[2.6, 3.6, 0.5]} />
              <meshStandardMaterial color={STONE_DARK} roughness={1} flatShading />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/** A faint mesa range on the horizon. */
function Mesas() {
  const items = useMemo(() => {
    const rand = mulberry(919);
    return [...Array(11)].map((_, i) => {
      const a = -Math.PI * 0.95 + (i / 10) * Math.PI * 0.9 + (rand() - 0.5) * 0.15;
      const r = 215 + rand() * 40;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 16 + rand() * 26, w: 20 + rand() * 26 };
    });
  }, []);
  return (
    <group>
      {items.map((m, i) => (
        <mesh key={i} position={[m.x, m.h / 2 - 4, m.z]}>
          <cylinderGeometry args={[m.w * 0.7, m.w, m.h, 7]} />
          <meshStandardMaterial color="#e2b9b4" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* life in the sand                                                          */
/* ------------------------------------------------------------------------ */

const PRINTS = 160;

/** Footprints left behind both strangers, which the wind slowly smooths away. */
function Footprints() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const prints = useRef<{ x: number; z: number; ry: number; at: number }[]>([]);
  const last = useRef({ A: { x: NaN, z: NaN, left: false }, B: { x: NaN, z: NaN, left: false } });
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const geo = useMemo(() => new THREE.CircleGeometry(0.09, 8).scale(1, 1.7, 1), []);

  useFrame(() => {
    const now = performance.now();
    const who = [
      { k: 'A' as const, p: rt.local },
      { k: 'B' as const, p: rt.peer },
    ];
    for (const { k, p } of who) {
      const l = last.current[k];
      if (Number.isNaN(l.x) || Math.hypot(p.x - l.x, p.z - l.z) > 2) {
        l.x = p.x;
        l.z = p.z;
        continue;
      }
      if (Math.hypot(p.x - l.x, p.z - l.z) < 0.42) continue;
      const ry = Math.atan2(p.x - l.x, p.z - l.z);
      l.x = p.x;
      l.z = p.z;
      l.left = !l.left;
      if (Math.hypot(p.x, p.z) < WALL.inner + 0.2) continue; // no prints on the paving
      const side = l.left ? 0.12 : -0.12;
      prints.current.push({ x: p.x + Math.cos(ry) * side, z: p.z - Math.sin(ry) * side, ry, at: now });
      if (prints.current.length > PRINTS) prints.current.shift();
    }
    const m = mesh.current;
    if (!m) return;
    prints.current.forEach((f, i) => {
      const age = (now - f.at) / 14000;
      tmp.position.set(f.x, 0.012, f.z);
      tmp.rotation.set(-Math.PI / 2, 0, f.ry + Math.PI);
      tmp.scale.setScalar(Math.max(0.001, 1 - age));
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    });
    m.count = prints.current.length;
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geo, undefined, PRINTS]} frustumCulled={false}>
      <meshBasicMaterial color="#c99c86" transparent opacity={0.35} depthWrite={false} />
    </instancedMesh>
  );
}

const GRAINS = 260;

/** Sand blowing on the wind, low over the ground. */
function BlowingSand() {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const rand = mulberry(12);
    const p = new Float32Array(GRAINS * 3);
    for (let i = 0; i < GRAINS; i++) p.set([(rand() - 0.5) * 90, rand() * 2.2, (rand() - 0.5) * 50], i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  const speeds = useMemo(() => {
    const rand = mulberry(13);
    return [...Array(GRAINS)].map(() => 3 + rand() * 5);
  }, []);
  useFrame(({ clock }, dt) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < GRAINS; i++) {
      let x = p.getX(i) + speeds[i]! * dt;
      let y = p.getY(i) + Math.sin(clock.elapsedTime * 2 + i) * dt * 0.3;
      if (x > 45) {
        x = -45;
        y = Math.random() * 2.2;
      }
      p.setXY(i, x, y);
    }
    p.needsUpdate = true;
  });
  return (
    <points geometry={geo}>
      <pointsMaterial color="#fff1de" size={0.09} transparent opacity={0.7} depthWrite={false} />
    </points>
  );
}

export function Desert() {
  return (
    <group>
      <Sand />
      <CourtyardWall />
      <Path role="A" />
      <Path role="B" />
      <Gate role="A" />
      <Gate role="B" />
      <Plate role="A" />
      <Plate role="B" />
      <Monuments />
      <Mesas />
      <Footprints />
      <BlowingSand />
    </group>
  );
}
