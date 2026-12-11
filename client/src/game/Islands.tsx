import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BRIDGES, CENTER, ISLANDS, PLATES, type Role } from '@lr/shared';
import { useStore } from '../state/store.ts';
import { mulberry, celebration } from './Environment.tsx';
import { PAL, ROLE_COLOR, ROLE_GLOW, ROLE_SOFT } from './palette.ts';

interface IslandProps {
  x: number;
  z: number;
  r: number;
  top: string;
  seed: number;
  /** angles (radians) to keep clear of decorations, e.g. where bridges land */
  clear: number[];
  decoRadius: [number, number];
}

function Island({ x, z, r, top, seed, clear, decoRadius }: IslandProps) {
  const deco = useMemo(() => {
    const rand = mulberry(seed);
    const items: { x: number; z: number; kind: 'tree' | 'bush' | 'crystal' | 'stone'; s: number; c: string; rot: number }[] = [];
    let tries = 0;
    while (items.length < Math.round(r * 2.2) && tries++ < 200) {
      const a = rand() * Math.PI * 2;
      if (clear.some((c) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) < 0.55)) continue;
      const d = decoRadius[0] + rand() * (decoRadius[1] - decoRadius[0]);
      const px = Math.cos(a) * d;
      const pz = Math.sin(a) * d;
      if (items.some((i) => Math.hypot(i.x - px, i.z - pz) < 1.1)) continue;
      const k = rand();
      items.push({
        x: px,
        z: pz,
        kind: k < 0.35 ? 'tree' : k < 0.6 ? 'bush' : k < 0.82 ? 'crystal' : 'stone',
        s: 0.7 + rand() * 0.6,
        c: ['#f3bfd0', '#fbd3c1', '#d8cdf6', '#f7dca6', '#c9e0d0'][Math.floor(rand() * 5)]!,
        rot: rand() * Math.PI,
      });
    }
    const stalactites = [...Array(5)].map(() => ({
      x: (rand() - 0.5) * r * 1.1,
      z: (rand() - 0.5) * r * 1.1,
      h: r * (0.5 + rand() * 0.7),
      w: r * (0.18 + rand() * 0.18),
    }));
    return { items, stalactites };
  }, [seed, r, clear, decoRadius]);

  return (
    <group position={[x, 0, z]}>
      {/* grassy top */}
      <mesh position-y={-0.3} receiveShadow>
        <cylinderGeometry args={[r, r * 0.98, 0.6, 48]} />
        <meshStandardMaterial color={top} roughness={0.95} />
      </mesh>
      {/* earthy rim */}
      <mesh position-y={-0.72} receiveShadow>
        <cylinderGeometry args={[r * 0.98, r * 0.9, 0.3, 24]} />
        <meshStandardMaterial color={PAL.rim} roughness={1} flatShading />
      </mesh>
      {/* floating rock underside */}
      <mesh position-y={-0.87 - r * 0.8} rotation-x={Math.PI} castShadow>
        <coneGeometry args={[r * 0.9, r * 1.6, 9, 3]} />
        <meshStandardMaterial color={PAL.rock} roughness={0.9} flatShading />
      </mesh>
      {deco.stalactites.map((s, i) => (
        <mesh key={i} position={[s.x, -0.9 - s.h / 2, s.z]} rotation-x={Math.PI}>
          <coneGeometry args={[s.w, s.h, 6]} />
          <meshStandardMaterial color={PAL.rockDark} roughness={0.9} flatShading />
        </mesh>
      ))}
      {deco.items.map((d, i) => (
        <Deco key={i} {...d} />
      ))}
    </group>
  );
}

function Deco({ x, z, kind, s, c, rot }: { x: number; z: number; kind: string; s: number; c: string; rot: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const bloom = 1 + celebration() * 0.18 * (kind === 'tree' || kind === 'bush' ? 1 : 0);
    ref.current.scale.setScalar(s * bloom);
    if (kind === 'tree') ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + x) * 0.03;
  });
  return (
    <group ref={ref} position={[x, 0, z]} rotation-y={rot}>
      {kind === 'tree' && (
        <>
          <mesh position-y={0.35} castShadow>
            <cylinderGeometry args={[0.06, 0.09, 0.7, 6]} />
            <meshStandardMaterial color="#b99aa8" />
          </mesh>
          <mesh position-y={1.0} castShadow>
            <icosahedronGeometry args={[0.55, 0]} />
            <meshStandardMaterial color={c} flatShading roughness={0.8} />
          </mesh>
          <mesh position={[0.25, 1.35, 0.1]} castShadow>
            <icosahedronGeometry args={[0.32, 0]} />
            <meshStandardMaterial color={c} flatShading roughness={0.8} />
          </mesh>
        </>
      )}
      {kind === 'bush' && (
        <mesh position-y={0.22} castShadow>
          <icosahedronGeometry args={[0.36, 0]} />
          <meshStandardMaterial color={c} flatShading roughness={0.85} />
        </mesh>
      )}
      {kind === 'crystal' && (
        <group>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[Math.cos(i * 2.1) * 0.18, 0.3 + i * 0.05, Math.sin(i * 2.1) * 0.18]} rotation={[0.2 * i, i, 0.25 - i * 0.2]}>
              <octahedronGeometry args={[0.22 + i * 0.05, 0]} />
              <meshStandardMaterial color="#e9e2ff" emissive="#c7b7ec" emissiveIntensity={0.6} roughness={0.3} />
            </mesh>
          ))}
        </group>
      )}
      {kind === 'stone' && (
        <mesh position-y={0.12} scale={[1, 0.6, 0.8]} castShadow>
          <dodecahedronGeometry args={[0.3, 0]} />
          <meshStandardMaterial color="#e6d9e8" flatShading />
        </mesh>
      )}
    </group>
  );
}

