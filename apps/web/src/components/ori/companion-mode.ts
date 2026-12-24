import { COMPANION_MODES, type CompanionMode } from "./machine";

/**
 * The learner's choice as this device last saw it, per account, so Ori neither flashes past someone who
 * hid him nor arrives late for everyone else. The server's copy is the one that counts.
 */
const key = (userId: string) => `versado:ori:${userId}`;

export function readMode(userId: string): CompanionMode | null {
  try {
    const saved = localStorage.getItem(key(userId));
    return COMPANION_MODES.find((mode) => mode === saved) ?? null;
  } catch {
    return null;
  }
}

export function rememberMode(userId: string, mode: CompanionMode) {
  try {
    localStorage.setItem(key(userId), mode);
  } catch {
    // Storage blocked: the server is asked again next time.
  }
}
