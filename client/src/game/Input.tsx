import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../state/store.ts';
import { rt } from './runtime.ts';
import { walkTo } from './controls.ts';
import { ROLE_GLOW } from './palette.ts';

const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** Tap/click anywhere on the ground to wander there; WASD or arrows also work. */
export function Input() {
  const role = useStore((s) => s.session?.role ?? 'A');
  const marker = useRef<THREE.Mesh>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!KEYS.has(e.code) || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      e.preventDefault();
      rt.keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => rt.keys.delete(e.code);
    const blur = () => rt.keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      rt.keys.clear();
    };
  }, []);

  useFrame(() => {
    const m = marker.current;
    if (!m) return;
    const age = (performance.now() - rt.tapAt) / 700;
    m.visible = age < 1;
    if (age >= 1) return;
    m.position.set(rt.tap.x, 0.04, rt.tap.z);
    m.scale.setScalar(0.25 + age * 0.5);
    (m.material as THREE.MeshBasicMaterial).opacity = (1 - age) * 0.9;
  });

  return (
    <>
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.002}
        onClick={(e) => {
          e.stopPropagation();
          walkTo({ x: e.point.x, z: e.point.z });
        }}
      >
        <planeGeometry args={[110, 70]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={marker} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.7, 1, 32]} />
        <meshBasicMaterial color={ROLE_GLOW[role]} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}
