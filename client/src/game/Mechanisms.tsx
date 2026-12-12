import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { BUTTON_WINDOW_MS, gridToWorld, itemWorld, signalOn, type ItemDef, type Layout, type PuzzleState, type Role } from '@lr/shared';
import { fxBus } from '../state/bus.ts';
import { sound } from '../audio/sound.ts';
import { approachItem, pulses, wobbles } from './controls.ts';
import { NEUTRAL, colorOf, glowOf, softOf } from './palette.ts';

export interface PieceProps {
  item: ItemDef;
  puzzle: PuzzleState;
  me: Role;
  interactive: boolean;
}

const hoverOn = (e: ThreeEvent<PointerEvent>, ok: boolean) => {
  e.stopPropagation();
  document.body.style.cursor = ok ? 'pointer' : 'default';
};
const hoverOff = () => (document.body.style.cursor = 'auto');

const wobbleAt = (id: string, t: number) => {
  const w = wobbles.get(id);
  if (!w) return 0;
  const age = (t - w) / 1000;
  return age > 0.5 ? 0 : Math.sin(age * 40) * 0.08 * (1 - age / 0.5);
};

/** Click handlers shared by every touchable piece. */
export function useTouch({ item, puzzle, me, interactive }: PieceProps) {
  const mine = item.kind === 'rock' || item.owner === me;
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (!approachItem(item, mine, interactive, puzzle)) sound.fx({ t: 'fx', kind: 'refused' }, me);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => hoverOn(e, mine && interactive),
    onPointerOut: hoverOff,
  };
}

export function OwnerRing({ owner, active, r = 0.62 }: { owner?: Role; active: boolean; r?: number }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = active ? 0.55 + Math.sin(clock.elapsedTime * 2.2) * 0.3 : 0.3;
  });
  return (
    <mesh position-y={0.02} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r, r + 0.12, 48]} />
      <meshBasicMaterial ref={mat} color={glowOf(owner)} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

/** A lever on a little plinth. It stays wherever it was last flipped. */
export function Lever(props: PieceProps) {
  const { item, puzzle, me, interactive } = props;
  const w = itemWorld(item);
  const on = puzzle.items[item.id] === 1;
  const arm = useRef<THREE.Group>(null);
  const touch = useTouch(props);
  useFrame((_, dt) => {
    if (!arm.current) return;
    arm.current.rotation.z = THREE.MathUtils.damp(arm.current.rotation.z, on ? -0.65 : 0.65, 9, dt);
    arm.current.rotation.x = wobbleAt(item.id, performance.now());
  });
  return (
    <group position={[w.x, 0, w.z]} {...touch}>
      <OwnerRing owner={item.owner} active={item.owner === me && interactive} />
      <mesh position-y={0.17} castShadow receiveShadow>
        <boxGeometry args={[0.8, 0.34, 0.55]} />
        <meshStandardMaterial color={softOf(item.owner)} roughness={0.7} />
      </mesh>
      <mesh position-y={0.36} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.12, 0.12, 0.6, 16]} />
        <meshStandardMaterial color="#e8dccd" />
      </mesh>
      <group ref={arm} position-y={0.36}>
        <mesh position-y={0.42} castShadow>
          <cylinderGeometry args={[0.045, 0.05, 0.84, 10]} />
          <meshStandardMaterial color="#d9c9b8" />
        </mesh>
        <mesh position-y={0.86} castShadow>
          <sphereGeometry args={[0.14, 18, 12]} />
          <meshStandardMaterial color={colorOf(item.owner)} emissive={glowOf(item.owner)} emissiveIntensity={on ? 1.3 : 0.4} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * A push-button on a pedestal. After a press it glows for a moment (a ring
 * that shrinks away) — buttons that share a group must all be pressed
 * while it lasts.
 */
