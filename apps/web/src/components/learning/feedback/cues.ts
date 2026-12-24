/**
 * Feedback cues: one short, quiet sound per causal event in a lesson.
 *
 * A cue only ever answers something the learner did (or the reveal it caused): never page load,
 * never Stage-1 autoplay. The files live in `public/sfx/` (mono MP3, peak −18 dBFS, ≤1s) and come
 * from presets of the `sfx` skill's "ui" world that a person listened to and kept:
 *   place    ← tick (recipe default: a low wooden thock)
 *   snap     ← text_sent_pop_up (tiny round pop: a value lands in its box)
 *   step     ← menu_move_ui_tick (barely-there tick: the line pointer moves)
 *   run      ← text_sent_marimba_flick (two wooden notes: a prediction is committed)
 *   correct  ← success_ding_ui_soft (soft bloom)
 *   miss     ← wrong_buzzer_ui_soft (low soft boop, not a buzzer)
 *   complete ← text_received_iphone_marimba (three wooden notes up)
 *   saved    ← plays `snap`: the result landed on the server
 * Muting follows the user's `soundFeedback` preference (Profile → settings, or the lesson header).
 */

export const CUES = ["place", "snap", "step", "run", "correct", "miss", "complete", "saved"] as const;
export type Cue = (typeof CUES)[number];

/** Master level on top of the files' own −18 dBFS peak: quiet enough to sit under a podcast. */
const MASTER_GAIN = 0.7;

/**
 * Minimum gap between two plays of the same cue, so dragging a rail across many steps ticks
 * instead of buzzing. Verdict cues are one-shots and never throttled away.
 */
export const CUE_GAP_MS: Record<Cue, number> = {
  place: 70,
  snap: 60,
  step: 55,
  run: 0,
  correct: 0,
  miss: 0,
  complete: 0,
  saved: 0,
};

/** Cues without a file of their own. */
const FILE: Partial<Record<Cue, Cue>> = { saved: "snap" };
/** A cue whose file is still on its way plays on arrival only while it still answers its event. */
const LATE_MS = 400;

/** Silent until the learner's preference is known. */
let enabled = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<Cue, AudioBuffer>(); // by file, like `loading`
const loading = new Map<Cue, Promise<void>>();
const lastPlayed = new Map<Cue, number>();

/** Bumped to drop every cue still waiting for its file. */
let round = 0;
/** Sounds playing now. */
const playing = new Set<AudioBufferSourceNode>();

/** Another, quieter voice (Ori's) that gives way whenever a cue starts or sound goes off. */
let giveWay = () => {};

/** Where that voice may play now: nowhere while sound is off or a cue is sounding. */
export function quietOutput(yieldWith: () => void): { ac: AudioContext; out: AudioNode } | null {
  giveWay = yieldWith;
  const ac = enabled && !playing.size ? context() : null;
  return ac && master && { ac, out: master };
}

/** Counts the times the preference was set, so that a slower answer can tell it is old. */
let choices = 0;
export const soundChoices = () => choices;

/** Drops the cues still on their way: the screen they answered is gone. One already sounding ends by itself. */
export function cancelPendingCues() {
  round++;
}

/** A screen without an account (the sample lesson) has only its own switch: no preference that arrives may change it. */
let held = false;
export const cuesHeld = () => held;
export function holdCues(v: boolean) {
  held = v;
  setCuesEnabled(false);
}

export function setCuesEnabled(v: boolean) {
  enabled = v;
  choices++;
  if (!v) cancelPendingCues();
}

/** The learner turned sound off: nothing waits, and what is playing stops. */
export function muteCues() {
  setCuesEnabled(false);
  giveWay();
  for (const src of playing) {
    try {
      src.stop();
    } catch {
      // Already over.
    }
  }
  playing.clear();
}

export function cuesEnabled() {
  return enabled;
}

/** Whether a cue may play now, given when it last played (pure, for tests). */
export function shouldPlay(cue: Cue, now: number, last: number | undefined, on = enabled): boolean {
  if (!on) return false;
  return last === undefined || now - last >= CUE_GAP_MS[cue];
}

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!ctx) {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {}); // refused without a gesture: the next one tries again
    return ctx;
  } catch {
    return null;
  }
}

function load(cue: Cue, ac: AudioContext): Promise<void> {
  const existing = loading.get(cue);
  if (existing) return existing;
  const p = fetch(`/sfx/${cue}.mp3`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((data) => ac.decodeAudioData(data))
    .then((buf) => {
      buffers.set(cue, buf);
    })
    .catch(() => {
      // A missing or undecodable file only costs that cue; let a later call retry.
      loading.delete(cue);
    });
  loading.set(cue, p);
  return p;
}

/**
 * Decode every cue ahead of time. Call from a user gesture (the first pointerdown of a lesson):
 * browsers only start audio contexts from one, and the first cue then plays without a fetch gap.
 */
export function primeCues() {
  if (!enabled) return;
  const ac = context();
  if (!ac) return;
  for (const cue of CUES) if (!FILE[cue]) void load(cue, ac);
}

/** Play one cue now (if sound is on, the cue is loaded and it is not inside its throttle gap). */
export function playCue(cue: Cue, volume = 1) {
  const now = performance.now();
  if (!shouldPlay(cue, now, lastPlayed.get(cue))) return;
  const ac = context();
  if (!ac) return;
  const file = FILE[cue] ?? cue;
  lastPlayed.set(cue, now);
  const asked = round;
  if (buffers.has(file)) start(file, ac, volume);
  else
    void load(file, ac).then(() => {
      if (enabled && asked === round && performance.now() - now <= LATE_MS) start(file, ac, volume);
    });
}

function start(file: Cue, ac: AudioContext, volume: number) {
  const buf = buffers.get(file);
  if (!buf || !master) return;
  giveWay();
  try {
    const src = ac.createBufferSource();
    src.buffer = buf;
    if (volume !== 1) {
      const g = ac.createGain();
      g.gain.value = Math.max(0, Math.min(1, volume));
      src.connect(g).connect(master);
    } else {
      src.connect(master);
    }
    playing.add(src);
    src.onended = () => playing.delete(src);
    src.start();
  } catch {
    // Audio is a courtesy: never let it break the lesson.
  }
}
