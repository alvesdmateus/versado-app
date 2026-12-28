import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, SegmentedControl } from "@versado/ui";
import { bandColor, bandFill, GROUND, INK, missFill, MUTE, PANEL, PEG, signed } from "../../bands";
import { sceneLabel, Svg, Tag, useSettle } from "../board-kit";
import { DragArea } from "../rail";
import type { BoardProps } from "../types";
import { boxOf, cubes, largestOf, layersLeftOut } from "./model";
import { ANGLED, clampOrbit, edges, frameOf, ORBIT, outline, path, projector, TOP, type Dims, type Frame, type Project, type Pt } from "./projection";
import { BAND, LABEL_SIZE, ToolsRoom } from "./SolidStill";

/** How far one press of an arrow button turns the solid: six presses from one limit to the other. */
const NUDGE = 11;
/** Degrees per board unit: the front corner keeps close to the finger that pulls it. */
const PULL = 0.4;

const upTo = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);

/**
 * Pegs of the floor around the solid: they turn with it, so the learner sees which way it was turned.
 * None stands beside a measure, where it would read as a decimal point.
 */
function Floor({ at, box, frame, clear }: { at: Project; box: Dims; frame: Frame; clear: Pt[] }) {
  const pegs = upTo(box.w + 5).flatMap((i) => upTo(box.d + 5).map((j) => at(i - 2, j - 2, 0)));
  return (
    <g aria-hidden>
      {pegs
        .filter((p) => p.x > 4 && p.x < frame.width - 4 && p.y > 4 && p.y < frame.height - 34 && !clear.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < 20))
        .map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={1.6} fill={PEG} />
        ))}
    </g>
  );
}

/** The two sides in view between two heights: one layer, or several. */
const sidesBetween = (at: Project, { w, d }: Dims, low: number, high: number): Pt[] => [
  at(0, d, low),
  at(w, d, low),
  at(w, 0, low),
  at(w, 0, high),
  at(w, d, high),
  at(0, d, high),
];

function Solid({ at, box }: { at: Project; box: Dims }) {
  const { w, d, h } = box;
  const face = (points: Pt[], fill: string) => (
    <>
      <path d={path(points)} fill={PANEL} />
      <path d={path(points)} fill={fill} />
    </>
  );
  /** Joints between neighbouring cubes, lighter than the lines between layers. */
  const joints = [
    ...upTo(w - 1).map((i) => [at(i + 1, d, 0), at(i + 1, d, h), at(i + 1, 0, h)]),
    ...upTo(d - 1).map((j) => [at(w, j + 1, 0), at(w, j + 1, h), at(0, j + 1, h)]),
  ];
  const layers = upTo(h - 1).map((k) => [at(0, d, k + 1), at(w, d, k + 1), at(w, 0, k + 1)]);
  const lines = (all: Pt[][]) => all.map((points) => path(points, false)).join("");
  return (
    <g strokeLinejoin="round" strokeLinecap="round" data-solid>
      {face([at(0, d, 0), at(w, d, 0), at(w, d, h), at(0, d, h)], bandFill(BAND.w, 16))}
      {face([at(w, d, 0), at(w, 0, 0), at(w, 0, h), at(w, d, h)], bandFill(BAND.d, 18))}
      {face([at(0, 0, h), at(w, 0, h), at(w, d, h), at(0, d, h)], bandFill(BAND.h, 9))}
      <path d={lines(joints)} fill="none" stroke={MUTE} strokeWidth={1.1} />
      <path d={lines(layers)} fill="none" stroke={INK} strokeWidth={1.8} data-layer-lines={h - 1} />
      <path d={path(outline(at, box))} fill="none" stroke={INK} strokeWidth={2} />
      <path d={lines([[at(0, d, h), at(w, d, h), at(w, 0, h)], [at(w, d, 0), at(w, d, h)]])} fill="none" stroke={INK} strokeWidth={2} />
    </g>
  );
}

/** The lowest layers, which an answer left out: they lose their solid lines, so only dashes are left of them. */
function LeftOut({ at, box, layers }: { at: Project; box: Dims; layers: number }) {
  const { w, d } = box;
  const region = path(sidesBetween(at, box, 0, layers));
  const between = upTo(layers - 1).map((k) => path([at(0, d, k + 1), at(w, d, k + 1), at(w, 0, k + 1)], false));
  return (
    <g strokeLinejoin="round" data-missed={layers}>
      <path d={region} fill={GROUND} stroke={GROUND} strokeWidth={4} />
      <path className="gb-march" d={`${region}${between.join("")}${path([at(w, d, 0), at(w, d, layers)], false)}`} fill={missFill(16)} stroke={INK} strokeWidth={2.5} strokeDasharray="6 4" />
    </g>
  );
}

/**
 * A box of cubes that can be seen from above or from its corner, and turned. The view belongs to the learner: it
 * moves only when they move it, and it is never part of an answer. Downloaded when a lesson needs it (`index.tsx`).
 */
