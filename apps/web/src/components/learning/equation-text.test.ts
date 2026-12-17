import { describe, expect, it } from "bun:test";
import { keepEquations } from "./equation-text";

describe("keepEquations", () => {
  it("joins both sides of every equals sign and leaves the other spaces breakable", () => {
    expect(keepEquations("c = 3 sets the crossing; b = −4 leans it downhill there.")).toBe(
      "c\u00a0=\u00a03 sets the crossing; b\u00a0=\u00a0−4 leans it downhill there."
    );
    expect(keepEquations("Python never solves x = x + 3.")).toBe("Python never solves x\u00a0=\u00a0x + 3.");
  });

  it("leaves plain sentences alone", () => {
    expect(keepEquations("Slide h and k.")).toBe("Slide h and k.");
  });
});
