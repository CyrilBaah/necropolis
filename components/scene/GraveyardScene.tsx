"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import type { GraveyardEntity } from "../../scanner/types";
import {
  ENTITY_NOUN,
  GEOMETRY,
  PALETTE,
  SEVERITY_STYLE,
  fogDensity,
  idJitter,
  layoutScene,
  type PlacedGrave,
  type SceneLayout,
} from "../../lib/ui/scene";
import { useSafeReducedMotion } from "../motion";
import { play } from "../sound";
import { SceneHill, SceneSky } from "./SceneArt";
import { GraveShape, SHAPE_HEIGHT } from "./Silhouettes";

interface GraveyardSceneProps {
  entities: GraveyardEntity[];
  banished: ReadonlySet<string>;
  /** Score after the exorcised graves are gone; drives fog density. */
  score: number;
  selectedId: string | null;
  onSelect: (entity: GraveyardEntity, trigger: Element) => void;
  /** Rendered over the sky, top-left (the health gauge). */
  overlay?: ReactNode;
  /** Reports the current layout so the Caretaker can say left or right. */
  onLayout?: (layout: SceneLayout, placed: PlacedGrave[]) => void;
  label: string;
}

/** Below this width the scene switches to the taller, narrower hill. */
const NARROW_BELOW = 640;

export function GraveyardScene({
  entities,
  banished,
  score,
  selectedId,
  onSelect,
  overlay,
  onLayout,
  label,
}: GraveyardSceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<SceneLayout | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const reduced = useSafeReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  // The scene only mounts after a scan (client-side), so measuring before
  // paint never causes a hydration mismatch or a visible layout jump.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setLayout(el.clientWidth < NARROW_BELOW ? "narrow" : "wide");
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scene = layout ? layoutScene(entities, banished, layout) : null;
  const placedKey = scene?.placed.map((p) => `${p.entity.id}@${p.slot.index}`).join("|") ?? "";
  const lastKey = useRef("");
  useLayoutEffect(() => {
    if (!layout || !scene || placedKey === lastKey.current) return;
    lastKey.current = placedKey;
    onLayout?.(layout, scene.placed);
  });

  const g = layout ? GEOMETRY[layout] : GEOMETRY.wide;
  const fog = fogDensity(score);
  const hovered = scene?.placed.find((p) => p.entity.id === (hover ?? selectedId));

  return (
    <div
      ref={box}
      className="relative w-full overflow-hidden rounded-md border border-moonlight/10 bg-near-black"
      style={{ aspectRatio: `${g.width} / ${g.height}` }}
    >
      {layout && scene && (
        <>
          <svg
            viewBox={`0 0 ${g.width} ${g.height}`}
            className="absolute inset-0 h-full w-full select-none"
            role="group"
            aria-label={label}
          >
            <defs>
              {([1, 2, 3] as const).map((sev) => (
                <GlowFilter key={sev} id={`${uid}-glow${sev}`} color={SEVERITY_STYLE[sev].color} strength={sev} />
              ))}
              <GlowFilter id={`${uid}-glowhot`} color={PALETTE.moon} strength={4} />
            </defs>
            <SceneSky layout={layout} idPrefix={uid} />
            <SceneHill layout={layout} />

            {/* Back rows first so nearer graves overlap them. Keyed by layout so a
                resize swaps the hill instantly instead of "exorcising" graves. */}
            <AnimatePresence key={layout}>
              {[...scene.placed]
                .sort((a, b) => a.slot.y - b.slot.y)
                .map((p) => (
                  <Grave
                    key={p.entity.id}
                    placed={p}
                    order={p.slot.index}
                    filter={`url(#${uid}-${hover === p.entity.id || selectedId === p.entity.id ? "glowhot" : `glow${p.entity.severity}`})`}
                    active={hover === p.entity.id || selectedId === p.entity.id}
                    reduced={reduced}
                    onEnter={() => {
                      setHover(p.entity.id);
                      play("hover");
                    }}
                    onLeave={() => setHover((h) => (h === p.entity.id ? null : h))}
                    onSelect={(el) => onSelect(p.entity, el)}
                  />
                ))}
            </AnimatePresence>
          </svg>

          <Fog density={fog} />
          <div aria-hidden="true" className="film-grain pointer-events-none absolute inset-0" />

          {entities.length === 0 && (
            <SceneMessage>No graves here. This repo rests in peace.</SceneMessage>
          )}
          {entities.length > 0 && scene.placed.length === 0 && (
            <SceneMessage>Every grave is laid to rest. The fog is lifting.</SceneMessage>
          )}

          {hovered && <Epitaph placed={hovered} layout={layout} />}

          {scene.waiting > 0 && (
            <p className="pointer-events-none absolute bottom-2 right-3 rounded bg-near-black/80 px-2 py-1 font-body text-xs text-muted">
              {scene.waiting} more {scene.waiting === 1 ? "grave waits" : "graves wait"} below. They rise as you exorcise.
            </p>
          )}
          {overlay && <div className="absolute left-3 top-3 sm:left-5 sm:top-5">{overlay}</div>}
        </>
      )}
    </div>
  );
}

const graveVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0 },
  gone: {
    // flicker, then dissolve upward
    opacity: [1, 0.25, 0.85, 0.1, 0],
    y: -34,
    filter: ["blur(0px)", "blur(0px)", "blur(1px)", "blur(4px)", "blur(8px)"],
    transition: { duration: 0.85, ease: "easeOut" },
  },
};

/** Motes that scatter when a grave is exorcised. Invisible until then. */
const MOTES = [-26, -15, -6, 4, 13, 24, -20, 19];
const moteVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 0 },
  gone: (i: number) => ({
    opacity: [0, 1, 0],
    x: MOTES[i]! * 1.6,
    y: -60 - (i % 3) * 22,
    transition: { duration: 0.9, ease: "easeOut", delay: 0.05 * (i % 4) },
  }),
};

function Grave({
  placed,
  order,
  filter,
  active,
  reduced,
  onEnter,
  onLeave,
  onSelect,
}: {
  placed: PlacedGrave;
  order: number;
  filter: string;
  active: boolean;
  reduced: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onSelect: (el: Element) => void;
}) {
  const { entity, slot, scale, tilt } = placed;
  const sev = SEVERITY_STYLE[entity.severity];
  const h = SHAPE_HEIGHT[entity.type];
  const [focused, setFocused] = useState(false);

  return (
    <motion.g
      initial={reduced ? "show" : "hidden"}
      animate="show"
      exit={reduced ? { opacity: 0, transition: { duration: 0 } } : "gone"}
      variants={graveVariants}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: reduced ? 0 : 0.15 + order * 0.05 }}
    >
      <g transform={`translate(${slot.x} ${slot.y}) scale(${scale})`}>
        <g
          role="button"
          tabIndex={0}
          aria-label={`${ENTITY_NOUN[entity.type]}: ${entity.ref}, ${sev.label}. ${entity.epitaph} Open the autopsy.`}
          className="cursor-pointer outline-none"
          onMouseEnter={onEnter}
          onMouseLeave={onLeave}
          onFocus={() => {
            setFocused(true);
            onEnter();
          }}
          onBlur={() => {
            setFocused(false);
            onLeave();
          }}
          onClick={(e) => onSelect(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(e.currentTarget);
            }
          }}
        >
          {/* generous invisible hit area */}
          <rect x={-44} y={-h - 10} width={88} height={h + 16} fill="transparent" />
          {focused && (
            <ellipse cx={0} cy={-h / 2} rx={50} ry={h / 2 + 14} fill="none" stroke={PALETTE.spirit} strokeWidth={3 / scale} />
          )}
          <g
            className={entity.type === "ghost" ? "anim-bob-scene" : undefined}
            style={
              entity.type === "ghost"
                ? { ["--delay" as string]: `${idJitter(entity.id) * 2}s`, ["--dur" as string]: `${3.6 + idJitter(entity.id + "d")}s` }
                : undefined
            }
          >
            <g
              filter={filter}
              style={{
                transform: active ? "scale(1.07)" : "scale(1)",
                transformBox: "fill-box",
                transformOrigin: "50% 100%",
                transition: "transform 200ms cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            >
              <GraveShape type={entity.type} glow={sev.color} tilt={tilt} />
            </g>
          </g>
          {MOTES.map((_, i) => (
            <motion.circle
              key={i}
              custom={i}
              variants={moteVariants}
              cx={0}
              cy={-h * 0.5}
              r={i % 2 ? 2.4 : 3.2}
              fill={i % 3 === 0 ? PALETTE.spirit : PALETTE.moon}
            />
          ))}
        </g>
      </g>
    </motion.g>
  );
}

