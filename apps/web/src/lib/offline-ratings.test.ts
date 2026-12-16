/** Ratings given offline: the app's real queue against a small fake of the API. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { scheduleReview, type ReviewRating } from "@versado/algorithms";
import type { StorageAdapter } from "@versado/storage";
import { SyncClient, SyncEngine, SyncStorage } from "@versado/sync";
import { apiClient } from "./api-client";
import type { DueCard, ReviewInput } from "./study-api";
import { setSyncInstances, syncAwareApi } from "./sync-aware-api";

const DAY = 86_400_000;
const realFetch = globalThis.fetch;

type Progress = DueCard["progress"];

/** What survives an app restart. */
let disk: Map<string, Map<string, unknown>>;
/** The server's card, and the ids of the ratings it stored. */
let server: { progress: Progress; stored: Set<string>; pushes: number };
let network: "up" | "down" | "answer lost";
/** Replaces the outcome of a push. */
let pushResult: Record<string, unknown> | null;
let engine: SyncEngine;

const storageOn = (data: typeof disk) => {
  const table = (name: string) => data.get(name) ?? data.set(name, new Map()).get(name)!;
  return {
    get: async (name, id) => (table(name).get(id) as never) ?? null,
    set: async (name, id, value) => void table(name).set(id, { ...value, id }),
    delete: async (name, id) => void table(name).delete(id),
    getAll: async (name) => [...table(name).values()] as never[],
    setMany: async (name, items) => items.forEach((i) => table(name).set(i.id, i.value)),
    deleteMany: async (name, ids) => ids.forEach((id) => table(name).delete(id)),
    query: async (name, options) =>
      [...table(name).values()].filter((row) =>
        options.filters!.every((f) => (row as Record<string, unknown>)[f.field] === f.value)
      ) as never[],
    count: async (name) => table(name).size,
  } as Partial<StorageAdapter> as StorageAdapter;
};

/** Like the API: a stored id is fine, an old version is a conflict, anything else moves the card. */
function store(rating: { reviewId: string; version: number; rating: ReviewRating; answeredAt?: string }) {
  if (server.stored.has(rating.reviewId)) return { success: true };
  if (rating.version !== server.progress.version) return { success: false, conflict: true };
  const now = rating.answeredAt ? new Date(rating.answeredAt) : new Date();
  const { nextReviewDate, ...next } = scheduleReview(server.progress, rating.rating, { now });
  server.progress = {
    ...server.progress,
    ...next,
    dueDate: nextReviewDate.toISOString(),
    version: rating.version + 1,
  };
  server.stored.add(rating.reviewId);
  return { success: true };
}

function respond(path: string, body: string | undefined): unknown {
  if (path.endsWith("/due")) {
    const due = server.progress.dueDate <= new Date().toISOString();
    return due ? [{ progress: server.progress, flashcard: { id: "c1", deckId: "d1", front: "?", back: "!" } }] : [];
  }
  if (path === "/api/study/review") {
    const result = store(JSON.parse(body!) as ReviewInput);
    return result.success ? { updatedProgress: server.progress } : new Response("{}", { status: 409 });
  }
  if (path === "/api/sync/push") {
    server.pushes++;
    const { changes } = JSON.parse(body!) as { changes: Array<{ id: string; data: never }> };
    return { results: changes.map((c) => ({ outboxId: c.id, ...(pushResult ?? store(c.data)) })), serverTime: "t" };
  }
  if (path === "/api/sync/pull") {
    return { decks: [], flashcards: [], cardProgress: [server.progress], serverTime: "t" };
  }
  return {};
}

/** Close the app and open it again: only the disk stays. */
function startApp() {
  const storage = new SyncStorage(storageOn(disk));
  engine = new SyncEngine(storage, new SyncClient(apiClient));
  setSyncInstances(engine, storage);
}

/** One full sync. Queueing a rating starts one by itself; let that finish first. */
async function sync() {
  while (engine.getStatus() === "syncing") await Bun.sleep(1);
  await engine.sync();
}

const setOnline = (online: boolean) =>
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });

const review = (card: DueCard, rating: ReviewRating): ReviewInput => ({
  progressId: card.progress.id,
  version: card.progress.version,
  reviewId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  rating,
  responseTimeMs: 1000,
});

const waiting = () => disk.get("sync-outbox")?.size ?? 0;

