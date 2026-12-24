/**
 * Circuit contract shared by the simulator (`simulate.ts`) and the breadboard workbench board
 * (`components/learning/interactives/breadboard/`). Electronics course, see
 * `curriculum_specification_electronics.md`.
 *
 * Ownership: the simulator session owns `simulate.ts` (and anything it adds under `lib/circuit/`);
 * the workbench session only imports from `@/lib/circuit`. Change this file only by agreement,
 * since both sides build on it.
 *
 * Units: volts, amps, ohms, seconds. Currents are signed: positive flows from a part's first pin
 * to its second as listed in `PART_PINS` (for an LED: anode → cathode).
 */

/**
 * A hole on the breadboard.
 * - Main area: row letter a–j + column 1..columns, e.g. "a12". Holes a–e of one column are one strip,
 *   holes f–j of the same column are another; the centre gap separates them.
 * - Rails: "+T7" / "-T7" (top pair) and "+B7" / "-B7" (bottom pair), column 1..columns. Every hole
 *   of one rail line is joined along the whole length.
 * - Off-board pins of a part that is not pushed into the board (supply terminals, dev-board headers)
 *   are named "<partId>.<pin>", e.g. "bat.+" or "mcu.D2", and only connect through wires.
 */
export type HoleId = string;

export type PartKind =
  | "supply" // battery or USB power: pins "+" "-"; props.volts, optional props.ohms (internal resistance, default 0.1 Ω; a coin cell is ~50 Ω)
  | "wire" // jumper: pins "a" "b"; no props (ideal, 0 Ω)
  | "resistor" // pins "a" "b"; props.ohms
  | "led" // pins "anode" "cathode"; props.color (LED_COLORS index)
  | "button" // momentary push button: pins "a" "b"; props.pressed 0 | 1
  | "switch" // slide switch: pins "a" "b"; props.closed 0 | 1
  | "potentiometer" // pins "a" "wiper" "b"; props.ohms (end to end), props.turn 0..1 (wiper from a to b)
  | "buzzer" // pins "+" "-"; sounds when current flows + → -
  | "mcu"; // dev board (ESP32 / Arduino style): pins "3V3" "GND" "D2" "D4" "D5" "A0"; driven by `pinModes`

export const PART_PINS: Readonly<Record<PartKind, readonly string[]>> = {
  supply: ["+", "-"],
  wire: ["a", "b"],
  resistor: ["a", "b"],
  led: ["anode", "cathode"],
  button: ["a", "b"],
  switch: ["a", "b"],
  potentiometer: ["a", "wiper", "b"],
  buzzer: ["+", "-"],
  mcu: ["3V3", "GND", "D2", "D4", "D5", "A0"],
};

/** LED colour index → forward voltage (V) at rated current. */
export const LED_COLORS = [
  { name: "red", forwardVolts: 2.0 },
  { name: "yellow", forwardVolts: 2.1 },
  { name: "green", forwardVolts: 2.2 },
  { name: "blue", forwardVolts: 3.0 },
] as const;

/** Current (A) at which an LED is at full brightness, and above which it burns out. */
export const LED_RATED_AMPS = 0.02;
export const LED_BURN_AMPS = 0.04;

/** Supply current (A) above which the circuit counts as a short. */
export const SHORT_AMPS = 1;

export interface Part {
  id: string;
  kind: PartKind;
  /** Where each pin sits; null while the part is held or a leg is not placed yet. */
  pins: Record<string, HoleId | null>;
  props: Record<string, number>;
}

export interface Build {
  parts: Part[];
}

/** Breadboard size. Lessons use `columns` 10–30; rails can be hidden on early lessons. */
export interface BoardLayout {
  columns: number;
  rails: boolean;
}

/** Microcontroller pin state for one instant, set by the lesson's program (chapter 3). */
export type PinMode =
  | { mode: "output"; level: 0 | 1 } // drives 3.3 V or 0 V
  | { mode: "pwm"; duty: number } // 0..1, simulated as average voltage
  | { mode: "input"; pull?: "up" | "down" }; // high impedance (with optional internal pull resistor)

export type PartState =
  | "ok" // conducting normally (LED lit, buzzer on)
  | "off" // part fully placed, no current (open loop, switch open, not enough voltage)
  | "reversed" // polarised part placed backwards (LED, buzzer)
  | "burnt" // LED over LED_BURN_AMPS
  | "unplaced"; // a pin is still null

export interface PartResult {
  /** Signed current through the part, first pin → second pin. */
  current: number;
  /** Voltage first pin minus second pin. */
  voltage: number;
  state: PartState;
  /** Potentiometer only: signed current from the wiper to the last pin (`current` runs first pin → wiper). */
  onward?: number;
  /** LED only: 0..1, current / LED_RATED_AMPS clamped. */
  brightness?: number;
}

export type Fault =
  /** No closed loop through these parts; `gap` holds the two holes nearest the break, when known. */
  | { kind: "open"; partIds: string[]; gap?: [HoleId, HoleId] }
  /** A supply's + and - are joined through (almost) no resistance. */
  | { kind: "short"; supplyId: string; path: HoleId[] }
  | { kind: "reversed"; partId: string }
  | { kind: "overcurrent"; partId: string; current: number }
  /** An input pin connected to nothing that sets its level. */
  | { kind: "floating"; partId: string; pin: string };

export interface SimResult {
  /** Holes that are electrically joined (strips, rails, wires), each net listed once. */
  nets: HoleId[][];
  parts: Record<string, PartResult>;
  faults: Fault[];
  /** Level an mcu input pin reads (0 | 1), or 0..1023 for "A0". */
  reads: Record<string, number>;
}

export interface SimulateOptions {
  /** Pin modes for every mcu part, keyed by "<partId>.<pin>". */
  pinModes?: Record<string, PinMode>;
  /** false: LEDs never burn out, so the result is the instant before one does (the surge a board plays first). */
  burn?: boolean;
}

export type Simulate = (build: Build, layout: BoardLayout, options?: SimulateOptions) => SimResult;
