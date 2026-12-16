import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { detectTwaSession, isTwaSession } from "./twa";
import { endTwaSession, startTwaSession } from "@/__tests__/twa-session";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("detectTwaSession", () => {
  test.each([
    "android-app://live.versado.app",
    "android-app://live.versado.app/",
    "android-app://live.versado.app?twa=true",
  ])("recognises a launch from the app: %s", (referrer) => {
    expect(detectTwaSession(referrer, memoryStorage)).toBe(true);
  });

  test.each([
    "",
    "https://www.google.com/",
    "https://versado.live/billing",
    "android-app://com.google.android.gm/",
    "android-app://live.versado.app.other/",
    "android-app://liveXversado.app/",
    "https://evil.example/?android-app://live.versado.app",
  ])("treats a normal visit as a browser: %p", (referrer) => {
    const storage = memoryStorage();
    expect(detectTwaSession(referrer, () => storage)).toBe(false);
    expect(detectTwaSession("", () => storage)).toBe(false);
  });

  test("survives reloads and a sign-in round trip in the same tab", () => {
    const storage = memoryStorage();
    detectTwaSession("android-app://live.versado.app/", () => storage);
    expect(detectTwaSession("", () => storage)).toBe(true);
    expect(detectTwaSession("https://accounts.google.com/", () => storage)).toBe(true);
  });

  test("does not leak into another tab", () => {
    detectTwaSession("android-app://live.versado.app/", memoryStorage);
    expect(detectTwaSession("", memoryStorage)).toBe(false);
  });

  test("still recognises the launch document when storage is blocked", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    expect(detectTwaSession("android-app://live.versado.app/", blocked)).toBe(true);
    expect(detectTwaSession("", blocked)).toBe(false);
  });
});

describe("isTwaSession", () => {
  beforeEach(endTwaSession);
  afterEach(endTwaSession);

  test("remembers the launch for the session and nowhere else", () => {
    // localStorage is shared with the browser, and other test files may have written to it.
    const shared = JSON.stringify(localStorage);
    expect(isTwaSession()).toBe(false);
    startTwaSession();
    expect(isTwaSession()).toBe(true);
    expect(JSON.stringify(localStorage)).toBe(shared);
    endTwaSession();
    expect(isTwaSession()).toBe(false);
  });
});
