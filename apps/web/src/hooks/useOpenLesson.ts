import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router";
import { LessonPage } from "@/components/learning/lesson-file";
import { handLesson } from "@/lib/handed-lesson";
import { chapterPath, lessonPath } from "@/lib/learn-routes";
import { learningApi, type WireModule } from "@/lib/learning-api";
import { motionReduced } from "@/lib/motion";

/** A chapter on screen longer than this may miss what the learner did on another device: the lesson is asked for again. */
const FRESH_MS = 5 * 60_000;

/**
 * Open a lesson from its chapter. When the lesson screen can show the board at once, the tile named
 * `lesson-board` grows into it (`index.css`), and Back reverses that; otherwise the page just changes.
 * `readAt`: when the server gave the chapter.
 */
export function useOpenLesson(readAt: number) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback(
    (module: WireModule) => {
      // The address changes before the page does: a second tap in between would put the lesson in the history twice.
      if (window.location.pathname !== pathname) return;
      const ready = Math.abs(Date.now() - readAt) < FRESH_MS && LessonPage.ready();
      if (ready) handLesson(learningApi.opened(module));
      navigate(lessonPath(module), {
        state: { below: chapterPath(module.trackId, module.chapterId) },
        viewTransition: ready && !motionReduced() && "startViewTransition" in document,
      });
    },
    [navigate, pathname, readAt]
  );
}
