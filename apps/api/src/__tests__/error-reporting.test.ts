import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Hono } from "hono";
import { close, flush } from "@sentry/bun";
import "./setup";
import { startErrorReporting, withErrorReporting } from "../lib/error-reporting";
import { AppError, errorHandler } from "../middleware/error-handler";

const EMAIL = "maria.silva@example.com";
const USER_ID = "3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a1b";
/** Raw envelopes, as Sentry would receive them. */
const received: string[] = [];
let server: ReturnType<typeof Bun.serve>;

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    async fetch(req) {
      received.push(await req.text());
      return Response.json({});
    },
  });
});
afterAll(async () => {
  await close();
  server.stop(true);
});
beforeEach(() => {
  received.length = 0;
});

const dsn = (port: number | undefined) => `http://publickey@localhost:${port}/1`;
/** An envelope is lines of JSON: its header, then a header and a payload per item. */
const event = () => JSON.parse(received[0]!.split("\n")[2]!);

const app = new Hono();
app.onError(withErrorReporting(errorHandler));
app.post("/users/:id", () => {
  throw new TypeError(`Failed query: insert into users values ($1)\nparams: ${EMAIL},Maria Silva`);
});
app.get("/missing", () => {
  throw new AppError(404, "Not found", "NOT_FOUND");
});

async function crash() {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const res = await app.request(`/users/${USER_ID}?email=${EMAIL}`, {
    method: "POST",
    headers: { Authorization: "Bearer secret-token", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify({ displayName: "Maria Silva" }),
  });
  quiet.mockRestore();
  await flush(2000);
  return res;
}

describe("API crash reports", () => {
  test("nothing is sent without a DSN", async () => {
    startErrorReporting("");
    expect((await crash()).status).toBe(500);
    expect(received).toEqual([]);
  });

  test("an unexpected error arrives with its release and source line, and nothing about the user", async () => {
    startErrorReporting(dsn(server.port));
    expect((await crash()).status).toBe(500);
    expect(received).toHaveLength(1);
    const sent = event();
    expect(sent).toMatchObject({
      platform: "node",
      environment: "test",
      tags: { path: "/users/:id" },
      exception: { values: [{ type: "TypeError", value: "Failed query: insert into users values ($1)\nparams: [removed]" }] },
    });
    expect(sent.release).toMatch(/^versado@\d+\.\d+\.\d+/);
    const frames = sent.exception.values[0].stacktrace.frames;
    expect(frames.at(-1)).toMatchObject({ lineno: expect.any(Number) });
    expect(frames.at(-1).filename).toMatch(/^apps[\\/]api[\\/]src[\\/]__tests__[\\/]error-reporting\.test\.ts$/);
    for (const field of ["user", "request", "breadcrumbs", "server_name", "extra", "modules"]) expect(sent).not.toHaveProperty(field);
    for (const secret of ["maria", "Maria", USER_ID, "secret-token", "203.0.113.9"]) expect(received[0]).not.toContain(secret);
  });

  test("expected errors are left out", async () => {
    startErrorReporting(dsn(server.port));
    expect((await app.request("/missing")).status).toBe(404);
    await flush(2000);
    expect(received).toEqual([]);
  });

  test("an unreachable Sentry does not change the response", async () => {
    startErrorReporting(dsn(1));
    expect((await crash()).status).toBe(500);
  });
});
