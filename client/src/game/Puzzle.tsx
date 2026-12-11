import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CRYSTAL, PLATES, STONES, gridToWorld, itemWorld, layoutById, type ItemDef, type Role } from '@lr/shared';
import { useStore } from '../state/store.ts';
import { fxBus } from '../state/bus.ts';
import { sound } from '../audio/sound.ts';
import { approachItem, wobbles } from './controls.ts';
import { celebration } from './Environment.tsx';
import { PAL, ROLE_COLOR, ROLE_GLOW, ROLE_SOFT } from './palette.ts';

const BEAM_Y = 1.0;

const hoverOn = (e: ThreeEvent<PointerEvent>, ok: boolean) => {
  e.stopPropagation();
  document.body.style.cursor = ok ? 'pointer' : 'default';
};
const hoverOff = () => (document.body.style.cursor = 'auto');

function useWobble(id: string) {
  return (t: number) => {
    const w = wobbles.get(id);
    if (!w) return 0;
    const age = (t - w) / 1000;
    if (age > 0.5) return 0;
    return Math.sin(age * 40) * 0.08 * (1 - age / 0.5);
  };
}

/** A soft ring on the ground showing whose piece this is. */
function OwnerRing({ role, mine, r = 0.62 }: { role: Role; mine: boolean; r?: number }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = mine ? 0.55 + Math.sin(clock.elapsedTime * 2.2) * 0.3 : 0.35;
  });
  return (
    <mesh position-y={0.02} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r, r + 0.12, 48]} />
      <meshBasicMaterial ref={mat} color={ROLE_GLOW[role]} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function Mirror({ item, state, lit, me, interactive }: { item: ItemDef; state: number; lit: boolean; me: Role; interactive: boolean }) {
  const w = itemWorld(item);
  const mine = item.owner === me;
  const panel = useRef<THREE.Group>(null);
  const face = useRef<THREE.MeshStandardMaterial>(null);
  const wobble = useWobble(item.id);

  useFrame((_, dt) => {
    if (!panel.current) return;
    const target = state === 0 ? Math.PI / 4 : -Math.PI / 4;
    panel.current.rotation.y = THREE.MathUtils.damp(panel.current.rotation.y, target, 7, dt) ;
    panel.current.rotation.z = wobble(performance.now());
    panel.current.position.y = BEAM_Y + 0.08 + Math.sin(performance.now() / 700 + w.x) * 0.05;
    if (face.current) face.current.emissiveIntensity = THREE.MathUtils.damp(face.current.emissiveIntensity, lit ? 0.9 : 0.12, 5, dt);
  });

  return (
    <group
      position={[w.x, 0, w.z]}
      onClick={(e) => {
        e.stopPropagation();
        if (!approachItem(item, mine, interactive)) sound.fx({ t: 'fx', kind: 'refused' }, me);
      }}
      onPointerOver={(e) => hoverOn(e, mine && interactive)}
      onPointerOut={hoverOff}
    >
      <OwnerRing role={item.owner} mine={mine && interactive} />
      <mesh position-y={0.15} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.5, 0.3, 24]} />
        <meshStandardMaterial color={ROLE_SOFT[item.owner]} roughness={0.7} />
      </mesh>
      <group ref={panel} position-y={BEAM_Y} rotation-y={state === 0 ? Math.PI / 4 : -Math.PI / 4}>
        <mesh castShadow>
          <boxGeometry args={[1.2, 1.3, 0.07]} />
          <meshStandardMaterial ref={face} color={PAL.pearl} metalness={0.05} roughness={0.25} emissive={PAL.light} emissiveIntensity={0.12} />
        </mesh>
        {/* glowing edges in the owner's colour */}
        {[-1, 1].map((s) => (
          <mesh key={s} position-x={s * 0.63}>
            <cylinderGeometry args={[0.04, 0.04, 1.36, 8]} />
            <meshStandardMaterial color={ROLE_COLOR[item.owner]} emissive={ROLE_GLOW[item.owner]} emissiveIntensity={0.9} toneMapped={false} />
          </mesh>
        ))}
        <mesh position-y={0.85}>
          <octahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial color={ROLE_COLOR[item.owner]} emissive={ROLE_GLOW[item.owner]} emissiveIntensity={1.2} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Gate({ item, open, me, interactive }: { item: ItemDef; open: boolean; me: Role; interactive: boolean }) {
  const w = itemWorld(item);
  const mine = item.owner === me;
  const block = useRef<THREE.Group>(null);
  const wobble = useWobble(item.id);
  useFrame(({ clock }, dt) => {
    if (!block.current) return;
    const s = block.current.scale;
    s.y = THREE.MathUtils.damp(s.y, open ? 0.06 : 1, 6, dt);
    block.current.position.x = wobble(performance.now());
    block.current.rotation.y = open ? 0 : Math.sin(clock.elapsedTime * 0.6 + w.x) * 0.06;
  });
  return (
    <group
      position={[w.x, 0, w.z]}
      onClick={(e) => {
        e.stopPropagation();
        if (!approachItem(item, mine, interactive)) sound.fx({ t: 'fx', kind: 'refused' }, me);
      }}
      onPointerOver={(e) => hoverOn(e, mine && interactive)}
      onPointerOut={hoverOff}
    >
      <OwnerRing role={item.owner} mine={mine && interactive} r={0.78} />
      <mesh position-y={0.04} receiveShadow>
        <cylinderGeometry args={[0.75, 0.8, 0.08, 6]} />
        <meshStandardMaterial color={ROLE_SOFT[item.owner]} />
      </mesh>
      <group ref={block}>
        <mesh position-y={0.85} castShadow>
          <cylinderGeometry args={[0.55, 0.62, 1.7, 6]} />
          <meshStandardMaterial
            color={ROLE_SOFT[item.owner]}
            emissive={ROLE_GLOW[item.owner]}
            emissiveIntensity={0.35}
            roughness={0.25}
            transparent
            opacity={0.88}
            flatShading
          />
        </mesh>
        <mesh position-y={1.78}>
          <octahedronGeometry args={[0.2, 0]} />
          <meshStandardMaterial color={ROLE_COLOR[item.owner]} emissive={ROLE_GLOW[item.owner]} emissiveIntensity={1} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Lantern({ gx, gz }: { gx: number; gz: number }) {
  const w = gridToWorld(gx, gz);
  const orb = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (orb.current) orb.current.position.y = BEAM_Y + Math.sin(clock.elapsedTime * 1.4) * 0.06;
  });
  return (
    <group position={[w.x, 0, w.z]}>
      <mesh position-y={0.25} castShadow>
        <cylinderGeometry args={[0.35, 0.5, 0.5, 8]} />
        <meshStandardMaterial color="#efe3d6" flatShading />
      </mesh>
      <mesh position-y={BEAM_Y} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.42, 0.05, 10, 32]} />
        <meshStandardMaterial color={PAL.gold} metalness={0.4} roughness={0.3} />
      </mesh>
      <mesh ref={orb} position-y={BEAM_Y}>
        <sphereGeometry args={[0.24, 24, 16]} />
        <meshBasicMaterial color={[1.7, 1.45, 1.05]} toneMapped={false} />
      </mesh>
      <pointLight position-y={BEAM_Y} color="#ffe2b0" intensity={2.5} distance={5} decay={2} />
    </group>
  );
}

