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

function scene(screen: number, rest: number) {
  let restHeight = rest;
  Object.defineProperty(window, "innerHeight", { configurable: true, value: screen });
  Element.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const board = document.querySelector<HTMLElement>("[data-board]")!;
    const width = parseFloat(board.style.width) || FULL;
    const height = width * 1.25;
    return (this === board ? { width, height } : { bottom: height + restHeight }) as unknown as DOMRect;
  };
  function Scene({ name }: { name: string }) {
    const board = useRef<HTMLDivElement>(null);
    const action = useRef<HTMLDivElement>(null);
    useBoardFit(board, action, name);
    return (
      <div>
        <div ref={board} data-board />
        <div ref={action} />
      </div>
    );
  }
  const view = render(<Scene name="3" />);
  return {
    width: () => parseFloat(document.querySelector<HTMLElement>("[data-board]")!.style.width) || FULL,
    show: (name: string, height: number) => {
      restHeight = height;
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
});
