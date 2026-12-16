import { describe, expect, spyOn, test } from "bun:test";
import { createReadinessCheck } from "../lib/readiness";
import { testRequest } from "./setup";

describe("readiness check", () => {
  test("reports the published lessons when the database answers", async () => {
    const check = createReadinessCheck(async () => 44);
    expect(await check()).toEqual({ status: "ok", database: "up", publishedLessons: 44 });
  });

  test("reports the database as down on an error or a timeout", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    const failing = createReadinessCheck(() => Promise.reject(new Error("refused")));
    expect(await failing()).toEqual({ status: "error", database: "down" });
    const hanging = createReadinessCheck(() => new Promise(() => {}), { timeoutMs: 20 });
    expect(await hanging()).toEqual({ status: "error", database: "down" });
    log.mockRestore();
  });

  test("shares one query between callers until the result expires", async () => {
    let calls = 0;
    const check = createReadinessCheck(async () => ++calls, { cacheMs: 40 });
    await Promise.all([check(), check(), check()]);
    expect(calls).toBe(1);
    await Bun.sleep(60);
    await check();
    expect(calls).toBe(2);
  });

  test("GET /health/ready queries the real database", async () => {
    const res = await testRequest("/health/ready");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", database: "up" });
  });
});
