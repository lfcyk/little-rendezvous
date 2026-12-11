import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { Sky, Sea, Clouds, Debris, Motes } from './Environment.tsx';
import { Islands } from './Islands.tsx';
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
      camera={{ fov: 40, near: 0.1, far: 800, position: [0, 60, 60] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      <color attach="background" args={[PAL.fog]} />
      <fog attach="fog" args={[PAL.fog, 75, 200]} />
      <hemisphereLight args={['#efe8ff', '#f7d8c8', 1.25]} />
      <directionalLight
        position={[14, 26, 12]}
        intensity={1.9}
        color="#fff0e0"
        castShadow
        shadow-mapSize={[lowPower ? 1024 : 2048, lowPower ? 1024 : 2048]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <ambientLight intensity={0.25} color="#ffe9f0" />

      <Suspense fallback={null}>
        <Sky />
        <Sea />
        <Clouds />
        <Debris />
        <Motes />
        <Islands />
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
