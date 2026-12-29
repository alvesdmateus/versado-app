import type { WireModule } from "./learning-api";

/**
 * A chapter already holds its lessons whole, so it hands the chosen one to the lesson screen, which then
 * opens on its board instead of a loading screen.
 */
let handed: { module: WireModule; at: number } | null = null;

/** The screen opens right after the tap; anything later is another visit, which asks the server. */
const TAKE_WITHIN_MS = 3000;

export function handLesson(module: WireModule) {
  handed = { module, at: Date.now() };
}

export const handedLesson = (moduleId: string): WireModule | null =>
  handed?.module.id === moduleId && Math.abs(Date.now() - handed.at) < TAKE_WITHIN_MS ? handed.module : null;

/** The lesson screen has it now: the next visit asks the server, which knows what the learner did meanwhile. */
export const dropHandedLesson = () => {
  handed = null;
};
