import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import postgres from "postgres";
import { cleanDatabase, testRequest } from "./setup";
import { db } from "../db";
import { visitorCounts } from "../db/schema";
import { RATE_LIMITS } from "../middleware/rate-limit";

const SITE = "http://localhost:5173"; // WEB_URL in .env.test
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** Each call comes from a new address unless one is given. */
const visit = (body: string, { origin = SITE, ip = `visit-${crypto.randomUUID()}` } = {}) =>
  testRequest("/visits", { method: "POST", body, headers: { origin, "x-forwarded-for": ip } });

beforeEach(cleanDatabase);

describe("POST /visits", () => {
  test("keeps one total per day and step, and nothing about the visitor", async () => {
    const answers = await Promise.all(["sample_started", "sample_started", "sample_started", "sample_finished"].map((n) => visit(n)));
    expect(answers.map((res) => res.status)).toEqual([204, 204, 204, 204]);
    expect(answers[0]!.headers.get("set-cookie")).toBeNull();

    const rows = await db.select().from(visitorCounts).orderBy(visitorCounts.name);
    expect(rows).toEqual([
      { day: daysAgo(0), name: "sample_finished", total: 1 },
      { day: daysAgo(0), name: "sample_started", total: 3 },
    ]);
  });

  test("refuses any other name and any other site", async () => {
    for (const body of ["", "sign_up", "maria@example.com", '{"name":"sample_started"}']) {
      expect((await visit(body)).status).toBe(400);
    }
    expect((await visit("sample_started", { origin: "https://example.com" })).status).toBe(403);
    expect((await testRequest("/visits", { method: "POST", body: "sample_started" })).status).toBe(403);
    expect(await db.select().from(visitorCounts)).toEqual([]);
  });

  test("stops counting an address that sends too many", async () => {
    const ip = `visit-${crypto.randomUUID()}`;
    for (let i = 0; i < RATE_LIMITS.visitsPerIpPerHour; i++) expect((await visit("sample_started", { ip })).status).toBe(204);
    expect((await visit("sample_started", { ip })).status).toBe(429);
    expect((await visit("sample_started")).status).toBe(204);
    expect((await db.select().from(visitorCounts))[0]!.total).toBe(RATE_LIMITS.visitsPerIpPerHour + 1);
  });
});

describe("funnel-report.sql", () => {
  async function sampleLesson() {
    const sql = postgres(process.env.DATABASE_URL!);
    const report = readFileSync(new URL("../db/funnel-report.sql", import.meta.url), "utf8");
    const results = (await sql.unsafe(report).simple()) as unknown as Record<string, unknown>[][];
    await sql.end();
    return { ...results[3]![0] };
  }

  test("adds up the last 28 days of the sample lesson", async () => {
    await db.insert(visitorCounts).values([
      { day: daysAgo(0), name: "sample_started", total: 30 },
      { day: daysAgo(27), name: "sample_started", total: 10 },
      { day: daysAgo(28), name: "sample_started", total: 500 }, // Too old.
      { day: daysAgo(3), name: "sample_finished", total: 18 },
      { day: daysAgo(2), name: "sample_signup_opened", total: 4 },
    ]);
    expect(await sampleLesson()).toEqual({
      started: 40,
      finished: 18,
      signup_opened: 4,
      percent_finished: 45,
      percent_opened_signup: 10,
    });
  });

  test("shows zeros before the first visit", async () => {
    expect(await sampleLesson()).toEqual({
      started: 0,
      finished: 0,
      signup_opened: 0,
      percent_finished: null,
      percent_opened_signup: null,
    });
  });
});
