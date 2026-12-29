import { describe, expect, it } from "bun:test";
import { nearestBox, slotForTap, withValue } from "./tokens";
import type { ControlDef } from "./interactives/types";

const blank = (variableName: string): ControlDef => ({ variableName, label: variableName, min: 0, max: 9, step: 1, colorToken: "amber", piece: "value", choices: [1, 2, 3] });
const controls = [blank("a"), blank("b")];

describe("token tray", () => {
  it("drops a tapped piece into the first empty blank, then the last open one", () => {
    expect(slotForTap(controls, {})).toBe("a");
    expect(slotForTap(controls, { a: 1 })).toBe("b");
    expect(slotForTap(controls, { a: 1, b: 2 })).toBe("b");
    expect(slotForTap(controls, { a: 1, b: 2 }, ["b"])).toBe("a");
    expect(slotForTap(controls, {}, ["a", "b"])).toBeUndefined();
  });

  it("empties a blank instead of leaving an undefined value behind", () => {
    const start = { a: 1, b: 2 };
    expect("a" in withValue(start, "a", undefined)).toBe(false);
    expect(withValue(start, "a", 3)).toEqual({ a: 3, b: 2 });
    expect(start).toEqual({ a: 1, b: 2 });
  });

  it("snaps to the nearest blank within reach", () => {
    const top = { left: 0, right: 20, top: 0, bottom: 20 };
    const low = { left: 0, right: 20, top: 30, bottom: 50 };
    expect(nearestBox([top, low], 10, 24)).toBe(top);
    expect(nearestBox([top, low], 10, 28)).toBe(low);
    expect(nearestBox([top, low], 10, 40)).toBe(low);
    expect(nearestBox([top, low], 200, 10)).toBeUndefined();
  });
});
