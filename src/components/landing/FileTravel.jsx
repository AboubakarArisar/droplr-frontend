// Animated diagram: a file is locked on the sender's phone, passes Droplr as locked bytes, and
// lands nearby, in a room and through a receive link. SVG + SMIL, one 6 s loop; the moving
// parts hide with reduced motion. Two layouts: wide (md and up) and tall (phones).

const LOOP = "6s";

const NODES = {
  sender: { title: "Your phone", sub: "photo.jpg · locked here" },
  hub: { title: "droplr", sub: "sees only locked bytes" },
  receivers: [
    { title: "Phone nearby", sub: "38 m away", short: "Nearby", shortSub: "38 m" },
    { title: "Laptop in a room", sub: "room K7QX2M", short: "Room", shortSub: "K7QX2M" },
    { title: "Receive link", sub: "anywhere", short: "Link", shortSub: "anywhere" },
  ],
};

const LAYOUTS = {
  wide: {
    box: [960, 340],
    card: [210, 76],
    sender: [125, 170],
    hub: [480, 170],
    receivers: [[835, 60], [835, 170], [835, 280]],
    // edge points: out of a node on the right, into a node on the left
    from: (x, y, w) => [x + w / 2, y],
    to: (x, y, w) => [x - w / 2, y],
    curve: ([x1, y1], [x2, y2]) => `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`,
    short: false,
  },
  tall: {
    box: [360, 520],
    card: [104, 64],
    sender: [180, 50],
    hub: [180, 250],
    receivers: [[62, 460], [180, 460], [298, 460]],
    from: (x, y, _w, h) => [x, y + h / 2],
    to: (x, y, _w, h) => [x, y - h / 2],
    curve: ([x1, y1], [x2, y2]) => `M${x1} ${y1} C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`,
    short: true,
  },
};

const Card = ({ x, y, w, h, title, sub, hub = false, glow }) => (
  <g>
    <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx='16' className={hub ? "fill-brand" : "fill-surface stroke-edge"} strokeWidth='1.5' />
    {glow && (
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx='16' fill='none' className='stroke-brand' strokeWidth='2.5' opacity='0'>
        <animate attributeName='opacity' dur={LOOP} repeatCount='indefinite' values='0;0;1;0.3;0' keyTimes={glow} />
      </rect>
    )}
    <text x={x} y={y - 4} textAnchor='middle' className={hub ? "fill-on-brand" : "fill-ink"} style={{ fontWeight: 800, fontSize: h < 70 ? 14 : 17, letterSpacing: "-0.02em" }}>
      {title}
    </text>
    <text x={x} y={y + 17} textAnchor='middle' className={hub ? "fill-on-brand" : "fill-ink-muted"} style={{ fontWeight: 600, fontSize: h < 70 ? 11 : 13, opacity: hub ? 0.85 : 1 }}>
      {sub}
    </text>
  </g>
);

/** The moving file: a small brand tile with a lock. keyPoints/keyTimes place it on its leg of the loop. */
const Chip = ({ path, keyPoints, keyTimes, opacity }) => (
  <g className='motion-reduce:hidden'>
    <g opacity='0'>
      <animate attributeName='opacity' dur={LOOP} repeatCount='indefinite' values={opacity.values} keyTimes={opacity.keyTimes} />
      <animateMotion dur={LOOP} repeatCount='indefinite' path={path} keyPoints={keyPoints} keyTimes={keyTimes} calcMode='linear' />
      <rect x='-16' y='-12' width='32' height='24' rx='7' className='fill-brand' />
      {/* lock */}
      <rect x='-5.5' y='-2' width='11' height='8' rx='2' className='fill-on-brand' />
      <path d='M-3.5 -2 V-4.5 a3.5 3.5 0 0 1 7 0 V-2' fill='none' className='stroke-on-brand' strokeWidth='1.8' />
    </g>
  </g>
);

const Diagram = ({ layout, className }) => {
  const L = LAYOUTS[layout];
  const [w, h] = L.card;
  const inPath = L.curve(L.from(...L.sender, w, h), L.to(...L.hub, w + 10, h));
  const outPaths = L.receivers.map(([x, y]) => L.curve(L.from(...L.hub, w + 10, h), L.to(x, y, w, h)));

  return (
    <svg viewBox={`0 0 ${L.box[0]} ${L.box[1]}`} className={className} role='img' aria-label='A file is locked on your phone, passes through Droplr still locked, and arrives on a phone nearby, a laptop in a room and through a receive link.'>
      {[inPath, ...outPaths].map((d) => (
        <path key={d} d={d} fill='none' className='stroke-edge' strokeWidth='2' strokeDasharray='4 6' strokeLinecap='round' />
      ))}

      <Card x={L.sender[0]} y={L.sender[1]} w={w} h={h} {...(L.short ? { title: "You", sub: "photo.jpg" } : NODES.sender)} />
      <Card x={L.hub[0]} y={L.hub[1]} w={w + 10} h={h} hub title={NODES.hub.title} sub={L.short ? "locked bytes only" : NODES.hub.sub} />
      {NODES.receivers.map((r, i) => (
        <Card
          key={r.title}
          x={L.receivers[i][0]}
          y={L.receivers[i][1]}
          w={w}
          h={h}
          title={L.short ? r.short : r.title}
          sub={L.short ? r.shortSub : r.sub}
          glow='0;0.52;0.56;0.8;1'
        />
      ))}

      {/* leg 1: 0 → 25 % of the loop; leg 2: 30 → 52 %; then everything rests and fades */}
      <Chip path={inPath} keyPoints='0;1;1' keyTimes='0;0.25;1' opacity={{ values: "0;1;1;0;0", keyTimes: "0;0.04;0.25;0.27;1" }} />
      {outPaths.map((d) => (
        <Chip key={d} path={d} keyPoints='0;0;1;1' keyTimes='0;0.3;0.52;1' opacity={{ values: "0;0;1;1;0;0", keyTimes: "0;0.28;0.3;0.52;0.56;1" }} />
      ))}
    </svg>
  );
};

export const FileTravel = ({ className = "" }) => (
  <figure className={className}>
    <Diagram layout='wide' className='hidden h-auto w-full md:block' />
    <Diagram layout='tall' className='mx-auto h-auto w-full max-w-sm md:hidden' />
    <figcaption className='caption-2 mt-4 text-center text-ink-muted'>
      Locked on your device · delivered live · deleted 20 minutes after it arrives
    </figcaption>
  </figure>
);
