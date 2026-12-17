import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import i18n from "@/i18n";
import { LimitReachedModal } from "./LimitReachedModal";

const realFetch = globalThis.fetch;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  globalThis.fetch = (async () => new Response(JSON.stringify({ prices: [] }))) as unknown as typeof fetch;
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

function show(isOpen: boolean) {
  const onClose = mock(() => {});
  const auth = { refreshUser: () => Promise.resolve() } as AuthContextValue;
  render(
    <AuthContext.Provider value={auth}>
      <LimitReachedModal isOpen={isOpen} onClose={onClose} />
    </AuthContext.Provider>
  );
  return onClose;
}

describe("LimitReachedModal", () => {
  test("renders nothing when closed", () => {
    show(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("says the limit was reached, and stays usable when prices cannot load", async () => {
    show(true);
    expect(screen.getByRole("dialog").textContent).toMatch(/daily review limit/i);
    expect((await screen.findByRole("alert")).textContent).toMatch(/load plans/i);
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  // There are no subscribers yet, so the offer may not point at other people ("Join other fluent learners").
  test.each([
    ["en", /learners/i],
    ["pt", /aprendizes|alunos/i],
    ["es", /aprendices|estudiantes/i],
    ["fr", /apprenants/i],
    ["de", /lernende/i],
  ])("claims no other learners in %s", async (language, others) => {
    await i18n.changeLanguage(language);
    show(true);
    await screen.findByRole("alert");
    const text = screen.getByRole("dialog").textContent;
    expect(text).toContain("Versado Fluent");
    expect(text).not.toMatch(others);
  });

  test.each(["Maybe Later", "Close"])("%s asks once what will be missed, then closes", async (name) => {
    const onClose = show(true);
    fireEvent.click(await screen.findByRole("button", { name }));
    const question = screen.getByRole("dialog", { name: "Are you sure?" });
    expect(question.textContent).toContain("Unlimited daily reviews");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continue without Fluent" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("a learner who stays is not asked again", async () => {
    const onClose = show(true);
    fireEvent.click(await screen.findByRole("button", { name: "Maybe Later" }));
    fireEvent.click(screen.getByRole("button", { name: "Go Fluent" }));
    expect(screen.queryByRole("dialog", { name: "Are you sure?" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Maybe Later" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
