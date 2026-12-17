import { useSyncExternalStore } from "react";
import { matchPath } from "react-router";

/**
 * New versions of the app. The service worker keeps a new version waiting until every tab of the old one is
 * closed, or until the learner asks for it here. The offer lives outside React, because it can arrive during a
 * lesson, where nothing on screen may show it yet.
 *
 * The registration is our own instead of `virtual:pwa-register`: that one reloads every open tab as soon as one
 * of them takes the update, and another tab may have a lesson in it.
 */
type UpdateState = "none" | "offered" | "taking";
let state: UpdateState = "none";
const listeners = new Set<() => void>();

function setState(next: UpdateState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Lessons, reviews, card study and exams: never interrupted with an offer, never reloaded. */
const LEARNING = [
  "/tracks/:trackId/chapters/:chapterId/lessons/:lessonId",
  "/learn/:moduleId",
  "/review",
  "/study/:deckId",
  "/exam",
  "/try/:lesson",
];
export const isLearningPath = (pathname: string) => LEARNING.some((path) => matchPath(path, pathname));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useUpdateState = () => useSyncExternalStore(subscribe, () => state);

/** Put the update off. A later version, or the next start of the app, offers again. */
export const dismissUpdate = () => setState("none");

/** Registers the service worker and watches for versions after the one that is running. */
export async function watchForUpdates(): Promise<void> {
  const registration = await navigator.serviceWorker.register("/sw.js");

  function follow(worker: ServiceWorker | null) {
    worker?.addEventListener("statechange", () => {
      // Without an active worker this is the first install, not an update.
      if (worker.state === "installed" && registration.active) setState("offered");
    });
  }

  if (registration.waiting && registration.active) setState("offered");
  follow(registration.installing);
  registration.addEventListener("updatefound", () => follow(registration.installing));
}

/** Lets the waiting version take over, then reloads this tab, once, into it. */
export async function takeUpdate(): Promise<void> {
  if (state === "taking") return;
  setState("taking");
  const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
  // Another tab took the update already: the new version answers, only this page is old.
  if (!waiting) return window.location.reload();
  waiting.addEventListener("statechange", () => {
    // "redundant" when a still newer version replaced it.
    if (waiting.state !== "activated" && waiting.state !== "redundant") return;
    // It waits for the old version's open requests, which can take long enough to start a lesson.
    if (isLearningPath(window.location.pathname)) setState("offered");
    else window.location.reload();
  });
  waiting.postMessage({ type: "SKIP_WAITING" });
}

const ACTIVATION_TIMEOUT_MS = 1_500;

/**
 * Reloads a crashed page into the newest version on this device. A waiting one takes over first, because the
 * service worker would answer with the version that crashed. Unlike `takeUpdate` it always ends in a reload,
 * also on a learning page: what was open there is already gone.
 */
export async function reloadAfterCrash(): Promise<void> {
  try {
    const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
    if (waiting) {
      await new Promise<void>((resolve) => {
        waiting.addEventListener("statechange", () => waiting.state !== "activating" && resolve());
        setTimeout(resolve, ACTIVATION_TIMEOUT_MS);
        waiting.postMessage({ type: "SKIP_WAITING" });
      });
    }
  } catch {
    // No service worker here: the reload alone has to do.
  }
  window.location.reload();
}
