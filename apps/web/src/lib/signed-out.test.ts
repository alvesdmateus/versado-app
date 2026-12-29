import { expect, test } from "bun:test";
import type { TrackData } from "@/hooks/useTrackData";
import { handedLesson, handLesson } from "./handed-lesson";
import { keepTrack, keptTrack } from "./kept-track";
import type { WireModule } from "./learning-api";
import { clearCachedUserData } from "./signed-out";

test("signing out forgets the course and the lesson held for the next page", () => {
  keepTrack({ track: { id: "math" } } as TrackData);
  handLesson({ id: "square" } as WireModule);
  expect(keptTrack("math")).not.toBeNull();
  expect(handedLesson("square")).not.toBeNull();
  clearCachedUserData();
  expect(keptTrack("math")).toBeNull();
  expect(handedLesson("square")).toBeNull();
});
