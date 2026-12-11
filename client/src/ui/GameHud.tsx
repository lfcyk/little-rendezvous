import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.ts';
import { fxBus } from '../state/bus.ts';

const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Poetic, non-instructional whispers when something shifts in the world. */
function useWhisper() {
  const [text, setText] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = (t: string, ms = 3600) => {
    clearTimeout(timer.current);
    setText(t);
    setKey((k) => k + 1);
    timer.current = setTimeout(() => setText(null), ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { text, key, say };
}

export function GameHud() {
  const { session, puzzle, partnerConnected, partnerName, muted, setMuted, ending, showChoices, setShowChoices, newFriend } = useStore();
  const { text, key, say } = useWhisper();
  const [hint, setHint] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const wasConnected = useRef(true);

  // arrival
  useEffect(() => {
    if (!session || session.resumed) return;
    const round = session.puzzle.round;
    const a = setTimeout(() => say(round === 0 ? (session.partner.name ? `${session.partner.name} is here.` : 'someone is here.') : 'another little puzzle.', 3400), round === 0 ? 900 : 300);
    const b = setTimeout(() => setHint(true), round === 0 ? 4800 : 1200);
    const c = setTimeout(() => setHint(false), round === 0 ? 15000 : 6000);
    return () => [a, b, c].forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.puzzle.round]);

  useEffect(
    () =>
      fxBus.on((fx) => {
        if (fx.kind === 'bridges-lock') say('a path opens.');
        if (fx.kind === 'awaken') say('the crystal is listening.', 4200);
        if (fx.kind === 'complete') setTimeout(() => setShowChoices(true), 5200);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!partnerConnected) say('they’ve drifted away for a moment…', 60_000);
    else if (!wasConnected.current) say('they’re back.');
    wasConnected.current = partnerConnected;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerConnected]);

  useEffect(() => {
    if (newFriend) say(`you and ${newFriend.name} are friends now ✿`, 5000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newFriend?.id]);

  const role = session?.role ?? 'A';

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* top bar */}
      <div className="flex items-start justify-between p-4 sm:p-6">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-white/35 px-3.5 py-2 backdrop-blur-md">
          <span className={`h-2.5 w-2.5 rounded-full ${role === 'A' ? 'bg-peach' : 'bg-moon'}`} title="your colour" />
          <span className="font-display text-[14px] italic text-ink/80">little rendezvous</span>
        </div>
        <div className="pointer-events-auto flex gap-2">
          <button onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'} className="soft-btn h-9 w-9 rounded-full text-[14px] backdrop-blur-md">
            {muted ? '♪̸' : '♪'}
          </button>
          {!ending && (
            <button onClick={() => setConfirmLeave(true)} className="soft-btn h-9 rounded-full px-3.5 text-[12.5px] backdrop-blur-md">
              leave
            </button>
          )}
        </div>
      </div>

      {/* whispers */}
      <div className="absolute inset-x-0 top-[16%] flex justify-center px-6">
        {text && (
          <p key={key} className="fade-up text-center font-display text-[clamp(1.2rem,3vw,1.7rem)] font-light italic text-ink" style={{ textShadow: '0 1px 18px rgba(255,248,240,0.95)' }}>
            {text}
          </p>
        )}
      </div>

      {/* controls hint, once */}
      <div className={`absolute inset-x-0 bottom-6 flex justify-center px-6 transition-opacity duration-1000 ${hint && !showChoices ? 'opacity-100' : 'opacity-0'}`}>
        <p className="rounded-full bg-white/45 px-4 py-2 text-center text-[12.5px] text-ink-soft backdrop-blur-md">
          {touch ? 'tap to wander · tap things to touch them' : 'click to wander (or WASD) · click things to touch them'}
        </p>
      </div>

      {puzzle?.stage === 'complete' && showChoices && !ending && <Choices partnerName={partnerName} />}
      {ending && <Farewell />}
      {confirmLeave && !ending && <ConfirmLeave onCancel={() => setConfirmLeave(false)} />}
    </div>
  );
}

function Choices({ partnerName }: { partnerName: string | null }) {
  const { choices, choose } = useStore();
  const c = choices ?? { friendOffered: false, again: false, partnerWantsAgain: false, friends: false };
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-4 sm:p-8">
      <div className="glass fade-up pointer-events-auto w-full max-w-lg rounded-[32px] px-6 py-7 text-center sm:px-10">
        <h2 className="font-display text-[clamp(2.2rem,6vw,3rem)] font-light italic leading-none text-ink">You did it!</h2>
        <p className="mt-3 text-[15px] text-ink-soft">Not bad for two strangers.</p>

        <div className="mt-7 flex flex-col gap-2.5">
          {c.friends ? (
            <div className="rounded-2xl bg-white/60 px-5 py-3.5 text-[15px]">
              ✿ you’re friends{partnerName ? <> with <span className="font-display italic">{partnerName}</span></> : ''}
            </div>
          ) : (
            <button
              disabled={c.friendOffered}
              onClick={() => choose('friend')}
              className="soft-btn rounded-2xl px-5 py-3.5 text-[15px] disabled:bg-white/70"
            >
              {c.friendOffered ? (
                <span className="text-ink-soft">friendship offered ✿ <span className="text-[13px]">(only if they’d like it too)</span></span>
              ) : (
                'Become friends'
              )}
            </button>
          )}
          <button disabled={c.again} onClick={() => choose('again')} className="soft-btn rounded-2xl px-5 py-3.5 text-[15px] disabled:bg-white/70">
            {c.again ? <span className="text-ink-soft">waiting for them…</span> : 'One more adventure'}
          </button>
          {c.partnerWantsAgain && !c.again && <p className="text-[13px] italic text-ink-soft">they’d like one more.</p>}
          <button onClick={() => choose('goodbye')} className="mt-1 rounded-2xl px-5 py-2.5 text-[14px] text-ink-soft underline decoration-ink-soft/30 underline-offset-4 hover:text-ink">
            Say goodbye
          </button>
        </div>
      </div>
    </div>
  );
}

