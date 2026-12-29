import { afterEach, beforeEach, expect, test } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { useOnReconnect } from "./useOnReconnect";

let tries = 0;
const now = Date.now;
let clock = 0;
function Failed({ waiting = true }: { waiting?: boolean }) {
  useOnReconnect(() => void tries++, waiting);
  return null;
}
const reconnect = () => window.dispatchEvent(new Event("online"));

beforeEach(() => {
  clock += 60_000; // What the last test did is old news.
  Date.now = () => now() + clock;
  tries = 0;
});
afterEach(() => {
  cleanup();
  window.dispatchEvent(new Event("offline")); // A return noted on the moved clock would look new to the next test file.
  Date.now = now;
});

test("tries again each time the connection returns while the page waits", () => {
  const { rerender } = render(<Failed />);
  expect(tries).toBe(0);
  reconnect();
  reconnect();
  expect(tries).toBe(2);
  rerender(<Failed waiting={false} />);
  reconnect();
  expect(tries).toBe(2);
});

test("a request that failed just after the connection returned is tried once more, not again and again", () => {
  const { unmount } = render(<Failed waiting={false} />);
  reconnect();
  unmount();
  render(<Failed />).unmount();
  expect(tries).toBe(1);
  render(<Failed />); // That try failed too.
  expect(tries).toBe(1);
});

test("a connection that was lost again starts nothing", () => {
  reconnect();
  window.dispatchEvent(new Event("offline"));
  render(<Failed />);
  expect(tries).toBe(0);
});

test("a connection that returned long ago starts nothing", () => {
  reconnect();
  clock += 30_000;
  render(<Failed />);
  expect(tries).toBe(0);
});
