"use client";

/**
 * Synthesized sound (Web Audio, no files): small effects for user actions and
 * a quiet looping graveyard theme. Off by default; the page turns sound on
 * only from the user's own click on the sound toggle. Nothing is conveyed by
 * sound alone.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";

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
  if (on) {
    play("on");
    startMusic();
  } else {
    stopMusic();
  }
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

/**
 * Keeps the theme playing while sound is on. After a reload with sound saved
 * as on, the browser blocks audio until the user interacts, so the music
 * starts on the first click or key press. It pauses while the tab is hidden.
 */
export function useMusic(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const kick = () => startMusic();
    const onVisible = () => (document.hidden ? stopMusic() : startMusic());
    window.addEventListener("pointerdown", kick, { once: true });
    window.addEventListener("keydown", kick, { once: true });
    document.addEventListener("visibilitychange", onVisible);
    if (ctx?.state === "running") startMusic();
    return () => {
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [on]);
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

// ---------------------------------------------------------------------------
// Theme music: a slow music-box waltz in D minor over a low drone, with a
// distant bell. Scheduled a little ahead of time so it never stutters.
// ---------------------------------------------------------------------------

const BEAT = 60 / 66; // 66 bpm, three beats to the bar
const EIGHTH = BEAT / 2;
const BAR = BEAT * 3;
const midi = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Per bar: bass note and pad chord (i, VI, iv, V). */
const CHORDS: [number, number[]][] = [
  [38, [50, 53, 57]], // Dm
  [34, [46, 50, 53]], // Bb
  [43, [55, 58, 62]], // Gm
  [45, [57, 61, 64]], // A
];

/** Eight bars of eighth notes; null is a rest. */
const MELODY: (number | null)[][] = [
  [81, null, 77, null, 74, 76],
  [77, null, 74, null, 70, null],
  [79, null, 74, null, 70, 74],
  [73, null, 76, null, 69, null],
  [74, 77, 81, null, 86, null],
  [86, null, 82, null, 77, null],
  [82, null, 81, 79, 77, null],
  [76, null, 73, null, 69, null],
];

const MUSIC_LEVEL = 0.55;
let musicGain: GainNode | null = null;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextBarAt = 0;
let barIndex = 0;

/** A music-box pluck: a sine with a faint octave shimmer and a long decay. */
function pluck(ac: AudioContext, out: AudioNode, f: number, t: number) {
  tone(ac, out, f, t, 1.8, 0.035, "sine");
  tone(ac, out, f * 2, t, 0.6, 0.008, "sine");
}

/** A soft pad note that swells and fades over one bar. */
function pad(ac: AudioContext, out: AudioNode, f: number, t: number, dur: number, peak: number) {
  const g = ac.createGain();
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 520;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.4);
  g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.05);
  for (const detune of [-7, 7]) {
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = f;
    osc.detune.value = detune;
    osc.connect(lp);
    osc.start(t);
    osc.stop(t + dur * 1.1);
  }
  lp.connect(g).connect(out);
}

function scheduleBar(ac: AudioContext, out: AudioNode, t: number, i: number) {
  const [bass, chord] = CHORDS[i % CHORDS.length]!;
  tone(ac, out, midi(bass), t, BAR * 0.95, 0.06, "sine");
  chord.forEach((m) => pad(ac, out, midi(m), t, BAR, 0.012));
  // Two quiet passes of the drone and pad, then the melody joins.
  if (i % 16 >= 2) {
    MELODY[i % MELODY.length]!.forEach((m, k) => {
      if (m !== null) pluck(ac, out, midi(m), t + k * EIGHTH);
    });
  }
  // A far-off bell at the top of every eight-bar phrase.
  if (i % 8 === 0) {
    [
      [73.42, 0.05, 4],
      [73.42 * 2.76, 0.012, 2.4],
      [73.42 * 5.4, 0.006, 1.4],
    ].forEach(([f, p, d]) => tone(ac, out, f!, t + 0.02, d!, p!));
  }
}

export function startMusic() {
  load();
  if (!enabled || musicTimer || (typeof document !== "undefined" && document.hidden)) return;
  const ac = audio();
  if (!ac) return;
  if (!musicGain) {
    musicGain = ac.createGain();
    musicGain.connect(crypt(ac));
  }
  const now = ac.currentTime;
  musicGain.gain.cancelScheduledValues(now);
  musicGain.gain.setValueAtTime(0.0001, now);
  musicGain.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + 2.5);
  nextBarAt = now + 0.1;
  const tick = () => {
    const out = musicGain;
    if (!out) return;
    while (nextBarAt < ac.currentTime + 1.2) {
      scheduleBar(ac, out, nextBarAt, barIndex++);
      nextBarAt += BAR;
    }
  };
  tick();
  musicTimer = setInterval(tick, 300);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  if (!ctx || !musicGain) return;
  // Fade out, then detach so notes already scheduled fall silent.
  const old = musicGain;
  musicGain = null;
  const now = ctx.currentTime;
  old.gain.cancelScheduledValues(now);
  old.gain.setValueAtTime(old.gain.value, now);
  old.gain.linearRampToValueAtTime(0.0001, now + 0.8);
  setTimeout(() => old.disconnect(), 1000);
}
