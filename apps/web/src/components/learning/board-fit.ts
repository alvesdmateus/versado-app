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
 *
 * A lesson is several scenes around one board. `tallest` then holds, unseen, what each of them puts under
 * the board, and `below` is what this scene shows there: the board is sized for the tallest of them in
 * every scene, so it does not change size when the next one opens. If that size is out of reach, each
 * scene goes back to fitting itself.
 */
export function useBoardFit(
  board: RefObject<HTMLElement>,
  action: RefObject<HTMLElement>,
  scene: string,
  lesson?: { below: RefObject<HTMLElement>; tallest: RefObject<HTMLElement> }
) {
  useLayoutEffect(() => {
    let alive = true;
    const fit = () => {
      const el = board.current;
      const end = action.current?.parentElement;
      if (!alive || !el || !end) return;
      const inset = parseFloat(getComputedStyle(action.current!).bottom) || 0;
      const excess = () => end.getBoundingClientRect().bottom + window.scrollY - (window.innerHeight - inset);
      const shrink = () => {
        el.style.width = "";
        const full = el.getBoundingClientRect();
        let width = full.width;
        // For sliders and answers the board lays out itself: they keep the scene's width, a finger's room.
        el.style.setProperty("--scene-width", `${width}px`);
        // Boards holding controls of their own do not shrink evenly: close in on the size in a few steps.
        for (let i = 0; i < 5 && excess() > 0; i++) {
          const { height } = el.getBoundingClientRect();
          width = Math.min(width - 1, Math.floor(width * (1 - excess() / height)));
          if (width < full.width * MIN_SCALE) {
            el.style.width = "";
            return false;
          }
          el.style.width = `${width}px`;
        }
        return true;
      };
      const below = lesson?.below.current;
      const tallest = lesson?.tallest.current;
      if (below && tallest) {
        // Only while measuring: the space itself is not kept, so no scene ends in an empty gap.
        tallest.style.display = "block";
        const heights = [...tallest.children].map((c) => c.getBoundingClientRect().height);
        tallest.style.display = "none";
        // Controls the board lays out itself are counted in `tallest` too.
        const own = [...el.querySelectorAll<HTMLElement>("[data-own-controls]")];
        for (const controls of own) controls.style.display = "none";
        below.style.minHeight = `${Math.max(0, ...heights)}px`;
        const fits = shrink();
        below.style.minHeight = "";
        for (const controls of own) controls.style.display = "";
        if (fits) return;
      }
      shrink();
    };
    fit();
    void document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => {
      alive = false;
      window.removeEventListener("resize", fit);
    };
  }, [board, action, scene, lesson?.below, lesson?.tallest]);
}