beforeEach(() => {
  disk = new Map();
  network = "up";
  pushResult = null;
  setOnline(true);
  server = {
    progress: {
      id: "p1",
      userId: "u1",
      cardId: "c1",
      deckId: "d1",
      easeFactor: 2.5,
      interval: 6,
      repetitions: 2,
      status: "learning",
      dueDate: new Date(Date.now() - DAY).toISOString(),
      lastReviewedAt: null,
      version: 1,
    },
    stored: new Set(),
    pushes: 0,
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (network === "down") throw new TypeError("offline");
    const answer = respond(new URL(String(input)).pathname, init?.body as string | undefined);
    if (network === "answer lost") throw new TypeError("connection reset");
    return answer instanceof Response ? answer : new Response(JSON.stringify(answer));
  }) as typeof fetch;
  startApp();
});

afterAll(() => {
  globalThis.fetch = realFetch;
  setSyncInstances(null, null);
  delete (navigator as { onLine?: boolean }).onLine;
});

describe("offline ratings", () => {
  test("disconnect, rate, restart, reconnect twice: the card moves once", async () => {
    const [card] = await syncAwareApi.getStudyCards("d1", "due");
    network = "down";
    setOnline(false);
    expect(await syncAwareApi.submitReview(card!, review(card!, 3))).toBe("queued");
    // The rated card is not offered again while it waits
    expect(await syncAwareApi.getStudyCards("d1", "due")).toEqual([]);
    expect(await syncAwareApi.getDeckSchedule("d1")).toMatchObject({ total: 1, dueToday: 0 });

    startApp();
    expect(waiting()).toBe(1);
    network = "up";
    setOnline(true);
    await sync();
    const once = server.progress;
    expect(once).toMatchObject({ interval: 15, version: 2 });
    expect(waiting()).toBe(0);

    await sync();
    expect(server.progress).toEqual(once);
  });

  test("the server stored the rating but its answer was lost: the repeat changes nothing", async () => {
    const [card] = await syncAwareApi.getStudyCards("d1", "due");
    network = "answer lost";
    expect(await syncAwareApi.submitReview(card!, review(card!, 3))).toBe("queued");
    const once = server.progress;
    expect(once.version).toBe(2);

    await sync();
    network = "up";
    await sync();
    expect(server.pushes).toBeGreaterThan(1);
    expect(server.progress).toEqual(once);
    expect(waiting()).toBe(0);
  });

  test("a rating outlives any number of failed syncs", async () => {
    const [card] = await syncAwareApi.getStudyCards("d1", "due");
    network = "down";
    await syncAwareApi.submitReview(card!, review(card!, 1));
    for (let i = 0; i < 8; i++) await sync();
    expect(engine.getStatus()).toBe("error");

    network = "up";
    pushResult = { success: false }; // the server is up but fails
    for (let i = 0; i < 8; i++) await sync();
    expect(waiting()).toBe(1);

    pushResult = null;
    await sync();
    expect(server.progress).toMatchObject({ interval: 1, repetitions: 0, version: 2 });
    expect(waiting()).toBe(0);
  });

  test("while a rating waits, the server's older copy of the card is not offered", async () => {
    const [card] = await syncAwareApi.getStudyCards("d1", "due");
    network = "down";
    setOnline(false);
    await syncAwareApi.submitReview(card!, review(card!, 3));
    network = "up";
    setOnline(true);
    expect(server.progress.version).toBe(1);
    expect(await syncAwareApi.getStudyCards("d1", "due")).toEqual([]);
  });

  test("a rating that another device beat, or that can never be stored, leaves the queue", async () => {
    const [card] = await syncAwareApi.getStudyCards("d1", "due");
    for (const outcome of [{ success: false, conflict: true }, { success: false, rejected: true }]) {
      network = "down";
      await syncAwareApi.submitReview(card!, review(card!, 3));
      network = "up";
      pushResult = outcome;
      await sync();
      expect(waiting()).toBe(0);
    }
  });

  test("a deck that is not on this device fails to load instead of looking empty", async () => {
    network = "down";
    setOnline(false);
    await expect(syncAwareApi.getStudyCards("d1", "due")).rejects.toThrow();
    await expect(syncAwareApi.getDeckSchedule("d1")).rejects.toThrow();
  });

  test("without an offline plan the rating is reported as not saved", async () => {
    const [card] = await syncAwareApi.getStudyCards("d1", "due");
    setSyncInstances(null, null);
    network = "down";
    await expect(syncAwareApi.submitReview(card!, review(card!, 3))).rejects.toThrow();
  });
});
