import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { PAL } from './palette.ts';
import { rt } from './runtime.ts';

/** Where the low sun hangs: behind and to the left, so shadows stretch toward you. */
export const SUN = new THREE.Vector3(-0.55, 0.5, -0.67).normalize();

/** 0 → 1 as the celebration unfolds. */
export const celebration = () => (rt.celebrateAt ? Math.min(1, (performance.now() - rt.celebrateAt) / 2500) : 0);

const skyVert = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }
`;
const skyFrag = /* glsl */ `
  uniform vec3 top; uniform vec3 horizon; uniform vec3 top2; uniform vec3 horizon2;
  uniform float mixv; uniform float time; uniform vec3 sunDir;
  varying vec3 vPos;
  void main() {
    vec3 d = normalize(vPos);
    float h = clamp(d.y * 1.4 + 0.25, 0.0, 1.0);
    vec3 t = mix(top, top2, mixv);
    vec3 hz = mix(horizon, horizon2, mixv);
    vec3 c = mix(hz, t, smoothstep(0.0, 1.0, h));
    // warm haze low around the whole horizon
    c = mix(c, vec3(1.0, 0.86, 0.74), (1.0 - smoothstep(0.0, 0.18, d.y)) * 0.35);
    // the sun: a bright disc in a wide glow
    float s = max(dot(d, sunDir), 0.0);
    c += vec3(1.0, 0.9, 0.75) * (pow(s, 8.0) * 0.35 + pow(s, 60.0) * 0.5 + smoothstep(0.9993, 0.9996, s) * 1.2) * (1.0 + mixv * 0.4);
    gl_FragColor = vec4(c, 1.0);
  }
`;

export function Sky() {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      top: { value: new THREE.Color(PAL.skyTop) },
      horizon: { value: new THREE.Color(PAL.skyHorizon) },
      top2: { value: new THREE.Color(PAL.celebrateTop) },
      horizon2: { value: new THREE.Color(PAL.celebrateHorizon) },
      mixv: { value: 0 },
      time: { value: 0 },
      sunDir: { value: SUN.clone() },
    }),
    [],
  );
  useFrame((_, dt) => {
    if (!mat.current) return;
    const u = mat.current.uniforms;
    u.mixv.value = THREE.MathUtils.damp(u.mixv.value, celebration(), 1.2, dt);
  });
  return (
    <mesh scale={420} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial ref={mat} uniforms={uniforms} vertexShader={skyVert} fragmentShader={skyFrag} side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  );
}

export function Motes() {
  return (
    <>
      <Sparkles count={60} scale={[70, 8, 30]} position={[0, 3, 0]} size={2.6} speed={0.2} opacity={0.7} color="#fff4dc" />
      <Sparkles count={24} scale={[16, 5, 14]} position={[0, 2, 0]} size={2.2} speed={0.15} opacity={0.55} color="#ffe2c2" />
    </>
  );
}

export function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
