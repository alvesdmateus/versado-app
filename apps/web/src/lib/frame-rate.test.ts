import { expect, test } from "bun:test";
import { watchFrameRate } from "./frame-rate";

/** Plays frames `gap` ms apart for `ms`, and says when the watch gave up, if it did. */
function play(watch: (now: number) => boolean, from: number, ms: number, gap: number): number | null {
  for (let now = from; now < from + ms; now += gap) if (watch(now)) return now;
  return null;
}

test("a phone that keeps up is left alone", () => {
  expect(play(watchFrameRate(), 5_000, 30_000, 1000 / 60)).toBeNull();
  expect(play(watchFrameRate(), 5_000, 30_000, 1000 / 50)).toBeNull();
});

test.each([30, 12, 2])("%d frames a second is too slow within a few seconds", (fps) => {
  const stopped = play(watchFrameRate(), 5_000, 30_000, 1000 / fps);
  expect(stopped).not.toBeNull();
  expect(stopped! - 5_000).toBeLessThan(3_100);
});

test("one slow second, such as the page loading, is forgiven", () => {
  const watch = watchFrameRate();
  expect(play(watch, 0, 1_000, 100)).toBeNull();
  expect(play(watch, 1_000, 5_000, 1000 / 60)).toBeNull();
  expect(play(watch, 6_000, 1_000, 100)).toBeNull();
  expect(play(watch, 7_000, 5_000, 1000 / 60)).toBeNull();
});
