import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { decks, follows, marketplaceReviews } from "../db/schema";
import { authRequest, cleanDatabase, createTestDeck, createTestUser } from "./setup";

/** Following a tag, paging and page sizes in the lists of shared decks. */
describe("Lists of shared decks", () => {
  beforeEach(cleanDatabase);

  async function shared(ownerId: string, tags: string[] = [], name = "Deck") {
    const deck = await createTestDeck(ownerId, { name, visibility: "marketplace" });
    await db
      .update(decks)
      .set({ tags, marketplace: { listed: true, price: 0, purchaseCount: 0, rating: 0, reviewCount: 0 } })
      .where(eq(decks.id, deck.id));
    return deck;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = async (path: string, token: string): Promise<any> => (await authRequest(path, token)).json();

  test("following a tag finds decks however their tag is capitalised", async () => {
    const { user: author } = await createTestUser();
    const { token } = await createTestUser();
    const deck = await shared(author.id, ["Biology"]);
    await shared(author.id, ["Biology basics"]);
    const followed = await authRequest("/api/social/follow/tag", token, {
      method: "POST",
      body: JSON.stringify({ tag: "Biology" }),
    });
    expect(followed.status).toBe(200);

    for (const filter of ["all", "tags"]) {
      const { items } = await json(`/api/social/feed?filter=${filter}`, token);
      expect(items.map((i: { deck: { id: string }; matchedTag?: string }) => [i.deck.id, i.matchedTag])).toEqual([
        [deck.id, "Biology"],
      ]);
    }
    const { decks: recommended } = await json("/api/social/recommendations", token);
    expect(recommended.map((d: { id: string }) => d.id)).toEqual([deck.id]);
    const { creators } = await json("/api/social/suggested-creators", token);
    expect(creators).toMatchObject([{ id: author.id, marketplaceDeckCount: 1, matchingTags: ["Biology"] }]);
    const { listings, total } = await json("/api/marketplace?tag=biology", token);
    expect([listings[0]?.id, total]).toEqual([deck.id, 1]);
  });

  test("a deck tagged twice with the same word is listed once", async () => {
    const { user: author } = await createTestUser();
    const { user, token } = await createTestUser();
    await shared(author.id, ["Biology", "biology"]);
    await db.insert(follows).values({ followerId: user.id, followType: "tag", followedTag: "biology" });
    expect((await json("/api/social/recommendations", token)).decks).toHaveLength(1);
    expect((await json("/api/social/feed", token)).items).toHaveLength(1);
  });

  test("the same word in several spellings trends once, counted by deck", async () => {
    const { user: author } = await createTestUser();
    await shared(author.id, ["Biology"]);
    await shared(author.id, ["Biology"]);
    await shared(author.id, ["biology", "BIOLOGY"]);
    const { tags } = await json("/api/social/trending-tags", (await createTestUser()).token);
    expect(tags).toEqual([{ tag: "Biology", count: 3 }]);
  });

  test("pages never repeat or skip a deck when decks rank equally", async () => {
    const { user: author } = await createTestUser();
    const { user, token } = await createTestUser();
    await db.insert(follows).values([
      { followerId: user.id, followType: "user", followedUserId: author.id },
      { followerId: user.id, followType: "tag", followedTag: "maths" },
    ]);
    const ids: string[] = [];
    for (let i = 0; i < 9; i++) ids.push((await shared(author.id, ["maths"])).id);
    const same = new Date("2026-01-01T00:00:00Z");
    await db.update(decks).set({ createdAt: same, updatedAt: same });
    ids.sort();

    const lists = [
      ...["newest", "popular", "rating", "price_asc", "price_desc"].map((s) => `/api/marketplace?sortBy=${s}`),
      "/api/social/feed?filter=all",
      "/api/social/recommendations?",
    ];
    for (const path of lists) {
      const seen: string[] = [];
      for (const offset of [0, 3, 6]) {
        // A row that is written to moves inside the table, which is what reorders equal rows between two pages
        await db.update(decks).set({ description: `${path}${offset}` }).where(eq(decks.id, ids[offset]!));
        const page = await json(`${path}&limit=3&offset=${offset}`, token);
        const rows: { id?: string; deck?: { id: string } }[] = page.listings ?? page.items ?? page.decks;
        seen.push(...rows.map((r) => r.deck?.id ?? r.id!));
      }
      expect([path, seen.sort()]).toEqual([path, ids]);
    }
  });

  test("a search is taken letter by letter: %, _ and \\ are not wildcards", async () => {
    const { user: author } = await createTestUser();
    const { token } = await createTestUser();
    for (const name of ["100% Cotton", "1000 words", "snake_case", "snakes", "C:\\ paths"]) await shared(author.id, [], name);
    const found = async (search: string) => {
      const res = await authRequest(`/api/marketplace?search=${encodeURIComponent(search)}`, token);
      expect([search, res.status]).toEqual([search, 200]);
      return ((await res.json()) as { listings: { name: string }[] }).listings.map((l) => l.name);
    };
    expect(await found("100%")).toEqual(["100% Cotton"]);
    expect(await found("snake_")).toEqual(["snake_case"]);
    expect(await found("c:\\")).toEqual(["C:\\ paths"]);
    expect(await found("SNAKE")).toHaveLength(2);
  });

  test("an impossible page is refused, and one that is too large is cut to size", async () => {
    const { user, token } = await createTestUser();
    const deck = await shared(user.id);
    await db.insert(marketplaceReviews).values({ deckId: deck.id, userId: user.id, rating: 5 });
    const reviews = `/api/marketplace/${deck.id}/reviews`;
    const status = async (path: string) => [path, (await authRequest(path, token)).status];
    for (const path of [
      reviews,
      "/api/social/suggested-creators",
      "/api/study/sessions",
      `/api/study/decks/${deck.id}/due`,
      `/api/study/decks/${deck.id}/practice`,
    ]) {
      for (const bad of ["limit=-5", "limit=abc", "limit=1.5", "limit=0"]) {
        expect(await status(`${path}?${bad}`)).toEqual([`${path}?${bad}`, 400]);
      }
      for (const fine of ["", "limit=5000", "limit="]) {
        expect(await status(`${path}?${fine}`)).toEqual([`${path}?${fine}`, 200]);
      }
    }
    for (const path of [reviews, "/api/study/sessions"]) {
      expect(await status(`${path}?offset=-1`)).toEqual([`${path}?offset=-1`, 400]);
    }
  });
});
