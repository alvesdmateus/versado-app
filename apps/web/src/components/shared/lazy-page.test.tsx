import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { act, cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import i18n from "@/i18n";
import { lazyPage } from "./lazy-page";

const Decks = () => <h1>Decks</h1>;
const FAILED = "This page did not load";
const html = (script: string) => `<script type="module" src="/assets/${script}"></script><div id="root"></div>`;

const real = { fetch: globalThis.fetch, reload: window.location.reload, setTimeout: globalThis.setTimeout };
let reloads: number;
let site: () => Promise<Response>;

/** A page that fails to download `failures` times before it arrives. */
function pageAfter(failures: number) {
  let asked = 0;
  const load = async (): Promise<ComponentType> => {
    if (++asked <= failures) throw new TypeError("Failed to fetch dynamically imported module");
    return Decks;
  };
  return { Page: lazyPage(load), asked: () => asked };
}

// Only the pause before the second try is cut short; the library's own timers keep their time.
beforeAll(() => {
  configure({ asyncUtilTimeout: 3000 });
  // The script tag below only stands for the running build.
  (window as unknown as { happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM.settings.handleDisabledFileLoadingAsSuccess = true;
});
afterAll(() => configure({ asyncUtilTimeout: 1000 }));

const settle = () => act(() => new Promise<void>((done) => real.setTimeout(done, 20)));

beforeEach(async () => {
  await i18n.changeLanguage("en");
  document.head.innerHTML = html("index-old.js").split("<div")[0]!;
  reloads = 0;
  window.location.reload = () => void reloads++;
  site = async () => new Response(html("index-old.js"));
  globalThis.fetch = (() => site()) as unknown as typeof fetch;
  globalThis.setTimeout = ((run: () => void, ms?: number) => real.setTimeout(run, ms === 1000 ? 0 : ms)) as unknown as typeof setTimeout;
});
afterEach(() => {
  cleanup();
  document.head.innerHTML = "";
  globalThis.fetch = real.fetch;
  globalThis.setTimeout = real.setTimeout;
  window.location.reload = real.reload;
});

test("waits quietly, then shows the page; the next visit does not wait", async () => {
  const { Page, asked } = pageAfter(0);
  render(<Page />);
  expect(screen.getByRole("status").textContent).toBe("Loading...");
  expect(await screen.findByText("Decks")).toBeTruthy();
  cleanup();
  render(<Page />);
  expect(screen.getByText("Decks")).toBeTruthy();
  expect(asked()).toBe(1);
});

test("a page fetched ahead opens at once", async () => {
  const { Page } = pageAfter(0);
  await Page.preload();
  render(<Page />);
  expect(screen.getByText("Decks")).toBeTruthy();
});

test("one dropped request goes unnoticed", async () => {
  const { Page } = pageAfter(1);
  render(<Page />);
  expect(await screen.findByText("Decks")).toBeTruthy();
  expect(reloads).toBe(0);
});

test("without a connection it says so, and opens when the connection returns", async () => {
  site = () => Promise.reject(new TypeError("Failed to fetch"));
  const { Page } = pageAfter(2);
  render(<Page />);
  expect(await screen.findByText(FAILED)).toBeTruthy();
  expect(reloads).toBe(0);
  act(() => void window.dispatchEvent(new Event("online")));
  expect(await screen.findByText("Decks")).toBeTruthy();
});

test("Try again opens the page", async () => {
  site = () => Promise.reject(new TypeError("Failed to fetch"));
  const { Page } = pageAfter(2);
  render(<Page />);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Decks")).toBeTruthy();
});

test("a file renamed by a deploy reloads the app, once", async () => {
  site = async () => new Response(html("index-new.js"));
  const { Page } = pageAfter(Infinity);
  render(<Page />);
  await settle();
  expect(reloads).toBe(1);
  expect(screen.queryByText(FAILED)).toBeNull();
});

test("never reloads by itself while the site still serves this build, but Try again does", async () => {
  const { Page } = pageAfter(Infinity);
  render(<Page />);
  const button = await screen.findByRole("button", { name: "Try again" });
  expect(reloads).toBe(0);
  fireEvent.click(button);
  await settle();
  expect(reloads).toBe(1);
});

test("a network's sign-in page is not a new build", async () => {
  site = async () => new Response("<h1>Welcome to Airport Wi-Fi</h1>");
  const { Page } = pageAfter(Infinity);
  render(<Page />);
  expect(await screen.findByText(FAILED)).toBeTruthy();
  expect(reloads).toBe(0);
});
