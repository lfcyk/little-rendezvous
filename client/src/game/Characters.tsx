import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { INTERACT_RANGE, WALK_SPEED, bridgesOpen, itemWorld, layoutById, other, rockPositions, stepToward, type Role } from '@lr/shared';
import { useStore, sendMsg } from '../state/store.ts';
import { rt } from './runtime.ts';
import { celebration } from './Environment.tsx';
import { ROLE_COLOR, ROLE_GLOW } from './palette.ts';

interface Pose {
  x: number;
  z: number;
  ry: number;
  moving: boolean;
}

/**
 * A little robed figure with a floating light above its head.
 * Expressive through movement alone: it bobs as it walks, breathes when
 * still, and hops when the world celebrates.
 */
function Figure({ role, pose, isMe, ghost }: { role: Role; pose: () => Pose; isMe: boolean; ghost: boolean }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const orb = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const mats = useRef<THREE.Material[]>([]);
  const walkPhase = useRef(Math.random() * 10);

  useEffect(() => {
    mats.current = [];
    root.current?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !mats.current.includes(m)) {
        m.transparent = true;
        mats.current.push(m);
      }
    });
  }, []);

  useFrame(({ clock }, dt) => {
    const p = pose();
    const g = root.current;
    const b = body.current;
    if (!g || !b) return;
    const t = clock.elapsedTime;
    g.position.set(p.x, 0, p.z);
    // shortest-path rotation smoothing
    let d = p.ry - g.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y += d * (1 - Math.exp(-dt * 12));

    if (p.moving) walkPhase.current += dt * 11;
    const c = celebration();
    const hopping = rt.celebrateAt && performance.now() - rt.celebrateAt < 4200 && c > 0;
    const hop = hopping ? Math.abs(Math.sin((performance.now() - rt.celebrateAt) / 260 + (isMe ? 0 : 1.2))) * 0.45 : 0;
    const bob = p.moving ? Math.abs(Math.sin(walkPhase.current)) * 0.09 : 0;
    b.position.y = bob + hop;
    b.rotation.x = THREE.MathUtils.damp(b.rotation.x, p.moving ? 0.12 : 0, 8, dt);
    b.rotation.z = p.moving ? Math.sin(walkPhase.current) * 0.05 : 0;
    const breathe = 1 + Math.sin(t * 2.1 + (isMe ? 0 : 1)) * 0.018;
    b.scale.set(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));

    if (orb.current) {
      orb.current.position.set(Math.sin(t * 1.3) * 0.12, 1.72 + Math.sin(t * 2.4) * 0.06 + hop, Math.cos(t * 1.3) * 0.12 - 0.05);
    }
    if (halo.current) halo.current.opacity = 0.35 + Math.sin(t * 2.4) * 0.15;
    const alpha = ghost ? 0.3 + Math.sin(t * 2) * 0.08 : 1;
    for (const m of mats.current) {
      const base = (m.userData.baseOpacity as number | undefined) ?? (m.userData.baseOpacity = m.opacity);
      m.opacity = base * alpha;
    }
  });

  const color = ROLE_COLOR[role];
  return (
    <group ref={root}>
      {/* soft contact shadow */}
      <mesh position-y={0.015} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.46, 32]} />
        <meshBasicMaterial color="#3d3450" transparent opacity={0.12} depthWrite={false} />
      </mesh>
      {isMe && (
        <mesh position-y={0.025} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.58, 0.66, 48]} />
          <meshBasicMaterial ref={halo} color={ROLE_GLOW[role]} transparent opacity={0.4} toneMapped={false} depthWrite={false} />
        </mesh>
      )}
      <group ref={body}>
        <mesh position-y={0.46} castShadow>
          <cylinderGeometry args={[0.17, 0.42, 0.88, 24]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
        {/* hem */}
        <mesh position-y={0.04}>
          <cylinderGeometry args={[0.43, 0.44, 0.07, 24]} />
          <meshStandardMaterial color={ROLE_GLOW[role]} roughness={0.6} />
        </mesh>
        {/* scarf */}
        <mesh position-y={0.88} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.18, 0.065, 10, 24]} />
          <meshStandardMaterial color="#fff1dc" roughness={0.8} />
        </mesh>
        <mesh position={[0.1, 0.76, 0.17]} rotation={[0.3, 0, -0.25]}>
          <boxGeometry args={[0.09, 0.22, 0.04]} />
          <meshStandardMaterial color="#fff1dc" roughness={0.8} />
        </mesh>
        {/* head */}
        <mesh position-y={1.15} castShadow>
          <sphereGeometry args={[0.28, 28, 20]} />
          <meshStandardMaterial color="#fff5ec" roughness={0.55} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.09, 1.17, 0.255]}>
            <sphereGeometry args={[0.032, 10, 8]} />
            <meshBasicMaterial color="#3d3450" />
          </mesh>
        ))}
        {/* rosy cheeks */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.15, 1.1, 0.225]} rotation-y={s * 0.5}>
            <circleGeometry args={[0.04, 12]} />
            <meshBasicMaterial color="#f7a9a0" transparent opacity={0.6} />
          </mesh>
        ))}
        {/* little hood tip */}
        <mesh position={[0, 1.38, -0.06]} rotation-x={-0.35}>
          <coneGeometry args={[0.13, 0.26, 16]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      </group>
      {/* the floating light */}
      <mesh ref={orb}>
        <sphereGeometry args={[0.08, 16, 12]} />
        <meshBasicMaterial color={ROLE_GLOW[role]} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A name or a whisper hovering above a figure for the first moments. */
function Whisper({ pose, text, showFor, delay = 0 }: { pose: () => Pose; text: string; showFor: number; delay?: number }) {
  const g = useRef<THREE.Group>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setVisible(true), delay);
    const b = setTimeout(() => setVisible(false), delay + showFor);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [showFor, delay, text]);
  useFrame(() => {
    const p = pose();
    g.current?.position.set(p.x, 2.25, p.z);
  });
  return (
    <group ref={g}>
      <Html center zIndexRange={[10, 0]}>
        <div className="label-3d" style={{ opacity: visible ? 1 : 0 }}>
          {text}
        </div>
      </Html>
    </group>
  );
}

