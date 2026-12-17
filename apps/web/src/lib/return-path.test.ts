import { expect, test } from "bun:test";
import { loginPath, returnPath } from "./return-path";

/** What the sign-in page receives: the query string, decoded once by the browser's own rules. */
const fromLogin = (query: string) => returnPath(new URLSearchParams(query).get("next"));

test.each([
  "/tracks/mathematics/chapters/algebra/lessons/one",
  "/study/deck-1?mode=practice",
  "/decks?q=caf%C3%A9%20%26%20co#list",
  "/review",
])("%s survives the trip through the sign-in page", (path) => {
  expect(fromLogin(loginPath(path).split("?")[1]!)).toBe(path);
});

test("the home page needs no address to come back to", () => {
  expect(loginPath("/")).toBe("/auth/login");
});

test.each([
  ["nothing", null],
  ["empty", ""],
  ["another site", "https://evil.example/a"],
  ["this site, spelled out", "https://versado.live/decks"],
  ["another site without its scheme", "//evil.example"],
  ["three slashes", "///evil.example"],
  ["a backslash", "/\\evil.example"],
  ["two backslashes", "\\\\evil.example"],
  ["a tab the browser drops", "/\t/evil.example"],
  ["a line break the browser drops", "/\n/evil.example"],
  ["leading space", " //evil.example"],
  ["a dot segment that leaves two slashes", "/.//evil.example"],
  ["a climb that leaves two slashes", "/a/..//evil.example"],
  ["a script", "javascript:alert(1)"],
  ["data", "data:text/html,hi"],
  ["a relative path", "decks"],
  ["the sign-in page itself", "/auth/login?next=/decks"],
  ["the Google callback", "/auth/callback#token=abc"],
])("%s leads home", (_, value) => {
  expect(returnPath(value)).toBe("/");
});

test.each([
  "next=%2F%2Fevil.example",
  "next=https%3A%2F%2Fevil.example",
  "next=%2F%5Cevil.example",
  "next=%2F%09%2Fevil.example",
  "next=%252F%252Fevil.example",
  "next=https%253A%252F%252Fevil.example",
])("%s leads home", (query) => {
  expect(fromLogin(query)).toBe("/");
});

test("slashes still encoded after decoding stay part of a path in the app", () => {
  // Never decoded again, so this is an unknown page of ours and not another site.
  const path = fromLogin("next=%2F%252F%252Fevil.example");
  expect(path).toBe("/%2F%2Fevil.example");
  expect(new URL(path, "https://versado.live").origin).toBe("https://versado.live");
});
