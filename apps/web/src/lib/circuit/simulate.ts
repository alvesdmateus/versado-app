/**
 * PLACEHOLDER — the circuit-simulator session replaces this file with the real DC solver
 * (nets from strips + wires, modified nodal analysis, LED as a piecewise diode, fault detection).
 * Until then it reports every placed part as "off" so the workbench board can render against it.
 */
import type { PartResult, Simulate } from "./types";

export const simulate: Simulate = (build) => {
  const parts: Record<string, PartResult> = {};
  for (const part of build.parts) {
    const placed = Object.values(part.pins).every((h) => h !== null);
    parts[part.id] = { current: 0, voltage: 0, state: placed ? "off" : "unplaced", brightness: part.kind === "led" ? 0 : undefined };
  }
  return { nets: [], parts, faults: [], reads: {} };
};
