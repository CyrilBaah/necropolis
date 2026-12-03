"use client";

/**
 * Small synthesized sound effects (Web Audio, no files). Off by default; the
 * page turns them on only from the user's own click on the sound toggle, and
 * every effect is triggered by a user action. Nothing is conveyed by sound
 * alone.
 */
import { useCallback, useSyncExternalStore } from "react";

export type Sfx = "hover" | "open" | "copy" | "exorcise" | "toll" | "on";

const STORAGE_KEY = "necropolis:sound";
let enabled = false;
let loaded = false;
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;
let lastHover = 0;
let bus: AudioNode | null = null;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    enabled = window.localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    enabled = false;
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    /* private mode: the toggle still works for this visit */
  }
  listeners.forEach((fn) => fn());
  if (on) play("on");
}

/** [soundOn, setSoundOn]. False on the server and during hydration. */
export function useSound(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    subscribe,
    () => {
      load();
      return enabled;
    },
    () => false
  );
  return [on, useCallback((v: boolean) => setSoundEnabled(v), [])];
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** A sine/triangle note with a soft attack and exponential decay. */
function tone(
  ac: AudioContext,
  out: AudioNode,
  freq: number,
  start: number,
  dur: number,
  peak: number,
  type: OscillatorType = "sine",
  glideTo?: number
) {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(out);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Filtered noise: wind, whoosh, creak air. */
function noise(ac: AudioContext, out: AudioNode, start: number, dur: number, peak: number, from: number, to: number) {
  const len = Math.ceil(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(g).connect(out);
  src.start(start);
  src.stop(start + dur);
}

/** One shared output with a short feedback echo, so notes hang in the air like a crypt. */
function crypt(ac: AudioContext): AudioNode {
  if (bus) return bus;
  const master = ac.createGain();
  master.gain.value = 0.9;
  const delay = ac.createDelay();
  delay.delayTime.value = 0.19;
  const fb = ac.createGain();
  fb.gain.value = 0.32;
  const damp = ac.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 2200;
  master.connect(ac.destination);
  master.connect(delay);
  delay.connect(damp).connect(fb).connect(delay);
  damp.connect(ac.destination);
  bus = master;
  return master;
}

export function play(sfx: Sfx) {
  load();
  if (!enabled) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const out = crypt(ac);

  switch (sfx) {
    case "hover": {
      // Throttled so sweeping across the hill doesn't chatter.
      if (performance.now() - lastHover < 140) return;
      lastHover = performance.now();
      tone(ac, out, 1320, t, 0.25, 0.025, "sine", 1180);
      break;
    }
    case "open":
      noise(ac, out, t, 0.45, 0.05, 300, 1400);
      tone(ac, out, 196, t, 0.5, 0.04, "triangle", 174);
      break;
    case "copy":
      tone(ac, out, 880, t, 0.08, 0.05, "square", 660);
      break;
    case "exorcise":
      noise(ac, out, t, 0.8, 0.06, 400, 5000);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, out, f, t + i * 0.07, 0.9, 0.05));
      break;
    case "toll":
      // A bell: fundamental plus inharmonic partials.
      [
        [196, 0.09, 2.6],
        [392 * 1.19, 0.035, 1.8],
        [196 * 2.76, 0.03, 1.3],
        [196 * 5.4, 0.012, 0.8],
      ].forEach(([f, p, d]) => tone(ac, out, f!, t, d!, p!));
      break;
    case "on":
      tone(ac, out, 659.25, t, 0.4, 0.05);
      tone(ac, out, 987.77, t + 0.09, 0.5, 0.04);
      break;
  }
}
