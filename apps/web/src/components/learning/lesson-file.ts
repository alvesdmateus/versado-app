import { useEffect } from "react";
import { lazyPage } from "@/components/shared/lazy-page";

/** The lesson player with every board: more than half of the app's code, so it is a file of its own. */
export const LessonPage = lazyPage(() => import("@/pages/LessonPage").then((m) => m.LessonPage), { fullScreen: true });

/** For a page that leads to lessons, once it shows: the player is on its way before the learner opens one. */
export function usePreloadLesson() {
  useEffect(() => void LessonPage.preload().catch(() => {}), []);
}
