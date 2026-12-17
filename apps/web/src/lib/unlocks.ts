import { moduleRequirements } from "@versado/core";
import type { WireChapter, WireModule } from "./learning-api";

/** The unfinished lessons a locked lesson waits for. `course` is every lesson of the track, in course order. */
export function lessonOpeners(lesson: WireModule, course: WireModule[]): WireModule[] {
  const ids = moduleRequirements(course, course.findIndex((m) => m.id === lesson.id));
  return ids.flatMap((id) => course.find((m) => m.id === id && m.progressStatus !== "completed") ?? []);
}

/**
 * The unfinished lessons a locked chapter waits for: those of its way in, the first lesson
 * that needs nothing else from the chapter itself.
 */
export function chapterOpeners(chapter: WireChapter, course: WireModule[]): WireModule[] {
  for (const lesson of chapter.modules) {
    const openers = lessonOpeners(lesson, course);
    if (openers.length > 0 && openers.every((m) => m.chapterId !== chapter.id)) return openers;
  }
  return [];
}
