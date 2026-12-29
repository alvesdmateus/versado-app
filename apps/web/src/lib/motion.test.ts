import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { act, cleanup, renderHook } from "@testing-library/react";
import { motionPreference, motionReduced, setMotionPreference, usePrefersReducedMotion } from "./motion";

const realMatchMedia = window.matchMedia;
/** The device's own setting, changed while the app is open. */
let device: { matches: boolean; set: (on: boolean) => void };

beforeEach(() => {
  const changed = new Set<() => void>();
  device = { matches: false, set: (on) => ((device.matches = on), changed.forEach((c) => c())) };
  window.matchMedia = (() => ({
    get matches() {
      return device.matches;
    },
    addEventListener: (_: string, c: () => void) => changed.add(c),
    removeEventListener: (_: string, c: () => void) => changed.delete(c),
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  setMotionPreference("system");
  window.matchMedia = realMatchMedia;
});

test("either the device or the choice in Profile is enough to stop movement", () => {
  const { result } = renderHook(() => usePrefersReducedMotion());
  expect(result.current).toBe(false);
  act(() => device.set(true));
  expect(result.current).toBe(true);
  act(() => setMotionPreference("still"));
  act(() => device.set(false));
  expect(result.current).toBe(true);
  act(() => setMotionPreference("system"));
  expect(result.current).toBe(false);
});

/** index.html applies the stored choice before the app loads: run its own script, not a copy of it. */
function openPage() {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
  new Function(script)();
}

test("a stored choice holds from the first paint, and going back to the device forgets it", () => {
  const meta = document.head.appendChild(Object.assign(document.createElement("meta"), { name: "theme-color" }));
  setMotionPreference("still");
  delete document.documentElement.dataset.motion;
  expect(motionReduced()).toBe(false);
  openPage();
  expect(motionPreference()).toBe("still");

  setMotionPreference("system");
  openPage();
  expect(motionReduced()).toBe(false);
  meta.remove();
});

test("blocked storage does not stop the choice", () => {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = mock(() => {
    throw new Error("blocked");
  });
  try {
    setMotionPreference("still");
    expect(motionReduced()).toBe(true);
  } finally {
    Storage.prototype.setItem = setItem;
  }
});

/** One reader: a screen that asks the device itself would miss the choice made in Profile. */
test("no other file asks the device about movement without the choice in Profile", async () => {
  const outside: string[] = [];
  for await (const file of new Bun.Glob("**/*.{ts,tsx,css}").scan(new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"))) {
    if (/\.test\.|lib[\\/]motion\.ts$/.test(file)) continue;
    const source = readFileSync(new URL(`../${file.replaceAll("\\", "/")}`, import.meta.url), "utf8");
    // Styles may ask the device, next to a rule for `data-motion`; code asks motion.ts.
    if (/\(prefers-reduced-motion/.test(source) && !source.includes("data-motion")) outside.push(file);
  }
  expect(outside).toEqual([]);
});
