/**
 * A tiny model of the Python the early programming boards run: assignments of a literal, a name,
 * or a name plus a literal, and print. Boards build programs from a lesson's numbers, show their
 * lines, and step through them; the same model computes the truth a prediction is checked against.
 */

export type Expr = { lit: number } | { ref: string; plus?: number };
export type Stmt = { assign: string; expr: Expr } | { print: string[] } | { blank: true };

export interface Frame {
  /** Every box's value after the executed lines (absent = never assigned). */
  env: Record<string, number>;
  /** What print showed, once the print line ran. */
  out: number[] | null;
  /** The value a box lost on the last executed line (it falls out of the box). */
  lost: { name: string; value: number } | null;
  /** Index of the line that read a box nothing was put in yet: Python stops there with a NameError. */
  error?: number;
}

export function isAssign(s: Stmt | undefined): s is { assign: string; expr: Expr } {
  return !!s && "assign" in s;
}

/** The boxes a line reads. */
function reads(s: Stmt): string[] {
  if (isAssign(s)) return "ref" in s.expr ? [s.expr.ref] : [];
  return "print" in s ? s.print : [];
}

/** Run the first `steps` statements, or as far as they get. */
export function runTo(prog: Stmt[], steps: number): Frame {
  const env: Record<string, number> = {};
  let out: number[] | null = null;
  let lost: Frame["lost"] = null;
  const n = Math.max(0, Math.min(prog.length, Math.floor(steps)));
  for (let i = 0; i < n; i++) {
    const s = prog[i]!;
    lost = null;
    if (reads(s).some((name) => env[name] === undefined)) return { env, out: null, lost: null, error: i };
    if (isAssign(s)) {
      const v = "lit" in s.expr ? s.expr.lit : (env[s.expr.ref] ?? 0) + (s.expr.plus ?? 0);
      const old = env[s.assign];
      if (old !== undefined && old !== v) lost = { name: s.assign, value: old };
      env[s.assign] = v;
    } else if ("print" in s) {
      out = s.print.map((name) => env[name] ?? 0);
    }
  }
  return { env, out, lost };
}

/** The full program's printout. */
export function output(prog: Stmt[]): number[] {
  return runTo(prog, prog.length).out ?? [];
}

/** A span of a code line, with what it is so the board can colour and place it. */
export interface Span {
  text: string;
  kind: "name" | "lit" | "op" | "word";
  /** Character offset of the span in its line (monospace: x = left + col · charWidth). */
  col: number;
}

/** A statement as Python source, split into spans. */
export function spans(s: Stmt): Span[] {
  const parts: Omit<Span, "col">[] = [];
  if (isAssign(s)) {
    parts.push({ text: s.assign, kind: "name" }, { text: " = ", kind: "op" });
    if ("lit" in s.expr) parts.push({ text: String(s.expr.lit), kind: "lit" });
    else {
      parts.push({ text: s.expr.ref, kind: "name" });
      if (s.expr.plus !== undefined) parts.push({ text: " + ", kind: "op" }, { text: String(s.expr.plus), kind: "lit" });
    }
  } else if ("print" in s) {
    parts.push({ text: "print", kind: "word" }, { text: "(", kind: "op" });
    s.print.forEach((name, i) => {
      if (i > 0) parts.push({ text: ", ", kind: "op" });
      parts.push({ text: name, kind: "name" });
    });
    parts.push({ text: ")", kind: "op" });
  }
  let col = 0;
  return parts.map((p) => {
    const span = { ...p, col };
    col += p.text.length;
    return span;
  });
}

export function lineText(s: Stmt): string {
  return spans(s)
    .map((p) => p.text)
    .join("");
}

/** Boxes a program uses, in order of first assignment. */
export function names(prog: Stmt[]): string[] {
  const out: string[] = [];
  for (const s of prog) if (isAssign(s) && !out.includes(s.assign)) out.push(s.assign);
  return out;
}

export const lit = (n: number): Expr => ({ lit: n });
export const ref = (name: string, plus?: number): Expr => (plus === undefined ? { ref: name } : { ref: name, plus });
export const set = (name: string, expr: Expr): Stmt => ({ assign: name, expr });
export const print = (...ns: string[]): Stmt => ({ print: ns });
/** An empty slot the learner still has to fill (drawn as a dashed line, runs as nothing). */
export const blank = (): Stmt => ({ blank: true });
export const isBlank = (s: Stmt | undefined): boolean => !!s && "blank" in s;
