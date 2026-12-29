import { afterAll, describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import i18n from "@/i18n";
import { lineText, output, print, ref, runTo, set, lit } from "./program";
import { COPY, divergeLine, divergeWrite, modeOf, nameBox, options, program, SWAP, SWAP_LINES, trayValues, UPDATE, WORDS } from "./NameBox";
import { diagnose, ERROR, JOIN, resultLabel, resultOf, SUM, valueKinds } from "./ValueKinds";
import type { BoardProps, ControlDef, InteractiveDefinition, Values } from "./types";
import { Formula } from "../controls";
import { diagnosis } from "../diagnosis";

// Runtime import keeps API source outside the web compiler's rootDir.
const contentPath = "../../../../../api/src/content/programming";
type Lesson = { id: string; interactive: string; spec: ModuleSpec };
const { valuesModules } = (await import(contentPath)) as { valuesModules: Lesson[] };
const DEFS: Record<string, InteractiveDefinition> = { "name-box": nameBox, "value-kinds": valueKinds };

const render = (def: InteractiveDefinition, spec: ModuleSpec, stage: ModuleStage, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(def.Board, {
      spec,
      stage,
      values: def.initialValues(spec, stage, spec.stage3Prediction.target),
      target: spec.stage3Prediction.target,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    })
  );

/** Every prediction in a lesson: the gate, each practice item the learner answers, and the review. */
const tasksOf = (spec: ModuleSpec): { name: string; target: Values; locked: string[] }[] => [
  { name: "gate", target: spec.stage3Prediction.target, locked: [] },
  ...(spec.practice?.items ?? [])
    .map((item, i) => ({ name: `practice ${i + 1}`, target: item.target as Values, locked: item.presetControls ?? [], fade: item.fade }))
    .filter((item) => item.fade !== "guided"),
  { name: "review", target: spec.retentionHooks.reviewTarget, locked: [] },
];

const steps = (c: ControlDef) => c.choices ?? Array.from({ length: (c.max - c.min) / c.step + 1 }, (_, i) => c.min + i * c.step);

/** Every wrong answer the learner can commit to a task, with the text it gets. */
function missesOf(def: InteractiveDefinition, spec: ModuleSpec, { target, locked }: { target: Values; locked: string[] }) {
  const answer = def.solve(target, spec);
  const { tolerance, adaptiveFeedback } = spec.stage3Prediction;
  return def
    .predictionControls(spec, target)
    .reduce<Values[]>(
      (all, c) => all.flatMap((v) => (locked.includes(c.variableName) ? [answer[c.variableName]!] : steps(c)).map((x) => ({ ...v, [c.variableName]: x }))),
      [{}]
    )
    .map((values) => ({ values, verdict: def.evaluate(values, target, tolerance, spec) }))
    .filter(({ verdict }) => !verdict.correct)
    .map(({ values, verdict }) => ({ values, text: diagnosis(adaptiveFeedback, verdict) }));
}

describe("program model", () => {
  it("runs assignments in order and reports the value an overwrite knocked out", () => {
    const prog = [set("x", lit(3)), set("x", lit(8)), print("x")];
    expect(runTo(prog, 1)).toEqual({ env: { x: 3 }, out: null, lost: null });
    expect(runTo(prog, 2).lost).toEqual({ name: "x", value: 3 });
    expect(output(prog)).toEqual([8]);
  });

  it("reads a box before storing back into it, and copies values, not links", () => {
    expect(output([set("x", lit(5)), set("x", ref("x", 3)), set("x", ref("x", 3)), print("x")])).toEqual([11]);
    expect(output([set("a", lit(4)), set("b", ref("a")), set("a", lit(9)), print("b")])).toEqual([4]);
  });

  it("prints Python source", () => {
    expect(lineText(set("x", ref("x", 2)))).toBe("x = x + 2");
    expect(lineText(print("a", "b"))).toBe("print(a, b)");
  });
});

describe("name-box", () => {
  it("loses a value without a spare box and swaps with one", () => {
    expect(output(program(SWAP, { a: 2, b: 7, spare: 0 }))).toEqual([7, 7]);
    expect(output(program(SWAP, { a: 2, b: 7, spare: 1 }))).toEqual([7, 2]);
  });

  it("offers exactly one line order that swaps", () => {
    const { spec } = valuesModules.find((l) => l.id === "py-swap-01")!;
    const target = { write: 1, a: 3, b: 6 };
    const judged = [[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]].map(([line3, line4]) => {
      const values = { line3: line3!, line4: line4! };
      const outlined = divergeWrite(SWAP, program(SWAP, { ...target, ...values }), target, values);
      return { ...nameBox.evaluate(values, target, 0, spec), outlined };
    });
    expect(judged.map((v) => v.correct)).toEqual([true, false, false, false, false, false]);
    // Wrong orders lose a value nobody saved, or read the spare box while it is empty: the outline is on that line.
    expect(judged.slice(1).map((v) => [v.kind, v.outlined])).toEqual([[undefined, 3], [undefined, 2], ["unset", 3], ["unset", 2], ["unset", 2]]);
  });

  it("writes code one statement per line, in the formulas and in the lines to put in order", () => {
    for (const { id, spec } of valuesModules) {
      const { formalExpression, colorMapping } = spec.stage4Formalization;
      // The dot is the maths lessons' multiplication sign, never a separator between lines of code.
      expect({ id, formalExpression }).toEqual({ id, formalExpression: expect.not.stringContaining("·") });
      for (const line of formalExpression.split("\n")) expect(line.match(/ = | → /g)).toHaveLength(1);
      const html = renderToStaticMarkup(createElement(Formula, { expression: formalExpression, mapping: colorMapping }));
      expect(html.includes("whitespace-pre-line")).toBe(formalExpression.includes("\n"));
      expect(html).not.toMatch(/aria-label="[^"]*\n/);
    }
    const { spec } = valuesModules.find((l) => l.id === "py-swap-01")!;
    const controls = nameBox.predictionControls(spec, { write: 1, a: 3, b: 6 });
    expect(controls).toHaveLength(2);
    for (const c of controls) expect([...c.optionLabels!].sort()).toEqual(["a = b", "b = t", "t = a"]);
    expect(controls[0]!.optionLabels).not.toEqual(SWAP_LINES.map(lineText));
  });

  it("stops at a line that reads an empty box", () => {
    const prog = [set("b", ref("t")), print("b")];
    expect(runTo(prog, 2)).toEqual({ env: {}, out: null, lost: null, error: 0 });
    expect(output(prog)).toEqual([]);
  });

  it("offers pieces that solve the goal, one of each, and never only the answer", () => {
    for (const { id, spec } of valuesModules.filter((l) => l.interactive === "name-box" && modeOf(l.spec) !== SWAP)) {
      for (const { target, locked, name } of tasksOf(spec).filter((x) => x.target.write === 1)) {
        const tray = trayValues(modeOf(spec), target);
        const answer = nameBox.solve(target, spec);
        const open = Object.keys(answer).filter((k) => !locked.includes(k));
        const spare = tray.filter((v) => !locked.some((k) => answer[k] === v)).length - open.length;
        expect({ id, name, whole: tray.every((v) => Number.isInteger(v) && v >= 0), spare: spare >= 1 && spare <= 3 }).toEqual({ id, name, whole: true, spare: true });
        // Each piece exists once, so the answer cannot need the same one twice.
        expect(new Set(Object.values(answer)).size).toBe(Object.keys(answer).length);
      }
    }
  });

  it("draws a blank for each open piece and none for a value the task set", () => {
    const { spec } = valuesModules.find((l) => l.id === "py-variable-01")!;
    const target = { write: 1, first: 7, goal: 5 };
    const controls = nameBox.predictionControls(spec, target);
    const draw = (values: Values, given: string[]) =>
      [...render(nameBox, spec, 3, { target, values, input: { controls, locked: given, given, onChange: () => {} } }).matchAll(/data-slot="(\w+)"/g)].map((m) => m[1]);
    expect(draw({}, [])).toEqual(["first", "second"]);
    expect(draw({ first: 7 }, ["first"])).toEqual(["second"]);
  });

  it("builds every wrong option from a named misconception, with unique values", () => {
    for (const [mode, target] of [
      [0, { first: 3, second: 8 }],
      [UPDATE, { start: 5, add: 3 }],
      [COPY, { first: 4, later: 9 }],
      [SWAP, { a: 2, b: 7, spare: 0 }],
      [SWAP, { a: 5, b: 1, spare: 1 }],
    ] as const) {
      const opts = options(mode as 0, target);
      expect(new Set(opts.map((o) => o.value)).size).toBe(opts.length);
      expect(opts.filter((o) => !o.kind)).toHaveLength(1);
    }
    expect(options(UPDATE, { start: 5, add: 3 }).map((o) => o.value)).toEqual([5, 8, 11, WORDS]);
  });

  it("names the line where a wrong model parts from the program", () => {
    expect(divergeLine(UPDATE, "once")).toBe(2);
    expect(divergeLine(COPY, "linked")).toBe(2);
    expect(divergeLine(SWAP, "unchanged", 1)).toBe(3);
    expect(divergeLine(0, undefined)).toBeNull();
    // Building the program instead of predicting it points at the same lines.
    const outlined = (values: Values) => divergeWrite(UPDATE, program(UPDATE, values), { write: 1, goal: 12 }, values);
    expect(outlined({ start: 9, add: 3 })).toBe(divergeLine(UPDATE, "once"));
    expect(outlined({ start: 0, add: 1 })).toBe(1);
  });

  it("only quotes values that are on the board, in the lesson, practice and review", () => {
    for (const { id, spec } of valuesModules.filter((l) => l.interactive === "name-box")) {
      const mode = modeOf(spec);
      for (const task of tasksOf(spec)) {
        const picks = task.target.write === 1 ? [] : options(mode, task.target).map((o) => o.label);
        for (const { values, text } of missesOf(nameBox, spec, task)) {
          const prog = program(mode, { ...task.target, ...values });
          const onBoard = [...prog.map((s, i) => `${lineText(s)} ${Object.values(runTo(prog, i + 1).env).join(" ")}`), ...output(prog), ...picks].join(" ").match(/\d+/g);
          // "line 2" names a line of the program, not a value.
          for (const n of text.replace(/lines? \d/gi, "").match(/\d+/g) ?? []) {
            expect({ id, task: task.name, values, text, n, shown: onBoard!.includes(n) }).toMatchObject({ shown: true });
          }
        }
      }
    }
  });

  it("cues a snap when the pointer runs an assignment and a tick otherwise", () => {
    const spec = valuesModules.find((l) => l.id === "py-variable-01")!.spec;
    expect(nameBox.cue!("step", 1, { step: 0 }, spec, 2)).toBe("snap");
    expect(nameBox.cue!("step", 3, { step: 2 }, spec, 2)).toBe("step");
    expect(nameBox.cue!("step", 1, { step: 2 }, spec, 2)).toBe("step");
    expect(nameBox.cue!("second", 4, {}, spec, 2)).toBe("place");
  });
});

