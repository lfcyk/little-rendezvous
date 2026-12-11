import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../state/store.ts';
import { rt } from './runtime.ts';
import { celebration } from './Environment.tsx';

const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * A gentle, mostly-fixed camera. Before the bridges open it frames both
 * islands so each stranger can see the other; afterwards it drifts after you
 * across the central island. On arrival it glides down from the sky.
 */
export function CameraRig() {
  const { camera, size } = useThree();
  const focus = useRef(new THREE.Vector3());
  const pos = useRef(new THREE.Vector3(0, 60, 60));
  const first = useRef(true);

  useFrame(({ clock }, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const fov = aspect < 0.9 ? 52 : 40;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const stage = useStore.getState().puzzle?.stage ?? 'bridge';
    const L = rt.local;

    let fx: number;
    let fz: number;
    let d: number;
    if (stage === 'bridge') {
      const pull = aspect < 0.9 ? 0.35 : 0.85;
      fx = THREE.MathUtils.lerp(L.x, 0, pull);
      fz = THREE.MathUtils.lerp(L.z, 0, pull) + 0.5;
      d = THREE.MathUtils.clamp(21 / (tanHalf * aspect), 24, 52);
    } else if (stage === 'complete') {
      fx = (L.x + rt.peer.x) / 2 * 0.4;
      fz = (L.z + rt.peer.z) / 2 * 0.4 + 3.2; // keep the scene above the choices card
      d = THREE.MathUtils.clamp(11 / (tanHalf * Math.min(aspect, 1.6)), 17, 40);
    } else {
      fx = THREE.MathUtils.lerp(L.x, 0, 0.5);
      fz = THREE.MathUtils.lerp(L.z, 0, 0.5) + 0.5;
      // keep the whole central island readable on any screen
      const wide = Math.abs(L.x) > 8 ? 15 : 10;
      d = THREE.MathUtils.clamp(wide / (tanHalf * Math.min(aspect, 1.6)), 19, 44);
    }

    const intro = ease(Math.min(1, (performance.now() - rt.roundStartedAt) / 3800));
    const c = celebration();
    const elev = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(70, 50, intro) - c * 6);
    const dist = d * (1 + (1 - intro) * 1.3) * (1 + c * 0.08);
    const yaw = stage === 'complete' ? Math.sin(clock.elapsedTime * 0.12) * 0.22 * c : 0;

    focus.current.set(fx, 0.6, fz);
    const want = new THREE.Vector3(
      fx + Math.sin(yaw) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      fz + Math.cos(yaw) * Math.cos(elev) * dist,
    );
    if (first.current) {
      pos.current.copy(want);
      first.current = false;
    }
    const k = 1 - Math.exp(-dt * 2.2);
    pos.current.lerp(want, k);
    cam.position.copy(pos.current);
    cam.lookAt(focus.current);
  });
  return null;
}
