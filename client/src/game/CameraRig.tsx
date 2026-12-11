import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../state/store.ts';
import { rt } from './runtime.ts';
import { celebration } from './Environment.tsx';

const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * A gentle camera. In your own valley it hangs low behind you, looking past
 * you toward the ruin, so the dunes roll away to the horizon. Once the doors
 * open it rises to look down into the courtyard. On arrival it glides down
 * from the sky.
 */
export function CameraRig() {
  const { camera, size } = useThree();
  const focus = useRef(new THREE.Vector3());
  const pos = useRef(new THREE.Vector3(0, 60, 60));
  const yawRef = useRef(0);
  const elevRef = useRef(70);
  const first = useRef(true);

  useFrame(({ clock }, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const fov = aspect < 0.9 ? 56 : 44;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const stage = useStore.getState().puzzle?.stage ?? 'bridge';
    const L = rt.local;
    const inCourtyard = Math.abs(L.x) < 9.5;

    let fx: number;
    let fz: number;
    let d: number;
    let yaw: number;
    let elev: number;
    if (stage === 'complete') {
      fx = ((L.x + rt.peer.x) / 2) * 0.4;
      fz = ((L.z + rt.peer.z) / 2) * 0.4 + 3.2; // keep the scene above the choices card
      d = THREE.MathUtils.clamp(11 / (tanHalf * Math.min(aspect, 1.6)), 17, 40);
      yaw = Math.sin(clock.elapsedTime * 0.12) * 0.22 * celebration();
      elev = 42;
    } else if (stage === 'bridge' || !inCourtyard) {
      // out in the dunes: low, behind you, looking toward the middle of the world
      const side = Math.sign(L.x) || (rt.role === 'A' ? -1 : 1);
      yaw = side * 0.75;
      fx = L.x - side * 3.6;
      fz = L.z - 1.6;
      d = 16;
      elev = 15;
    } else {
      fx = THREE.MathUtils.lerp(L.x, 0, 0.5);
      fz = THREE.MathUtils.lerp(L.z, 0, 0.5) + 0.5;
      // keep the whole courtyard readable on any screen
      d = THREE.MathUtils.clamp(10 / (tanHalf * Math.min(aspect, 1.6)), 19, 40);
      yaw = THREE.MathUtils.clamp(L.x / 7, -1, 1) * 0.22;
      elev = 50;
    }

    const intro = ease(Math.min(1, (performance.now() - rt.roundStartedAt) / 3800));
    const c = celebration();
    const k = 1 - Math.exp(-dt * 1.6);
    yawRef.current += (yaw - yawRef.current) * k;
    elevRef.current += (elev - elevRef.current) * k;
    rt.camYaw = yawRef.current;
    const e = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(72, elevRef.current, intro) - c * 6);
    const dist = d * (1 + (1 - intro) * 1.6) * (1 + c * 0.08);
    const y = yawRef.current;

    // look a little higher when low, so the sky shows above the dunes
    focus.current.set(fx, THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(elevRef.current, 15, 50), 15, 50, 2.4, 0.8), fz);
    const want = new THREE.Vector3(fx + Math.sin(y) * Math.cos(e) * dist, Math.sin(e) * dist, fz + Math.cos(y) * Math.cos(e) * dist);
    if (first.current) {
      pos.current.copy(want);
      yawRef.current = yaw;
      first.current = false;
    }
    pos.current.lerp(want, 1 - Math.exp(-dt * 2.2));
    cam.position.copy(pos.current);
    cam.lookAt(focus.current);
  });
  return null;
}
