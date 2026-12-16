import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import postgres from "postgres";
import type { FunnelEvent } from "@versado/validation";
import { authRequest, cleanDatabase, createTestUser, testRequest } from "./setup";
import { db } from "../db";
import { funnelEvents } from "../db/schema";

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
const record = (event: FunnelEvent, minutesAgo = 0) => ({
  id: crypto.randomUUID(),
  at: at(minutesAgo),
  release: "versado@0.1.34+9f7a96b",
  event,
});
const post = (token: string, events: unknown) =>
  authRequest("/api/events", token, { method: "POST", body: JSON.stringify({ events }) });

beforeEach(cleanDatabase);

describe("POST /api/events", () => {
  test("stores the allowed fields under the signed-in account, once", async () => {
    const { user, token } = await createTestUser();
    const other = await createTestUser();
    const sent = {
      ...record({ name: "prediction_committed", moduleId: "area-product", correct: false }),
      userId: other.user.id,
      email: "maria@example.com",
    };
    expect((await post(token, [sent])).status).toBe(200);
    expect((await post(token, [sent])).status).toBe(200);
    expect(await db.select().from(funnelEvents)).toEqual([
      {
        id: sent.id,
        userId: user.id,
        name: "prediction_committed",
        details: { moduleId: "area-product", correct: false },
        release: "versado@0.1.34+9f7a96b",
        occurredAt: new Date(sent.at),
      },
    ]);
  });

  test("refuses strangers, free text and malformed bodies", async () => {
    const { token } = await createTestUser();
    const body = JSON.stringify({ events: [record({ name: "sign_up", method: "email" })] });
    expect((await testRequest("/api/events", { method: "POST", body })).status).toBe(401);
    expect((await post(token, [record({ name: "lesson_started", moduleId: "maria@example.com" })])).status).toBe(400);
    expect((await authRequest("/api/events", token, { method: "POST", body: "{" })).status).toBe(400);
    expect(await db.select().from(funnelEvents)).toEqual([]);
  });

  test("deleting the account in the app deletes its events and nobody else's", async () => {
    const leaver = await createTestUser();
    const stayer = await createTestUser();
    for (const { token } of [leaver, stayer]) await post(token, [record({ name: "sign_up", method: "email" })]);
    expect((await authRequest("/api/profile", leaver.token, { method: "DELETE" })).status).toBe(200);
    const left = await db.select({ userId: funnelEvents.userId }).from(funnelEvents);
    expect(left).toEqual([{ userId: stayer.user.id }]);
  });
});

test("funnel-report.sql shows where learners stop", async () => {
  const moduleId = "area-product";
  const finisher = await createTestUser();
  const stuck = await createTestUser();
  await createTestUser(); // Did not agree to share.
  await post(finisher.token, [
    record({ name: "sign_up", method: "email" }, 9),
    record({ name: "track_selected", trackId: "mathematics" }, 8),
    record({ name: "lesson_started", moduleId }, 7),
    record({ name: "prediction_committed", moduleId, correct: true }, 6),
    record({ name: "lesson_completed", moduleId }, 5),
  ]);
  // Agreed after signing up: the later step still counts for the earlier ones.
  await post(stuck.token, [
    record({ name: "lesson_started", moduleId }, 7),
    record({ name: "prediction_committed", moduleId, correct: false }, 6),
    record({ name: "prediction_committed", moduleId, correct: true }, 5),
  ]);

  const sql = postgres(process.env.DATABASE_URL!);
  const report = readFileSync(new URL("../db/funnel-report.sql", import.meta.url), "utf8");
  const [funnel, lessons, coverage] = (await sql.unsafe(report).simple()) as unknown as Record<string, unknown>[][];
  await sql.end();

  expect(funnel!.map((r) => [r.step, r.learners, r.lost_since_previous, r.percent_of_first])).toEqual([
    ["sign_up", 2, null, 100],
    ["track_selected", 2, 0, 100],
    ["lesson_started", 2, 0, 100],
    ["prediction_committed", 2, 0, 100],
    ["lesson_completed", 1, 1, 50],
    ["review_done", 0, 1, 0],
  ]);
  expect(lessons!.map((r) => ({ ...r }))).toEqual([
    { lesson: moduleId, started: 2, completed: 1, percent_first_prediction_wrong: 50 },
  ]);
  expect({ ...coverage![0] }).toEqual({ new_accounts: 3, sharing: 2 });
});
