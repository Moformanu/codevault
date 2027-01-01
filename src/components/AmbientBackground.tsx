/**
 * Faded mechanical gears in the background — continuously rotating.
 * Pure CSS rotation (GPU-composited transforms, zero JS animation loop, zero SVG filters)
 * so they run smoothly without slowing the app down.
 */

interface GearSpec {
  size: number;
  teeth: number;
  durationSec: number;
  reverse?: boolean;
  /** Position classes */
  pos: string;
  /** Outer wrapper opacity so gears read as faded background machinery */
  opacity: number;
  tone: 'cyan' | 'violet' | 'steel' | 'mint';
  /** Stroke width scale */
  strokeScale?: number;
}

const TONES = {
  cyan: {
    stroke: 'rgba(94, 234, 255, 0.75)',
    softStroke: 'rgba(94, 234, 255, 0.4)',
    fill: 'rgba(34, 211, 238, 0.07)',
    glow: 'rgba(34, 211, 238, 0.16)',
  },
  violet: {
    stroke: 'rgba(196, 181, 253, 0.7)',
    softStroke: 'rgba(196, 181, 253, 0.38)',
    fill: 'rgba(139, 92, 246, 0.07)',
    glow: 'rgba(139, 92, 246, 0.16)',
  },
  steel: {
    stroke: 'rgba(186, 198, 218, 0.65)',
    softStroke: 'rgba(186, 198, 218, 0.34)',
    fill: 'rgba(148, 163, 184, 0.06)',
    glow: 'rgba(148, 163, 184, 0.13)',
  },
  mint: {
    stroke: 'rgba(110, 231, 183, 0.65)',
    softStroke: 'rgba(110, 231, 183, 0.34)',
    fill: 'rgba(52, 211, 153, 0.06)',
    glow: 'rgba(52, 211, 153, 0.14)',
  },
};

function GearSvg({ teeth, tone }: { teeth: number; tone: GearSpec['tone'] }) {
  const c = TONES[tone];
  const spokes = 6;

  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" fill="none" aria-hidden="true">
      {/* Outer gear silhouette with real teeth (single path-like group, cheap strokes) */}
      <g stroke={c.stroke} strokeWidth="1.5" strokeLinejoin="round" fill={c.fill}>
        {Array.from({ length: teeth }).map((_, i) => {
          const angle = (360 / teeth) * i;
          // Trapezoidal gear tooth centered at 12 o'clock, radius ~46..55
          return (
            <polygon
              key={i}
              points="55,4 65,4 66.5,15 53.5,15"
              transform={`rotate(${angle} 60 60)`}
            />
          );
        })}
        <circle cx="60" cy="60" r="46" />
      </g>

      {/* Inner machined rim */}
      <circle cx="60" cy="60" r="40" stroke={c.softStroke} strokeWidth="1.2" />
      <circle cx="60" cy="60" r="36" stroke={c.softStroke} strokeWidth="0.9" strokeDasharray="3 4" />

      {/* Solid inner web so spokes read clearly */}
      <circle cx="60" cy="60" r="33" fill={c.fill} />

      {/* Spokes */}
      <g stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" opacity="0.85">
        {Array.from({ length: spokes }).map((_, i) => (
          <line
            key={i}
            x1="60"
            y1="45"
            x2="60"
            y2="31"
            transform={`rotate(${i * (360 / spokes)} 60 60)`}
          />
        ))}
      </g>

      {/* Bolt holes between spokes */}
      <g fill={c.glow} stroke={c.softStroke} strokeWidth="1">
        {Array.from({ length: spokes }).map((_, i) => {
          const a = ((i * 360 + 30) * Math.PI) / 180;
          const r = 24;
          return (
            <circle
              key={i}
              cx={60 + Math.cos(a) * r}
              cy={60 + Math.sin(a) * r}
              r="3"
            />
          );
        })}
      </g>

      {/* Hub */}
      <circle cx="60" cy="60" r="15" fill="rgba(6, 9, 20, 0.65)" stroke={c.stroke} strokeWidth="1.6" />
      <circle cx="60" cy="60" r="8" stroke={c.softStroke} strokeWidth="1.4" />
      <circle cx="60" cy="60" r="2.5" fill={c.stroke} />
    </svg>
  );
}

const GEARS: GearSpec[] = [
  // Left upper cluster — big wheel + meshed partners
  { size: 430, teeth: 18, durationSec: 55, pos: 'left-[-90px] top-[70px]', opacity: 0.42, tone: 'steel' },
  { size: 235, teeth: 12, durationSec: 36.6, reverse: true, pos: 'left-[265px] top-[205px]', opacity: 0.45, tone: 'cyan' },
  { size: 150, teeth: 10, durationSec: 30.5, pos: 'left-[475px] top-[145px]', opacity: 0.34, tone: 'violet' },

  // Right side cluster — clearly visible along right edge and mid-right
  { size: 460, teeth: 20, durationSec: 64, reverse: true, pos: 'right-[-110px] top-[22vh]', opacity: 0.42, tone: 'cyan' },
  { size: 250, teeth: 12, durationSec: 38.4, pos: 'right-[280px] top-[36vh]', opacity: 0.4, tone: 'steel' },
  { size: 160, teeth: 10, durationSec: 32, reverse: true, pos: 'right-[110px] bottom-[12vh]', opacity: 0.36, tone: 'mint' },

  // Mid / lower background accents so gears are visible around open areas
  { size: 320, teeth: 16, durationSec: 48, pos: 'left-[6%] bottom-[6vh]', opacity: 0.36, tone: 'violet' },
  { size: 190, teeth: 12, durationSec: 28.5, reverse: true, pos: 'left-[285px] bottom-[1vh]', opacity: 0.34, tone: 'cyan' },
  { size: 210, teeth: 14, durationSec: 34, reverse: true, pos: 'left-[44%] top-[54vh]', opacity: 0.22, tone: 'steel' },
];

export function AmbientBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Static soft color glows via radial gradients — zero blur-filter cost */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            'radial-gradient(560px circle at 12% 12%, rgba(139,92,246,0.14), transparent 70%)',
            'radial-gradient(640px circle at 88% 22%, rgba(34,211,238,0.12), transparent 70%)',
            'radial-gradient(680px circle at 50% 92%, rgba(99,102,241,0.12), transparent 70%)',
            'radial-gradient(420px circle at 80% 82%, rgba(52,211,153,0.08), transparent 70%)',
          ].join(', '),
        }}
      />

      {/* Subtle grid */}
      <div className="absolute inset-0 bg-grid opacity-40" />

      {/* Faded mechanical wheels — pure CSS continuous rotation */}
      <div className="absolute inset-0">
        {GEARS.map((g, idx) => (
          <div
            key={idx}
            className={`absolute ${g.pos}`}
            style={{
              width: g.size,
              height: g.size,
              opacity: g.opacity,
            }}
          >
            <div
              className={`h-full w-full rounded-full ${g.reverse ? 'gear-rotate-reverse' : 'gear-rotate'}`}
              style={{
                animationDuration: `${g.durationSec}s`,
                // very cheap static halo instead of SVG drop-shadow filter
                boxShadow: `0 0 60px -18px ${TONES[g.tone].glow}`,
              }}
            >
              <GearSvg teeth={g.teeth} tone={g.tone} />
            </div>
          </div>
        ))}
      </div>

      {/* Very light edge vignette so gears stay visible */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_85%_75%_at_50%_40%,transparent_35%,rgba(4,6,14,0.32)_100%)]" />
    </div>
  );
}
