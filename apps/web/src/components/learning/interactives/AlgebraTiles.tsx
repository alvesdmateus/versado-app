import { useTranslation } from "react-i18next";
import { bandColor, bandFill, GROUND, INK, MISS, MUTE, SEAM, signed } from "../bands";
import { Lattice, lerp, span, Svg, Tag } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Factoring is un-multiplying: the tiles of x² + (p + q)x + p·q always make one rectangle whose
 * sides are x + p and x + q. The same tiles are drawn twice: loose in a pile (the sum) and laid in
 * the rectangle (the product). Exploring goes from sides to pile; the prediction gives the pile and
 * asks for the sides, so factoring is the step back.
 * x is an unknown: a fixed length with opaque tiles over it, never a number.
 */

const U = 22;
/** The unknown side x, in pegs: longer than any extra, so a strip never looks like a row of tiles. */
const X = 6;
const MAX = 5;
const XS = X * U;
const OX = 34;
/** The rectangle sits on this line and grows right and up, like its two rails. */
const BASE = 362;
const TOP = BASE - (X + MAX) * U;
const W = OX + (X + MAX) * U + 20;
const H = BASE + 30;

/** The pile: every tile at half size, one column per kind, at places that never move. */
const PILE_Y = 8;
const PILE_H = XS / 2;
const PILE_U = U / 2;
const PILE_STEP = PILE_U + 2.5;
const PILE_X = { big: -32, strip: 52, tile: 200 } as const;
const PILE_LABEL = PILE_Y + PILE_H + 18;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const BIG_PILE: Box = { x: PILE_X.big, y: PILE_Y, w: PILE_H, h: PILE_H };
const BIG_SLOT: Box = { x: OX, y: BASE - XS, w: XS, h: XS };
const stripPile = (i: number): Box => ({ x: PILE_X.strip + i * PILE_STEP, y: PILE_Y, w: PILE_U, h: PILE_H });
const tilePile = (i: number): Box => ({
  x: PILE_X.tile + Math.floor(i / MAX) * PILE_STEP,
  y: PILE_Y + (i % MAX) * ((PILE_H - PILE_U) / (MAX - 1)),
  w: PILE_U,
  h: PILE_U,
});

/** Strip i of a rectangle with extras p and q: the first p stand on the right, the rest lie on top. */
export function stripSlot(i: number, p: number): Box {
  return i < p
    ? { x: OX + XS + i * U, y: BASE - XS, w: U, h: XS }
    : { x: OX, y: BASE - XS - (i - p + 1) * U, w: XS, h: U };
}

/** Small tile i of the p-by-q corner, filled row by row from the big square outwards. */
export function tileSlot(i: number, p: number): Box {
  return { x: OX + XS + (i % p) * U, y: BASE - XS - (Math.floor(i / p) + 1) * U, w: U, h: U };
}

/** What a pile of `strips` strips and `tiles` small tiles does in a frame with extras p and q. */
export function fitTiles(p: number, q: number, strips: number, tiles: number) {
  return {
    strips: { placed: Math.min(strips, p + q), gap: p + q - strips },
    tiles: { placed: Math.min(tiles, p * q), gap: p * q - tiles },
  };
}

const range = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);

/** Middle of a group of boxes, where its signed count is written. */
function middle(boxes: Box[]) {
  const x0 = Math.min(...boxes.map((b) => b.x));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, right: x1 };
}

type TileToken = "blue" | "ink";

/** Strips and small tiles are products of the sides, so ink; a `spare` one found no place, so it is open and dashed. */
function Tile({ box, token, className, inset = 1, spare = false }: { box: Box; token: TileToken; className?: string; inset?: number; spare?: boolean }) {
  const r = { x: box.x + inset, y: box.y + inset, width: box.w - 2 * inset, height: box.h - 2 * inset };
  return (
    <>
      {/* Opaque ground first, so the pegs under a tile never give x a number */}
      <rect className={className} {...r} rx={2} fill={GROUND} />
      <rect className={className} {...r} rx={2} fill={spare ? "none" : bandFill(token, token === "ink" ? 40 : 32)} stroke={bandColor(token)} strokeWidth={1.5} strokeDasharray={spare ? "4 3" : undefined} />
    </>
  );
}

