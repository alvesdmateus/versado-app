import { afterEach, expect, spyOn, test } from "bun:test";
import { setAccessToken } from "./api-client";
import { authApi } from "./auth-api";
import { clearLocalData, leaveDeletedAccount } from "./clear-local-data";
import { beginFirstRun } from "./first-run";
import { motionReduced, setMotionPreference } from "./motion";
import { savePracticeDone } from "./practice-position";
import { setLogoutPending } from "./signed-out";
import { configureTelemetry, getConsent, setConsent, trackEvent } from "./telemetry";

afterEach(() => localStorage.clear());

test("a deleted account leaves nothing about the person in localStorage", async () => {
  beginFirstRun("user-1"); // Stores the account's ID.
  savePracticeDone("user-1", "math-slope", 2); // Its key holds the ID too.
  setLogoutPending(true);
  localStorage.setItem("versado:dashboard-stats", "{}");
  localStorage.setItem("versado:study-session-count", "2");
  setMotionPreference("still");
  localStorage.setItem("theme", "dark");
  localStorage.setItem("i18nextLng", "pt");

  await clearLocalData();

  expect(Object.keys(localStorage).sort()).toEqual(["i18nextLng", "theme"]);
  expect(motionReduced()).toBe(false); // Also on this page, before a reload.
});

test("leaving a deleted account drops waiting events and the consent answer before signing out", async () => {
  const sent: string[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (url: unknown) => {
    sent.push(String(url));
    return Response.json({ success: true });
  }) as never);
  configureTelemetry({ events: true });
  setAccessToken("token-of-the-deleted-account");
  setConsent("granted");
  trackEvent({ name: "lesson_started", moduleId: "math-slope" });

  await leaveDeletedAccount(async () => void (await authApi.logout()));

  expect(getConsent()).toBe("unset"); // The answer is also kept in memory, not only in storage.
  expect(localStorage.getItem("versado:telemetry-consent")).toBeNull();
  expect(sent.some((url) => url.endsWith("/auth/logout"))).toBe(true);
  expect(sent.filter((url) => url.endsWith("/api/events"))).toEqual([]);

  configureTelemetry({});
  setAccessToken(null);
  fetchSpy.mockRestore();
});
