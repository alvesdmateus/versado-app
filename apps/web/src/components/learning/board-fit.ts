import { useLayoutEffect, type RefObject } from "react";

/**
 * The board never gets narrower than this share of its full width: labels and rails stay usable.
 * Without the web font the prompt can take a line more, and the tallest boards then need 74%.
 */
const MIN_SCALE = 0.7;

/**
 * Short phones: draw the board just small enough for the whole scene (prompt, board, choices, action)
 * to fit the screen, so Check never hides below the fold. Boards are drawings with a fixed shape, so a
 * narrower one is a shorter one. On screens with room to spare this does nothing.
 *
 * `action` is the sticky footer, the last child of the scene; where it sticks is where the scene must
 * end. The size is chosen once per `scene` (and when the screen or the fonts change), never on a
 * verdict: the board must not move while the learner reads the evidence on it. A scene that would not fit
 * even then (enlarged text) keeps the full board and scrolls behind the footer.
 */
export function useBoardFit(board: RefObject<HTMLElement>, action: RefObject<HTMLElement>, scene: string) {
  useLayoutEffect(() => {
    let alive = true;
    const fit = () => {
      const el = board.current;
      const end = action.current?.parentElement;
      if (!alive || !el || !end) return;
      const inset = parseFloat(getComputedStyle(action.current!).bottom) || 0;
      const excess = () => end.getBoundingClientRect().bottom + window.scrollY - (window.innerHeight - inset);
      el.style.width = "";
      const full = el.getBoundingClientRect();
      let width = full.width;
      // Boards holding controls of their own do not shrink evenly: close in on the size in a few steps.
      for (let i = 0; i < 5 && excess() > 0; i++) {
        const { height } = el.getBoundingClientRect();
        width = Math.min(width - 1, Math.floor(width * (1 - excess() / height)));
        if (width < full.width * MIN_SCALE) {
          el.style.width = "";
          return;
        }
        el.style.width = `${width}px`;
      }
    };
    fit();
    void document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => {
      alive = false;
      window.removeEventListener("resize", fit);
    };
  }, [board, action, scene]);
}