const _geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateZ(Math.PI / 2);
const MAX_SEGMENTS = 14;

/** The light, drawn as if it travels from the lantern each time its path changes. */
function Beam({ points, hit }: { points: [number, number][]; hit: boolean }) {
  const cores = useRef<(THREE.Mesh | null)[]>([]);
  const glows = useRef<(THREE.Mesh | null)[]>([]);
  const spark = useRef<THREE.Mesh>(null);
  const shown = useRef(0);
  const prev = useRef<[number, number][]>([]);
  const lastVertex = useRef(0);

  const lengths = useMemo(() => {
    const ls: number[] = [];
    for (let i = 1; i < points.length; i++) ls.push(Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
    return ls;
  }, [points]);
  const total = lengths.reduce((a, b) => a + b, 0);

  // keep whatever stretch of light is unchanged; regrow from where it diverges
  useEffect(() => {
    const old = prev.current;
    prev.current = points;
    if (!old.length) {
      lastVertex.current = points.length; // first appearance: draw it in silence
      return;
    }
    const same = (a?: [number, number], b?: [number, number]) => !!a && !!b && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
    let shared = 0;
    let segs = 0;
    for (let i = 1; i < points.length - 1 && i < old.length - 1; i++) {
      if (!same(points[i - 1], old[i - 1]) || !same(points[i], old[i])) break;
      shared += lengths[i - 1]!;
      segs = i;
    }
    shown.current = Math.min(shown.current, shared);
    lastVertex.current = Math.min(lastVertex.current, segs);
  }, [points, lengths]);

  useFrame(({ clock }, dt) => {
    shown.current = Math.min(total, shown.current + dt * 16);
    let remaining = shown.current;
    let endX = points[0]?.[0] ?? 0;
    let endZ = points[0]?.[1] ?? 0;
    let vertex = 0;
    for (let i = 0; i < MAX_SEGMENTS; i++) {
      const core = cores.current[i];
      const glow = glows.current[i];
      if (!core || !glow) continue;
      const a = points[i];
      const b = points[i + 1];
      const len = lengths[i] ?? 0;
      if (!a || !b || remaining <= 0) {
        core.visible = glow.visible = false;
        continue;
      }
      const l = Math.min(len, remaining);
      if (l >= len - 1e-3) vertex = i + 1;
      remaining -= l;
      const dx = (b[0] - a[0]) / len;
      const dz = (b[1] - a[1]) / len;
      endX = a[0] + dx * l;
      endZ = a[1] + dz * l;
      for (const m of [core, glow]) {
        m.visible = true;
        m.position.set(a[0] + (dx * l) / 2, BEAM_Y, a[1] + (dz * l) / 2);
        m.rotation.set(0, -Math.atan2(dz, dx), 0);
      }
      const flick = 1 + Math.sin(clock.elapsedTime * 9 + i) * 0.08;
      core.scale.set(l, 0.075 * flick, 0.075 * flick);
      glow.scale.set(l, 0.26 * flick, 0.26 * flick);
    }
    // a rising note each time the light reaches a new piece
    if (vertex > lastVertex.current) {
      if (vertex >= 2) sound.beamNote(vertex);
      lastVertex.current = vertex;
    }
    if (spark.current) {
      spark.current.position.set(endX, BEAM_Y, endZ);
      spark.current.scale.setScalar((hit ? 0.32 : 0.2) * (1 + Math.sin(clock.elapsedTime * 12) * 0.2));
    }
  });

  return (
    <group>
      {[...Array(MAX_SEGMENTS)].map((_, i) => (
        <group key={i}>
          <mesh ref={(m) => void (cores.current[i] = m)} geometry={_geo} visible={false}>
            <meshBasicMaterial color={[3, 2.7, 2.1]} toneMapped={false} />
          </mesh>
          <mesh ref={(m) => void (glows.current[i] = m)} geometry={_geo} visible={false}>
            <meshBasicMaterial color="#ffe2b0" transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh ref={spark}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color={[3, 2.6, 1.8]} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The sleeping crystal at the heart of the little world. */
function Crystal() {
  const stage = useStore((s) => s.puzzle?.stage ?? 'bridge');
  const holding = useStore((s) => s.puzzle?.holding ?? false);
  const gem = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const rings = useRef<THREE.Group>(null);
  const pillar = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const charge = useRef(0);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const c = celebration();
    const awake = stage === 'awaken' || stage === 'complete';
    charge.current = THREE.MathUtils.damp(charge.current, holding ? 1 : stage === 'complete' ? 1 : 0, holding ? 1.2 : 3, dt);
    if (gem.current) {
      gem.current.rotation.y += dt * (0.25 + (awake ? 0.6 : 0) + charge.current * 1.5 + c * 1.2);
      gem.current.position.y = 1.55 + Math.sin(t * 1.2) * 0.08 + c * 0.6;
      const s = 1 + charge.current * 0.12 + c * 0.25 + (awake ? Math.sin(t * 3) * 0.03 : 0);
      gem.current.scale.set(s, s * 1.35, s);
    }
    if (mat.current) {
      const target = stage === 'complete' ? 1.5 : awake ? 0.55 + charge.current * 0.8 : 0.18;
      mat.current.emissiveIntensity = THREE.MathUtils.damp(mat.current.emissiveIntensity, target, 2, dt);
    }
    if (rings.current) {
      rings.current.rotation.y += dt * (0.2 + charge.current + c);
      rings.current.rotation.x = Math.sin(t * 0.3) * 0.2;
      const rs = 1 + c * 1.6;
      rings.current.scale.setScalar(rs);
      rings.current.position.y = 1.55 + c * 0.6;
    }
    if (pillar.current) {
      const m = pillar.current.material as THREE.MeshBasicMaterial;
      m.opacity = THREE.MathUtils.damp(m.opacity, c * 0.22, 2, dt);
      pillar.current.scale.set(0.25 + c * 0.3, 60 * c + 0.01, 0.25 + c * 0.3);
      pillar.current.position.y = 30 * c;
      pillar.current.visible = c > 0.001;
    }
    if (light.current) light.current.intensity = THREE.MathUtils.damp(light.current.intensity, awake ? 4 + c * 10 : 1.5, 2, dt);
  });

  return (
    <group>
      <mesh position-y={0.15} castShadow receiveShadow>
        <cylinderGeometry args={[CRYSTAL.r, CRYSTAL.r * 1.08, 0.3, 8]} />
        <meshStandardMaterial color="#efe4f3" flatShading />
      </mesh>
      <mesh position-y={0.4} castShadow>
        <cylinderGeometry args={[0.55, 0.75, 0.25, 8]} />
        <meshStandardMaterial color="#e3d6ef" flatShading />
      </mesh>
      <mesh ref={gem} position-y={1.55} castShadow>
        <octahedronGeometry args={[0.62, 0]} />
        <meshStandardMaterial ref={mat} color="#e8e0ff" emissive="#ffe6b5" emissiveIntensity={0.18} roughness={0.15} metalness={0.1} flatShading />
      </mesh>
      <group ref={rings} position-y={1.55}>
        <mesh rotation-x={Math.PI / 2.4}>
          <torusGeometry args={[1.05, 0.025, 8, 64]} />
          <meshStandardMaterial color={PAL.gold} emissive={PAL.gold} emissiveIntensity={0.6} />
        </mesh>
        <mesh rotation-x={-Math.PI / 3} rotation-y={0.6}>
          <torusGeometry args={[1.25, 0.018, 8, 64]} />
          <meshStandardMaterial color="#d8cdf6" emissive="#c7b7ec" emissiveIntensity={0.6} />
        </mesh>
      </group>
      <mesh ref={pillar} visible={false}>
        <cylinderGeometry args={[1, 1, 1, 24, 1, true]} />
        <meshBasicMaterial color="#fff1cf" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <pointLight ref={light} position-y={1.8} color="#ffe2b8" intensity={1.5} distance={14} decay={1.6} />
    </group>
  );
}

function Stone({ role }: { role: Role }) {
  const stage = useStore((s) => s.puzzle?.stage ?? 'bridge');
  const on = useStore((s) => s.puzzle?.stones[role] ?? false);
  const holding = useStore((s) => s.puzzle?.holding ?? false);
  const p = STONES[role];
  const g = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const thread = useRef<THREE.Mesh>(null);
  const up = stage === 'awaken' || stage === 'complete';
  useFrame(({ clock }, dt) => {
    if (g.current) {
      g.current.position.y = THREE.MathUtils.damp(g.current.position.y, up ? 0 : -0.6, 2.2, dt);
      g.current.visible = g.current.position.y > -0.58;
    }
    if (mat.current) {
      const target = stage === 'complete' ? 1.6 : on ? 2 : up ? 0.5 + Math.sin(clock.elapsedTime * 2) * 0.3 : 0;
      mat.current.emissiveIntensity = THREE.MathUtils.damp(mat.current.emissiveIntensity, target, 5, dt);
    }
    if (thread.current) {
      const m = thread.current.material as THREE.MeshBasicMaterial;
      m.opacity = THREE.MathUtils.damp(m.opacity, holding || stage === 'complete' ? 0.7 : 0, 4, dt);
    }
  });
  const dx = -p.x;
  const len = Math.hypot(dx, -p.z);
  return (
    <group>
      <group ref={g} position={[p.x, -0.6, p.z]} visible={false}>
        <mesh position-y={0.06} receiveShadow castShadow>
          <cylinderGeometry args={[p.r * 0.85, p.r * 0.95, 0.16, 6]} />
          <meshStandardMaterial ref={mat} color={ROLE_SOFT[role]} emissive={ROLE_GLOW[role]} emissiveIntensity={0} toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={thread} position={[p.x / 2, 1.0, p.z / 2]} rotation-y={-Math.atan2(-p.z, dx)} geometry={_geo} scale={[len, 0.05, 0.05]}>
        <meshBasicMaterial color={ROLE_GLOW[role]} transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Expanding rings where something happened, in the colour of who did it. */
function Ripples() {
  const pool = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef<{ start: number; x: number; z: number; color: string }[]>([]);
  const next = useRef(0);
  const layoutId = useStore((s) => s.puzzle?.layoutId);

  useEffect(() => {
    const layout = layoutId ? layoutById(layoutId) : null;
    return fxBus.on((fx) => {
      let pos: { x: number; z: number } | null = null;
      if (fx.kind === 'toggle' && layout) {
        const it = layout.items.find((i) => i.id === fx.id);
        if (it) pos = itemWorld(it);
      } else if (fx.kind === 'plate' && fx.on && fx.role) pos = PLATES[fx.role];
      else if (fx.kind === 'stone' && fx.on && fx.role) pos = STONES[fx.role];
      else if (fx.kind === 'awaken' || fx.kind === 'complete') pos = { x: 0, z: 0 };
      else if (fx.kind === 'refused' && fx.id) wobbles.set(fx.id, performance.now());
      if (!pos) return;
      const color = fx.role ? ROLE_GLOW[fx.role] : PAL.gold;
      state.current[next.current] = { start: performance.now(), x: pos.x, z: pos.z, color };
      next.current = (next.current + 1) % 8;
    });
  }, [layoutId]);

  useFrame(() => {
    const now = performance.now();
    pool.current.forEach((m, i) => {
      if (!m) return;
      const s = state.current[i];
      const age = s ? (now - s.start) / 1400 : 2;
      m.visible = age < 1;
      if (!s || age >= 1) return;
      m.position.set(s.x, 0.05, s.z);
      m.scale.setScalar(0.4 + age * 3.2);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - age) * 0.8;
      mat.color.set(s.color);
    });
  });

  return (
    <>
      {[...Array(8)].map((_, i) => (
        <mesh key={i} ref={(m) => void (pool.current[i] = m)} rotation-x={-Math.PI / 2} visible={false}>
          <ringGeometry args={[0.9, 1, 48]} />
          <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

export function Puzzle() {
  const puzzle = useStore((s) => s.puzzle);
  const me = useStore((s) => s.session?.role ?? 'A');
  if (!puzzle) return null;
  const layout = layoutById(puzzle.layoutId);
  const interactive = puzzle.stage === 'light';
  const touched = new Set(puzzle.beam.touched);
  return (
    <group key={`${puzzle.layoutId}-${puzzle.round}`}>
      <Lantern gx={layout.source.gx} gz={layout.source.gz} />
      {layout.items.map((it) =>
        it.kind === 'mirror' ? (
          <Mirror key={it.id} item={it} state={puzzle.items[it.id] ?? it.initial} lit={touched.has(it.id)} me={me} interactive={interactive} />
        ) : (
          <Gate key={it.id} item={it} open={puzzle.items[it.id] === 1} me={me} interactive={interactive} />
        ),
      )}
      <Beam points={puzzle.beam.points} hit={puzzle.beam.hit} />
      <Crystal />
      <Stone role="A" />
      <Stone role="B" />
      <Ripples />
    </group>
  );
}


