import type { ModuleSpec } from "@versado/core";
import { bandColor, bandFill, clamp, fmt, INK, MISS, SEAM, signed } from "../bands";
import { Arrow, lerp, span, Svg, Tag, useSettle } from "./board-kit";
import { DragArea, PlaneHandle, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

const PI = Math.PI;
const TAU = 2 * PI;
const W = 340;
const H = 400;
const GUTTER = { bottom: 0 };
const EPS = 1e-8;

export const modeOf = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 0;
/** Signed shortest angular discrepancy; tangent's supporting line repeats every pi. */
export function angleDelta(actual: number, expected: number, period = TAU) {
  return ((actual - expected + period / 2) % period + period) % period - period / 2;
}

export function wallStrike(theta: number) {
  if (Math.abs(Math.cos(theta)) < EPS) return null;
  return Math.tan(theta);
}

function solve(target: Values): Values {
  return { ...target };
}

function angleControl(spec: ModuleSpec): ControlDef {
  const c = spec.stage2Exploration.controls.find((control) => control.variableName === "theta")!;
  return { variableName: "theta", label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken };
}

/** Mode 3: the area of the horizontal square, which a review may change. */
export const floorArea = (spec: ModuleSpec, target: Values) => target.horizontalArea ?? spec.stage2Exploration.fixed?.horizontalArea ?? 0.36;
/** The missing length up, the same down, its square read as a length, and the lengths subtracted. */
function lengthChoices(floor: number): number[] {
  const y = Math.sqrt(1 - floor);
  return [y, -y, 1 - floor, 1 - Math.sqrt(floor)].map((n) => Number(n.toFixed(4)));
}

function predictionControls(spec: ModuleSpec, target: Values): ControlDef[] {
  const mode = modeOf(spec);
  if (target.answer === undefined) return [angleControl(spec)];
  const area = mode === 3 && target.theta !== undefined;
  const choices = mode === 0 ? [PI / 2, PI, TAU, 90] : mode === 1 ? [0, 1, -1]
    : mode === 2 ? [1, Math.SQRT1_2, -1] : area ? [0.25, 0.5, 0.75, 1] : lengthChoices(floorArea(spec, target));
  const answer: ControlDef = {
    variableName: "answer", label: mode === 0 ? "s/r" : mode === 1 ? "x" : mode === 2 ? "tan θ" : area ? "y²" : "y",
    min: Math.min(...choices), max: Math.max(...choices), step: 0.01,
    // tan θ is ink on the board, which a control never is, so its choices are neutral.
    colorToken: mode === 0 ? "violet" : mode === 1 ? "blue" : mode === 2 ? "slate" : "emerald", choices,
    // Four short numbers fit one row, so a locked turn slider above them still leaves the board on screen.
    ...(choices.length === 4 ? { columns: 4 } : {}),
  };
  // The player presets and locks theta; the result choice is the only movable variable.
  return target.theta === undefined ? [answer] : [angleControl(spec), answer];
}

function evaluate(values: Values, target: Values, tolerance: number, spec?: ModuleSpec): Verdict {
  const mode = modeOf(spec);
  const answering = target.answer !== undefined;
  const picked = values[answering ? "answer" : "theta"];
  const truth = target[answering ? "answer" : "theta"]!;
  if (picked === undefined || !Number.isFinite(picked)) return { correct: false, delta: 0 };
  const delta = !answering && mode !== 0 ? angleDelta(picked, truth, mode === 2 ? PI : TAU) : picked - truth;
  const lockedDelta = answering && target.theta !== undefined
    ? values.theta === undefined ? Infinity : Math.abs(mode === 0 ? values.theta - target.theta : angleDelta(values.theta, target.theta, mode === 2 ? PI : TAU)) : 0;
  if (Math.abs(delta) <= tolerance + EPS && lockedDelta <= tolerance + EPS) return { correct: true, delta: 0 };
  const near = (n: number) => Math.abs(picked - n) <= Math.max(tolerance, 0.025);
  let kind: Verdict["kind"];
  if (mode === 0) {
    kind = near(90) || near(180) ? "degrees" : near(TAU) ? "fullTurn" : near(2) ? "diameter"
      // Three stick lengths almost reach the opposite edge, so this names a miss only where that edge is the goal.
      : near(3) && Math.abs(truth - PI) <= 0.025 ? "shortArc"
      : near(PI) && truth < PI ? "halfTurn" : undefined;
  } else if (mode === 1) {
    // A pick with the wall shadow's size (either sign) read the wrong beam, unless both shadows are the same size.
    const wall = target.theta === undefined ? NaN : Math.abs(Math.sin(target.theta));
    if (answering ? Math.abs(wall - Math.abs(Math.cos(target.theta!))) > 0.05 && Math.abs(picked) > EPS && near(Math.sign(picked) * wall)
      : Math.abs(angleDelta(picked, PI / 2 - truth)) <= Math.max(tolerance, 0.025)) kind = "swapped";
    else if (answering ? picked * truth < -EPS || (Math.abs(truth) < EPS && picked < 0) : Math.cos(picked) * Math.cos(truth) < -EPS || Math.sin(picked) * Math.sin(truth) < -EPS) kind = "sign";
    else kind = "unequal";
  } else if (mode === 2) {
    const expected = answering ? truth : wallStrike(truth);
    const actual = answering ? picked : wallStrike(picked);
    if (!answering && actual === null) kind = "upright";
    else if (actual !== null && expected !== null && actual * expected < -EPS) kind = "sign";
    else if (answering ? near(Math.SQRT1_2) : actual !== null && Math.abs(actual - Math.sin(truth)) <= 0.025) kind = "sineOnly";
    else kind = "height";
  } else if (target.theta !== undefined) {
    // Wall-square area with the turn locked: the floor square's own area and the whole box are named picks.
    const floor = Math.cos(target.theta) ** 2;
    kind = near(floor) ? "swapped" : near(1) ? "total" : near(Math.sqrt(truth)) ? "areaAsLength" : "linearRemainder";
  } else {
    // Missing length: a magnitude slip outranks direction, so 0.64 against -0.8 is still the area read as a side.
    kind = near(Math.sign(picked) * truth * truth) ? "areaAsLength"
      : picked * truth < 0 && near(-truth) ? "sign" : "linearRemainder";
  }
  return kind ? { correct: false, delta, kind } : { correct: false, delta };
}

/** Polyline arcs support full turns and the small diagnostic gap without SVG arc edge cases. */
function arc(cx: number, cy: number, radius: number, start: number, end: number) {
  const steps = Math.max(2, Math.ceil(Math.abs(end - start) * 24));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = lerp(start, end, i / steps);
    return `${cx + radius * Math.cos(a)},${cy - radius * Math.sin(a)}`;
  }).join(" ");
}

