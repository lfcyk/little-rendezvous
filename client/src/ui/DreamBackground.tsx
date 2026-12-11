/** Soft drifting colour fields plus floating geometric shapes. */
export function DreamBackground({ shapes = true }: { shapes?: boolean }) {
  return (
    <div className="dream-bg" aria-hidden>
      <div className="blob" style={{ width: '46vmax', height: '46vmax', left: '-12vmax', top: '-14vmax', background: '#fbd3c1' }} />
      <div className="blob" style={{ width: '40vmax', height: '40vmax', right: '-10vmax', top: '6vh', background: '#d8cdf6', animationDelay: '-8s' }} />
      <div className="blob" style={{ width: '38vmax', height: '38vmax', left: '22vw', bottom: '-20vmax', background: '#c9d8f7', animationDelay: '-15s' }} />
      <div className="blob" style={{ width: '22vmax', height: '22vmax', right: '18vw', bottom: '6vh', background: '#f6c9d6', opacity: 0.5, animationDelay: '-4s' }} />
      {shapes && <FloatingShapes />}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(70% 60% at 50% 50%, transparent 40%, rgba(251,244,236,0.55) 100%)' }} />
    </div>
  );
}

function FloatingShapes() {
  return (
    <>
      {/* a little arch */}
      <svg className="float absolute left-[7%] top-[18%] w-[min(14vw,120px)] opacity-80" style={{ animationDelay: '-2s', ['--r' as string]: '-6deg' }} viewBox="0 0 100 120">
        <defs>
          <linearGradient id="arch" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fde3d6" />
            <stop offset="1" stopColor="#f2a98f" />
          </linearGradient>
        </defs>
        <path d="M10 120V55a40 40 0 0 1 80 0v65H70V58a20 20 0 0 0-40 0v62z" fill="url(#arch)" />
      </svg>
      {/* a diamond crystal */}
      <svg className="float absolute right-[10%] top-[14%] w-[min(10vw,84px)]" style={{ animationDelay: '-5s', animationDuration: '11s', ['--r' as string]: '8deg' }} viewBox="0 0 60 90">
        <defs>
          <linearGradient id="gem" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff6dc" />
            <stop offset="1" stopColor="#c7b7ec" />
          </linearGradient>
        </defs>
        <path d="M30 0l30 45-30 45L0 45z" fill="url(#gem)" />
        <path d="M30 0l12 45-12 45-12-45z" fill="#fff" opacity="0.35" />
      </svg>
      {/* a sphere */}
      <div className="float absolute left-[16%] bottom-[16%] rounded-full" style={{ width: 'min(9vw,74px)', height: 'min(9vw,74px)', background: 'radial-gradient(circle at 32% 30%, #ffffff, #b9c8f4 60%, #8e9cf0)', animationDelay: '-7s', animationDuration: '10s' }} />
      {/* a ring */}
      <div className="float absolute right-[18%] bottom-[22%] rounded-full" style={{ width: 'min(11vw,92px)', height: 'min(11vw,92px)', border: '10px solid #f3bfd0', opacity: 0.75, animationDelay: '-3s', animationDuration: '12s' }} />
      {/* tiny triangle */}
      <svg className="float absolute left-[42%] top-[8%] w-[min(5vw,40px)] opacity-70" style={{ animationDuration: '8s', ['--r' as string]: '14deg' }} viewBox="0 0 40 36">
        <path d="M20 0l20 36H0z" fill="#f7d28a" />
      </svg>
      {/* little floating step blocks */}
      <svg className="float absolute right-[6%] top-[52%] w-[min(8vw,70px)] opacity-80" style={{ animationDelay: '-6s', animationDuration: '13s' }} viewBox="0 0 70 60">
        <path d="M0 40l20-10 20 10-20 10z" fill="#f9e5d9" />
        <path d="M0 40v12l20 10V50z" fill="#efc2b0" />
        <path d="M40 40v12L20 62V50z" fill="#e3a993" />
        <path d="M30 20l20-10 20 10-20 10z" fill="#e8e1fb" />
        <path d="M30 20v12l20 10V30z" fill="#c7b7ec" />
        <path d="M70 20v12L50 42V30z" fill="#a99be0" />
      </svg>
      {/* dots of light */}
      {[...Array(14)].map((_, i) => (
        <span
          key={i}
          className="float absolute rounded-full bg-white"
          style={{
            width: 4 + (i % 3) * 2,
            height: 4 + (i % 3) * 2,
            left: `${(i * 37) % 100}%`,
            top: `${(i * 53 + 11) % 100}%`,
            opacity: 0.7,
            boxShadow: '0 0 12px 4px rgba(255,255,255,0.7)',
            animationDelay: `${-i * 0.9}s`,
            animationDuration: `${7 + (i % 5)}s`,
          }}
        />
      ))}
    </>
  );
}

/** Two little figures and the crystal between them: the brand motif. */
export function Motif({ className = '', meeting = false }: { className?: string; meeting?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 220 120" aria-hidden>
      <defs>
        <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff3cf" stopOpacity="1" />
          <stop offset="1" stopColor="#fff3cf" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="108" rx="96" ry="9" fill="#3d3450" opacity="0.06" />
      <circle cx="110" cy="48" r="34" fill="url(#glow)" />
      <path d="M110 22l13 24-13 24-13-24z" fill="#f7d28a" />
      <path d="M110 22l5 24-5 24-5-24z" fill="#fff" opacity="0.5" />
      <g style={{ transition: 'transform 1.4s cubic-bezier(.2,.7,.2,1)', transform: meeting ? 'translateX(10px)' : 'none' }}>
        <path d="M44 104c0-22 6-40 14-40s14 18 14 40z" fill="#f6a183" />
        <circle cx="58" cy="56" r="11" fill="#fff4ea" />
        <circle cx="62" cy="55" r="1.6" fill="#3d3450" />
        <circle cx="67" cy="55" r="1.6" fill="#3d3450" />
        <circle cx="58" cy="34" r="3.2" fill="#ffd9c4" />
      </g>
      <g style={{ transition: 'transform 1.4s cubic-bezier(.2,.7,.2,1)', transform: meeting ? 'translateX(-10px)' : 'none' }}>
        <path d="M148 104c0-22 6-40 14-40s14 18 14 40z" fill="#8e9cf0" />
        <circle cx="162" cy="56" r="11" fill="#fff4ea" />
        <circle cx="153" cy="55" r="1.6" fill="#3d3450" />
        <circle cx="158" cy="55" r="1.6" fill="#3d3450" />
        <circle cx="162" cy="34" r="3.2" fill="#d7dcff" />
      </g>
    </svg>
  );
}