describe("value-kinds", () => {
  it("adds numbers, joins text and refuses a mix", () => {
    expect(resultOf(0, 0)).toBe(SUM);
    expect(resultOf(1, 1)).toBe(JOIN);
    expect(resultOf(1, 0)).toBe(ERROR);
    expect(resultOf(0, 1)).toBe(ERROR);
  });

  it("names each wrong result", () => {
    expect(diagnose(SUM, JOIN)).toBe("numeric");
    expect(diagnose(ERROR, JOIN)).toBe("error");
    expect(diagnose(JOIN, ERROR)).toBe("joins");
    expect(diagnose(SUM, ERROR)).toBe("converts");
    expect(diagnose(JOIN, SUM)).toBe("text");
    expect(diagnose(JOIN, JOIN)).toBeUndefined();
  });

  it("explains every miss with the pieces on the board, in the lesson, practice and review", () => {
    const { spec } = valuesModules.find((l) => l.id === "py-types-01")!;
    const pieces: [RegExp, (aText: number, bText: number) => boolean][] = [
      [/two numbers/i, (a, b) => !a && !b],
      [/text tiles/i, (a, b) => !!a && !!b],
      [/a number and a text tile/i, (a, b) => a !== b],
      [/error/i, (a, b) => a !== b],
      [/never turns text into a number/i, (a, b) => a !== b],
    ];
    let seen = 0;
    for (const task of tasksOf(spec)) {
      for (const { values, text } of missesOf(valueKinds, spec, task)) {
        const { aText = 0, bText = 0 } = { ...task.target, ...values };
        const claims = pieces.filter(([words]) => words.test(text));
        expect({ task: task.name, values, text, claims: claims.length > 0 }).toMatchObject({ claims: true });
        for (const [, holds] of claims) expect({ task: task.name, values, text, fits: holds(aText, bText) }).toMatchObject({ fits: true });
        seen++;
      }
    }
    // Gate 2, practice 1 + 3 + 2, review 2.
    expect(seen).toBe(10);
  });
});

