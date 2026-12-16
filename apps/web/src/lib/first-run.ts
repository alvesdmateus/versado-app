import { useSyncExternalStore } from "react";

/**
 * First run: from picking a track at sign-up until the first lesson is completed (or the learner opens
 * flashcards on purpose). While it lasts, the app shell keeps everything that is not the first lesson
 * quiet. Stored on this device only, as the account's id, so another account signing in never inherits
 * it; losing it just shows the full navigation.
 */
const KEY = "versado-first-run";
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage blocked: behave like an established learner
  }
}

function write(userId: string | null) {
  try {
    if (userId) localStorage.setItem(KEY, userId);
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: nothing to remember
  }
  listeners.forEach((l) => l());
}

export const beginFirstRun = (userId: string) => write(userId);
export const endFirstRun = () => write(null);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFirstRun(userId: string | undefined): boolean {
  const stored = useSyncExternalStore(subscribe, read);
  return userId !== undefined && stored === userId;
}
