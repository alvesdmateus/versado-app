import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { useBoardFit } from "./board-fit";

/**
 * happy-dom has no layout, so the scene's geometry is played here: a 320 x 400 board drawing that keeps
 * its shape, above `rest` px of prompt, answers and action. The real layout is covered by the e2e suite.
 */
const FULL = 320;
const real = { rect: Element.prototype.getBoundingClientRect, height: window.innerHeight };

function scene(screen: number, rest: number, lesson?: { tallest: number[]; below: number }) {
  let restHeight = rest;
  let belowHeight = lesson?.below ?? 0;
  Object.defineProperty(window, "innerHeight", { configurable: true, value: screen });
  Element.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const board = document.querySelector<HTMLElement>("[data-board]")!;
    const width = parseFloat(board.style.width) || FULL;
    const height = width * 1.25;
    if (this.dataset.height) return { height: Number(this.dataset.height) } as DOMRect;
    const held = Math.max(belowHeight, parseFloat(document.querySelector<HTMLElement>("[data-below]")!.style.minHeight) || 0);
    return (this === board ? { width, height } : { bottom: height + restHeight + held }) as unknown as DOMRect;
  };
  function Scene({ name }: { name: string }) {
    const board = useRef<HTMLDivElement>(null);
    const action = useRef<HTMLDivElement>(null);
    const below = useRef<HTMLDivElement>(null);
    const tallest = useRef<HTMLDivElement>(null);
    useBoardFit(board, action, name, lesson && { below, tallest });
    return (
      <div>
        <div ref={board} data-board />
        <div ref={below} data-below />
        <div ref={tallest}>{lesson?.tallest.map((h) => <div key={h} data-height={h} />)}</div>
        <div ref={action} />
      </div>
    );
  }
  const view = render(<Scene name="3" />);
  return {
    width: () => parseFloat(document.querySelector<HTMLElement>("[data-board]")!.style.width) || FULL,
    show: (name: string, height: number, below = 0) => {
      restHeight = height;
      belowHeight = below;
      view.rerender(<Scene name={name} />);
    },
  };
}

afterEach(() => {
  cleanup();
  Element.prototype.getBoundingClientRect = real.rect;
  Object.defineProperty(window, "innerHeight", { configurable: true, value: real.height });
});

describe("useBoardFit", () => {
  it("leaves the board alone when the scene fits", () => {
    expect(scene(844, 300).width()).toBe(FULL);
  });

  it("shrinks the board by just what the screen lacks", () => {
    const { width } = scene(640, 290); // 50px too tall
    expect(width() * 1.25 + 290).toBeLessThanOrEqual(640);
    expect(width()).toBeGreaterThan(FULL - 45);
  });

  it("keeps the full board when shrinking could not make the scene fit (enlarged text)", () => {
    expect(scene(640, 500).width()).toBe(FULL);
  });

  it("holds its size within a scene, so an error line or a verdict never resizes the board", () => {
    const s = scene(640, 290);
    const before = s.width();
    s.show("3", 340);
    expect(s.width()).toBe(before);
    s.show("4", 200);
    expect(s.width()).toBe(FULL);
  });

  it("gives every scene of a lesson the size its tallest one needs", () => {
    // 60px of answers at the gate, 20 under the formula, nothing under the opening.
    const s = scene(640, 260, { tallest: [60, 20], below: 0 });
    const opening = s.width();
    expect(opening * 1.25 + 260 + 60).toBeLessThanOrEqual(640);
    s.show("3", 260, 60);
    expect(s.width()).toBe(opening);
    s.show("4", 260, 20);
    expect(s.width()).toBe(opening);
  });

  it("lets a scene fit itself when the lesson's tallest one cannot fit", () => {
    const s = scene(640, 290, { tallest: [400], below: 0 });
    expect(s.width() * 1.25 + 290).toBeLessThanOrEqual(640);
    expect(s.width()).toBeGreaterThan(FULL * 0.7);
  });
});
