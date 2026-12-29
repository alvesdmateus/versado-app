import { afterEach, beforeAll, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "@/i18n";
import { CommunityListingCard } from "./CommunityListingCard";

beforeAll(() => i18n.changeLanguage("en"));
afterEach(cleanup);

test("opening a deck and getting it are two buttons, and neither holds the other", async () => {
  const onClick = mock(() => {});
  const onAdd = mock(async () => true);
  render(
    <CommunityListingCard title="Cells" creator="Jo" thumbnailUrl={null} rating={4} reviewCount="2" downloads="9 downloads" onClick={onClick} onAdd={onAdd} />
  );
  expect(document.querySelector("button button, button [role=button]")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Get: Cells" }));
  await waitFor(() => screen.getByRole("button", { name: "Added: Cells" }));
  expect([onAdd.mock.calls.length, onClick.mock.calls.length]).toEqual([1, 0]);
  fireEvent.click(screen.getByRole("button", { name: "Cells" }));
  expect(onClick).toHaveBeenCalledTimes(1);
});
