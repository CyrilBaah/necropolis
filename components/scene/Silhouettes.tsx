/**
 * Original paper-cut silhouettes for the four grave types. Each is drawn
 * standing on (0, 0) and rising into negative y, about 60 to 95 units tall
 * at scale 1. `glow` is the severity colour, used only for the parts that
 * light up (ghost eyes, crypt door, cobwebs, tombstone cross).
 */
import type { EntityType } from "../../scanner/types";

const INK = "#060609";
const CUT = "#1c1a22"; // a cut-out detail one step lighter than the ink

export function GraveShape({ type, glow, tilt = 0 }: { type: EntityType; glow: string; tilt?: number }) {
  switch (type) {
    case "tombstone":
      return <Tombstone glow={glow} tilt={tilt} />;
    case "zombie":
      return <ZombieHand tilt={tilt} />;
    case "ghost":
      return <Ghost glow={glow} />;
    case "crypt":
      return <Crypt glow={glow} tilt={tilt} />;
  }
}

/** Approximate height of each shape at scale 1, for placing tooltips and rings. */
export const SHAPE_HEIGHT: Record<EntityType, number> = {
  tombstone: 92,
  zombie: 96,
  ghost: 92,
  crypt: 92,
};

/** Faint cream, like moonlight caught in carved letters. */
const EPITAPH = "#f3e6c4";

function Tombstone({ glow, tilt }: { glow: string; tilt: number }) {
  // Drawn 80 tall, scaled up to stand as tall as a crypt (92).
  return (
    <g transform="scale(1.15)">
      <path d="M-36 0 Q0 -12 36 0 Z" fill={INK} />
      <g transform={`rotate(${tilt} 0 -2)`}>
        <path d="M-25 -2 V-52 C-25 -70 -13 -80 0 -80 C13 -80 25 -70 25 -52 V-2 Z" fill={INK} />
        {/* engraved cross, lit in the severity colour like the crypt door */}
        <path d="M-1.6 -66 h3.2 v8 h7 v3.2 h-7 v15 h-3.2 v-15 h-7 v-3.2 h7 Z" fill={CUT} />
        <path d="M-1.6 -66 h3.2 v8 h7 v3.2 h-7 v15 h-3.2 v-15 h-7 v-3.2 h7 Z" fill={glow} opacity="0.55" />
        {/* epitaph lines */}
        <path d="M-14 -24 h28 M-11 -17 h22" stroke={EPITAPH} strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
        {/* a chip off the shoulder */}
        <path d="M17 -71 l8 2 l-3 7 Z" fill="#0b0b0f" />
      </g>
    </g>
  );
}

function ZombieHand({ tilt }: { tilt: number }) {
  const lean = tilt * 0.8;
  return (
    <g>
      {/* fresh mound */}
      <path d="M-42 0 C-28 -20 26 -22 42 0 Z" fill={INK} />
      <path d="M-30 -8 l4 -3 M18 -10 l5 -2 M-6 -14 l3 -2" stroke={CUT} strokeWidth="2" strokeLinecap="round" />
      <g transform={`rotate(${lean} 0 -10)`} stroke={INK} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {/* forearm, ragged sleeve */}
        <path d="M0 -10 L-3 -50" strokeWidth="13" />
        <path d="M-10 -20 l4 -6 l3 5 l4 -6 l3 6 l5 -4 l-1 8 Z" fill={INK} strokeWidth="2" />
        {/* palm */}
        <ellipse cx="-3" cy="-58" rx="10.5" ry="10" fill={INK} strokeWidth="0" />
        {/* fingers, clawing */}
        <polyline points="-11,-62 -17,-78 -13,-87" strokeWidth="5" />
        <polyline points="-5,-66 -7,-86 -3,-95" strokeWidth="5" />
        <polyline points="1,-66 4,-84 9,-90" strokeWidth="5" />
        <polyline points="6,-61 12,-74 17,-78" strokeWidth="4.5" />
        <polyline points="5,-52 14,-56 19,-63" strokeWidth="5" />
      </g>
    </g>
  );
}

function Ghost({ glow }: { glow: string }) {
  return (
    <g>
      {/* shadow on the ground: the ghost floats */}
      <ellipse cx="0" cy="-1" rx="20" ry="4" fill={INK} opacity="0.7" />
      <g transform="translate(0 -16)">
        <path
          d="M-25 0 C-27 -30 -24 -74 0 -76 C24 -74 27 -30 25 0 L17 -8 L9 1 L0 -8 L-9 1 L-17 -8 Z"
          fill={INK}
        />
        {/* little arms */}
        <path d="M-24 -34 C-34 -36 -38 -28 -36 -24 C-31 -27 -27 -27 -24 -26 Z" fill={INK} />
        <path d="M24 -34 C34 -40 38 -34 37 -28 C32 -30 28 -29 24 -26 Z" fill={INK} />
        {/* glowing eyes and mouth */}
        <ellipse cx="-8" cy="-50" rx="4.2" ry="6" fill={glow} />
        <ellipse cx="8" cy="-50" rx="4.2" ry="6" fill={glow} />
        <ellipse cx="0" cy="-35" rx="3.4" ry="4.6" fill={glow} opacity="0.75" />
      </g>
    </g>
  );
}

function Crypt({ glow, tilt }: { glow: string; tilt: number }) {
  return (
    <g>
      <path d="M-46 0 Q0 -10 46 0 Z" fill={INK} />
      <g transform={`rotate(${tilt * 0.5} 0 -2) skewX(${tilt * 0.6})`}>
        {/* body and steps */}
        <path d="M-34 -2 h68 v-5 h-4 v-44 h-60 v44 h-4 Z" fill={INK} />
        {/* roof and cross */}
        <path d="M-38 -50 L0 -76 L38 -50 Z" fill={INK} />
        <path d="M-1.8 -92 h3.6 v6 h6 v3.4 h-6 v9 h-3.6 v-9 h-6 v-3.4 h6 Z" fill={INK} />
        {/* arched door, faintly lit from inside */}
        <path d="M-11 -7 V-30 C-11 -38 -6 -42 0 -42 C6 -42 11 -38 11 -30 V-7 Z" fill={CUT} />
        <path d="M-11 -7 V-30 C-11 -38 -6 -42 0 -42 C6 -42 11 -38 11 -30 V-7 Z" fill={glow} opacity="0.28" />
        {/* pillars */}
        <path d="M-24 -9 v-36 M24 -9 v-36" stroke={CUT} strokeWidth="2.4" />
        {/* cobweb in the top-left corner */}
        <g stroke={glow} strokeWidth="0.9" fill="none" opacity="0.7">
          <path d="M-26 -50 L-12 -50 M-26 -50 L-26 -36 M-26 -50 L-15 -39" />
          <path d="M-21 -50 Q-21.5 -45.5 -26 -45 M-16 -50 Q-17 -41 -26 -40 M-12 -50 Q-14 -37 -26 -36.5" />
        </g>
      </g>
    </g>
  );
}

/** Small standalone icon of a grave type for the autopsy card. */
export function GraveIcon({ type, glow, size = 44 }: { type: EntityType; glow: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-50 -100 100 104" aria-hidden="true">
      <circle cx="0" cy="-46" r="46" fill="#f3e6c4" opacity="0.95" />
      <GraveShape type={type} glow={glow} />
    </svg>
  );
}