export function Button(props: PieceProps & { latched: boolean }) {
  const { item, me, interactive, latched } = props;
  const w = itemWorld(item);
  const cap = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const pressedAt = useRef(0);
  const touch = useTouch(props);

  useEffect(
    () =>
      fxBus.on((fx) => {
        if (fx.kind === 'press' && fx.id === item.id) pressedAt.current = performance.now();
      }),
    [item.id],
  );

  useFrame(({ clock }, dt) => {
    const age = performance.now() - pressedAt.current;
    const down = latched || age < 350;
    if (cap.current) {
      cap.current.position.y = THREE.MathUtils.damp(cap.current.position.y, down ? 0.6 : 0.68, 18, dt);
      cap.current.position.x = wobbleAt(item.id, performance.now());
      const m = cap.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = latched ? 1.4 : age < BUTTON_WINDOW_MS ? 1.6 : 0.4 + Math.sin(clock.elapsedTime * 2) * 0.1;
    }
    if (ring.current) {
      const left = 1 - age / BUTTON_WINDOW_MS;
      ring.current.visible = !latched && left > 0;
      ring.current.scale.setScalar(0.6 + Math.max(0, left) * 0.9);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, left) * 0.9;
    }
  });

  return (
    <group position={[w.x, 0, w.z]} {...touch}>
      <OwnerRing owner={item.owner} active={item.owner === me && interactive && !latched} />
      <mesh position-y={0.28} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.46, 0.56, 20]} />
        <meshStandardMaterial color={softOf(item.owner)} roughness={0.7} />
      </mesh>
      <mesh ref={cap} position-y={0.68} castShadow>
        <cylinderGeometry args={[0.27, 0.29, 0.16, 24]} />
        <meshStandardMaterial color={colorOf(item.owner)} emissive={glowOf(item.owner)} emissiveIntensity={0.4} toneMapped={false} />
      </mesh>
      <mesh ref={ring} position-y={0.58} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.6, 0.68, 40]} />
        <meshBasicMaterial color={glowOf(item.owner)} transparent toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * A little crystal on a stone stand. It sleeps, dim and still, until the
 * light ends on it; then it wakes with a glow and a slow turn, and stays
 * awake, holding open whatever it is wired to.
 */
export function Shard(props: PieceProps & { lit: boolean }) {
  const { item, puzzle, lit } = props;
  const w = itemWorld(item);
  const awake = !!puzzle.latched[item.id];
  const gem = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const halo = useRef<THREE.PointLight>(null);
  const touch = useTouch(props);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (gem.current) {
      gem.current.rotation.y += dt * (awake ? 0.9 : 0.12);
      gem.current.position.y = 1.0 + (awake ? Math.sin(t * 1.6 + w.x) * 0.07 : 0);
      gem.current.position.x = wobbleAt(item.id, performance.now());
    }
    if (mat.current) {
      const target = lit ? 2.4 : awake ? 1.3 + Math.sin(t * 2.1) * 0.15 : 0.15 + Math.sin(t * 0.9 + w.z) * 0.06;
      mat.current.emissiveIntensity = THREE.MathUtils.damp(mat.current.emissiveIntensity, target, 5, dt);
    }
    if (halo.current) halo.current.intensity = THREE.MathUtils.damp(halo.current.intensity, awake ? 1.6 : 0, 4, dt);
  });
  return (
    <group position={[w.x, 0, w.z]} {...touch}>
      <mesh position-y={0.3} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.44, 0.6, 6]} />
        <meshStandardMaterial color={NEUTRAL.soft} roughness={0.8} flatShading />
      </mesh>
      <mesh ref={gem} position-y={1.0} castShadow>
        <octahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial
          ref={mat}
          color={NEUTRAL.color}
          emissive={NEUTRAL.glow}
          emissiveIntensity={0.15}
          metalness={0.1}
          roughness={0.2}
          flatShading
          toneMapped={false}
        />
      </mesh>
      <pointLight ref={halo} position-y={1.0} color={NEUTRAL.glow} intensity={0} distance={3.5} decay={2} />
    </group>
  );
}

/** A floor button: held down by anyone standing on it, or by a rock. */
export function FloorPlate({ item, puzzle }: PieceProps) {
  const w = itemWorld(item);
  const on = !!puzzle.floor[item.id];
  const disc = useRef<THREE.Group>(null);
  const ring = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }, dt) => {
    if (disc.current) disc.current.position.y = THREE.MathUtils.damp(disc.current.position.y, on ? -0.04 : 0.02, 10, dt);
    if (ring.current) {
      const target = on ? 2 : 0.45 + Math.sin(clock.elapsedTime * 1.7 + w.x) * 0.2;
      ring.current.emissiveIntensity = THREE.MathUtils.damp(ring.current.emissiveIntensity, target, 6, dt);
    }
  });
  return (
    <group position={[w.x, 0, w.z]}>
      <group ref={disc}>
        <mesh receiveShadow>
          <cylinderGeometry args={[0.78, 0.82, 0.08, 6]} />
          <meshStandardMaterial color={NEUTRAL.soft} roughness={0.6} />
        </mesh>
        <mesh position-y={0.045} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.42, 0.56, 6]} />
          <meshStandardMaterial ref={ring} color={NEUTRAL.color} emissive={NEUTRAL.glow} emissiveIntensity={0.45} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** A round stone anyone can push, one cell at a time, away from where they stand. */
