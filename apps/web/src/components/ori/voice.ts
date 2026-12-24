import { quietOutput } from "@/components/learning/feedback/cues";
import type { Mood } from "./machine";

/**
 * Ori's voice, made on the spot with Web Audio: no files to fetch, half a second at most, as quiet as the
 * lesson's cues and behind the same switch. He is one bird, so he has one voice: a new sound ends the last one,
 * and any cue of the lesson ends his (`quietOutput`).
 */
const SOUNDS = { chirp, chime, rustle, flutter };
export type Sound = keyof typeof SOUNDS;

/** Moods without an entry are silent: idle and rest because nothing happened, thinking and listening to leave room. */
export const SOUND_OF: Partial<Record<Mood, Sound>> = {
  curious: "chirp",
  pointing: "chirp",
  encouragement: "chirp",
  discovery: "chime",
  celebration: "flutter",
  travel: "flutter",
  folding: "rustle",
};

type Player = AudioScheduledSourceNode[];
let voice: { sound: Sound; at: number; gain: GainNode; players: Player } | null = null;

/** The same sound asked for again within this time is the same event. */
const REPEAT_MS = 90;

/** Ends what he is saying, with a fade too short to hear but long enough not to click. */
export function hush() {
  if (!voice) return;
  const { gain, players } = voice;
  voice = null;
  try {
    const now = gain.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.004);
    for (const player of players) player.stop(now + 0.02);
  } catch {
    // Already over.
  }
}

export function speak(mood: Mood) {
  const sound = SOUND_OF[mood];
  if (!sound) return hush();
  if (voice?.sound === sound && performance.now() - voice.at < REPEAT_MS) return;
  const output = quietOutput(hush);
  hush();
  if (!output) return;
  try {
    const gain = output.ac.createGain();
    gain.connect(output.out);
    voice = { sound, at: performance.now(), gain, players: SOUNDS[sound](output.ac, gain) };
  } catch {
    // Audio is a courtesy: the pose has said it already.
  }
}

/** One soft-edged note that may glide, `at` seconds from now. */
function note(ac: AudioContext, out: AudioNode, at: number, length: number, from: number, to: number, level: number) {
  const start = ac.currentTime + at;
  const osc = ac.createOscillator();
  const edge = ac.createGain();
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  edge.gain.setValueAtTime(0.0001, start);
  edge.gain.exponentialRampToValueAtTime(level, start + 0.008);
  edge.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(edge);
  edge.connect(out);
  osc.start(start);
  osc.stop(start + length);
  return osc;
}

/** Puffs of filtered noise, each `[at, length, level]`: paper and feathers are the same noise in other bands. */
function puffs(ac: AudioContext, out: AudioNode, band: number, width: number, list: [number, number, number][]) {
  const now = ac.currentTime;
  const seconds = Math.max(...list.map(([at, length]) => at + length));
  const buffer = ac.createBuffer(1, Math.ceil(seconds * ac.sampleRate), ac.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = band;
  filter.Q.value = width;
  const edge = ac.createGain();
  edge.gain.setValueAtTime(0.0001, now);
  for (const [at, length, level] of list) {
    edge.gain.setValueAtTime(0.0001, now + at);
    edge.gain.exponentialRampToValueAtTime(level, now + at + length * 0.3);
    edge.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
  }
  noise.connect(filter);
  filter.connect(edge);
  edge.connect(out);
  noise.start(now);
  noise.stop(now + seconds);
  return noise;
}

/** Two quick rising notes, a swallow's call. */
function chirp(ac: AudioContext, out: AudioNode): Player {
  return [note(ac, out, 0, 0.07, 2100, 2900, 0.09), note(ac, out, 0.1, 0.09, 2400, 3300, 0.08)];
}

/** Two small bells a fifth apart. */
function chime(ac: AudioContext, out: AudioNode): Player {
  return [note(ac, out, 0, 0.35, 1047, 1047, 0.09), note(ac, out, 0.09, 0.41, 1568, 1568, 0.08), note(ac, out, 0.09, 0.14, 4320, 4320, 0.015)];
}

/** Paper creased twice, then pressed flat. */
function rustle(ac: AudioContext, out: AudioNode): Player {
  return [puffs(ac, out, 4200, 0.8, [[0, 0.06, 0.2], [0.075, 0.04, 0.12], [0.15, 0.07, 0.22], [0.235, 0.11, 0.1]])];
}

/** Four wingbeats, dying away. */
function flutter(ac: AudioContext, out: AudioNode): Player {
  return [puffs(ac, out, 900, 1.1, [[0, 0.05, 0.4], [0.06, 0.05, 0.34], [0.12, 0.05, 0.26], [0.18, 0.06, 0.16]])];
}
