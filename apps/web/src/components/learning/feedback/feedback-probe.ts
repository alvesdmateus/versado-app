import { mock } from "bun:test";

/**
 * Test double for the phone's speaker and motor: records every sound that starts (by the name of its
 * file) and every vibration. The audio context is made once per app, so the probe is shared too.
 */
export const sounds: string[] = [];
export const vibrations: number[][] = [];
/** What is sounding right now: started, and neither ended nor stopped. */
export const live = new Set<{ onended?: (() => void) | null }>();
/** Let every sound run to its end. */
export const finishSounds = () => live.forEach((source) => (live.delete(source), source.onended?.()));
/** Make the device refuse: audio that will not start or resume, vibration that throws. */
export const device = { broken: false };

const fail = () => {
  throw new DOMException("refused", "NotAllowedError");
};

const param = () => ({
  value: 1,
  setValueAtTime() {},
  setTargetAtTime() {},
  exponentialRampToValueAtTime() {},
});
/** A source counts as stopped when it is told to stop about now, not when its own end is planned. */
const source = <T extends object>(name: (self: T) => string, rest: T) => {
  const self: { onended?: (() => void) | null } & T = {
    ...rest,
    connect: (node: unknown) => node,
    start: () => (device.broken ? fail() : (sounds.push(name(self)), void live.add(self))),
    stop: (at = 0) => void (at < 0.05 && live.delete(self)),
  };
  return self;
};

class FakeAudioContext {
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  get state() {
    return device.broken ? "suspended" : "running";
  }
  resume() {
    return device.broken ? Promise.reject(new DOMException("refused", "NotAllowedError")) : Promise.resolve();
  }
  createGain() {
    return { gain: param(), context: this, connect: (node: unknown) => node };
  }
  createOscillator() {
    if (device.broken) fail();
    return source(() => "tone", { type: "sine", frequency: param() });
  }
  createBufferSource() {
    const sample = { buffer: null as { name: string } | null };
    return source((self) => self.buffer!.name, sample);
  }
  createBuffer(_channels: number, length: number) {
    return { name: "noise", getChannelData: () => new Float32Array(length) };
  }
  createBiquadFilter() {
    return { type: "", frequency: param(), Q: param(), connect: (node: unknown) => node };
  }
  decodeAudioData(data: ArrayBuffer) {
    return Promise.resolve({ name: new TextDecoder().decode(data) });
  }
}

/** Serve `/sfx/<name>.mp3` from a test's fake fetch: the file's bytes are its name. */
export const sfxFile = (path: string) => {
  const name = path.match(/\/sfx\/(\w+)\.mp3$/)?.[1];
  return name ? new Response(name) : null;
};

export function plugIn() {
  sounds.length = 0;
  vibrations.length = 0;
  finishSounds();
  device.broken = false;
  window.AudioContext = globalThis.AudioContext = FakeAudioContext as never;
  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: mock((pattern: number[]) => (device.broken ? fail() : (vibrations.push(pattern), true))),
  });
}

/** A browser with neither API, such as Safari on a desktop. */
export function unplug() {
  delete (window as Partial<typeof window>).AudioContext;
  delete (globalThis as { AudioContext?: unknown }).AudioContext;
  Object.defineProperty(navigator, "vibrate", { configurable: true, value: undefined });
}
