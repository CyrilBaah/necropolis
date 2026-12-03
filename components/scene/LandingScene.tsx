/**
 * The landing backdrop: the same paper-cut hill, without findings. On wide
 * screens it fills the viewport behind the hero; on phones it sits below the
 * form. Both versions are plain SVG chosen by CSS, so nothing is measured
 * and server and client render the same markup.
 */
import { GEOMETRY, type SceneLayout } from "../../lib/ui/scene";
import { SceneHill, SceneSky } from "./SceneArt";
import { GraveShape } from "./Silhouettes";

/** A few quiet residents, purely decorative. [x, row depth, type, scale] */
const RESIDENTS: Record<SceneLayout, [number, number, "tombstone" | "crypt" | "ghost", number][]> = {
  wide: [
    [470, 40, "tombstone", 0.72],
    [560, 70, "crypt", 0.8],
    [690, 36, "tombstone", 0.66],
    [640, 120, "ghost", 0.9],
  ],
  narrow: [
    [200, 50, "tombstone", 0.7],
    [330, 90, "crypt", 0.8],
    [430, 140, "ghost", 0.9],
  ],
};

function Art({ layout, viewBox, className }: { layout: SceneLayout; viewBox: string; className: string }) {
  const g = GEOMETRY[layout];
  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <SceneSky layout={layout} idPrefix={`land-${layout}`} />
      <SceneHill layout={layout} />
      {RESIDENTS[layout].map(([x, depth, type, s], i) => (
        <g key={i} transform={`translate(${x} ${g.hillY(x) + depth}) scale(${s})`} opacity="0.95">
          <g className={type === "ghost" ? "anim-bob-scene" : undefined}>
            <GraveShape type={type} glow="#a79f8c" tilt={i % 2 ? 4 : -3} />
          </g>
        </g>
      ))}
    </svg>
  );
}

export function LandingScene() {
  return (
    <>
      {/* sm and up: full-bleed behind the hero */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden sm:block">
        <Art layout="wide" viewBox="0 0 1200 640" className="h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-r from-near-black via-near-black/70 to-transparent md:via-near-black/40" />
        <div className="film-grain absolute inset-0" />
      </div>
    </>
  );
}

/** Phones only: the hill as a strip below the form. */
export function LandingStrip() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none relative -mx-4 mt-10 sm:hidden">
        <Art layout="narrow" viewBox="0 170 600 530" className="block aspect-[600/530] w-full" />
        <div className="film-grain absolute inset-0" />
      </div>
    </>
  );
}
