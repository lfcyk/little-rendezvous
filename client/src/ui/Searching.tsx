import { useEffect, useState } from 'react';
import { useStore } from '../state/store.ts';
import { DreamBackground } from './DreamBackground.tsx';

const LINES = ['Looking for someone…', 'Somewhere, someone is looking for you.'];

export function Searching() {
  const cancel = useStore((s) => s.cancelSearch);
  const [line, setLine] = useState(0);
  const [lonely, setLonely] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const a = setTimeout(() => setLine(1), 3800);
    const b = setTimeout(() => setLonely(true), 30_000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  const share = async () => {
    const url = location.origin;
    try {
      if (navigator.share) await navigator.share({ title: 'little rendezvous', text: 'Come find me in a little world.', url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      /* dismissed */
    }
  };

  return (
    <main className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-6 text-center">
      <DreamBackground shapes={false} />
      <div className="relative z-10 flex flex-col items-center">
        <SearchOrbs />
        <p key={line} className="fade-up mt-12 min-h-[2.5em] max-w-md font-display text-[clamp(1.35rem,3.4vw,1.9rem)] font-light italic text-ink">
          {LINES[line]}
        </p>
        {lonely && (
          <div className="fade-up mt-4 max-w-sm text-[14px] leading-relaxed text-ink-soft">
            The world is quiet right now. Stay a while, or send this little place to someone far away.
            <div className="mt-4">
              <button onClick={share} className="soft-btn rounded-full px-5 py-2 text-[13px] text-ink">
                {copied ? 'link copied ✓' : 'share the link'}
              </button>
            </div>
          </div>
        )}
        <button onClick={cancel} className="mt-12 text-[13px] text-ink-soft underline decoration-ink-soft/30 underline-offset-4 transition hover:text-ink">
          never mind
        </button>
      </div>
    </main>
  );
}

/** Two little lights circling, waiting to find each other. */
function SearchOrbs() {
  return (
    <div className="relative h-44 w-44" aria-hidden>
      <span className="pulse-ring absolute inset-8 rounded-full border border-lavender" />
      <span className="pulse-ring absolute inset-8 rounded-full border border-peach-soft" style={{ animationDelay: '1.8s' }} />
      <div className="orbit absolute inset-0">
        <span
          className="absolute left-1/2 top-2 -ml-3 h-6 w-6 rounded-full"
          style={{ background: 'radial-gradient(circle at 35% 35%, #fff, #f6a183 70%)', boxShadow: '0 0 24px 6px rgba(246,161,131,0.45)' }}
        />
      </div>
      <div className="orbit absolute inset-6" style={{ animationDuration: '11s', animationDirection: 'reverse' }}>
        <span
          className="absolute bottom-0 left-1/2 -ml-2.5 h-5 w-5 rounded-full opacity-50"
          style={{ background: 'radial-gradient(circle at 35% 35%, #fff, #8e9cf0 70%)', boxShadow: '0 0 20px 6px rgba(142,156,240,0.4)' }}
        />
      </div>
      <span className="absolute left-1/2 top-1/2 -ml-1.5 -mt-1.5 h-3 w-3 rotate-45 bg-gold" style={{ boxShadow: '0 0 18px 6px rgba(247,210,138,0.6)' }} />
    </div>
  );
}
