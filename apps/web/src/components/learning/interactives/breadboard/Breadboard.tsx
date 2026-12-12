/**
 * `breadboard` lesson board (Electronics course).
 *
 * - Stage 1: a preset loop (`fixed.anchorScene`, default 1); its closing wire swings into place and
 *   the loop runs. No numbers or signs.
 * - Stage 2: the workbench, starting from `fixed.scene` (default 0) with a tray of at most two kinds
 *   (`fixed.trayA` / `fixed.trayB`) and the wire tool (`fixed.wires`). A `power` control (toggle,
 *   0 = off, 1 = on) drives Power; without one the workbench shows its own switch. Controls named
 *   after a part property (`ohms`, `color`, `volts`, `closed`, `pressed`, `turn`) set it on every
 *   part of that kind, so a lesson never exposes more than two variables.
 * - Stage 3: "which board lights?" — two or three preset boards (`target.sceneA`…`sceneC`) picked by
 *   multiple choice (or by tapping a board); after the check every board powers up, so the miss is
 *   drawn on the picked board itself (its gap, reversed legs, short or smoke).
 * - Stage 4: the board that lights, powered, with its values.
 *
 * Scene numbers and their meaning: `scenes.ts`.
 */
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ModuleSpec } from "@versado/core";
import { simulate, type Build, type Part, type SimResult } from "@/lib/circuit";
import { INK, SEAM } from "../../bands";
import { span, Tag } from "../board-kit";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "../types";
import { geometry, P, suppliesOf, type PlaceableKind } from "./geometry";
import { BenchStyles, Faults, FlowDots, GlowDefs, LiveStrips, Parts, Plate, Supplies, useReducedMotion } from "./layers";
import { faultMarks, flows, liveHoles } from "./marks";
import { describeBuild } from "./describe";
import { gateScenes, KIND_CODES, scene, type Expect } from "./scenes";
import { BENCH_H, BENCH_W, Workbench } from "./Workbench";

const LETTERS = ["a", "b", "c"] as const;

/** Part property each control name sets, by part kind. */
const PROP_CONTROLS: Readonly<Record<string, Part["kind"]>> = {
  ohms: "resistor",
  color: "led",
  volts: "supply",
  closed: "switch",
  pressed: "button",
  turn: "potentiometer",
};

/** Apply control values (`ohms`, `color`, …) to every part of the matching kind. */
export function applyControls(build: Build, values: Values): Build {
  const entries = Object.entries(values).filter(([name]) => name in PROP_CONTROLS);
  if (entries.length === 0) return build;
  return {
    parts: build.parts.map((p) => {
      const props = { ...p.props };
      let changed = false;
      for (const [name, v] of entries)
        if (PROP_CONTROLS[name] === p.kind) {
          props[name] = v;
          changed = true;
        }
      return changed ? { ...p, props } : p;
    }),
  };
}

/** Tray kinds named by the spec (`fixed.trayA` / `fixed.trayB`), at most two. */
export function trayOf(fixed: Record<string, number>): PlaceableKind[] {
  const kinds = [fixed.trayA, fixed.trayB]
    .filter((v): v is number => v !== undefined)
    .map((v) => KIND_CODES[v])
    .filter((k): k is PlaceableKind => !!k);
  return [...new Set(kinds)].slice(0, 2);
}

/** Named miss of a gate board: what is wrong with the board the learner picked. */
export function missOf(expect: Expect): Verdict["kind"] {
  return expect === "reversed" ? "reversed" : expect === "burnt" ? "burnt" : expect === "short" ? "short" : "open";
}

function predictionControls(_spec: ModuleSpec, target: Values): ControlDef[] {
  const n = gateScenes(target).length;
  if (n < 2) return [];
  const choices = Array.from({ length: n }, (_, i) => i);
  return [
    {
      variableName: "answer",
      label: "Board",
      min: 0,
      max: n - 1,
      step: 1,
      colorToken: "amber",
      choices,
      choiceLabels: Object.fromEntries(choices.map((i) => [i, `lesson.choice.breadboard.${LETTERS[i]}`])),
    },
  ];
}

function evaluate(values: Values, target: Values): Verdict {
  const picked = values.answer;
  const truth = target.answer ?? 0;
  if (picked === undefined || !Number.isFinite(picked)) return { correct: false, delta: 0 };
  if (picked === truth) return { correct: true, delta: 0 };
  const id = gateScenes(target)[picked];
  return { correct: false, delta: picked - truth, kind: missOf(scene(id).expect) };
}

function Board({ spec, stage, values, target, verdict, anchorT, input }: BoardProps) {
  const fixed = spec.stage2Exploration.fixed ?? {};
  const gate = gateScenes(target);
  if (stage === 1) return <Anchor sceneId={fixed.anchorScene ?? 1} t={anchorT} label={spec.stage1Anchoring.caption} />;
  if (stage === 3 && gate.length >= 2) {
    const canPick = !!input?.controls.some((c) => c.variableName === "answer");
    return (
      <Gate
        scenes={gate}
        picked={values.answer}
        powered={verdict !== null}
        onPick={canPick ? (i) => input!.onChange("answer", i) : undefined}
        label={spec.stage3Prediction.challengePrompt}
      />
    );
  }
  if (stage === 4 && gate.length >= 2) {
    const s = scene(gate[target.answer ?? 0]);
    return <Workbench layout={s.layout} build={applyControls(s.build, values)} powered label={spec.stage4Formalization.caption} />;
  }
  return <Bench key={JSON.stringify(fixed)} spec={spec} values={values} input={input} editable={stage === 2} />;
}

