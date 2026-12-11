import { useEffect, useState } from 'react';
import { useStore } from '../state/store.ts';
import GameCanvas from '../game/GameCanvas.tsx';
import { GameHud } from './GameHud.tsx';
import { sound } from '../audio/sound.ts';

export default function GameScreen() {
  const ending = useStore((s) => s.ending);
  const goHome = useStore((s) => s.goHome);
  const [veil, setVeil] = useState(true);

  // a soft cream veil lifts as you arrive
  useEffect(() => {
    const t = setTimeout(() => setVeil(false), 250);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (ending?.byMe && ending.reason === 'left') goHome();
  }, [ending, goHome]);

  useEffect(() => {
    sound.startAmbient();
    return () => sound.stopAmbient();
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-cream">
      <GameCanvas />
      <GameHud />
      <div className={`pointer-events-none absolute inset-0 z-20 bg-cream transition-opacity duration-[2200ms] ${veil ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
}
