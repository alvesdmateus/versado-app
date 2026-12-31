import type { ModuleSpec } from "@versado/core";
import { useTranslation } from "react-i18next";
import { bandColor, clamp, fmt, GROUND, INK, MISS, MUTE, SEAM, signed } from "../bands";
import { Arrow, lerp, sceneLabel, span, Svg, Tag, useSettle } from "./board-kit";
import { Lamp, WireLine } from "./Neuron";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * How a network learns which knob to turn (Artificial Intelligence, chapter 3). `stage2Exploration.fixed.mode`:
 *  1 chain: a nudge `n` of the first knob passes links f1, f2 (and f3); each multiplies it, and the last arrow is the miss;
 *  2 share: a lamp is `gap` too dim or too bright; every wire changes by the gap times what its input carries;
 *  3 votes: every example asks for its own change of one knob, and the knob takes their average.
 * What the machine changes is violet, what the examples and links say emerald, inputs blue, the result ink.
 */
const W = 340;
const H = 280;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const EPS = 1e-9;

export const blameMode = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 1;
const given = (p: Values, names: string[]) => names.flatMap((name) => (p[name] === undefined ? [] : [p[name]!]));
const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
const tenth = (n: number) => Math.round(n * 10) / 10;

export const linksOf = (p: Values) => given(p, ["f1", "f2", "f3"]);
/** The change at every station, from the knob to the miss. */
export const travel = (n: number, links: number[]) => links.reduce((out, f) => [...out, out.at(-1)! * f], [n]);
export const chainMisses = (p: Values) => ({ adds: (p.n ?? 1) * total(linksOf(p)), lastOnly: (p.n ?? 1) * linksOf(p).at(-1)! });

export const inputsOf = (p: Values) => [1, 2, 3].map((i) => ({ x: p[`x${i}`] ?? 1, w: p[`w${i}`] ?? 1 }));
export const ALL = 4;
/** How much every wire changes: the gap times what its input carries. */
export const wireChanges = (p: Values) => inputsOf(p).map(({ x }) => (p.gap ?? 1) * x);

export const votesOf = (p: Values) => given(p, ["v1", "v2", "v3", "v4", "v5", "v6"]).slice(0, p.count ?? 6);
export const average = (votes: number[]) => total(votes) / votes.length;
export const voteMisses = (votes: number[]) => ({
  loudest: votes.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)),
  lastSeen: votes.at(-1)!,
  summed: total(votes),
});

/** The truth, every shortcut's result, and near values up to four. */
export function fourChoices(truth: number, misses: number[]): number[] {
  return [...new Set([truth, ...misses, truth + 1, truth - 1, truth + 2])].slice(0, 4).sort((a, b) => a - b);
}

// ── Drawing ────────────────────────────────────────────────────────────────────────────────────────

const MID = 116;
const rise = (v: number) => MID - 11.5 * clamp(v, -8.6, 8.6);

function ChainBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? values : {}) };
  const building = stage === 3 && p.build === 1;
  const n = building ? (values.n ?? 0) : (p.n ?? 1);
  const links = linksOf(p);
  const stops = travel(n, links);
  const last = stops.length - 1;
  const x = (i: number) => 38 + (i * 254) / last;
  const told = stage === 2 || formal || !!verdict || guided;
  const progress = anchoring ? span(anchorT, 0.05, 0.9) * stops.length : guided ? span(guide, 0, 0.8) * stops.length : told ? stops.length : values.part !== undefined ? last : 1;
  const wrong = !!verdict && !verdict.correct;
  const said = wrong && !building ? values.moved : undefined;

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      <line x1={14} x2={W - 6} y1={MID} y2={MID} stroke={SEAM} strokeWidth={2} />
      {links.map((f, i) => (
        <g key={i} data-blame="link">
          <Arrow x1={x(i) + 19} y1={242} x2={x(i + 1) - 19} y2={242} color={emerald} width={3} />
          {!anchoring && <Tag x={(x(i) + x(i + 1)) / 2} y={230} color={emerald} size={15}>{formal ? `link${"₁₂₃"[i]}` : `×${fmt(f)}`}</Tag>}
        </g>
      ))}
      {stops.map((v, i) => {
        const grown = clamp(progress - i, 0, 1);
        const color = i === 0 ? violet : INK;
        return (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={MID} y2={224} stroke={SEAM} strokeWidth={1.5} strokeDasharray="2 5" />
            {i === 0 ? (
              <g transform={`translate(${x(0)} 242) rotate(${n * 35 * grown})`} data-blame="knob">
                <circle r={16} fill={GROUND} stroke={violet} strokeWidth={3} />
                <line y1={-3} y2={-13} stroke={violet} strokeWidth={4} strokeLinecap="round" />
              </g>
            ) : (
              <circle cx={x(i)} cy={242} r={16} fill={GROUND} stroke={INK} strokeWidth={i === last ? 2.5 : 3} strokeDasharray={i === last ? "5 4" : undefined} />
            )}
            {grown > 0 && Math.abs(v) > EPS && <Arrow x1={x(i)} y1={MID} x2={x(i)} y2={rise(v * grown)} color={color} width={6} />}
            {!anchoring && grown >= 1 && !(formal && i !== last) && (
              <Tag x={x(i) + (i === last ? -12 : 12)} y={v >= 0 ? rise(v / 2) + 5 : rise(v / 2) + 5} anchor={i === last ? "end" : "start"} color={color} size={16}>{formal ? "slope" : signed(tenth(v))}</Tag>
            )}
            {!anchoring && grown === 0 && i === last && <Tag x={x(i)} y={MID - 10} color={INK} size={17}>?</Tag>}
          </g>
        );
      })}
      {!anchoring && <Tag x={x(last)} y={273} color={MUTE} size={12} weight={600}>{t("blame.miss")}</Tag>}
      {!anchoring && <Tag x={x(0)} y={273} color={MUTE} size={12} weight={600}>{t("downhill.knob")}</Tag>}
      {building && p.want !== undefined && (
        <g data-blame="want">
          <line x1={x(last) - 24} x2={x(last) + 24} y1={rise(p.want)} y2={rise(p.want)} stroke={emerald} strokeWidth={4} strokeDasharray="2 6" strokeLinecap="round" />
          <Tag x={x(last) + 20} y={rise(p.want) + (p.want < 0 ? 18 : -9)} color={emerald} size={15}>{signed(p.want)}</Tag>
        </g>
      )}
      {said !== undefined && (
        <g data-blame="miss">
          {Math.abs(said) > EPS && <Arrow x1={x(last) + 18} y1={MID} x2={x(last) + 18} y2={rise(said)} color={MISS} width={3} dashed className="gb-march" />}
          <Tag x={x(last) + 18} y={rise(said) + (said < 0 ? 16 : -8)} color={MISS}>{signed(said)}</Tag>
        </g>
      )}
    </Svg>
  );
}

const IN_Y = [46, 140, 234];
const LAMP = { x: 232, y: 140 };

function ShareBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? values : {}) };
  const inputs = inputsOf(p);
  const gap = p.gap ?? 1;
  const changes = wireChanges(p);
  const told = stage === 2 || formal || !!verdict || guided;
  const grown = anchoring ? span(anchorT, 0.35, 0.85) : guided ? span(guide, 0.2, 0.8) : told ? 1 : 0;
  const wrong = !!verdict && !verdict.correct;
  const loudest = changes.findIndex((c) => Math.abs(c) === Math.max(...changes.map(Math.abs)));
  const shown = (i: number) => (grown > 0 ? grown : values.first !== undefined && i === 0 ? 1 : 0);
  const scale = 26;
  const said = LAMP.y + (gap * scale) / 2;
  const wanted = LAMP.y - (gap * scale) / 2;

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      {inputs.map(({ x, w }, i) => {
        const y = IN_Y[i]!;
        const len = Math.hypot(LAMP.x - 40, LAMP.y - y);
        const [ux, uy] = [(LAMP.x - 40) / len, (LAMP.y - y) / len];
        const [mx, my] = [lerp(40, LAMP.x, 0.3), lerp(y, LAMP.y, 0.3)];
        const change = changes[i]! * shown(i);
        const up = change > 0;
        // The number stands on the side of its arrow that this wire slopes away from.
        const right = change === 0 ? i !== 2 : i === 1 || (i === 0) === up;
        const picked = wrong && (values.wire === i + 1 || values.wire === ALL);
        return (
          <g key={i} data-blame={x > 0 ? "input" : "silent"}>
            <WireLine x1={40 + ux * 21} y1={y + uy * 21} x2={LAMP.x - ux * 34} y2={LAMP.y - uy * 34} w={w} on />
            <circle cx={40} cy={y} r={20} fill={GROUND} stroke={blue} strokeWidth={2.5} />
            {x > 0 && <circle cx={40} cy={y} r={5 + 3.8 * x} fill={blue} />}
            {!anchoring && (
              <text x={40} y={y + 5.5} textAnchor="middle" fontSize={16} fontWeight={800} fill={x > 0 ? GROUND : blue}>{formal ? "x" : fmt(x)}</text>
            )}
            {Math.abs(change) > 0.05 && <Arrow x1={mx} y1={my + (up ? 6 : -6)} x2={mx} y2={my - change * 6 - (up ? 8 : -8)} color={violet} width={6} />}
            {!anchoring && shown(i) >= 1 && (
              <Tag x={mx + (right ? 11 : -11)} y={formal ? my - 10 : my - change * 3 + (up || change === 0 ? -8 : 20)} anchor={right ? "start" : "end"} color={violet} size={16}>{formal ? (i === loudest ? "change" : "") : change === 0 ? "0" : signed(change)}</Tag>
            )}
            {picked && <circle data-blame="miss" cx={lerp(40, LAMP.x, 0.62)} cy={lerp(y, LAMP.y, 0.62)} r={12} fill="none" stroke={MISS} strokeWidth={2.5} strokeDasharray="5 4" className="gb-march" />}
          </g>
        );
      })}
      <Lamp x={LAMP.x} y={LAMP.y} r={24} level={anchoring ? lerp(0.3, 0.9, grown) : 0.4} />
      {/* What the lamp gives and what it should give, side by side */}
      <g data-blame="gap">
        <line x1={300} x2={300} y1={70} y2={210} stroke={SEAM} strokeWidth={12} />
        <line x1={300} x2={300} y1={210} y2={said} stroke={INK} strokeWidth={12} />
        <line x1={286} x2={314} y1={wanted} y2={wanted} stroke={emerald} strokeWidth={4} strokeLinecap="round" />
        <Arrow x1={320} y1={said} x2={320} y2={wanted} color={MISS} width={2.5} dashed />
        {!anchoring && (
          <>
            <Tag x={300} y={58} color={formal ? INK : MISS} size={16}>{formal ? "gap" : signed(gap)}</Tag>
            <Tag x={300} y={230} color={MUTE} size={12} weight={600}>{t("blame.light")}</Tag>
          </>
        )}
      </g>
    </Svg>
  );
}

const vx = (v: number) => 170 + 18 * clamp(v, -8.4, 8.4);

function VoteBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const building = stage === 3 && target.build === 1;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? values : building ? { v1: values.v1 ?? 0 } : {}) };
  const votes = votesOf(anchoring ? { ...p, count: 6 } : p);
  const heard = anchoring ? clamp(Math.ceil(span(anchorT, 0.02, 0.85) * votes.length), 1, votes.length) : guided ? clamp(Math.ceil(span(guide, 0, 0.6) * votes.length), 1, votes.length) : votes.length;
  const told = stage === 2 || anchoring || formal || !!verdict || (guided && guide > 0.7);
  const mean = average(votes.slice(0, heard));
  const [at = 0] = useSettle([told ? mean : 0], stage !== 2);
  const wrong = !!verdict && !verdict.correct;
  const said = wrong && !building ? values.step : undefined;
  const row = votes.length > 4 ? 28 : 40;
  const y = (i: number) => 24 + i * row + (row - 28) / 2;
  const floor = 226;

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      <line x1={170} x2={170} y1={8} y2={floor} stroke={SEAM} strokeWidth={2} />
      {votes.slice(0, heard).map((v, i) => (
        <g key={i} data-blame="vote">
          {Math.abs(v) > EPS ? <Arrow x1={170} y1={y(i)} x2={vx(v)} y2={y(i)} color={emerald} width={5} /> : <circle cx={170} cy={y(i)} r={5} fill={emerald} />}
          {!anchoring && <Tag x={v >= 0 ? 160 : 180} y={y(i) + 5} anchor={v >= 0 ? "end" : "start"} color={emerald} size={16}>{formal ? `v${"₁₂₃₄₅₆"[i]}` : signed(v)}</Tag>}
        </g>
      ))}
      {/* The knob's track: every whole step is a peg */}
      <line x1={vx(-8)} x2={vx(8)} y1={floor} y2={floor} stroke={SEAM} strokeWidth={3} strokeLinecap="round" />
      {Array.from({ length: 17 }, (_, i) => i - 8).map((v) => (
        <g key={v}>
          <circle cx={vx(v)} cy={floor} r={v === 0 ? 4 : 2} fill={MUTE} />
          {!anchoring && !formal && v % 4 === 0 && Math.abs(v - at) > 1.4 && <Tag x={vx(v)} y={floor + 24} color={MUTE} size={11} weight={500}>{fmt(v)}</Tag>}
        </g>
      ))}
      {told && Math.abs(at) > 0.12 && <line x1={170} x2={vx(at)} y1={floor} y2={floor} stroke={violet} strokeWidth={7} strokeLinecap="round" />}
      <circle data-blame="knob" cx={vx(at)} cy={floor} r={9} fill={told ? violet : GROUND} stroke={violet} strokeWidth={3} />
      {told && !anchoring && <Tag x={vx(at)} y={floor + 27} color={violet} size={16}>{formal ? "step" : signed(tenth(mean))}</Tag>}
      {!told && !building && <Tag x={170} y={floor - 14} color={INK} size={17}>?</Tag>}
      {!anchoring && <Tag x={W - 8} y={floor + 46} anchor="end" color={MUTE} size={12} weight={600}>{t("downhill.knob")}</Tag>}
      {stage === 3 && !told && values.sum !== undefined && (
        <g data-blame="sum">
          <line x1={vx(total(votes))} x2={vx(total(votes))} y1={floor - 18} y2={floor + 10} stroke={INK} strokeWidth={3} strokeDasharray="4 4" />
          <Tag x={vx(total(votes))} y={floor - 24} color={INK} size={14}>{t("blame.sum", { n: fmt(total(votes)) })}</Tag>
        </g>
      )}
      {building && p.want !== undefined && (
        <g data-blame="want">
          <circle cx={vx(p.want)} cy={floor} r={15} fill="none" stroke={emerald} strokeWidth={3} strokeDasharray="2 5" strokeLinecap="round" />
          <Tag x={vx(p.want)} y={floor - 20} color={emerald} size={15}>{signed(p.want)}</Tag>
        </g>
      )}
      {said !== undefined && (
        <g data-blame="miss">
          <circle cx={vx(said)} cy={floor} r={14} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
          <Tag x={vx(said)} y={floor - 20} color={MISS}>{signed(said)}</Tag>
        </g>
      )}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

/** The one exploration control a build task hands back to the learner. */
const TURNED: Record<number, string> = { 1: "n", 3: "v1" };

