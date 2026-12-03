/**
 * The paper-cut backdrop: sky, a cream full moon rising behind the hill,
 * dead trees, a crooked mausoleum and bats. Pure SVG, deterministic, so it
 * renders identically on the server and the client.
 */
import { GEOMETRY, type SceneLayout } from "../../lib/ui/scene";

const INK = "#060609";

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
}

/** Tiny deterministic PRNG, so trees are identical on every render. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0;
    s ^= s >>> 13;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/** A bare, gnarled tree as stroked segments. */
function deadTree(x: number, y: number, height: number, seed: number, lean = 0): Segment[] {
  const rand = rng(seed);
  const segs: Segment[] = [];
  const grow = (x0: number, y0: number, len: number, angle: number, w: number, depth: number) => {
    // Each limb is two kinked pieces, which reads more gnarled than a straight line.
    const kink = (rand() - 0.5) * 0.5;
    const xm = x0 + Math.sin(angle + kink) * len * 0.5;
    const ym = y0 - Math.cos(angle + kink) * len * 0.5;
    const x1 = xm + Math.sin(angle - kink * 0.6) * len * 0.5;
    const y1 = ym - Math.cos(angle - kink * 0.6) * len * 0.5;
    segs.push({ x1: x0, y1: y0, x2: xm, y2: ym, w });
    segs.push({ x1: xm, y1: ym, x2: x1, y2: y1, w: w * 0.85 });
    if (depth === 0 || w < 1.1) return;
    const n = depth > 3 ? 2 : 2 + (rand() > 0.55 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const spread = 0.38 + rand() * 0.5;
      const a = angle + (i - (n - 1) / 2) * spread + (rand() - 0.5) * 0.3;
      grow(x1, y1, len * (0.62 + rand() * 0.16), a, w * 0.64, depth - 1);
    }
  };
  grow(x, y, height * 0.38, lean, height * 0.075, 5);
  return segs;
}

function Tree({ segs }: { segs: Segment[] }) {
  return (
    <g stroke={INK} strokeLinecap="round" fill="none">
      {segs.map((s, i) => (
        <line key={i} x1={s.x1.toFixed(1)} y1={s.y1.toFixed(1)} x2={s.x2.toFixed(1)} y2={s.y2.toFixed(1)} strokeWidth={s.w.toFixed(2)} />
      ))}
    </g>
  );
}

