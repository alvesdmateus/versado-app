import type { WireModule } from "./learning-api";

/**
 * Learn, a course and a chapter already hold their lessons whole, so they hand the chosen one to the lesson
 * screen, which then opens on its board instead of a loading screen.
 */
let handed: { module: WireModule; at: number } | null = null;

/** The screen opens right after the tap; anything later is another visit, which asks the server. */
const TAKE_WITHIN_MS = 3000;

/** A page on screen longer than this may miss what the learner did on another device: the lesson is asked for again. */
const FRESH_MS = 5 * 60_000;
export const isFresh = (readAt: number) => Math.abs(Date.now() - readAt) < FRESH_MS;

export function handLesson(module: WireModule) {
  handed = { module, at: Date.now() };
}

export const handedLesson = (moduleId: string): WireModule | null =>
  handed?.module.id === moduleId && Math.abs(Date.now() - handed.at) < TAKE_WITHIN_MS ? handed.module : null;

/** The lesson screen has it now: the next visit asks the server, which knows what the learner did meanwhile. */
export const dropHandedLesson = () => {
  handed = null;
};
