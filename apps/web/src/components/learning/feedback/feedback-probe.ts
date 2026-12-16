import { mock } from "bun:test";

/**
 * Test double for the phone's speaker and motor: records every sound that starts (by the name of its
 * file) and every vibration. The audio context is made once per app, so the probe is shared too.
 */
export const sounds: string[] = [];
export const vibrations: number[][] = [];
/** Make the device refuse: audio that will not start or resume, vibration that throws. */
export const device = { broken: false };

const fail = () => {
  throw new DOMException("refused", "NotAllowedError");
};

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  get state() {
    return device.broken ? "suspended" : "running";
  }
  resume() {
    return device.broken ? Promise.reject(new DOMException("refused", "NotAllowedError")) : Promise.resolve();
  }
  createGain() {
    return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (node: unknown) => node };
  }
  createOscillator() {
    if (device.broken) fail();
    return { type: "sine", frequency: { setValueAtTime() {} }, connect() {}, stop() {}, start: () => void sounds.push("tone") };
  }
  createBufferSource() {
    const source = {
      buffer: null as { name: string } | null,
      connect: (node: unknown) => node,
      start: () => (device.broken ? fail() : void sounds.push(source.buffer!.name)),
    };
    return source;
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
