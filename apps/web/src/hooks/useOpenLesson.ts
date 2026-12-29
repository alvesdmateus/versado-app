import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { LessonPage } from "@/components/learning/lesson-file";
import { openedFrom } from "@/lib/entry-below";
import { handLesson, isFresh } from "@/lib/handed-lesson";
import { lessonJustLeft } from "@/lib/last-lesson";
import { chapterPath, lessonPath } from "@/lib/learn-routes";
import { learningApi, type WireModule } from "@/lib/learning-api";
import { motionReduced } from "@/lib/motion";
import { keepPlace, takePlace } from "@/lib/page-place";

/** The picture a lesson opens out of, while the page shows it: a narrow card has no room for one. */
const pictureShown = () => !!document.querySelector(".gb-lesson-board")?.getClientRects().length;

/**
 * Open a lesson from a page that holds it. When the lesson screen can show the board at once, the tile named
 * `lesson-board` grows into it (`index.css`), and Back reverses that; otherwise the page just changes.
 * `readAt`: when the page asked the server for it, 0 when that is known to be out of date.
 */
export function useOpenLesson(readAt: number) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback(
    (module: WireModule) => {
      // The address changes before the page does: a second tap in between would put the lesson in the history twice.
      if (window.location.pathname !== pathname) return;
      const ready = isFresh(readAt) && LessonPage.ready();
      if (ready) handLesson(learningApi.opened(module));
      keepPlace();
      navigate(lessonPath(module), {
        state: openedFrom(pathname, chapterPath(module.trackId, module.chapterId)),
        viewTransition: ready && pictureShown() && !motionReduced() && "startViewTransition" in document,
      });
    },
    [navigate, pathname, readAt]
  );
}

/**
 * A panel whose one button opens the `next` lesson out of its picture. Back returns to that button, with the
 * page scrolled as it was. `moving`: the picture is the lesson's board on the way in or out.
 */
export function useContinueLesson<Panel extends HTMLElement>(next: WireModule | undefined, readAt: number) {
  const openLesson = useOpenLesson(readAt);
  const panel = useRef<Panel>(null);
  const [moving, setMoving] = useState(lessonJustLeft);

  useLayoutEffect(() => {
    const fromLesson = !!next && lessonJustLeft() === next.id;
    const y = takePlace(fromLesson);
    if (y !== null) window.scrollTo(0, y);
    else if (!fromLesson) return;
    // Never away from something the learner has moved to while the page loaded.
    if (document.activeElement === document.body) panel.current?.querySelector("button")?.focus({ preventScroll: true });
    // Once, when the panel appears: later progress must not move the page.
  }, []);

  return {
    panel,
    moving: !!next && moving === next.id,
    open: () => {
      if (!next) return;
      flushSync(() => setMoving(next.id));
      openLesson(next);
    },
  };
}