/** Where a tile was, or still has to go. */
function Hole({ box, miss = false }: { box: Box; miss?: boolean }) {
  return (
    <rect
      className={miss ? "gb-march" : undefined}
      x={box.x + 2}
      y={box.y + 2}
      width={box.w - 4}
      height={box.h - 4}
      rx={2}
      fill="none"
      stroke={miss ? MISS : MUTE}
      strokeOpacity={miss ? 1 : 0.55}
      strokeWidth={miss ? 2 : 1}
      strokeDasharray={miss ? "6 4" : "3 3"}
    />
  );
}

/** Stage 1: three strips and two small tiles (never the lesson's own set), loose and then together. */
const ANCHOR = { p: 1, q: 2 } as const;
const LOOSE: { slot: Box; token: TileToken; dx: number; dy: number; turn: number; from: number }[] = [
  { slot: BIG_SLOT, token: "blue", dx: 78, dy: 14, turn: 9, from: 0.15 },
  { slot: stripSlot(0, ANCHOR.p), token: "ink", dx: 62, dy: -176, turn: 16, from: 0.32 },
  { slot: stripSlot(1, ANCHOR.p), token: "ink", dx: -42, dy: -118, turn: -8, from: 0.42 },
  { slot: stripSlot(2, ANCHOR.p), token: "ink", dx: -10, dy: -148, turn: 7, from: 0.52 },
  { slot: tileSlot(0, ANCHOR.p), token: "ink", dx: 72, dy: 96, turn: 24, from: 0.64 },
  { slot: tileSlot(1, ANCHOR.p), token: "ink", dx: 14, dy: -96, turn: -18, from: 0.72 },
];

const easeInOut = (t: number) => t * t * (3 - 2 * t);

function Anchoring({ t, label }: { t: number; label: string }) {
  const lit = span(t, 0.86, 1);
  const right = OX + XS + ANCHOR.p * U;
  const top = BASE - XS - ANCHOR.q * U;
  return (
    <Svg anchoring width={W} height={H} label={label} gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }}>
      <Lattice cols={X + MAX} rows={X + MAX + 4} unit={U} ox={OX} oy={TOP - 4 * U} />
      {LOOSE.map((piece, i) => {
        const go = easeInOut(span(t, piece.from, piece.from + 0.16));
        const cx = piece.slot.x + piece.slot.w / 2;
        const cy = piece.slot.y + piece.slot.h / 2;
        const at = (k: number) =>
          `translate(${lerp(piece.dx, 0, k)} ${lerp(piece.dy, 0, k)}) rotate(${lerp(piece.turn, 0, k)} ${cx} ${cy})`;
        return (
          <g key={i}>
            {/* Where the piece lay: the still (reduced-motion) frame keeps both halves of the story */}
            {go > 0 && (
              <g transform={at(0)}>
                <Hole box={piece.slot} />
              </g>
            )}
            <g transform={at(go)}>
              <Tile box={piece.slot} token={piece.token} />
            </g>
          </g>
        );
      })}
      <g opacity={lit}>
        <Edge x1={OX} y1={BASE} x2={OX + XS} y2={BASE} token="blue" />
        <Edge x1={OX + XS} y1={BASE} x2={right} y2={BASE} token="emerald" />
        <Edge x1={OX} y1={BASE} x2={OX} y2={BASE - XS} token="blue" />
        <Edge x1={OX} y1={BASE - XS} x2={OX} y2={top} token="violet" />
      </g>
    </Svg>
  );
}

function Edge({ token, ...line }: { x1: number; y1: number; x2: number; y2: number; token: "blue" | "emerald" | "violet" }) {
  return (
    <line className="gb-pulse" {...line} stroke={bandColor(token)} strokeWidth={5} strokeLinecap="round" />
  );
}

