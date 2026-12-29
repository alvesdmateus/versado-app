import { expect, test } from "bun:test";
import type { HubData } from "@/hooks/useHubData";
import type { TrackData } from "@/hooks/useTrackData";
import { handedLesson, handLesson } from "./handed-lesson";
import { keepHub, keepTrack, keptHub, keptTrack } from "./kept-track";
import type { WireModule } from "./learning-api";
import { clearCachedUserData } from "./signed-out";

test("signing out forgets Learn, the course and the lesson held for the next page", () => {
  keepTrack({ track: { id: "math" } } as TrackData);
  keepHub({ activeId: "math" } as HubData);
  handLesson({ id: "square" } as WireModule);
  expect(keptTrack("math")).not.toBeNull();
  expect(handedLesson("square")).not.toBeNull();
  expect(keptHub()).not.toBeNull();
  clearCachedUserData();
  expect(keptHub()).toBeNull();
  expect(keptTrack("math")).toBeNull();
  expect(handedLesson("square")).toBeNull();
});
