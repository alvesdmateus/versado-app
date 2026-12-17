import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import i18n from "@/i18n";
import { NotFoundPage } from "./NotFoundPage";

/** Opened from Decks, or straight from a link with nothing of ours behind it. */
function open(entries = ["/decks", "/missing"]) {
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/" element={<p>Learn hub</p>} />
        <Route path="/decks" element={<p>Decks</p>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

afterEach(cleanup);

describe("NotFoundPage", () => {
  test("every action on the page leads somewhere", () => {
    open();
    const names = screen.getAllByRole("button").map((button) => button.textContent!);
    cleanup();

    for (const name of names) {
      open();
      fireEvent.click(screen.getByRole("button", { name }));
      expect({ name, left: screen.queryByRole("heading") === null }).toEqual({ name, left: true });
      cleanup();
    }
  });

  test("goes home, or back to the page before", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Back to Home" }));
    expect(screen.getByText("Learn hub")).toBeTruthy();
    cleanup();

    open();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Decks")).toBeTruthy();
  });

  test("opened from a direct link, Back still leaves: there is no page before it", () => {
    open(["/missing"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Learn hub")).toBeTruthy();
  });
});
