import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import i18n from "@/i18n";
import { dismissUpdate, watchForUpdates } from "@/lib/app-update";
import { UpdatePrompt } from "./UpdatePrompt";

/** A service worker whose steps the test decides; the real one is covered by e2e/tests/app-start.spec.ts. */
class FakeWorker extends EventTarget {
  state = "installed";
  postMessage = (message: unknown) => void messages.push(message);
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

let waiting: FakeWorker;
let registration: EventTarget & { waiting: FakeWorker | null };
let messages: unknown[];
let reload: Mock<() => void>;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  messages = [];
  waiting = new FakeWorker();
  registration = Object.assign(new EventTarget(), { active: {}, installing: null, waiting });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register: async () => registration, getRegistration: async () => registration },
  });
  reload = spyOn(window.location, "reload").mockImplementation(() => {});
  await watchForUpdates();
});
afterEach(() => {
  cleanup();
  act(dismissUpdate);
  reload.mockRestore();
  moveWindow("/");
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

function open(path: string) {
  // Every address shows the prompt here, so the rule is tested and not only where the app mounts it.
  const router = createMemoryRouter([{ path: "*", element: <UpdatePrompt /> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return (to: string) => act(() => router.navigate(to));
}
/** The memory router leaves the window's own address alone, and that is the one a reload acts on. */
const moveWindow = (path: string) =>
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(`http://localhost${path}`);
const button = () => screen.queryByRole("button", { name: "Refresh" }) as HTMLButtonElement | null;
const LESSON = "/tracks/mathematics/chapters/algebra/lessons/one";

test.each([LESSON, "/learn/one", "/review", "/study/deck", "/exam", "/try/square-of-a-sum"])("is not offered at %s", async (path) => {
  const go = open(path);
  expect(button()).toBeNull();
  await go("/tracks/mathematics/chapters/algebra");
  expect(button()).toBeTruthy();
});

test("pressing Refresh twice asks once and reloads once, when the new version is running", async () => {
  open("/");
  await act(async () => fireEvent.click(button()!));
  expect(button()!.disabled).toBe(true);
  fireEvent.click(button()!);
  expect(messages).toEqual([{ type: "SKIP_WAITING" }]);
  act(() => waiting.become("activating"));
  expect(reload).not.toHaveBeenCalled();
  act(() => waiting.become("activated"));
  expect(reload).toHaveBeenCalledTimes(1);
});

test.each([LESSON, "/review"])("a version that is slow to start does not reload %s, opened meanwhile", async (path) => {
  const go = open("/");
  await act(async () => fireEvent.click(button()!));
  moveWindow(path);
  await go(path);
  act(() => waiting.become("activated"));
  registration.waiting = null;
  expect(reload).not.toHaveBeenCalled();

  moveWindow("/");
  await go("/");
  await act(async () => fireEvent.click(button()!));
  expect(reload).toHaveBeenCalledTimes(1);
});

test("is gone once put off", () => {
  open("/");
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  expect(button()).toBeNull();
});
