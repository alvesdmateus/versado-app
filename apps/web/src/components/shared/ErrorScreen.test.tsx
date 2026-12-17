import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import i18n from "@/i18n";
import { SUPPORTED_LANGUAGES } from "@/i18n/supported-languages";
import { router } from "@/router";
import { ErrorScreen } from "./ErrorScreen";

let reload: ReturnType<typeof spyOn>;
let consoleError: ReturnType<typeof spyOn>;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  reload = spyOn(window.location, "reload").mockImplementation(() => {});
  consoleError = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  cleanup();
  reload.mockRestore();
  consoleError.mockRestore();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  await i18n.changeLanguage("en");
});

function Crash(): never {
  throw new Error("boom");
}

test("a page that crashes is reported and shows our error page, without a reload of its own", async () => {
  const onError = mock((_error: unknown) => {});
  const crashing = createMemoryRouter([{ errorElement: <ErrorScreen />, children: [{ path: "/", element: <Crash /> }] }]);
  render(<RouterProvider router={crashing} onError={onError} />);
  expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeTruthy();
  expect((onError.mock.calls[0]?.[0] as Error).message).toBe("boom");
  expect(reload).not.toHaveBeenCalled();
});

test("every page of the app has it", () => {
  expect(router.routes).toHaveLength(1);
  expect(router.routes[0]?.hasErrorBoundary).toBe(true);
});

test("Reload lets a waiting version take over first, so the one that crashed does not open again", async () => {
  const waiting = Object.assign(new EventTarget(), { state: "installed", postMessage: mock((_message: unknown) => {}) });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => ({ waiting }) } });
  render(<ErrorScreen />);
  await userEvent.click(screen.getByRole("button", { name: "Reload app" }));
  await waitFor(() => expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" }));
  expect(reload).not.toHaveBeenCalled();
  waiting.state = "activated";
  waiting.dispatchEvent(new Event("statechange"));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
});

test("Reload works without a service worker", async () => {
  render(<ErrorScreen />);
  await userEvent.click(screen.getByRole("button", { name: "Reload app" }));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
});

test("it speaks all five languages", async () => {
  const titles = new Set<string>();
  for (const { code } of SUPPORTED_LANGUAGES) {
    await i18n.changeLanguage(code);
    for (const key of ["title", "description", "reload", "home"]) {
      expect(i18n.exists(`boundary.${key}`, { lng: code, ns: "errors", fallbackLng: [] })).toBe(true);
    }
    render(<ErrorScreen />);
    titles.add(screen.getByRole("heading").textContent!);
    cleanup();
  }
  expect(titles.size).toBe(5);
});
