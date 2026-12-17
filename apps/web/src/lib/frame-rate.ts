const WINDOW_MS = 1000;
const MIN_FPS = 40;

/**
 * Feed it the time of every animation frame; it answers true once a decoration costs more than the phone can give.
 * Two slow seconds in a row, because one alone is usually the page still loading.
 */
export function watchFrameRate(): (now: number) => boolean {
  let start: number | null = null;
  let frames = 0;
  let slowWindows = 0;
  return (now) => {
    start ??= now;
    const elapsed = now - start;
    if (elapsed < WINDOW_MS) {
      frames++;
      return false;
    }
    slowWindows = (frames / elapsed) * 1000 < MIN_FPS ? slowWindows + 1 : 0;
    start = now;
    frames = 1;
    return slowWindows >= 2;
  };
}