export default function SolidBoard({ spec, stage, values, target, verdict, changed, guide, input }: BoardProps) {
  const { t } = useTranslation("learn");
  const fromAbove = spec.stage2Exploration.fixed?.top === 1;
  const [top, setTop] = useState(fromAbove);
  const [orbit, setOrbit] = useState(ANGLED.orbit);
  const held = useRef({ x: 0, orbit });
  const [turn, lift] = useSettle(top ? [TOP.orbit, TOP.elevation] : [orbit, ANGLED.elevation]) as [number, number];

  const box = boxOf(spec, stage, values, target);
  const { w, d, h } = box;
  const frame = frameOf(largestOf(spec, target));
  const at = projector({ orbit: turn, elevation: lift }, box, frame);

  const look = (above: boolean, degrees = orbit) => {
    setTop(above);
    setOrbit(clampOrbit(degrees));
    input?.onExplore?.();
  };
  const turnTo = (degrees: number) => {
    if (clampOrbit(degrees) !== orbit) look(false, degrees);
  };

  const guided = guide != null;
  const missed = stage === 3 && !guided && verdict !== null && !verdict.correct;
  const revealed = stage === 4 || (stage === 3 && !guided && !!verdict?.correct);
  const skipped = missed ? layersLeftOut(box, values.total) : 0;
  /** A demonstration counts layer after layer, from the floor up. */
  const counted = guided ? Math.min(h, Math.floor(guide * h + 1e-6)) : revealed ? h : 0;
  const layerByLayer = upTo(counted).map(() => w * d).join(" + ");
  const yours = t("solid.yourTotal", { n: values.total ?? "?" });
  const result =
    counted > 0
      ? counted === h && h > 1
        ? `${layerByLayer} = ${cubes(box)}`
        : layerByLayer
      : stage === 3 && !guided
        ? missed && skipped === 0
          ? `${yours} (${signed(verdict.delta)})`
          : yours
        : "";

  /** An edge takes its letter only at the end, and only when the lesson's formula writes that letter. */
  const lettered = (side: keyof Dims) => stage === 4 && spec.stage4Formalization.colorMapping.some((m) => m.symbol === side);
  const name = (side: keyof Dims) => (lettered(side) ? `${side} = ${box[side]}` : String(box[side]));
  const view = top ? t("solid.fromTop", { w, d }) : t("solid.fromCorner", { count: h, w, d });
  const step = "flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-gb-seam text-gb-ink transition-colors hover:border-gb-mute active:bg-gb-seam/60 disabled:opacity-35";

  const measures = edges(at, box, name, LABEL_SIZE);

  return (
    <>
      <Svg width={frame.width} height={frame.height} label={stage === 1 ? sceneLabel(spec, stage) : t("solid.box", { w, d, h })} anchoring={stage === 1}>
        <Floor at={at} box={box} frame={frame} clear={measures.map((e) => e.label)} />
        <Solid at={at} box={box} />
        {skipped > 0 && <LeftOut at={at} box={box} layers={skipped} />}
        {guided && counted > 0 && <path d={path(sidesBetween(at, box, counted - 1, counted))} fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" />}

        {measures.map((e) => {
          // From above the height is a point: it has no edge to carry a label.
          if (e.name === "h" && top) return null;
          return (
            <g key={e.name}>
              <line
                key={changed?.name === e.name ? changed.tick : 0}
                className="gb-pulse"
                x1={e.from.x}
                y1={e.from.y}
                x2={e.to.x}
                y2={e.to.y}
                stroke={bandColor(BAND[e.name])}
                strokeWidth={4.5}
                strokeLinecap="round"
              />
              {[e.from, e.to].map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={4} fill={INK} />
              ))}
              <Tag x={e.label.x} y={e.label.y + LABEL_SIZE * 0.36} size={LABEL_SIZE} color={bandColor(BAND[e.name])}>
                {name(e.name)}
              </Tag>
            </g>
          );
        })}

        {skipped > 0 && (
          <Tag x={frame.cx} y={frame.height - 27} size={15}>
            {t("pictures.missingPiece", { n: skipped * w * d })}
          </Tag>
        )}
        {result && (
          <g data-burst={revealed || undefined}>
            <Tag x={frame.cx} y={frame.height - 8} size={15} color={stage === 3 && !missed && !revealed && !guided ? MUTE : INK}>
              {result}
            </Tag>
          </g>
        )}

        {!top && stage !== 1 && (
          <DragArea
            onStart={(p) => (held.current = { x: p.x, orbit })}
            onDrag={(p) => turnTo(held.current.orbit - (p.x - held.current.x) * PULL)}
          >
            <path d={path(outline(at, box))} fill="transparent" data-turn />
          </DragArea>
        )}
      </Svg>

      {/* What this view shows, said again when it changes. While predicting it holds only what can be seen. */}
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {stage === 1 ? "" : `${view}${revealed ? ` ${t("solid.inAll", { n: cubes(box) })}` : ""}`}
      </p>

      <ToolsRoom hidden={stage === 1}>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label={t("solid.view")}
            className="min-w-0 flex-1"
            options={[
              { value: "top", label: t("solid.top") },
              { value: "angled", label: t("solid.angled") },
            ]}
            value={top ? "top" : "angled"}
            onChange={(v) => look(v === "top")}
          />
          <Button variant="secondary" size="sm" className="shrink-0 px-2" onClick={() => look(fromAbove, ANGLED.orbit)}>
            {t("solid.reset")}
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {/* The thumb moves the way the front corner does. A larger orbit swings that corner left, so the track runs right to left. */}
          <button type="button" className={step} disabled={top || orbit >= ORBIT.max} onClick={() => turnTo(orbit + NUDGE)} aria-label={t("solid.turnLeft")}>
            <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
          </button>
          <input
            type="range"
            dir="rtl"
            className="gb-range"
            min={ORBIT.min}
            max={ORBIT.max}
            value={orbit}
            disabled={top}
            onChange={(e) => turnTo(Number(e.target.value))}
            aria-label={t("solid.turn")}
            aria-valuetext={`${orbit}°`}
            style={{ ["--band" as string]: bandColor("slate"), ["--fill" as string]: "0%" }}
          />
          <button type="button" className={step} disabled={top || orbit <= ORBIT.min} onClick={() => turnTo(orbit - NUDGE)} aria-label={t("solid.turnRight")}>
            <ChevronRight className="h-5 w-5" strokeWidth={2.5} />
          </button>
        </div>
      </ToolsRoom>
    </>
  );
}
