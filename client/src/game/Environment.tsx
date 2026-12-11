import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { PAL } from './palette.ts';
import { rt } from './runtime.ts';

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
  uniform float mixv; uniform float time;
  varying vec3 vPos;
  void main() {
    vec3 d = normalize(vPos);
    float h = clamp(d.y * 1.4 + 0.25, 0.0, 1.0);
    vec3 t = mix(top, top2, mixv);
    vec3 hz = mix(horizon, horizon2, mixv);
    vec3 c = mix(hz, t, smoothstep(0.0, 1.0, h));
    // a soft sun glow
    vec3 sunDir = normalize(vec3(0.5, 0.25, -0.8));
    float sun = pow(max(dot(d, sunDir), 0.0), 18.0);
    c += vec3(1.0, 0.92, 0.8) * sun * (0.35 + mixv * 0.4);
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
    }),
    [],
  );
  useFrame((_, dt) => {
    if (!mat.current) return;
    const u = mat.current.uniforms;
    u.mixv.value = THREE.MathUtils.damp(u.mixv.value, celebration(), 1.2, dt);
  });
  return (
    <mesh scale={300} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial ref={mat} uniforms={uniforms} vertexShader={skyVert} fragmentShader={skyFrag} side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  );
}

const seaFrag = /* glsl */ `
  uniform float time; uniform vec3 base; uniform vec3 hi;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  void main() {
    vec2 p = vUv * 40.0;
    float n = noise(p + vec2(time*0.05, time*0.03)) * 0.6 + noise(p*2.3 - vec2(time*0.04, 0.0)) * 0.4;
    float glints = smoothstep(0.78, 0.92, noise(p*3.0 + time*0.12));
    vec3 c = mix(base, hi, n * 0.55) + glints * 0.12;
    float r = length(vUv - 0.5) * 2.0;
    gl_FragColor = vec4(c, 1.0 - smoothstep(0.6, 1.0, r));
  }
`;

/** A calm pastel sea far below, with slow shimmering glints. */
export function Sea() {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, base: { value: new THREE.Color('#cdbfe8') }, hi: { value: new THREE.Color('#f3d4e0') } }),
    [],
  );
  useFrame((_, dt) => mat.current && (mat.current.uniforms.time.value += dt));
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-26}>
      <planeGeometry args={[420, 420]} />
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={seaFrag}
      />
    </mesh>
  );
}

/** Puffy low-poly clouds drifting beneath and around the islands. */
export function Clouds() {
  const clouds = useMemo(() => {
    const rand = mulberry(7);
    return [...Array(14)].map(() => {
      const angle = rand() * Math.PI * 2;
      const radius = 26 + rand() * 40;
      return {
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius - 10,
        y: -16 - rand() * 10,
        s: 1.4 + rand() * 1.6,
        speed: 0.15 + rand() * 0.25,
        puffs: [...Array(4 + Math.floor(rand() * 3))].map((_, i) => ({
          x: (i - 2) * 1.1 + rand() * 0.6,
          y: rand() * 0.6,
          z: rand() * 1.2 - 0.6,
          r: 0.9 + rand() * 0.8,
        })),
      };
    });
  }, []);
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    group.current?.children.forEach((c, i) => {
      c.position.x += clouds[i]!.speed * dt;
      if (c.position.x > 60) c.position.x = -60;
    });
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {c.puffs.map((p, j) => (
            <mesh key={j} position={[p.x, p.y, p.z]}>
              <icosahedronGeometry args={[p.r, 1]} />
              <meshStandardMaterial color="#fff8f4" roughness={1} flatShading emissive="#f6dfe6" emissiveIntensity={0.05} transparent opacity={0.92} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Little rocks hanging in the air, bobbing gently. */
export function Debris() {
  const rocks = useMemo(() => {
    const rand = mulberry(21);
    return [...Array(22)].map(() => {
      const a = rand() * Math.PI * 2;
      const r = 10 + rand() * 22;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: -3 + rand() * 8, s: 0.2 + rand() * 0.55, phase: rand() * 6, rot: rand() * 3 };
    });
  }, []);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((m, i) => {
      const r = rocks[i]!;
      m.position.y = r.y + Math.sin(clock.elapsedTime * 0.5 + r.phase) * 0.35;
      m.rotation.y = r.rot + clock.elapsedTime * 0.1;
    });
  });
  return (
    <group ref={group}>
      {rocks.map((r, i) => (
        <mesh key={i} position={[r.x, r.y, r.z]} scale={r.s} castShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={i % 3 ? PAL.rock : '#e9c7cf'} flatShading roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export function Motes() {
  return (
    <>
      <Sparkles count={70} scale={[46, 10, 30]} position={[0, 3, 0]} size={3.2} speed={0.25} opacity={0.8} color="#fff4dc" />
      <Sparkles count={30} scale={[20, 6, 16]} position={[0, 2, 0]} size={2.4} speed={0.18} opacity={0.6} color="#dcd2ff" />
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
