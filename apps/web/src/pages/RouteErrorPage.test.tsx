import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { lazy, Suspense, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import i18n from "@/i18n";
import { SUPPORTED_LANGUAGES } from "@/i18n/supported-languages";
import { isMissingFileError } from "@/lib/app-update";
import { RouteErrorPage } from "./RouteErrorPage";

const MISSING = "Failed to fetch dynamically imported module: https://versado.live/assets/Page-BrpffRJs.js";

let reload: ReturnType<typeof spyOn>;
let consoleError: ReturnType<typeof spyOn>;
let online = true;

// Bun cannot spy on a getter. Deleting the own property brings the real one back.
beforeAll(() => void Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online }));
afterAll(() => void delete (navigator as { onLine?: boolean }).onLine);

beforeEach(async () => {
  sessionStorage.clear();
  await i18n.changeLanguage("en");
  reload = spyOn(window.location, "reload").mockImplementation(() => {});
  consoleError = spyOn(console, "error").mockImplementation(() => {});
  online = true;
});

afterEach(() => {
  cleanup();
  reload.mockRestore();
  consoleError.mockRestore();
});

const missingPage = () => lazy(() => Promise.reject(new TypeError(MISSING)));

/** One load of the app: each call stands for a fresh page in the same tab. */
function openApp(page: ReactNode, onError = mock((_error: unknown) => {})) {
  cleanup();
  const router = createMemoryRouter([
    { errorElement: <RouteErrorPage />, children: [{ path: "/", element: <Suspense fallback={null}>{page}</Suspense> }] },
  ]);
  render(<RouterProvider router={router} onError={onError} />);
  return onError;
}

function Crash(): ReactNode {
  throw new Error("boom");
}

describe("a page whose file is gone after a release", () => {
  test("reloads once, then shows the error page instead of reloading again", async () => {
    const Page = missingPage();
    openApp(<Page />);
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();

    for (let load = 0; load < 3; load++) {
      const Again = missingPage();
      openApp(<Again />);
      expect(await screen.findByText("This page did not load")).toBeTruthy();
    }
    expect(reload).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Reload app" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  });

  test("does not reload by itself when offline or when the reload cannot be remembered", async () => {
    online = false;
    const Offline = missingPage();
    openApp(<Offline />);
    expect(await screen.findByText("This page did not load")).toBeTruthy();

    online = true;
    const real = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage")!;
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get() {
        throw new Error("storage is blocked");
      },
    });
    try {
      const Blocked = missingPage();
      openApp(<Blocked />);
      expect(await screen.findByText("This page did not load")).toBeTruthy();
    } finally {
      Object.defineProperty(globalThis, "sessionStorage", real);
    }
    expect(reload).not.toHaveBeenCalled();
  });

  test("is recognised in every browser, and nothing else is", () => {
    for (const message of [
      MISSING,
      "error loading dynamically imported module: https://versado.live/assets/Page.js",
      "Importing a module script failed.",
      "Unable to preload CSS for /assets/Page.css",
    ]) {
      expect(isMissingFileError(new TypeError(message))).toBe(true);
    }
    // A failed API request must never reload the page.
    expect(isMissingFileError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isMissingFileError("Importing a module script failed.")).toBe(false);
  });
});

test("any other crash is reported and shows the error page without a reload", async () => {
  const onError = openApp(<Crash />);
  expect(await screen.findByText("Something went wrong")).toBeTruthy();
  expect((onError.mock.calls[0]?.[0] as Error).message).toBe("boom");
  expect(reload).not.toHaveBeenCalled();
});

test("the error page speaks all five languages", () => {
  const english = i18n.getFixedT("en", "errors");
  expect(SUPPORTED_LANGUAGES).toHaveLength(5);
  for (const { code } of SUPPORTED_LANGUAGES) {
    const t = i18n.getFixedT(code, "errors");
    for (const key of ["title", "description", "reload", "home", "missingFile.title", "missingFile.description"]) {
      expect(i18n.exists(`boundary.${key}`, { lng: code, ns: "errors", fallbackLng: [] })).toBe(true);
      if (code !== "en") expect(t(`boundary.${key}`)).not.toBe(english(`boundary.${key}`));
    }
  }
});

test("a waiting version takes over before the reload, so the old one does not open again", async () => {
  const waiting = Object.assign(new EventTarget(), {
    state: "installed",
    postMessage: mock((_message: unknown) => {}),
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => ({ waiting }) },
  });
  try {
    const Page = missingPage();
    openApp(<Page />);
    await waitFor(() => expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" }));
    expect(reload).not.toHaveBeenCalled();
    waiting.state = "activated";
    waiting.dispatchEvent(new Event("statechange"));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  } finally {
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  }
});
