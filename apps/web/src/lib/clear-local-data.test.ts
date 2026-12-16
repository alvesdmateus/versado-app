import { afterEach, expect, test } from "bun:test";
import { clearLocalData } from "./clear-local-data";
import { beginFirstRun } from "./first-run";
import { setLogoutPending } from "./signed-out";

afterEach(() => localStorage.clear());

test("a deleted account leaves nothing about the person in localStorage", async () => {
  beginFirstRun("user-1"); // Stores the account's ID.
  setLogoutPending(true);
  localStorage.setItem("versado:dashboard-stats", "{}");
  localStorage.setItem("versado:study-session-count", "2");
  localStorage.setItem("theme", "dark");
  localStorage.setItem("i18nextLng", "pt");

  await clearLocalData();

  expect(Object.keys(localStorage).sort()).toEqual(["i18nextLng", "theme"]);
});
