/**
 * Words for what a board holds, for screen readers: the gate's boards are pictures, so each one is
 * described part by part ("LED, long leg in d6, short leg in d5; wire from e6 to battery −").
 */
import { parseHole, type Build, type BuildFault, type HoleId } from "@/lib/circuit";
import { formatOhms } from "./geometry";

type T = (key: string, vars?: Record<string, string>) => string;

/** A hole as it is said aloud: "e6", "battery +", "the − rail". */
export function holeName(h: HoleId | null, t: T): string {
  if (!h) return "?";
  const p = parseHole(h);
  if (p?.area === "pin") return t("breadboard.describe.terminal", { sign: p.pin === "+" ? "+" : p.pin === "-" ? "−" : p.pin });
  if (p?.area === "rail") return t("breadboard.describe.rail", { sign: p.line.startsWith("+") ? "+" : "−" });
  return h;
}

export function describeBuild(build: Build, t: T): string {
  return build.parts
    .filter((p) => p.kind !== "supply")
    .map((p) => {
      if (p.kind === "led") return t("breadboard.describe.led", { anode: holeName(p.pins.anode ?? null, t), cathode: holeName(p.pins.cathode ?? null, t) });
      if (p.kind === "potentiometer") return t("breadboard.describe.knob", { from: holeName(p.pins.a ?? null, t), middle: holeName(p.pins.wiper ?? null, t), to: holeName(p.pins.b ?? null, t) });
      const ends = Object.values(p.pins);
      const vars = { from: holeName(ends[0] ?? null, t), to: holeName(ends[ends.length - 1] ?? null, t) };
      if (p.kind === "wire") return t("breadboard.describe.wire", vars);
      return t("breadboard.describe.part", { ...vars, part: [t(`breadboard.part.${p.kind}`), p.kind === "resistor" && formatOhms(p.props.ohms ?? 330)].filter(Boolean).join(" ") });
    })
    .join("; ");
}

/** Where a wired build goes wrong, in the words of the mark on the board. */
export function describeFault(fault: BuildFault, t: T): string {
  const [a, b] = fault.holes;
  if (fault.kind === "open" && (!a || !b)) return t("breadboard.fault.openLoop");
  return t(`breadboard.fault.${fault.kind}`, { from: holeName(a ?? null, t), to: holeName(b ?? null, t) });
}