describe("value-kinds labels", () => {
  afterAll(() => i18n.changeLanguage("en"));

  it("keeps the goal on a row of its own, clear of TypeError", async () => {
    const { spec } = valuesModules.find((l) => l.id === "py-types-01")!;
    for (const language of ["en", "pt", "es", "fr", "de"]) {
      await i18n.changeLanguage(language);
      for (const { target, name } of tasksOf(spec).filter((t) => t.target.write === 1)) {
        const html = render(valueKinds, spec, 3, { target, values: valueKinds.solve(target, spec), guide: 1 }).replace(/&#x27;/g, "'");
        const texts = [...html.matchAll(/<text[^>]* y="([\d.]+)"[^>]*>(.*?)<\/text>/g)].map(([, y, text]) => ({ y: Number(y), text: text!.replace(/<[^>]+>/g, "") }));
        const { a = 0, b = 0, goal } = target;
        const words = goal === ERROR ? i18n.t("learn:code.goalError") : i18n.t("learn:code.goal", { value: resultLabel(goal as 0 | 1, a, b) });
        const note = texts.find(({ text }) => text === words);
        expect({ language, name, note: !!note }).toEqual({ language, name, note: true });
        if (goal === ERROR) expect(texts.some(({ text }) => text === "TypeError")).toBe(true);
        // 13-unit type: rows 20 apart never touch, however wide the words or the font.
        for (const other of texts) if (other !== note) expect(Math.abs(other.y - note!.y)).toBeGreaterThanOrEqual(20);
      }
    }
  });
});

describe("chapter 1 lessons against their boards", () => {
  for (const lesson of valuesModules) {
    const def = DEFS[lesson.interactive]!;
    const { spec } = lesson;
    const s3 = spec.stage3Prediction;

    it(`${lesson.id}: the answer is one of the options and checks as correct`, () => {
      for (const target of [s3.target, spec.retentionHooks.reviewTarget]) {
        const controls = def.predictionControls(spec, target);
        const answer = def.solve(target, spec);
        for (const c of controls) if (c.choices) expect(c.choices).toContain(answer[c.variableName]!);
        expect(def.evaluate(answer, target, s3.tolerance, spec).correct).toBe(true);
      }
    });

    it(`${lesson.id}: every wrong option is diagnosed with copy the lesson provides`, () => {
      const kinds = new Set(Object.keys(s3.adaptiveFeedback.byKind ?? {}));
      for (const target of [s3.target, spec.retentionHooks.reviewTarget]) {
        const [control] = def.predictionControls(spec, target);
        const truth = def.solve(target, spec)[control!.variableName];
        for (const choice of control!.choices ?? []) {
          if (choice === truth) continue;
          const verdict = def.evaluate({ [control!.variableName]: choice }, target, s3.tolerance, spec);
          expect(verdict.correct).toBe(false);
          expect(kinds.has(verdict.kind!)).toBe(true);
        }
      }
    });

    it(`${lesson.id}: every practice item is solvable with whole values in range`, () => {
      for (const item of spec.practice?.items ?? []) {
        const target = item.target as Values;
        const answer = def.solve(target, spec);
        expect(def.evaluate(answer, target, s3.tolerance, spec).correct).toBe(true);
        for (const c of def.predictionControls(spec, target)) {
          const v = answer[c.variableName]!;
          expect(Number.isInteger(v)).toBe(true);
          if (c.choices) expect(c.choices).toContain(v);
          else expect(v >= c.min && v <= c.max).toBe(true);
        }
        for (const name of item.presetControls ?? []) expect(name in answer).toBe(true);
      }
    });

    it(`${lesson.id}: draws every moment of stage 1 with valid sizes`, () => {
      for (let i = 0; i <= 200; i++) {
        const t = i / 200;
        const sizes = [...render(def, spec, 1, { anchorT: t }).matchAll(/ (width|height|r)="([^"]*)"/g)].filter(([, , size]) => !(parseFloat(size!) >= 0));
        expect({ t, sizes: sizes.map(([all]) => all) }).toEqual({ t, sizes: [] });
      }
    });

    it(`${lesson.id}: no practice item opens already solved`, () => {
      for (const { name, target, locked } of tasksOf(spec)) {
        const start = def.initialValues(spec, 3, target);
        for (const control of locked) start[control] = def.solve(target, spec)[control]!;
        expect({ name, correct: def.evaluate(start, target, s3.tolerance, spec).correct }).toEqual({ name, correct: false });
      }
    });

    it(`${lesson.id}: renders every stage without notation in stage 1`, () => {
      const anchor = render(def, spec, 1);
      expect(anchor).toContain("gb-anchoring");
      for (const stage of [2, 3, 4] as const) expect(render(def, spec, stage)).toContain("<svg");
      const solved = def.solve(s3.target, spec);
      expect(render(def, spec, 3, { values: solved, verdict: { correct: true, delta: 0 } })).toContain("<svg");
    });
  }
});
