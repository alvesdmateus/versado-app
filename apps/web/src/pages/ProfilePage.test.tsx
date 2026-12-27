import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import profile from "@/i18n/locales/en/profile.json";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ErrorNotificationProvider } from "@/contexts/ErrorNotificationContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { OriProvider } from "@/components/ori";
import { cuesEnabled, setCuesEnabled } from "@/components/learning/feedback/cues";
import { motionReduced, setMotionPreference } from "@/lib/motion";
import { ProfilePage } from "./ProfilePage";

(globalThis as Record<string, unknown>).__APP_VERSION__ = "test";

/** Matches a string at the start of a name, or its key: another test file mocks react-i18next for the whole run. */
function text(key: string): RegExp {
  const english = key.split(".").reduce<any>((node, part) => node[part], profile) as string;
  return new RegExp(`^(${[key, english].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);
}

type Preferences = Record<string, unknown>;
const realFetch = globalThis.fetch;
let server: Preferences;
let patches: Preferences[];
/** Answers for the next PATCH requests, in order; a request past the end succeeds. */
let answers: Array<"fail" | Promise<"fail" | "ok">>;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  localStorage.removeItem("theme");
  localStorage.removeItem("versado:ori:u1");
  // As the API answers for a new account: no haptic, sound or theme preference yet.
  server = { dailyGoal: 20, pushAlerts: true, themeColor: "sky", cardTheme: "classic", reminderTimes: ["08:00", "19:30"], cardSortingLogic: "random", favoriteDeckIds: [] };
  patches = [];
  answers = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      const change = JSON.parse(String(init.body)) as Preferences;
      patches.push(change);
      if ((await answers.shift()) === "fail") return new Response("{}", { status: 500 });
      Object.assign(server, change);
    }
    return new Response(JSON.stringify(server), { status: 200 });
  }) as typeof fetch;
});
afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
});

const user = { id: "u1", displayName: "Ana", email: "ana@example.com", avatarUrl: null, tier: "free" } as unknown as PublicProfile;

async function open() {
  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user } as unknown as AuthContextValue}>
        <ThemeProvider>
          <ToastProvider>
            <ErrorNotificationProvider>
              <OriProvider><main id="main-content"><ProfilePage /></main></OriProvider>
            </ErrorNotificationProvider>
          </ToastProvider>
        </ThemeProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
  await waitFor(() => expect(toggle("hapticFeedback").hasAttribute("disabled")).toBe(false));
}

// hidden: skips a visibility check that takes most of the time in happy-dom.
const named = (role: string, key: string) => screen.getByRole(role, { name: text(key), hidden: true });
const toggle = (key: string) => named("switch", `settings.${key}`);
const isOn = (key: string) => toggle(key).getAttribute("aria-checked") === "true";
const row = (key: string) => named("button", `settings.${key}`);
const notSaved = () => screen.queryByText(text("settings.notSaved"));
const retry = () => named("button", "settings.tryAgain");
const escape = () => fireEvent.keyDown(document.activeElement!, { key: "Escape" });
/** Compared as a boolean: a failed toBe on an element prints the whole DOM. */
const focused = (el: Element) => document.activeElement === el;
/** The error pop-up, once it has focus: it is on screen a moment before it listens for keys. */
async function errorWithFocus() {
  await waitFor(() => expect(focused(screen.getByRole("alertdialog"))).toBe(true));
  return screen.getByRole("alertdialog");
}

describe("switches", () => {
  test("each setting has one named switch, and none sits inside another button", async () => {
    await open();
    expect(screen.getAllByRole("switch")).toHaveLength(4);
    for (const key of ["reduceMotion", "pushAlerts", "hapticFeedback", "soundFeedback"]) toggle(key);
    expect(document.querySelector("button button")).toBeNull();
  });

  test("turning movement off stops it at once, and a failed save brings it back", async () => {
    answers = ["ok", "fail"].map((a) => Promise.resolve(a as "ok" | "fail"));
    await open();
    expect(isOn("reduceMotion")).toBe(false);
    fireEvent.click(toggle("reduceMotion"));
    expect(motionReduced()).toBe(true);
    await waitFor(() => expect(server.motion).toBe("still"));
    fireEvent.click(toggle("reduceMotion"));
    expect(motionReduced()).toBe(false);
    await waitFor(() => expect(notSaved()).toBeTruthy());
    expect(motionReduced()).toBe(true);
    expect(isOn("reduceMotion")).toBe(true);
    setMotionPreference("system");
  });

  test("a device that asks for stillness is named instead of a switch that would do nothing", async () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduced-motion"), addEventListener() {}, removeEventListener() {} })) as unknown as typeof real;
    try {
      await open();
      expect(screen.getByText(text("settings.reduceMotionDevice"))).toBeTruthy();
      expect(screen.queryByRole("switch", { name: text("settings.reduceMotion"), hidden: true })).toBeNull();
    } finally {
      window.matchMedia = real;
    }
  });

  test("turning sound off silences the app at once, and a failed save gives it back", async () => {
    answers = ["fail"];
    await open();
    setCuesEnabled(true);
    fireEvent.click(toggle("soundFeedback"));
    expect(cuesEnabled()).toBe(false);
    await waitFor(() => expect(notSaved()).toBeTruthy());
    expect(cuesEnabled()).toBe(true);
    setCuesEnabled(false);
  });

  test("the keyboard turns a switch off and the change reaches the server", async () => {
    await open();
    toggle("soundFeedback").focus();
    await userEvent.keyboard(" ");
    expect(isOn("soundFeedback")).toBe(false);
    await waitFor(() => expect(server.soundFeedback).toBe(false));
    expect(notSaved()).toBeNull();
  });

  test("a failed save goes back, says so, and retrying saves it", async () => {
    answers = ["fail"];
    await open();
    await userEvent.click(toggle("hapticFeedback"));
    await waitFor(() => expect(notSaved()).toBeTruthy());
    expect(isOn("hapticFeedback")).toBe(true);
    expect(notSaved()!.closest('[role="alert"]')).toBeTruthy();

    await userEvent.click(retry());
    await waitFor(() => expect(server.hapticFeedback).toBe(false));
    expect(isOn("hapticFeedback")).toBe(false);
    expect(notSaved()).toBeNull();
    expect(focused(toggle("hapticFeedback"))).toBe(true);
  });

  test("a retry that fails says so again", async () => {
    answers = ["fail", "fail"];
    await open();
    await userEvent.click(toggle("hapticFeedback"));
    await waitFor(() => expect(notSaved()).toBeTruthy());
    await userEvent.click(retry());
    await waitFor(() => expect(patches).toHaveLength(2));
    await waitFor(() => expect(notSaved()).toBeTruthy());
    expect(isOn("hapticFeedback")).toBe(true);
  });

  test("two quick failed changes go back to what the server holds", async () => {
    let release!: (result: "fail") => void;
    answers = [new Promise((r) => (release = r)), "fail"];
    await open();
    await userEvent.click(toggle("soundFeedback"));
    await userEvent.click(toggle("soundFeedback"));
    await waitFor(() => expect(patches).toHaveLength(2));
    release("fail");
    await waitFor(() => expect(isOn("soundFeedback")).toBe(true));
    expect(notSaved()).toBeNull(); // on is what was asked last, and what is saved
  });

  test("turning alerts off that fails keeps them on and offers a retry", async () => {
    answers = ["fail"];
    await open();
    await userEvent.click(toggle("pushAlerts"));
    await waitFor(() => expect(notSaved()).toBeTruthy());
    expect(isOn("pushAlerts")).toBe(true);
  });
});

describe("Ori", () => {
  const choice = (key: string) => named("radio", `ori.${key}`) as HTMLInputElement;

  test("full until chosen, saved on the spot and still chosen after a reload", async () => {
    await open();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(choice("full").checked).toBe(true);
    await userEvent.click(choice("hints"));
    await waitFor(() => expect(server.oriCompanion).toBe("hints"));
    cleanup();
    await open();
    expect(choice("hints").checked).toBe(true);
    expect(localStorage.getItem("versado:ori:u1")).toBe("hints");
  });

  test("a failed save goes back everywhere, says so, and retrying saves it", async () => {
    server.oriCompanion = "hints";
    answers = ["fail"];
    await open();
    await userEvent.click(choice("hidden"));
    await waitFor(() => expect(notSaved()).toBeTruthy());
    expect(choice("hints").checked).toBe(true);
    expect(localStorage.getItem("versado:ori:u1")).toBe("hints");

    await userEvent.click(retry());
    await waitFor(() => expect(server.oriCompanion).toBe("hidden"));
    expect(choice("hidden").checked).toBe(true);
    expect(localStorage.getItem("versado:ori:u1")).toBe("hidden");
    expect(notSaved()).toBeNull();
    expect((document.activeElement as HTMLInputElement).name).toBe("ori-companion");
  });
});

describe("theme", () => {
  test("the choice in use is announced, and a failed change goes back and can be retried", async () => {
    answers = ["fail"];
    await open();
    const choice = (key: string) => screen.getByRole("button", { name: text(`settings.${key}`), pressed: true });
    choice("system");

    await userEvent.click(screen.getByRole("button", { name: text("settings.dark") }));
    await waitFor(() => expect(notSaved()).toBeTruthy());
    choice("system");
    expect(localStorage.getItem("theme")).toBeNull();

    await userEvent.click(retry());
    await waitFor(() => expect(server.themePreference).toBe("dark"));
    choice("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
  });
});

describe("dialogs", () => {
  test("open on the saved value, not the default", async () => {
    await open();
    await userEvent.click(row("dailyGoal"));
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("20");
    escape();
    await userEvent.click(row("reminderTimes"));
    expect([...screen.getByRole("dialog").querySelectorAll("input")].map((i) => i.value)).toEqual(["08:00", "19:30"]);
  });

  test.each(["themeColor", "cardTheme", "language", "dailyGoal", "reminderTimes", "cardSorting", "changePassword", "exportData", "deleteAccount"])(
    "Escape closes the %s dialog and focus returns to its row",
    async (key) => {
      await open();
      await userEvent.click(row(key));
      expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
      escape();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(focused(row(key))).toBe(true);
    }
  );

  test("a failed save keeps the dialog and what was typed; Escape on the error leaves them", async () => {
    answers = ["fail"];
    await open();
    await userEvent.click(row("dailyGoal"));
    await userEvent.clear(screen.getByRole("spinbutton"));
    await userEvent.type(screen.getByRole("spinbutton"), "35{Enter}");
    await errorWithFocus();
    escape();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("35");

    await userEvent.click(named("button", "dailyGoalModal.save"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.dailyGoal).toBe(35);
  });

  describe("the error over a dialog", () => {
    async function failToSave() {
      answers = ["fail"];
      await open();
      await userEvent.click(row("dailyGoal"));
      await userEvent.type(screen.getByRole("spinbutton"), "{Enter}");
      return errorWithFocus();
    }

    test("takes focus and keeps Tab and Shift+Tab inside", async () => {
      const error = await failToSave();
      for (const shift of [false, false, false, true, true, true]) {
        await userEvent.tab({ shift });
        expect(error.contains(document.activeElement)).toBe(true);
      }
    });

    test("Escape closes only the error and focus returns to the field; a second Escape returns to the row", async () => {
      await failToSave();
      escape();
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(focused(screen.getByRole("spinbutton"))).toBe(true);
      expect(document.body.style.overflow).toBe("hidden");
      escape();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(focused(row("dailyGoal"))).toBe(true);
      expect(document.body.style.overflow).toBe("");
    });

    test("focus still returns to the dialog when Save lost it by being disabled", async () => {
      let release!: (result: "fail") => void;
      answers = [new Promise((r) => (release = r))];
      await open();
      await userEvent.click(row("dailyGoal"));
      await userEvent.click(named("button", "dailyGoalModal.save"));
      // Browsers drop focus from a button that becomes disabled. happy-dom keeps it, even on
      // blur(), so focus is lost here by removing the element that has it.
      const passing = document.body.appendChild(document.createElement("button"));
      passing.focus();
      passing.remove();
      expect(focused(document.body)).toBe(true);
      release("fail");
      await errorWithFocus();
      escape();
      expect(focused(screen.getByRole("dialog"))).toBe(true);
    });
  });
});