function Bridge({ role }: { role: Role }) {
  const bridge = useStore((s) => s.puzzle?.bridge ?? 'retracted');
  const b = BRIDGES[role];
  const dir = role === 'A' ? 1 : -1; // from the side island towards the centre
  const anchor = role === 'A' ? b.x0 : b.x1;
  const len = b.x1 - b.x0;
  const N = 9;
  const pitch = len / N;
  const ext = useRef(0);
  const planks = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }, dt) => {
    const target = bridge === 'locked' ? 1 : bridge === 'reaching' ? 0.42 + Math.sin(clock.elapsedTime * 6) * 0.025 : 0;
    ext.current = THREE.MathUtils.damp(ext.current, target, bridge === 'locked' ? 2.5 : 4, dt);
    planks.current?.children.forEach((p, i) => {
      const k = THREE.MathUtils.clamp(ext.current * N - i, 0, 1);
      p.scale.set(1, k, k);
      p.position.y = -0.07 - (1 - k) * 0.8;
      p.visible = k > 0.01;
    });
    if (glow.current) glow.current.emissiveIntensity = bridge === 'locked' ? 0.25 : bridge === 'reaching' ? 0.6 + Math.sin(clock.elapsedTime * 6) * 0.2 : 0;
  });

  return (
    <group position={[anchor, 0, 0]}>
      <group ref={planks}>
        {[...Array(N)].map((_, i) => (
          <mesh key={i} position={[dir * (i + 0.5) * pitch, -0.07, 0]} castShadow receiveShadow>
            <boxGeometry args={[pitch - 0.07, 0.14, b.halfWidth * 2]} />
            <meshStandardMaterial ref={i === 0 ? glow : undefined} color={i % 2 ? '#efe1d4' : '#f6ebe0'} emissive={ROLE_GLOW[role]} emissiveIntensity={0} />
          </mesh>
        ))}
      </group>
      {/* posts at the island end */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.35, s * (b.halfWidth + 0.05)]} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 0.7, 8]} />
          <meshStandardMaterial color={ROLE_COLOR[role]} />
        </mesh>
      ))}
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

const SIDE_CLEAR_A = [0, Math.atan2(PLATES.A.z - ISLANDS.A.z, PLATES.A.x - ISLANDS.A.x), Math.PI * 0.35];
const SIDE_CLEAR_B = [Math.PI, Math.atan2(PLATES.B.z - ISLANDS.B.z, PLATES.B.x - ISLANDS.B.x), Math.PI * 0.65];
const CENTER_CLEAR = [0, Math.PI, Math.atan2(-5.4, -3.6), Math.atan2(-5.4, 3.6), Math.atan2(3.6, -5.4), -Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4];
const SIDE_R: [number, number] = [ISLANDS.A.r * 0.62, ISLANDS.A.r * 0.86];
const CENTER_R: [number, number] = [CENTER.r * 0.9, CENTER.r * 0.96];

export function Islands() {
  return (
    <group>
      <Island x={CENTER.x} z={CENTER.z} r={CENTER.r} top={PAL.topCenter} seed={3} clear={CENTER_CLEAR} decoRadius={CENTER_R} />
      <Island x={ISLANDS.A.x} z={ISLANDS.A.z} r={ISLANDS.A.r} top="#f8e6dc" seed={11} clear={SIDE_CLEAR_A} decoRadius={SIDE_R} />
      <Island x={ISLANDS.B.x} z={ISLANDS.B.z} r={ISLANDS.B.r} top="#ebe6f7" seed={17} clear={SIDE_CLEAR_B} decoRadius={SIDE_R} />
      <Bridge role="A" />
      <Bridge role="B" />
      <Plate role="A" />
      <Plate role="B" />
    </group>
  );
}