function Board({ stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const { t } = useTranslation("learn");
  const board = useBoardInput(input, values);
  if (stage === 1) return <Anchoring t={anchorT} label={t("algebraTiles.aria.anchor")} />;

  // The guided demonstration tells the whole story in order: one side, the other side, the strips,
  // then the small tiles. Whole tiles only, so its frames never show a fractional side.
  const guided = guide != null;
  const tp = target.p ?? 1;
  const tq = target.q ?? 1;
  const p = guided ? Math.round(lerp(1, tp, span(guide, 0.08, 0.2))) : (values.p ?? 1);
  const q = guided ? Math.round(lerp(1, tq, span(guide, 0.24, 0.4))) : (values.q ?? 1);

  // Stage 2 and 4: the pile mirrors the rectangle. From the prediction on, the pile is the question.
  const gate = stage === 3;
  const strips = gate ? tp + tq : p + q;
  const tiles = gate ? tp * tq : p * q;
  const fit = fitTiles(p, q, strips, tiles);
  const revealed = gate && (verdict !== null || guided);
  const missed = gate && verdict !== null && !verdict.correct;
  const laid = guided
    ? {
        big: guide >= 0.5,
        strips: Math.round(span(guide, 0.52, 0.76) * strips),
        tiles: Math.round(span(guide, 0.78, 0.98) * tiles),
      }
    : { big: revealed, strips: revealed ? fit.strips.placed : 0, tiles: revealed ? fit.tiles.placed : 0 };

  const right = OX + XS + p * U;
  const top = BASE - XS - q * U;
  const blue = bandColor("blue");
  const emerald = bandColor("emerald");
  const violet = bandColor("violet");
  const pulse = (name: string) => (changed?.name === name ? `${name}-${changed.tick}` : name);
  const formal = stage === 4;

  const missingStrips = missed ? range(fit.strips.gap).map((i) => stripSlot(strips + i, p)) : [];
  const missingTiles = missed ? range(fit.tiles.gap).map((i) => tileSlot(tiles + i, p)) : [];
  const spareStrips = missed ? range(-fit.strips.gap).map((i) => stripPile(fit.strips.placed + i)) : [];
  const spareTiles = missed ? range(-fit.tiles.gap).map((i) => tilePile(fit.tiles.placed + i)) : [];

  const label = formal
    ? t("algebraTiles.aria.formal", { p, q, strips, tiles })
    : gate
      ? t(revealed ? "algebraTiles.aria.revealed" : "algebraTiles.aria.predict", { p, q, strips, tiles })
      : t("algebraTiles.aria.explore", { p, q, strips, tiles });

  const pileColumns = Math.ceil(tiles / MAX);
  const pileMiddle = {
    strips: PILE_X.strip + ((strips - 1) * PILE_STEP + PILE_U) / 2,
    tiles: PILE_X.tile + ((pileColumns - 1) * PILE_STEP + PILE_U) / 2,
  };

  return (
    <Svg width={W} height={H} label={label} gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }}>
      <Lattice cols={X + MAX} rows={X + MAX} unit={U} ox={OX} oy={TOP} />

      {/* The frame the learner builds. Pegs show only in the corner, where they count small tiles;
          along x they are covered, because x is not a number of pegs. */}
      <rect x={OX} y={top} width={XS} height={BASE - top} fill={GROUND} />
      <rect x={OX} y={BASE - XS} width={right - OX} height={XS} fill={GROUND} />
      {gate && !revealed && (
        <g stroke={MUTE} strokeOpacity={0.6} strokeWidth={1} strokeDasharray="3 3">
          <line x1={OX + XS} x2={OX + XS} y1={top} y2={BASE} />
          <line x1={OX} x2={right} y1={BASE - XS} y2={BASE - XS} />
        </g>
      )}

      {/* Loose pile: the same tiles at half size, counted under each kind */}
      {(!gate || laid.big) && <Hole box={BIG_PILE} />}
      {gate && range(laid.strips).map((i) => <Hole key={`hs${i}`} box={stripPile(i)} />)}
      {gate && range(laid.tiles).map((i) => <Hole key={`ht${i}`} box={tilePile(i)} />)}
      {!gate && (
        <g>
          <Tile box={BIG_PILE} token="blue" inset={0.5} />
          {range(strips).map((i) => (
            <Tile key={`ps${i}`} box={stripPile(i)} token="ink" inset={0.5} />
          ))}
          {range(tiles).map((i) => (
            <Tile key={`pt${i}`} box={tilePile(i)} token="ink" inset={0.5} />
          ))}
        </g>
      )}

      {/* The tiles themselves. At the gate they wait in the pile and fly to their places on the reveal. */}
      <Tile box={gate && !laid.big ? BIG_PILE : BIG_SLOT} token="blue" className="gb-snap" />
      {range(strips).map((i) => {
        const home = gate && i >= laid.strips;
        const spare = missed && i >= fit.strips.placed;
        return (
          <Tile key={`s${i}`} box={home ? stripPile(i) : stripSlot(i, p)} token="ink" spare={spare} className={gate ? "gb-snap" : undefined} inset={home ? 0.5 : 1} />
        );
      })}
      {range(tiles).map((i) => {
        const home = gate && i >= laid.tiles;
        const spare = missed && i >= fit.tiles.placed;
        return (
          <Tile key={`t${i}`} box={home ? tilePile(i) : tileSlot(i, p)} token="ink" spare={spare} className={gate ? "gb-snap" : undefined} inset={home ? 0.5 : 1} />
        );
      })}

      {/* Miss: the places no tile could fill, and the tiles that found no place */}
      {missingStrips.map((b, i) => (
        <Hole key={`ms${i}`} box={b} miss />
      ))}
      {missingTiles.map((b, i) => (
        <Hole key={`mt${i}`} box={b} miss />
      ))}
      {[missingStrips, missingTiles].map((group, i) => {
        if (group.length === 0) return null;
        // Inside one empty place of the outermost row, so the count never lands on a tile or a seam.
        const outer = Math.min(...group.map((b) => b.y));
        const row = group.filter((b) => b.y === outer);
        const c = middle([row[Math.floor((row.length - 1) / 2)]!]);
        return (
          <Tag key={i} x={c.x} y={c.y + 5} color={MISS}>
            {signed(-group.length)}
          </Tag>
        );
      })}
      {[spareStrips, spareTiles].map((group, i) => {
        if (group.length === 0) return null;
        const c = middle(group);
        return (
          <Tag key={i} x={c.right + 6} y={PILE_Y + PILE_H / 2 + 5} color={MISS} anchor="start">
            {signed(group.length)}
          </Tag>
        );
      })}

      <rect x={OX} y={top} width={right - OX} height={BASE - top} fill="none" stroke={gate && !revealed ? INK : SEAM} strokeWidth={1.5} />

      {/* Sides of the rectangle: x in blue, the two extras in their own bands */}
      <Edge x1={OX} y1={BASE} x2={OX + XS} y2={BASE} token="blue" />
      <Edge x1={OX} y1={BASE} x2={OX} y2={BASE - XS} token="blue" />
      <Edge key={pulse("p")} x1={OX + XS} y1={BASE} x2={right} y2={BASE} token="emerald" />
      <Edge key={pulse("q")} x1={OX} y1={BASE - XS} x2={OX} y2={top} token="violet" />
      <Tag x={OX + XS / 2} y={BASE + 22} color={blue}>
        x
      </Tag>
      <Tag x={OX + XS + (p * U) / 2} y={BASE + 22} color={emerald}>
        {formal ? `+ ${p}` : p}
      </Tag>
      <Tag x={OX - 12} y={BASE - XS / 2 + 5} color={blue} anchor="end">
        x
      </Tag>
      <Tag x={OX - 12} y={BASE - XS - (q * U) / 2 + 5} color={violet} anchor="end">
        {formal ? `+ ${q}` : q}
      </Tag>

      {/* Counts under the pile; with the formalization they become its terms */}
      {formal && (
        <Tag x={PILE_X.big + PILE_H / 2} y={PILE_LABEL} color={blue} size={14}>
          x²
        </Tag>
      )}
      <Tag x={pileMiddle.strips} y={PILE_LABEL} color={INK} size={14}>
        {formal ? `${strips}x` : strips}
      </Tag>
      <Tag x={pileMiddle.tiles} y={PILE_LABEL} color={INK} size={14}>
        {tiles}
      </Tag>
      {formal && (
        <>
          {/* Why the middle number adds and the last one multiplies, written on the groups that show it */}
          <Tag x={OX + XS + (p * U) / 2} y={BASE - XS / 2 + 5} color={INK}>{`${p}x`}</Tag>
          <Tag x={OX + XS / 2} y={BASE - XS - (q * U) / 2 + 5} color={INK}>{`${q}x`}</Tag>
          <Tag x={OX + XS + (p * U) / 2} y={BASE - XS - (q * U) / 2 + 5} color={INK}>{`${p} × ${q}`}</Tag>
        </>
      )}

      <Rails
        input={input}
        values={values}
        bind={{
          p: { axis: "x", at: (v) => OX + XS + v * U, cross: H + RAIL_CROSS, reach: BASE },
          q: { axis: "y", at: (v) => BASE - XS - v * U, cross: -RAIL_CROSS, reach: OX },
        }}
      />

      {/* Direct manipulation: pull either end of the frame, or its free corner */}
      {board.can("q") && (
        <PlaneHandle x={OX} y={top} color={violet} cursor="ns-resize" onDrag={(pt) => board.set("q", (BASE - XS - pt.y) / U)} />
      )}
      {board.can("p") && (
        <PlaneHandle x={right} y={BASE} color={emerald} cursor="ew-resize" onDrag={(pt) => board.set("p", (pt.x - OX - XS) / U)} />
      )}
      {board.can("p") && board.can("q") && (
        <PlaneHandle
          x={right}
          y={top}
          color={INK}
          onDrag={(pt) => {
            board.set("p", (pt.x - OX - XS) / U);
            board.set("q", (BASE - XS - pt.y) / U);
          }}
        />
      )}
    </Svg>
  );
}

