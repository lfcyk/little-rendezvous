import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { SUN, Sky, Motes } from './Environment.tsx';
import { Desert } from './Desert.tsx';
import { Puzzle } from './Puzzle.tsx';
import { Characters } from './Characters.tsx';
import { CameraRig } from './CameraRig.tsx';
import { Input } from './Input.tsx';
import { PAL } from './palette.ts';

const lowPower = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.devicePixelRatio < 1);

export default function GameCanvas() {
  return (
    <Canvas
      shadows
      dpr={[1, lowPower ? 1.5 : 2]}
      camera={{ fov: 40, near: 0.1, far: 1200, position: [0, 60, 60] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      <color attach="background" args={[PAL.fog]} />
      <fog attach="fog" args={[PAL.fog, 45, 330]} />
      <hemisphereLight args={['#d6dcff', '#f0c3ad', 1.0]} />
      <directionalLight
        position={SUN.clone().multiplyScalar(70).toArray()}
        intensity={2.7}
        color="#ffe2bd"
        castShadow
        shadow-mapSize={[lowPower ? 2048 : 4096, lowPower ? 2048 : 4096]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-near={1}
        shadow-camera-far={160}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <ambientLight intensity={0.25} color="#ffe9f0" />

      <Suspense fallback={null}>
        <Sky />
        <Motes />
        <Desert />
        <Puzzle />
        <Characters />
        <Input />
      </Suspense>
      <CameraRig />

      <EffectComposer multisampling={lowPower ? 0 : 4}>
        <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.9} luminanceSmoothing={0.25} radius={0.7} />
        <Vignette offset={0.3} darkness={0.35} eskil={false} />
      </EffectComposer>
    </Canvas>
  );
}
