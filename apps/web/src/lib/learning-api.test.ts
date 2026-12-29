import { afterAll, afterEach, expect, test } from "bun:test";
import { tokenOf } from "@/__tests__/access-token";
import { setAccessToken } from "./api-client";
import { learningApi } from "./learning-api";
import { keepReview } from "./unsaved-answers";

const realFetch = globalThis.fetch;
afterEach(() => {
  setAccessToken(null);
  localStorage.clear();
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const asked: string[] = [];
function serve(answers: Record<string, unknown>) {
  asked.length = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "http://localhost").pathname;
    asked.push(`${init?.method ?? "GET"} ${path}`);
    return path in answers ? new Response(JSON.stringify(answers[path])) : new Response("{}", { status: 404 });
  }) as typeof fetch;
}

const subjects = [{ id: "math", title: "Mathematics", chapters: [] }];

test("understanding: gives the subjects", async () => {
  serve({ "/api/learn/understanding": { subjects } });
  expect(await learningApi.getUnderstanding()).toEqual(subjects as never);
  expect(asked).toEqual(["GET /api/learn/understanding"]);
});

test("understanding: a check answered on this device is sent first, so the score includes it", async () => {
  setAccessToken(tokenOf("u"));
  const dueAt = "2026-12-01T00:00:00.000Z";
  keepReview("u", "a1", { dueAt, attempts: 1, correct: true });
  serve({
    "/api/learn/reviews/due": { reviews: [{ module: { id: "a1" }, progress: { nextReviewAt: dueAt } }], nextReviewAt: null },
    "/api/learn/modules/a1/review": { progress: {} },
    "/api/learn/understanding": { subjects },
  });
  await learningApi.getUnderstanding();
  expect(asked).toEqual(["GET /api/learn/reviews/due", "POST /api/learn/modules/a1/review", "GET /api/learn/understanding"]);
});

test("understanding: fails without a connection instead of answering with nothing", async () => {
  globalThis.fetch = (() => Promise.reject(new TypeError("Failed to fetch"))) as unknown as typeof fetch;
  await expect(learningApi.getUnderstanding()).rejects.toThrow();
});
