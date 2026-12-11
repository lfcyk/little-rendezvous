import { Suspense, lazy, useEffect } from 'react';
import { useStore } from './state/store.ts';
import { Landing } from './ui/Landing.tsx';
import { Searching } from './ui/Searching.tsx';
import { InviteToasts } from './ui/Friends.tsx';

// the 3D world is only loaded once someone is on their way to it
const loadGame = () => import('./ui/GameScreen.tsx');
const GameScreen = lazy(loadGame);

export default function App() {
  const screen = useStore((s) => s.screen);

  useEffect(() => {
    if (screen === 'searching') void loadGame();
  }, [screen]);

  return (
    <>
      {screen === 'landing' && <Landing />}
      {screen === 'searching' && <Searching />}
      {screen === 'game' && (
        <Suspense fallback={<div className="fixed inset-0 bg-cream" />}>
          <GameScreen />
        </Suspense>
      )}
      {screen !== 'game' && <InviteToasts />}
    </>
  );
}