/** Stage 2: the editable bench. */
function Bench({ spec, values, input, editable }: { spec: ModuleSpec; values: Values; input: BoardProps["input"]; editable: boolean }) {
  const fixed = spec.stage2Exploration.fixed ?? {};
  const preset = useMemo(() => scene(fixed.scene ?? 0), [fixed.scene]);
  const layout = useMemo(
    () => ({ columns: fixed.columns ?? preset.layout.columns, rails: fixed.rails === undefined ? preset.layout.rails : fixed.rails === 1 }),
    [fixed.columns, fixed.rails, preset],
  );
  const [build, setBuild] = useState<Build>(preset.build);
  const [ownPower, setOwnPower] = useState(false);
  const powerControl = input?.controls.some((c) => c.variableName === "power") ?? false;
  const powered = powerControl || values.power !== undefined ? values.power === 1 : ownPower;
  return (
    <Workbench
      layout={layout}
      build={applyControls(build, values)}
      onBuildChange={editable ? setBuild : undefined}
      tray={trayOf(fixed)}
      wires={fixed.wires === 1}
      defaults={{ resistor: { ohms: fixed.ohms ?? 330 }, led: { color: fixed.ledColor ?? 0 } }}
      locked={preset.locked}
      powered={powered}
      onPowerChange={powerControl || values.power !== undefined ? undefined : setOwnPower}
      label={spec.stage2Exploration.prompt}
    />
  );
}

/** Stage 1: the loop closes and runs, silently. */
function Anchor({ sceneId, t, label }: { sceneId: number; t: number; label: string }) {
  const s = useMemo(() => scene(sceneId), [sceneId]);
  const swing = span(t, 0.1, 0.6);
  return (
    <Workbench
      layout={s.layout}
      build={s.build}
      powered={t >= 0.65}
      labels={false}
      loose={s.closing ? { wireId: s.closing, t: swing } : undefined}
      label={label}
    />
  );
}

/** One preset board drawn into a cell, cropped to what it uses. */
function Figure({ sceneId, powered, reduced }: { sceneId: number; powered: boolean; reduced: boolean }) {
  const s = useMemo(() => scene(sceneId), [sceneId]);
  const geo = useMemo(() => geometry(s.layout, s.build), [s]);
  const sim: SimResult | null = useMemo(() => (powered ? simulate(s.build, s.layout) : null), [powered, s]);
  // Crop: battery to the board's right edge, down to just past the lower of the battery and row e.
  const bottom = Math.max(geo.at("e1")!.y + 0.6 * P, ...suppliesOf(s.build).map((x) => x.box.y + x.box.h)) + 0.6 * P;
  const box = { x: 0, y: 0, w: geo.width, h: bottom };
  const clip = useId();
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet">
      <clipPath id={clip}>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
      <Plate geo={geo} />
      {sim && <LiveStrips geo={geo} holes={liveHoles(sim, s.build)} />}
      <Supplies build={s.build} labels />
      <Parts build={s.build} geo={geo} sim={sim} reduced={reduced} />
      {sim && <FlowDots flows={flows(sim, s.build, geo)} reduced={reduced} />}
      {sim && <Faults marks={faultMarks(sim, s.build, geo)} reduced={reduced} />}
      </g>
    </svg>
  );
}

/** Stage 3: two or three boards stacked full width, each cropped to its loop. */
export function Gate({
  scenes,
  picked,
  powered,
  onPick,
  label,
}: {
  scenes: number[];
  picked: number | undefined;
  powered: boolean;
  onPick?: (i: number) => void;
  label: string;
}) {
  const reduced = useReducedMotion();
  const { t } = useTranslation("learn");
  const n = scenes.length;
  const cols = 1;
  const rows = n;
  const gap = 8;
  const cw = (BENCH_W - gap) / cols;
  const ch = (BENCH_H - gap * (rows - 1)) / rows;
  return (
    <svg
      viewBox={`0 0 ${BENCH_W} ${BENCH_H}`}
      className="block h-auto w-full select-none"
      role="group"
      aria-label={label}
      style={{ fontFamily: "var(--font-sans)", fontVariantNumeric: "tabular-nums" }}
    >
      <BenchStyles />
      <GlowDefs />
      {scenes.map((id, i) => {
        const letter = LETTERS[i]!.toUpperCase();
        const x = (i % cols) * (cw + gap);
        const y = Math.floor(i / cols) * (ch + gap);
        const chosen = picked === i;
        return (
          <g
            key={i}
            data-gate-board={LETTERS[i]}
            data-picked={chosen || undefined}
            role="img"
            aria-label={t("breadboard.describe.board", { letter, parts: describeBuild(scene(id).build, t) })}
            onClick={onPick ? () => onPick(i) : undefined}
            style={onPick ? { cursor: "pointer" } : undefined}
          >
            <rect x={x + 0.5} y={y + 0.5} width={cw - 1} height={ch - 1} rx={6} fill="transparent" stroke={chosen ? INK : SEAM} strokeWidth={chosen ? 2 : 1} />
            <svg x={x + 6} y={y + 4} width={cw - 12} height={ch - 8}>
              <Figure sceneId={id} powered={powered} reduced={reduced} />
            </svg>
            {/* The letter sits under the battery, the one corner of a loop that is always empty. */}
            <Tag x={x + 12} y={y + ch - 12} anchor="start" color={chosen ? INK : "var(--color-gb-mute)"}>
              {letter}
            </Tag>
          </g>
        );
      })}
    </svg>
  );
}

export const breadboard: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    if (stage === 3) return {};
    if (stage === 4) return { answer: target.answer ?? 0 };
    return Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls,
  solve: (target) => ({ answer: target.answer ?? 0 }),
  evaluate,
  // The miss is drawn on the picked board (gap, reversed legs, short, smoke); there is no number.
  formatDelta: () => "",
};
