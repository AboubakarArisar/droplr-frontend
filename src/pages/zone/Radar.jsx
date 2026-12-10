// F11 AC-2: one blip per live drop at its real distance band. The angle comes from the drop id,
// never from where anyone is: the API only gives us a distance.

const RINGS = [
  { meters: 50, r: 32 },
  { meters: 100, r: 60 },
  { meters: 200, r: 88 },
];

/** Distance → radius, piecewise linear between rings; beyond 200 m (poor GPS) sits just outside. */
const radiusFor = (distance) => {
  let prev = { meters: 0, r: 16 }; // an inner orbit, so drops right next to you don't hide your dot
  for (const ring of RINGS) {
    if (distance <= ring.meters) return prev.r + ((ring.r - prev.r) * (distance - prev.meters)) / (ring.meters - prev.meters);
    prev = ring;
  }
  return 94;
};

const angleFor = (id) => {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ((hash % 360) * Math.PI) / 180;
};

export const Radar = ({ drops, room, className = "" }) => (
  <div className={`relative aspect-square ${className}`}>
  <svg viewBox='0 0 200 200' role='img' className='absolute inset-0 h-full w-full' aria-label={`${drops.length} live ${drops.length === 1 ? "share" : "shares"}`}>
    {room ? (
      <circle cx='100' cy='100' r='70' className='fill-none stroke-edge' strokeWidth='1' />
    ) : (
      RINGS.map((ring) => (
        <g key={ring.meters}>
          <circle cx='100' cy='100' r={ring.r} className='fill-none stroke-edge' strokeWidth='1' />
          <text x='100' y={100 - ring.r - 3} textAnchor='middle' className='fill-ink-muted text-[7px]'>
            {ring.meters} m
          </text>
        </g>
      ))
    )}


    {drops.map((drop) => {
      const r = room ? 70 : radiusFor(drop.distance);
      const a = angleFor(drop._id);
      return (
        <circle
          key={drop._id}
          cx={100 + r * Math.sin(a)}
          cy={100 - r * Math.cos(a)}
          r='4.5'
          className={`${drop.kind === "text" ? "fill-emerald-500" : "fill-brand"} ${
            drop.leaving ? "opacity-0" : "opacity-100"
          } transition-opacity duration-500`}
        >
          <title>{drop.kind === "text" ? "Note" : "File"}</title>
        </circle>
      );
    })}

    <circle cx='100' cy='100' r='5' className='fill-ink' />
    <circle cx='100' cy='100' r='9' className='fill-none stroke-ink/30' strokeWidth='1' />
  </svg>
  {/* Sweep: a solid translucent wedge, no gradient (skill B5). Its own HTML layer, so the
      rotation runs on the compositor instead of repainting the SVG every frame. */}
  <svg viewBox='0 0 200 200' aria-hidden='true' className='pointer-events-none absolute inset-0 h-full w-full animate-[radar-sweep_6s_linear_infinite] will-change-transform motion-reduce:hidden'>
    <path d='M100 100 L100 8 A92 92 0 0 0 54 20.3 Z' className='fill-brand/10' />
    <line x1='100' y1='100' x2='100' y2='8' className='stroke-brand/50' strokeWidth='1' />
  </svg>
  </div>
);