function Board({ spec, stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const mode = modeOf(spec);
  const fixed = spec.stage2Exploration.fixed ?? {};
  const anchoring = stage === 1;
  const guided = guide != null;
  const hidden = stage === 3 && verdict === null && !guided;
  const missed = stage === 3 && verdict !== null && !verdict.correct;
  const formal = stage === 4;
  const labels = !anchoring && !(guided && guide < 1);
  const areaQuestion = mode === 3 && stage >= 3 && target.theta !== undefined;
  const lengthQuestion = mode === 3 && stage >= 3 && !areaQuestion;
  const review = mode === 0 && target.answer === undefined && target.theta === spec.retentionHooks.reviewTarget?.theta && stage >= 3;
  const radius = review ? fixed.reviewRadius ?? 2 : fixed.radius ?? 1;
  const initial = spec.stage2Exploration.controls.find((c) => c.variableName === "theta")?.initial ?? PI / 4;
  const goalTheta = target.theta ?? Math.atan2(target.answer ?? 0.8, Math.sqrt(floorArea(spec, target)));
  const driven = anchoring ? mode === 0 ? 1 : lerp(-PI / 6, PI * 0.7, anchorT)
    : guided ? lerp(0, goalTheta, guide) : formal ? goalTheta : values.theta ?? initial;
  // Direct manipulation stays immediate; only the committed reveal settles.
  const [theta = driven] = useSettle([driven], stage === 3 && verdict !== null && !guided);
  const board = useBoardInput(anchoring || guided ? undefined : input, values);
  const blue = bandColor("blue");
  const emerald = bandColor("emerald");
  const violet = bandColor("violet");
  const slate = bandColor("slate");
  const cx = mode === 2 ? 132 : mode === 3 ? 146 : 160;
  const cy = mode === 2 ? 200 : mode === 3 ? 155 : 180;
  const r = mode === 2 ? 70 : mode === 3 ? 82 : 104;
  /** How many radii of tangent wall fit on the board; strikes beyond it show an off-board arrow. */
  const reach = 2.5;
  const x = lengthQuestion ? Math.sqrt(floorArea(spec, target)) : Math.cos(theta);
  const actualY = Math.sin(theta);
  const choice = guided ? lerp(0, target.answer ?? 0, guide) : formal ? target.answer : values.answer;
  // A guessed leg is deliberately independent of the circle: its square can leave an area gap.
  const y = lengthQuestion ? choice ?? 0 : areaQuestion && !hidden && choice !== undefined ? Math.sqrt(Math.max(0, choice)) : actualY;
  const px = cx + r * x;
  const py = cy - r * y;
  const showShadows = mode > 0 && !hidden;
  const strike = wallStrike(theta);
  const wallX = cx + r * (fixed.wallX ?? 1);
  const wallY = cy - r * clamp(strike ?? 0, -reach, reach);
  const pulse = changed?.tick ?? 0;
  const discrepancy = { stroke: MISS, strokeWidth: 2.5, strokeDasharray: "6 4", className: "gb-march" };
  const tagY = cy + 24;
  /** The up gap's tag beside its goal. A goal on the floor shares that spot with both shadows' lengths, so it steps aside. */
  const gapTagY = Math.abs(Math.sin(goalTheta)) > 0.2 ? -10 : actualY < -0.2 ? -26 : x < -0.2 && actualY > 0 ? 24 : -10;
  const xArea = x * x;
  const yArea = y * y;
  const gaugeX = 62;
  const gaugeY = 337;
  const gaugeW = 216;
  const gaugeH = 32;
  const goalHeight = wallStrike(goalTheta) ?? 0;
  // The tick's number would print over the strike's own once they meet, and the formal stage names the strike.
  const tickLabel = labels && !formal && (hidden || strike === null || Math.abs(strike - goalHeight) >= 0.25);
  // The ribbon's length rides outside its midpoint, except where that is the π or 0 tick: then inside the rim.
  const arcTagR = Math.abs(angleDelta(theta / 2, PI)) < 0.4 || theta / 2 < 0.3 ? r - 24 : r + 18;
  const symbol = (index: number, fallback: string) => spec.stage4Formalization.colorMapping[index]?.symbol ?? fallback;

  return (
    <Svg width={W} height={H} gutter={GUTTER} anchoring={anchoring}
      label={anchoring ? spec.stage1Anchoring.caption : stage === 2 ? spec.stage2Exploration.prompt : spec.stage3Prediction.challengePrompt}>
      <line x1={24} y1={cy} x2={W - 24} y2={cy} stroke={SEAM} strokeWidth={1.5} />
      <line x1={cx} y1={24} x2={cx} y2={mode === 3 ? 295 : H - 24} stroke={SEAM} strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={slate} strokeWidth={2} />
      {/* Static earlier radius makes the motion legible even in the reduced-motion final frame. */}
      {anchoring && mode !== 0 && <line x1={cx} y1={cy} x2={cx + r * Math.cos(-PI / 6)} y2={cy - r * Math.sin(-PI / 6)} stroke={violet} strokeWidth={2} strokeDasharray="3 3" opacity={0.45} />}
      {!lengthQuestion && <line x1={cx} y1={cy} x2={cx + r * Math.cos(theta)} y2={cy - r * Math.sin(theta)} stroke={mode === 0 ? blue : violet} strokeWidth={4} strokeLinecap="round" />}
      <circle cx={cx} cy={cy} r={4} fill={slate} />

      {mode === 0 && <g>
        {anchoring ? <polyline data-circle="bending-stick" points={Array.from({ length: 33 }, (_, i) => {
          const u = i / 32;
          const t = span(anchorT, 0.15, 0.85);
          return `${lerp(cx + r * u, cx + r * Math.cos(u), t)},${lerp(cy, cy - r * Math.sin(u), t)}`;
        }).join(" ")} fill="none" stroke={violet} strokeWidth={6} strokeLinecap="round" /> : !hidden && <g data-circle="ribbon">
          <polyline points={arc(cx, cy, r, 0, theta)} fill="none" stroke={violet} strokeWidth={6} strokeLinecap="round" />
          {Array.from({ length: Math.floor(Math.max(0, theta)) }, (_, i) => i + 1).map((a) => <line key={a} x1={cx + (r - 5) * Math.cos(a)} y1={cy - (r - 5) * Math.sin(a)} x2={cx + (r + 5) * Math.cos(a)} y2={cy - (r + 5) * Math.sin(a)} stroke={violet} strokeWidth={2} />)}
          {labels && <Tag x={cx + arcTagR * Math.cos(theta / 2)} y={cy - arcTagR * Math.sin(theta / 2) + (arcTagR < r ? 5 : 0)} color={violet}>{`${formal ? "s = " : ""}${fmt(radius * theta)}`}</Tag>}
        </g>}
        {labels && <Tag x={cx + r * Math.cos(theta) / 2} y={cy - r * Math.sin(theta) / 2 - 10} color={blue}>{`${formal ? "r = " : ""}${fmt(radius)}`}</Tag>}
        {labels && !hidden && <g data-circle="endpoint-ticks">
          <Tag x={cx - r - 20} y={cy + 5} color={violet}>π</Tag>
          <Tag x={cx + r + 12} y={cy + 20} color={violet} size={12}>0</Tag>
          <Tag x={cx + 25} y={cy + 30} color={violet}>{`${formal ? "θ = " : ""}${fmt(theta)}`}</Tag>
        </g>}
        {review && <g data-circle="review-distance">
          {/* 260 board units hold a rolled distance of 6 */}
          <line x1={170 - (radius * goalTheta * 130) / 6} x2={170 + (radius * goalTheta * 130) / 6} y1={340} y2={340} stroke={violet} strokeWidth={5} strokeLinecap="round" />
          {labels && <Tag x={170} y={329} color={violet}>{`s = ${fmt(radius * goalTheta)}`}</Tag>}
        </g>}
        {missed && <g data-circle="discrepancy">
          <polyline points={arc(cx, cy, r + 8, theta, target.theta ?? theta)} fill="none" {...discrepancy} />
          {target.answer !== undefined && <polyline points={arc(cx, cy, r + 8, 0, clamp(choice ?? 0, 0, TAU))} fill="none" {...discrepancy} />}
          <Tag x={cx} y={cy + r + 35} color={MISS}>{`Δ ${signed(verdict.delta)}`}</Tag>
        </g>}
      </g>}

      {showShadows && <g data-circle="shadows" key={`shadows-${pulse}`}>
        <line x1={px} x2={px} y1={cy} y2={py} stroke={slate} strokeWidth={1.5} strokeDasharray="3 3" />
        <line x1={cx} x2={px} y1={py} y2={py} stroke={slate} strokeWidth={1.5} strokeDasharray="3 3" />
        <Arrow x1={cx} y1={cy} x2={px} y2={cy} color={blue} width={5} head={10} />
        <Arrow x1={cx} y1={cy} x2={cx} y2={py} color={emerald} width={5} head={10} />
        {labels && <g data-circle="projection-lengths">
          {/* With the squares drawn on the legs (mode 3), lengths ride the dashed copies of the legs, outside the squares. */}
          <Tag x={cx + (px - cx) / 2} y={mode === 3 ? (py > cy ? cy - 10 : py - 8) : actualY < -0.2 ? cy - 10 : tagY} color={blue}>{formal && mode !== 3 ? `${symbol(mode === 2 ? 2 : 0, "cos θ")} = ${fmt(x)}` : fmt(x)}</Tag>
          <Tag x={mode === 3 ? px + 8 : x < 0 ? cx + 12 : cx - 12} y={(cy + py) / 2 + 4} color={emerald} anchor={mode === 3 || x < 0 ? "start" : "end"}>{formal && mode !== 3 ? `${symbol(1, "sin θ")} = ${fmt(y)}` : fmt(y)}</Tag>
        </g>}
      </g>}

      {mode === 1 && missed && <g data-circle="discrepancy">
        {/* Signed endpoint gaps, so equal magnitudes in the wrong quadrant still leave evidence. */}
        {/* Gaps sit below the angle readout (cy + 52); a shadow that already matches draws no gap. */}
        {target.answer === undefined ? <g>
          {Math.abs(x - Math.cos(goalTheta)) > 0.005 && <g>
            <line x1={px} y1={cy + 7} x2={cx + r * Math.cos(goalTheta)} y2={cy + 7} {...discrepancy} />
            <Tag x={cx + r * Math.cos(goalTheta)} y={cy + 76} color={MISS}>{`Δx ${signed(x - Math.cos(goalTheta))}`}</Tag>
          </g>}
          {Math.abs(Math.sin(theta) - Math.sin(goalTheta)) > 0.005 && <g>
            <line x1={cx + 7} y1={cy - r * Math.sin(theta)} x2={cx + 7} y2={cy - r * Math.sin(goalTheta)} {...discrepancy} />
            <Tag x={cx + 14} y={cy - r * Math.sin(goalTheta) + gapTagY} color={MISS} anchor="start">{`Δy ${signed(Math.sin(theta) - Math.sin(goalTheta))}`}</Tag>
          </g>}
        </g> : <g>
          <line x1={cx + r * target.answer} y1={cy + 66} x2={cx + r * (choice ?? 0)} y2={cy + 66} {...discrepancy} />
          <Tag x={cx + r * (choice ?? 0) / 2} y={cy + 86} color={MISS}>{`Δx ${signed(verdict.delta)}`}</Tag>
        </g>}
      </g>}

      {mode === 2 && <g>
        <line x1={wallX} x2={wallX} y1={cy - r * reach} y2={cy + r * reach} stroke={slate} strokeWidth={3} />
        {!hidden && <g data-circle="wall-strike">
          {strike === null ? <g data-circle="parallel">
            <line x1={cx} x2={cx} y1={cy - r * reach} y2={cy + r * reach} stroke={violet} strokeWidth={3} />
            {labels && <Tag x={(cx + wallX) / 2} y={cy - r * (reach - 0.3)} color={slate}>∥</Tag>}
            {labels && <Tag x={wallX + 14} y={cy - r * (reach - 0.6)} color={INK} anchor="start">∄</Tag>}
          </g> : <g>
            <line data-circle={Math.cos(theta) < 0 ? "backward-extension" : "forward-extension"} x1={cx} y1={cy} x2={cx + r * (fixed.wallX ?? 1) * Math.min(1, reach / Math.abs(strike))} y2={wallY} stroke={violet} strokeWidth={2} strokeDasharray={Math.cos(theta) < 0 ? "3 3" : undefined} />
            <Arrow x1={wallX} y1={cy} x2={wallX} y2={wallY} color={INK} width={5} head={10} />
            <circle cx={wallX} cy={wallY} r={5} fill={INK} />
            {Math.abs(strike) > reach && <g data-circle="offscreen"><Arrow x1={wallX} x2={wallX} y1={wallY + Math.sign(strike) * 18} y2={wallY} color={INK} width={3} head={10} /></g>}
            {labels && <Tag x={wallX + 12} y={clamp(wallY + 5, 38, H - 28)} color={INK} anchor="start">{`${formal ? "tan θ = " : ""}${fmt(strike)}`}</Tag>}
          </g>}
        </g>}
        {stage >= 3 && !guided && target.answer === undefined && <g data-circle="wall-goal">
          <line x1={wallX - 8} x2={wallX + 8} y1={cy - r * (wallStrike(goalTheta) ?? 0)} y2={cy - r * (wallStrike(goalTheta) ?? 0)} stroke={slate} strokeWidth={2} />
          {tickLabel && <Tag x={wallX + (hidden || strike === null ? 15 : 46)} y={cy - r * goalHeight - 9} color={slate} anchor="start">{fmt(goalHeight)}</Tag>}
        </g>}
        {/* An upright beam never meets the wall, so there is no height to compare: the ∥ and ∄ marks are the evidence. */}
        {missed && (target.answer !== undefined || strike !== null) && <g data-circle="discrepancy">
          <line x1={wallX + 6} x2={wallX + 6} y1={target.answer !== undefined ? cy - r * clamp(choice ?? 0, -reach, reach) : wallY} y2={cy - r * (wallStrike(goalTheta) ?? 0)} {...discrepancy} />
          <Tag x={wallX + 15} y={cy + 105} color={MISS} anchor="start">{`Δ ${signed(target.answer !== undefined ? verdict.delta : (strike ?? 0) - (wallStrike(goalTheta) ?? 0))}`}</Tag>
        </g>}
      </g>}

      {mode === 3 && <g>
        <rect data-circle="horizontal-square" x={Math.min(cx, px)} y={cy} width={r * Math.abs(x)} height={r * Math.abs(x)} fill={bandFill("blue", 25)} stroke={blue} strokeWidth={2} />
        {labels && <Tag x={(cx + px) / 2} y={cy + r * Math.abs(x) / 2 + 5} color={blue}>{fmt(xArea)}</Tag>}
        {formal && <Tag x={(cx + px) / 2} y={cy + r * Math.abs(x) + 20} color={blue}>{symbol(0, "cos²θ")}</Tag>}
        {!hidden && <g data-circle="vertical-square">
          <rect x={cx - r * Math.abs(y)} y={Math.min(cy, py)} width={r * Math.abs(y)} height={r * Math.abs(y)} fill={bandFill("emerald", 25)} stroke={emerald} strokeWidth={2} />
          {labels && <Tag x={cx - r * Math.abs(y) / 2} y={(cy + py) / 2 + 20} color={emerald}>{fmt(yArea)}</Tag>}
          {formal && <Tag x={cx - r * Math.abs(y) - 10} y={(cy + py) / 2 + 8} color={emerald} anchor="end">{symbol(1, "sin²θ")}</Tag>}
        </g>}
        <g data-circle="area-gauge">
          <rect x={gaugeX} y={gaugeY} width={gaugeW} height={gaugeH} fill="none" stroke={INK} strokeWidth={2} />
          <rect x={gaugeX} y={gaugeY} width={gaugeW * xArea} height={gaugeH} fill={bandFill("blue", 35)} />
          {!hidden && <rect x={gaugeX + gaugeW * xArea} y={gaugeY} width={gaugeW * Math.min(yArea, 1.12 - xArea)} height={gaugeH} fill={bandFill("emerald", 35)} />}
          {/* Where one piece ends and the other starts, for eyes that see both bands alike. */}
          {!hidden && xArea > EPS && yArea > EPS && <line data-circle="area-seam" x1={gaugeX + gaugeW * xArea} x2={gaugeX + gaugeW * xArea} y1={gaugeY} y2={gaugeY + gaugeH} stroke={INK} strokeWidth={2} />}
          {labels && <Tag x={gaugeX + gaugeW - 10} y={gaugeY + 21} color={INK} anchor="end">1</Tag>}
        </g>
        {lengthQuestion && hidden && <g data-circle="missing-leg">
          <line x1={cx} x2={px} y1={cy} y2={cy} stroke={blue} strokeWidth={5} />
          {labels && <Tag x={cx - 14} y={cy - 35} color={emerald}>?</Tag>}
        </g>}
        {missed && <g data-circle="discrepancy">
          {/* Space left over is dashed inside the box, clear of the box's own ink outline; an excess sticks out of it. */}
          {xArea + yArea < 1
            ? <rect x={gaugeX + gaugeW * (xArea + yArea) + 5} y={gaugeY + 5} width={Math.max(2, gaugeW * (1 - xArea - yArea) - 10)} height={gaugeH - 10} fill="none" {...discrepancy} />
            : <rect x={gaugeX + gaugeW} y={gaugeY} width={Math.max(2, gaugeW * (xArea + yArea - 1))} height={gaugeH} fill="none" {...discrepancy} />}
          <line x1={px} x2={px} y1={py} y2={cy - r * (areaQuestion ? Math.sin(goalTheta) : target.answer ?? 0.8)} {...discrepancy} />
          <Tag x={gaugeX + gaugeW / 2} y={gaugeY - 12} color={MISS}>{`ΔA ${signed(xArea + yArea - 1)}`}</Tag>
          <Tag x={px + 12} y={cy - r * (target.answer ?? 0.8) - 10} color={MISS} anchor="start">{`${areaQuestion ? "Δy²" : "Δy"} ${signed(verdict.delta)}`}</Tag>
        </g>}
      </g>}

      {!lengthQuestion && <circle data-circle="bead" cx={cx + r * Math.cos(theta)} cy={cy - r * Math.sin(theta)} r={6} fill={violet} />}
      {lengthQuestion && !hidden && <circle data-circle="independent-leg" cx={px} cy={py} r={6} fill={emerald} />}
      {labels && mode > 0 && !lengthQuestion && !hidden && <Tag x={cx + 30} y={cy + (mode === 3 ? 120 : actualY < -0.2 ? -40 : 52)} color={violet}>{`${formal ? "θ = " : ""}${fmt(theta)}`}</Tag>}
      {board.can("theta") && !lengthQuestion && <g data-circle="angular-input">
        <DragArea cursor="grab" onDrag={(pt) => {
          const a = Math.atan2(cy - pt.y, pt.x - cx);
          board.set("theta", mode === 2 ? a : a < 0 ? a + TAU : a);
        }}><circle cx={cx} cy={cy} r={r} fill="none" stroke="transparent" strokeWidth={30} /></DragArea>
        <PlaneHandle x={cx + r * Math.cos(theta)} y={cy - r * Math.sin(theta)} color={violet} cursor="grab" onDrag={(pt) => {
          const a = Math.atan2(cy - pt.y, pt.x - cx);
          board.set("theta", mode === 2 ? a : a < 0 ? a + TAU : a);
        }} />
      </g>}
    </Svg>
  );
}

export const circleTrig: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    if (stage === 3 && target.answer !== undefined) return {};
    return Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls,
  solve,
  evaluate,
  formatDelta: (verdict) => signed(verdict.delta),
};
