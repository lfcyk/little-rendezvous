import { useStore } from '../state/store.ts';
import { DreamBackground, Motif } from './DreamBackground.tsx';
import { FriendsButton } from './Friends.tsx';

export function Landing() {
  const findSomeone = useStore((s) => s.findSomeone);
  const connected = useStore((s) => s.connected);
  const kicked = useStore((s) => s.kicked);

  return (
    <main className="relative min-h-full overflow-hidden">
      <DreamBackground />

      <header className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-10 sm:pt-8">
        <span className="font-display text-[17px] italic tracking-tight text-ink/80">little rendezvous</span>
        <FriendsButton />
      </header>

      <section className="relative z-10 mx-auto flex min-h-[calc(100dvh-80px)] max-w-3xl flex-col items-center justify-center px-6 pb-16 text-center">
        <Motif className="fade-up mb-6 w-44 sm:w-56" />

        <p className="fade-up mb-5 text-[12px] font-medium uppercase tracking-[0.32em] text-ink-soft" style={{ animationDelay: '0.1s' }}>
          Two strangers · One little adventure
        </p>

        <h1
          className="fade-up font-display text-[clamp(3.2rem,11vw,7.6rem)] font-light leading-[0.92] tracking-[-0.035em] text-ink"
          style={{ animationDelay: '0.2s', fontVariationSettings: '"opsz" 144' }}
        >
          little <em className="font-normal italic text-[#5d4a7c]">rendezvous</em>
        </h1>

        <p className="fade-up mt-8 max-w-xl text-balance font-display text-[clamp(1.25rem,2.6vw,1.6rem)] font-light italic leading-snug text-ink/90" style={{ animationDelay: '0.35s' }}>
          Somewhere in the world, someone is waiting to meet you.
        </p>
        <p className="fade-up mt-3 text-[15px] text-ink-soft" style={{ animationDelay: '0.45s' }}>
          Meet a stranger. Solve a little puzzle. Maybe become friends.
        </p>

        <div className="fade-up mt-11" style={{ animationDelay: '0.6s' }}>
          <button
            onClick={findSomeone}
            disabled={!connected || kicked}
            className="cta rounded-full px-10 py-4 text-[17px] font-medium tracking-wide disabled:opacity-60"
          >
            Find someone
          </button>
          <p className="mt-4 h-5 text-[12px] text-ink-soft/80">
            {kicked
              ? 'little rendezvous is open in another tab.'
              : connected
                ? ''
                : 'waking up the little world…'}
          </p>
        </div>

        <ul className="fade-up mt-10 flex flex-col items-center gap-2 text-[13.5px] text-ink-soft sm:flex-row sm:gap-0" style={{ animationDelay: '0.8s' }}>
          <li>No accounts required to start.</li>
          <li className="hidden px-3 opacity-40 sm:block">✦</li>
          <li>No talking necessary.</li>
          <li className="hidden px-3 opacity-40 sm:block">✦</li>
          <li>Just two people figuring things out together.</li>
        </ul>
      </section>

      <footer className="relative z-10 pb-6 text-center text-[12px] text-ink-soft/70">
        best with sound on · made for strangers everywhere
      </footer>
    </main>
  );
}
