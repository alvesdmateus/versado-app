import { describe, expect, it } from "bun:test";
import { simulate } from "@/lib/circuit";
import { SCENE_IDS, scene, type Expect } from "./scenes";

/** What the real simulator reports for a scene, in the scene's own `expect` vocabulary. */
function outcome(id: number): Expect {
  const s = scene(id);
  const sim = simulate(s.build, s.layout);
  const leds = s.build.parts.filter((p) => p.kind === "led").map((p) => sim.parts[p.id]!);
  if (sim.faults.some((f) => f.kind === "short")) return "short";
  if (leds.some((r) => r.state === "burnt")) return "burnt";
  if (leds.some((r) => r.state === "reversed")) return "reversed";
  if (leds.length > 0 && leds.every((r) => r.state === "ok")) return "ok";
  if (sim.faults.some((f) => f.kind === "open")) return "open";
  return "off";
}

describe("breadboard scenes with the real simulator", () => {
  for (const id of SCENE_IDS) {
    it(`scene ${id} shows what it promises (${scene(id).expect})`, () => {
      expect(outcome(id)).toBe(scene(id).expect);
    });
  }
});