function Mausoleum({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) skewX(-5) rotate(-2.5)`} fill={INK}>
      <path d="M-70 4 h140 v-10 h-8 v-78 h-124 v78 h-8 Z" />
      <path d="M-74 -84 L-8 -134 L-2 -128 L0 -136 L74 -84 Z" />
      <path d="M-3 -168 h6 v12 h11 v6 h-11 v18 h-6 v-18 h-11 v-6 h11 Z" />
      <path d="M-56 -84 h112 v6 h-112 Z" fill="#1c1a22" />
      <path d="M-20 -6 V-46 C-20 -60 -11 -66 0 -66 C11 -66 20 -60 20 -46 V-6 Z" fill="#1c1a22" />
      <path d="M-3 -6 V-60 M-44 -10 v-66 M44 -10 v-66 M-34 -10 v-66 M34 -10 v-66" stroke="#1c1a22" strokeWidth="3" />
      {/* a broken urn on the corner */}
      <path d="M58 -84 c0 -8 4 -12 4 -16 h-10 c0 4 4 8 4 16 Z" />
    </g>
  );
}

/** A small bat; wings flap and it loops slowly near the moon. */
function Bat({ x, y, s, dur, delay, flap }: { x: number; y: number; s: number; dur: number; delay: number; flap: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="anim-bat" style={{ ["--dur" as string]: `${dur}s`, ["--delay" as string]: `${delay}s` }}>
        <g className="anim-flap" style={{ ["--dur" as string]: `${flap}s` }}>
          <path
            fill={INK}
            d="M0 2 C-3 -1 -6 -4 -10 -5 C-14 -6 -19 -4 -24 -1 C-20 -1 -18 1 -17 4 C-14 1 -11 2 -9 5 C-7 3 -4 3 -2 6 L0 4 L2 6 C4 3 7 3 9 5 C11 2 14 1 17 4 C18 1 20 -1 24 -1 C19 -4 14 -6 10 -5 C6 -4 3 -1 0 2 Z M-2 -1 L-3 -5 L-1 -3 L1 -3 L3 -5 L2 -1 Z"
          />
        </g>
      </g>
    </g>
  );
}

/** Sky, moon and far hills: everything behind the main hill. */
export function SceneSky({ layout, idPrefix }: { layout: SceneLayout; idPrefix: string }) {
  const g = GEOMETRY[layout];
  const { moon } = g;
  const id = (n: string) => `${idPrefix}-${n}`;
  const wide = layout === "wide";
  return (
    <g>
      <defs>
        <radialGradient id={id("sky")} cx={moon.x / g.width} cy={moon.y / g.height} r="0.75">
          <stop offset="0" stopColor="#2a2520" />
          <stop offset="0.45" stopColor="#15131a" />
          <stop offset="1" stopColor="#0b0b0f" />
        </radialGradient>
        <radialGradient id={id("halo")}>
          <stop offset="0.55" stopColor="#f3e6c4" stopOpacity="0.32" />
          <stop offset="1" stopColor="#f3e6c4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("moon")} cx="0.42" cy="0.4" r="0.65">
          <stop offset="0" stopColor="#fbf3dc" />
          <stop offset="0.8" stopColor="#f3e6c4" />
          <stop offset="1" stopColor="#e6d4a8" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width={g.width} height={g.height} fill={`url(#${id("sky")})`} />
      {/* faint stars */}
      <g fill="#f3e6c4">
        {STARS[layout].map(([x, y, r, o], i) => (
          <circle key={i} cx={x} cy={y} r={r} opacity={o} />
        ))}
      </g>
      <circle cx={moon.x} cy={moon.y} r={moon.r * 1.75} fill={`url(#${id("halo")})`} />
      <circle cx={moon.x} cy={moon.y} r={moon.r} fill={`url(#${id("moon")})`} />
      {/* craters, barely there */}
      <g fill="#e2cf9f" opacity="0.55">
        <circle cx={moon.x - moon.r * 0.35} cy={moon.y - moon.r * 0.3} r={moon.r * 0.13} />
        <circle cx={moon.x + moon.r * 0.28} cy={moon.y - moon.r * 0.45} r={moon.r * 0.07} />
        <circle cx={moon.x + moon.r * 0.42} cy={moon.y + moon.r * 0.05} r={moon.r * 0.1} />
      </g>
      {/* bats crossing the moon */}
      {wide ? (
        <>
          <Bat x={moon.x - 70} y={moon.y - 110} s={1.3} dur={19} delay={0} flap={0.46} />
          <Bat x={moon.x + 60} y={moon.y - 60} s={0.9} dur={23} delay={-7} flap={0.38} />
          <Bat x={moon.x - 190} y={moon.y - 170} s={0.75} dur={27} delay={-13} flap={0.42} />
        </>
      ) : (
        <>
          <Bat x={moon.x - 60} y={moon.y - 90} s={1.2} dur={19} delay={0} flap={0.46} />
          <Bat x={moon.x + 40} y={moon.y - 40} s={0.85} dur={23} delay={-9} flap={0.4} />
        </>
      )}
      {/* far ridge */}
      <path d={FAR_RIDGE[layout]} fill="#121117" />
    </g>
  );
}