function GlowFilter({ id, color, strength }: { id: string; color: string; strength: 1 | 2 | 3 | 4 }) {
  const blur = [0, 3, 5, 7.5, 9][strength];
  const alpha = [0, 0.55, 0.8, 0.95, 1][strength];
  return (
    <filter id={id} x="-60%" y="-60%" width="220%" height="220%">
      <feMorphology in="SourceAlpha" operator="dilate" radius="1.4" result="thick" />
      <feGaussianBlur in="thick" stdDeviation={blur} result="blur" />
      <feFlood floodColor={color} floodOpacity={alpha} />
      <feComposite in2="blur" operator="in" result="glow" />
      <feMerge>
        <feMergeNode in="glow" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}

/** Drifting fog bands; opacity follows the health score. */
function Fog({ density }: { density: number }) {
  const bands = [
    { top: "56%", h: "16%", o: 0.6, dur: 34, delay: 0 },
    { top: "68%", h: "20%", o: 0.8, dur: 26, delay: -9 },
    { top: "82%", h: "22%", o: 1, dur: 40, delay: -17 },
  ];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 transition-opacity duration-1000"
      style={{ opacity: density }}
    >
      {bands.map((b, i) => (
        <div
          key={i}
          className="anim-fog absolute -left-[15%] w-[130%] rounded-[50%] blur-2xl"
          style={{
            top: b.top,
            height: b.h,
            opacity: b.o,
            background: "radial-gradient(ellipse at center, rgba(220,212,195,0.85) 0%, rgba(220,212,195,0.35) 50%, transparent 75%)",
            ["--dur" as string]: `${b.dur}s`,
            ["--delay" as string]: `${b.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

function SceneMessage({ children }: { children: ReactNode }) {
  return (
    <p className="pointer-events-none absolute inset-x-4 top-[63%] text-center font-display text-lg text-moonlight sm:text-2xl">
      {children}
    </p>
  );
}

/** The epitaph floating above the hovered or focused grave. */
function Epitaph({ placed, layout }: { placed: PlacedGrave; layout: SceneLayout }) {
  const g = GEOMETRY[layout];
  const { entity, slot, scale } = placed;
  const top = ((slot.y - SHAPE_HEIGHT[entity.type] * scale - 10) / g.height) * 100;
  const left = (slot.x / g.width) * 100;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 w-max max-w-[min(18rem,calc(100%-1.5rem))] -translate-x-1/2 -translate-y-full rounded border border-moonlight/15 bg-fog-gray/95 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
      style={{ top: `${top}%`, left: `clamp(9.5rem, ${left}%, calc(100% - 9.5rem))` }}
    >
      <p className="break-all font-mono text-[11px] text-muted">{entity.ref}</p>
      <p className="mt-0.5 font-body text-[13px] italic leading-snug text-moonlight">&ldquo;{entity.epitaph}&rdquo;</p>
    </div>
  );
}
