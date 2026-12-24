let last = { id: "", leftAt: -Infinity };

/** Long enough for the chapter's file to load; anything later was not a step back from the lesson. */
const JUST_NOW_MS = 3000;

/** A lesson screen was closed, by its own button or the phone's Back. */
export const leftLesson = (id: string) => {
  last = { id, leftAt: Date.now() };
};

/** The lesson the learner is stepping back from right now, if any. */
export const lessonJustLeft = () => (Math.abs(Date.now() - last.leftAt) < JUST_NOW_MS ? last.id : null);