/** You: predicted locally, validated by the server. */
function LocalPlayer() {
  const role = useStore((s) => s.session?.role ?? 'A');
  const round = useStore((s) => s.puzzle?.round ?? 0);
  const lastSent = useRef({ x: Infinity, z: Infinity, ry: Infinity, at: 0 });

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const puzzle = useStore.getState().puzzle;
    if (!puzzle) return;
    const open = bridgesOpen(puzzle);
    const L = rt.local;

    // keyboard
    let ix = 0;
    let iz = 0;
    const k = rt.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) iz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) iz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
    if (ix || iz) {
      // rotate screen directions into the world by the camera's yaw
      const c = Math.cos(rt.camYaw);
      const sn = Math.sin(rt.camYaw);
      [ix, iz] = [ix * c + iz * sn, -ix * sn + iz * c];
      rt.target = null;
      rt.pendingInteract = null;
      rt.lastInputAt = performance.now();
    } else if (rt.target) {
      const dx = rt.target.x - L.x;
      const dz = rt.target.z - L.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.08) rt.target = null;
      else {
        ix = dx / d;
        iz = dz / d;
      }
    }

    let moving = false;
    const len = Math.hypot(ix, iz);
    if (len > 0) {
      const step = Math.min(WALK_SPEED * dt, rt.target ? Math.hypot(rt.target.x - L.x, rt.target.z - L.z) : Infinity);
      const next = stepToward(L, { x: L.x + (ix / len) * step, z: L.z + (iz / len) * step }, role, open, rockPositions(puzzle));
      moving = Math.hypot(next.x - L.x, next.z - L.z) > 1e-4;
      if (!moving && rt.target) rt.target = null; // walked into the edge of the world
      L.x = next.x;
      L.z = next.z;
      if (moving) L.ry = Math.atan2(ix, iz);
    }
    rt.moving = moving;

    // touch a piece once close enough
    if (rt.pendingInteract) {
      const it = layoutById(puzzle.layoutId).items.find((i) => i.id === rt.pendingInteract);
      if (!it) rt.pendingInteract = null;
      else {
        const w = itemWorld(it, puzzle);
        const d = Math.hypot(w.x - L.x, w.z - L.z);
        const st = rt.pendingStance;
        // rocks: push once standing on the near side; everything else: once in reach
        const ready = st ? Math.hypot(st.x - L.x, st.z - L.z) < 0.35 : d <= INTERACT_RANGE - 0.25;
        if (ready) {
          rt.pendingInteract = null;
          rt.pendingStance = null;
          rt.target = null;
          L.ry = Math.atan2(w.x - L.x, w.z - L.z);
          sendMsg({ t: 'move', x: L.x, z: L.z, ry: L.ry });
          sendMsg({ t: 'interact', id: it.id, seq: ++rt.seq });
        } else if (!rt.target) {
          rt.pendingInteract = null;
          rt.pendingStance = null;
        }
      }
    }

    // after the celebration, idle figures turn to look at each other
    if (!moving && puzzle.stage === 'complete' && performance.now() - rt.lastInputAt > 1500) {
      const want = Math.atan2(rt.peer.x - L.x, rt.peer.z - L.z);
      let d = want - L.ry;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      L.ry += d * (1 - Math.exp(-dt * 3));
    }

    // send our pose ~15 times a second while it changes
    const now = performance.now();
    const s = lastSent.current;
    if (now - s.at > 66 && (Math.abs(s.x - L.x) > 0.01 || Math.abs(s.z - L.z) > 0.01 || Math.abs(s.ry - L.ry) > 0.05)) {
      sendMsg({ t: 'move', x: L.x, z: L.z, ry: L.ry });
      lastSent.current = { x: L.x, z: L.z, ry: L.ry, at: now };
    }
  });

  const pose = () => ({ ...rt.local, moving: rt.moving });
  return (
    <>
      <Figure role={role} pose={pose} isMe ghost={false} />
      {round === 0 && <Whisper pose={pose} text="you" showFor={6500} delay={1800} />}
    </>
  );
}

/** Them: smoothly interpolated toward the latest pose from the server. */
function Peer() {
  const role = useStore((s) => other(s.session?.role ?? 'A'));
  const connected = useStore((s) => s.partnerConnected);
  const name = useStore((s) => s.partnerName);
  const round = useStore((s) => s.puzzle?.round ?? 0);
  const moving = useRef(false);

  useFrame((_, dt) => {
    const p = rt.peer;
    const k = 1 - Math.exp(-dt * 10);
    const dx = p.tx - p.x;
    const dz = p.tz - p.z;
    p.x += dx * k;
    p.z += dz * k;
    p.ry = p.try;
    moving.current = Math.hypot(dx, dz) > 0.04;
  });

  const pose = () => ({ x: rt.peer.x, z: rt.peer.z, ry: rt.peer.ry, moving: moving.current });
  return (
    <>
      <Figure role={role} pose={pose} isMe={false} ghost={!connected} />
      {round === 0 && <Whisper pose={pose} text={name ?? 'someone'} showFor={6500} delay={1200} />}
    </>
  );
}

export function Characters() {
  return (
    <>
      <LocalPlayer />
      <Peer />
    </>
  );
}