const FAREWELL: Record<string, { title: string; sub: string }> = {
  goodbyeMine: { title: 'goodbye, for now.', sub: 'Somewhere out there, a stranger remembers you.' },
  goodbye: { title: 'they waved goodbye.', sub: 'Thank you for the little adventure.' },
  left: { title: 'they had to go.', sub: 'Some rendezvous are short. That’s alright.' },
  disconnected: { title: 'they drifted away.', sub: 'Their connection slipped. Maybe your paths will cross again.' },
  expired: { title: 'the little world fell asleep.', sub: 'It waited quietly for a long while.' },
};

function Farewell() {
  const { ending, findSomeone, goHome } = useStore();
  if (!ending) return null;
  const key = ending.reason === 'goodbye' && ending.byMe ? 'goodbyeMine' : ending.reason;
  const f = FAREWELL[key] ?? FAREWELL.goodbye!;
  return (
    <div className="fade-in pointer-events-auto absolute inset-0 flex items-center justify-center bg-cream/40 p-6 backdrop-blur-[6px]">
      <div className="glass fade-up w-full max-w-md rounded-[32px] px-8 py-9 text-center">
        <h2 className="font-display text-[clamp(1.9rem,5vw,2.5rem)] font-light italic leading-tight">{f.title}</h2>
        <p className="mt-3 text-[15px] text-ink-soft">{f.sub}</p>
        {ending.friend && (
          <p className="mt-5 rounded-2xl bg-white/60 px-4 py-3 text-[14px]">
            ✿ <span className="font-display text-[16px] italic">{ending.friend.name}</span> is among your friends. You can find each other again.
          </p>
        )}
        <div className="mt-7 flex flex-col gap-2.5">
          <button onClick={findSomeone} className="cta rounded-full px-6 py-3.5 text-[15px]">
            Find someone new
          </button>
          <button onClick={goHome} className="text-[14px] text-ink-soft underline decoration-ink-soft/30 underline-offset-4 hover:text-ink">
            back home
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmLeave({ onCancel }: { onCancel: () => void }) {
  const leave = useStore((s) => s.leaveSession);
  return (
    <div className="fade-in pointer-events-auto absolute inset-0 flex items-center justify-center bg-ink/10 p-6" onClick={onCancel}>
      <div className="glass w-full max-w-sm rounded-[28px] px-7 py-7 text-center" onClick={(e) => e.stopPropagation()}>
        <p className="font-display text-[22px] font-light italic">leave this little world?</p>
        <p className="mt-2 text-[14px] text-ink-soft">They’ll stay behind, wondering where you went.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button onClick={onCancel} className="soft-btn rounded-full px-5 py-2.5 text-[14px]">stay</button>
          <button onClick={leave} className="cta rounded-full px-5 py-2.5 text-[14px]">leave</button>
        </div>
      </div>
    </div>
  );
}

