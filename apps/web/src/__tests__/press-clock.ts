/**
 * Buttons that change meaning ignore a press that comes too soon (`useTapGuard`). People take a moment
 * to read a button; tests do not, so they move the clock instead of waiting.
 */
const realNow = Date.now;
let ahead = 0;

export function usePressClock() {
  Date.now = () => realNow() + ahead;
}

export function restoreClock() {
  Date.now = realNow;
  ahead = 0;
}

/** The learner reads the screen before the next press. */
export function readFirst() {
  ahead += 1000;
}