function solve(target: Values, spec?: ModuleSpec): Values {
  const mode = blameMode(spec);
  if (mode === 1) {
    const links = linksOf(target);
    if (target.build === 1) return { n: (target.want ?? 0) / links.reduce((a, b) => a * b, 1) };
    return { moved: travel(target.n ?? 1, links).at(-1)!, part: 1 };
  }
  if (mode === 2) {
    const changes = wireChanges(target).map(Math.abs);
    return { wire: changes.indexOf(Math.max(...changes)) + 1, first: 1 };
  }
  if (target.build === 1) {
    const others = votesOf({ ...target, v1: 0 });
    return { v1: (target.want ?? 0) * others.length - total(others) };
  }
  return { step: average(votesOf(target)), sum: 1 };
}

export const blameChain: InteractiveDefinition = {
  Board: (props) => {
    const mode = blameMode(props.spec);
    return mode === 3 ? <VoteBoard {...props} /> : mode === 2 ? <ShareBoard {...props} /> : <ChainBoard {...props} />;
  },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    const controls = spec.stage2Exploration.controls;
    if (stage === 3) {
      if (target.build !== 1) return {};
      const name = TURNED[blameMode(spec)]!;
      return { [name]: controls.find((c) => c.variableName === name)!.initial };
    }
    return Object.fromEntries(controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target): ControlDef[] {
    const mode = blameMode(spec);
    if (target.build === 1) {
      const c = spec.stage2Exploration.controls.find((x) => x.variableName === TURNED[mode])!;
      return [{ variableName: c.variableName, label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }];
    }
    if (mode === 2) {
      const choiceLabels = { 1: "lesson.choice.blame-chain.top", 2: "lesson.choice.blame-chain.middle", 3: "lesson.choice.blame-chain.bottom", [ALL]: "lesson.choice.blame-chain.all" };
      return [{ variableName: "wire", label: "Changes most", min: 1, max: ALL, step: 1, colorToken: "slate", choices: [1, 2, 3, ALL], choiceLabels }];
    }
    const choices = mode === 1 ? fourChoices(solve(target, spec).moved!, Object.values(chainMisses(target))) : fourChoices(solve(target, spec).step!, Object.values(voteMisses(votesOf(target))));
    return [{ variableName: mode === 1 ? "moved" : "step", label: mode === 1 ? "The miss moves" : "The knob moves", min: choices[0]!, max: choices.at(-1)!, step: 1, colorToken: "slate", choices, columns: 4 }];
  },
  solve,
  evaluate(values, target, _tolerance, spec): Verdict {
    const mode = blameMode(spec);
    const goal = solve(target, spec);
    if (target.build === 1) {
      const name = TURNED[mode]!;
      const delta = (values[name] ?? NaN) - goal[name]!;
      if (Math.abs(delta) < EPS) return { correct: true, delta: 0 };
      return { correct: false, delta, kind: mode === 1 && values[name]! * goal[name]! < 0 ? "wrongWay" : "offTarget" };
    }
    if (mode === 2) {
      const delta = (values.wire ?? NaN) - goal.wire!;
      if (delta === 0) return { correct: true, delta: 0 };
      if (values.wire === ALL) return { correct: false, delta, kind: "equalShare" };
      const { x = 0, w = 0 } = inputsOf(target)[(values.wire ?? 1) - 1] ?? {};
      if (x === 0) return { correct: false, delta, kind: "silentToo" };
      return w === Math.max(...inputsOf(target).map((i) => i.w)) ? { correct: false, delta, kind: "thickest" } : { correct: false, delta };
    }
    const picked = mode === 1 ? values.moved : values.step;
    const delta = (picked ?? NaN) - (mode === 1 ? goal.moved! : goal.step!);
    if (Math.abs(delta) < EPS) return { correct: true, delta: 0 };
    const misses = Object.entries(mode === 1 ? chainMisses(target) : voteMisses(votesOf(target))) as [NonNullable<Verdict["kind"]>, number][];
    const kind = misses.find(([, v]) => v === picked)?.[0];
    return kind ? { correct: false, delta, kind } : { correct: false, delta };
  },
  formatDelta: (v) => (Number.isFinite(v.delta) ? signed(v.delta) : ""),
};