export function Rock(props: PieceProps) {
  const { item, puzzle } = props;
  const cell = puzzle.rocks[item.id] ?? { gx: item.gx, gz: item.gz };
  const target = gridToWorld(cell.gx, cell.gz);
  const g = useRef<THREE.Group>(null);
  const touch = useTouch(props);
  const placed = useRef(false);
  useFrame((_, dt) => {
    const o = g.current;
    if (!o) return;
    if (!placed.current) {
      o.position.set(target.x, 0, target.z);
      placed.current = true;
    }
    const before = o.position.clone();
    o.position.x = THREE.MathUtils.damp(o.position.x, target.x, 7, dt);
    o.position.z = THREE.MathUtils.damp(o.position.z, target.z, 7, dt);
    // roll a little as it slides
    const moved = o.position.clone().sub(before);
    o.rotation.z -= moved.x * 1.2;
    o.rotation.x += moved.z * 1.2;
    o.position.y = wobbleAt(item.id, performance.now()) * 0.5;
  });
  return (
    <group ref={g} {...touch}>
      <mesh position-y={0.62} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color="#d6c6d2" roughness={0.95} flatShading />
      </mesh>
      <mesh position-y={1.2} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.28, 6]} />
        <meshStandardMaterial color="#c9dcc4" roughness={1} />
      </mesh>
    </group>
  );
}

/**
 * Faint golden wires on the ground from each lever, floor button, button and
 * shard to the gate it drives. They brighten when their signal is on and pulse when
 * someone touches either end: a quiet hint of what is connected to what.
 */
export function Conduits({ layout, puzzle }: { layout: Layout; puzzle: PuzzleState }) {
  const wires = useMemo(() => {
    const out: { signal: string; pts: [number, number][] }[] = [];
    for (const gate of layout.items) {
      if (gate.kind !== 'gate' || !gate.signal) continue;
      const sources = layout.items.filter((i) => i.id === gate.signal || (i.kind === 'button' && i.group === gate.signal));
      for (const s of sources) {
        const a = gridToWorld(s.gx, s.gz);
        const b = gridToWorld(gate.gx, gate.gz);
        // an L-shaped path, like a little circuit
        out.push({ signal: gate.signal, pts: [[a.x, a.z], [b.x, a.z], [b.x, b.z]] });
      }
    }
    return out;
  }, [layout]);

  const mats = useMemo(
    () => wires.map(() => new THREE.MeshBasicMaterial({ color: NEUTRAL.glow, transparent: true, toneMapped: false, depthWrite: false })),
    [wires],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useEffect(
    () =>
      fxBus.on((fx) => {
        const id = fx.id;
        if (!id) return;
        const src = layout.items.find((i) => i.id === id);
        const sig = fx.kind === 'latch' ? id : src?.kind === 'button' ? src.group : src && ['lever', 'plate'].includes(src.kind) ? id : null;
        if (sig) pulses.set(sig, performance.now());
      }),
    [layout],
  );

  useFrame(({ clock }) => {
    wires.forEach((wire, i) => {
      const m = mats[i]!;
      const on = signalOn(layout, puzzle, wire.signal);
      const p = pulses.get(wire.signal);
      const pulse = p ? Math.max(0, 1 - (performance.now() - p) / 1400) : 0;
      m.opacity = (on ? 0.85 : 0.22 + Math.sin(clock.elapsedTime * 1.3 + i) * 0.05) + pulse * 0.6;
    });
  });

  return (
    <group>
      {wires.map((wire, i) => (
        <group key={i}>
          {wire.pts.slice(1).map((b, k) => {
            const a = wire.pts[k]!;
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (len < 0.01) return null;
            return (
              <mesh
                key={k}
                material={mats[i]}
                position={[(a[0] + b[0]) / 2, 0.025, (a[1] + b[1]) / 2]}
                rotation={[-Math.PI / 2, 0, -Math.atan2(b[1] - a[1], b[0] - a[0])]}
              >
                <planeGeometry args={[len + 0.1, 0.09]} />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}