function solve(target: Values): Values {
  return { p: target.p ?? 1, q: target.q ?? 1 };
}

export const algebraTiles: InteractiveDefinition = {
  Board,
  axes: { p: "x", q: "y" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    // The gate starts from the smallest frame, not from an answer.
    if (stage === 3) return { p: 1, q: 1 };
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(spec) {
    return spec.stage2Exploration.controls.map((c) => ({
      variableName: c.variableName,
      label: c.label,
      min: c.min,
      max: c.max,
      step: c.step,
      colorToken: c.colorToken,
    }));
  },
  solve,
  evaluate(values, target): Verdict {
    const p = values.p ?? 1;
    const q = values.q ?? 1;
    const strips = (target.p ?? 1) + (target.q ?? 1);
    const tiles = (target.p ?? 1) * (target.q ?? 1);
    const stripGap = p + q - strips;
    const tileGap = p * q - tiles;
    // Either order of the two sides is the same rectangle, turned.
    if (stripGap === 0 && tileGap === 0) return { correct: true, delta: 0 };
    const delta = tileGap !== 0 ? tileGap : stripGap;
    if (p + q === tiles && p * q === strips) return { correct: false, delta, kind: "swapped" };
    if (stripGap === 0) return { correct: false, delta, kind: "stripsOnly" };
    if (tileGap === 0) return { correct: false, delta, kind: "tilesOnly" };
    return { correct: false, delta };
  },
  formatDelta(v) {
    return signed(v.delta);
  },
};