/** Trees, mausoleum and the main hill the graves stand on. */
export function SceneHill({ layout }: { layout: SceneLayout }) {
  const g = GEOMETRY[layout];
  const wide = layout === "wide";
  // Main hill outline, sampled from the same curve the graves stand on.
  const pts: string[] = [];
  for (let x = 0; x <= g.width; x += g.width / 40) pts.push(`${x.toFixed(0)},${g.hillY(x).toFixed(1)}`);
  const hill = `M0,${g.height} L${pts.join(" L")} L${g.width},${g.height} Z`;

  return (
    <g>
      {wide ? (
        <>
          <Tree segs={TREES.wideLeft} />
          <Tree segs={TREES.wideRight} />
          <Tree segs={TREES.wideFar} />
          <Mausoleum x={250} y={g.hillY(250) + 8} s={0.95} />
        </>
      ) : (
        <>
          <Tree segs={TREES.narrowLeft} />
          <Tree segs={TREES.narrowRight} />
          <Mausoleum x={150} y={g.hillY(150) + 8} s={0.62} />
        </>
      )}
      <path d={hill} fill="#0e0d12" />
      {/* a crooked fence along the crest */}
      <g stroke={INK} strokeWidth="3" strokeLinecap="round">
        {FENCE[layout].map((x, i) => (
          <line key={i} x1={x} y1={g.hillY(x) + 4} x2={x + (i % 3) - 1} y2={g.hillY(x) - 18 - (i % 2) * 4} />
        ))}
        <path d={FENCE[layout].map((x, i) => `${i ? "L" : "M"}${x},${(g.hillY(x) - 10).toFixed(1)}`).join(" ")} fill="none" strokeWidth="2" />
      </g>
      {/* nearer ground band, one step darker */}
      <path d={NEAR_GROUND[layout]} fill="#0b0b0f" />
    </g>
  );
}

const FAR_RIDGE: Record<SceneLayout, string> = {
  wide: "M0 318 C120 296 220 324 330 344 C460 366 560 378 680 384 C800 390 930 386 1010 368 C1100 346 1160 318 1200 322 L1200 640 L0 640 Z",
  narrow: "M0 350 C80 336 160 362 240 384 C330 404 420 404 500 384 C550 368 580 350 600 352 L600 700 L0 700 Z",
};

const NEAR_GROUND: Record<SceneLayout, string> = {
  wide: "M0 600 C200 586 420 596 600 590 C800 584 1000 596 1200 588 L1200 640 L0 640 Z",
  narrow: "M0 660 C150 650 300 658 450 652 C520 650 570 654 600 652 L600 700 L0 700 Z",
};

const FENCE: Record<SceneLayout, number[]> = {
  wide: [880, 905, 930, 955, 980, 1005],
  narrow: [430, 448, 466, 484],
};

const TREES = {
  wideLeft: deadTree(70, GEOMETRY.wide.hillY(70) + 30, 330, 7, 0.08),
  wideRight: deadTree(1135, GEOMETRY.wide.hillY(1135) + 30, 300, 21, -0.12),
  wideFar: deadTree(985, GEOMETRY.wide.hillY(985) - 2, 150, 4, 0.05),
  narrowLeft: deadTree(40, GEOMETRY.narrow.hillY(40) + 30, 250, 7, 0.1),
  narrowRight: deadTree(565, GEOMETRY.narrow.hillY(565) + 30, 220, 21, -0.14),
};

/** [x, y, r, opacity] */
const STARS: Record<SceneLayout, [number, number, number, number][]> = {
  wide: [
    [80, 60, 1.2, 0.5], [190, 140, 0.9, 0.35], [320, 50, 1.4, 0.45], [420, 170, 0.8, 0.3], [520, 80, 1, 0.4],
    [610, 30, 1.3, 0.5], [1040, 70, 1.1, 0.4], [1130, 150, 0.9, 0.3], [1170, 40, 1.3, 0.45], [360, 250, 0.8, 0.25],
    [140, 260, 1, 0.3], [560, 220, 0.9, 0.28],
  ],
  narrow: [
    [40, 50, 1.2, 0.5], [120, 130, 0.9, 0.35], [200, 40, 1.3, 0.45], [90, 230, 0.8, 0.3], [250, 160, 1, 0.35],
    [560, 60, 1.1, 0.4], [180, 290, 0.8, 0.25],
  ],
};
