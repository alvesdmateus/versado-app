/**
 * The breadboard workbench: a zoomable breadboard, a parts tray with at most two kinds, a wire
 * tool and Power. Controlled: the caller owns the `Build` (the circuit contract's) and the power
 * state; the workbench reports every committed change through `onBuildChange`. Usable on its own
 * (the open-workbench story) and inside the `breadboard` lesson board.
 *
 * Editing by touch: a wire is dragged from hole to hole, or tapped end by end; a part or a wire end is
 * dragged, or tapped and then given its new hole; what is in hand can be put away with the bin. A press
 * means the nearest thing within half a finger, and shows which one before the finger lifts. By keyboard:
 * the arrows walk the holes and, left of column 1, the battery's terminals; see `breadboard.help`.
 *
 * Performance: pan, pinch, wheel and drag positions are written straight to the SVG (transform /
 * path attributes) from pointer events; React re-renders only when what a drag would join changes
 * (its snap or the strips it glows), and once on drop.
 */
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { parseHole, simulate, type BoardLayout, type Build, type BuildFault, type HoleId, type Part, type PartKind, type SimResult } from "@/lib/circuit";
import { bandColor, bandFill, GROUND, INK, PANEL, SEAM } from "../../bands";
import { BoardSpeechContext } from "../board-kit";
import {
  autoPlace,
  clampView,
  fitView,
  footprint,
  freeHole,
  geometry,
  isPlaceable,
  nearestHole,
  occupiedHoles,
  P,
  revealPoint,
  rotationOf,
  snapPart,
  stepCursor,
  suppliesOf,
  toWorld,
  wirePath,
  zoomAt,
  type PlaceableKind,
  type Pt,
  type Rect,
  type Rotation,
  type View,
  type ViewBounds,
  type Geometry,
} from "./geometry";
import { usePrefersReducedMotion } from "@/lib/motion";
import { describeBuild, describeFault, holeName } from "./describe";
import { BenchStyles, Clips, Faults, GridNames, FlowDots, GLOW, GlowDefs, LiveStrips, Meters, PartGlyph, Parts, Plate, PushBar, StripGlow, Supplies, formatAmps, formatRange, type CurrentGoal, type LegTags, type PushShare } from "./layers";
import { buildMarks, faultMarks, flows, litLeds, liveHoles, partBox, pinPoints, stalledFlows, type FaultMark } from "./marks";

/** Outer size (viewBox units): never changes, so the board never resizes between stages. */
export const BENCH_W = 360;
export const BENCH_H = 392;
/** Height of the tray strip under the viewport when the bench is editable. */
const TRAY_H = 76;
/** A tray tile: 44 px and more on the narrowest phone, also when the lesson draws its board smaller to fit. */
const TILE = 56;
/** Half a fingertip, in CSS pixels: a press may land this far from what it means. */
const FINGER = 22;
const ZOOM_STEP = 1.4;
/** How long an overloaded LED flares, its dots racing, before it burns out. */
const SURGE_MS = 900;

/**
 * True while the LEDs named in `burnt` are on their way to burning out: from the moment they appear, for
 * `SURGE_MS`. A board that opens with one already burnt, or reduced motion, goes straight to the result.
 */
export function useSurge(burnt: string, reduced: boolean): boolean {
  const [spent, setSpent] = useState(burnt);
  useEffect(() => {
    if (burnt === spent) return;
    if (!burnt || reduced) return setSpent(burnt);
    const timer = setTimeout(() => setSpent(burnt), SURGE_MS);
    return () => clearTimeout(timer);
  }, [burnt, spent, reduced]);
  return !reduced && burnt !== "" && burnt !== spent;
}

export const burntLeds = (sim: SimResult | null) => (sim ? Object.keys(sim.parts).filter((id) => sim.parts[id]!.state === "burnt").join() : "");

export interface WorkbenchProps {
  layout: BoardLayout;
  build: Build;
  /** Absent → read-only (no tray, no editing, no zoom buttons). */
  onBuildChange?: (build: Build) => void;
  /**
   * The bench keeps its shape and its zoom but takes no more changes: the build has been powered and
   * passed. Only for benches with `onBuildChange`.
   */
  still?: boolean;
  /** What is wrong with the build (`judgeBuild`): while powered, its one mark takes the place of the simulator's. */
  fault?: BuildFault | null;
  /** Kinds the tray offers. With the wire tool there are never more than two things to place. */
  tray?: readonly PlaceableKind[];
  /** Offer the wire tool. */
  wires?: boolean;
  /** Props new parts start with, by kind (e.g. `{ resistor: { ohms: 330 } }`). */
  defaults?: Partial<Record<PartKind, Record<string, number>>>;
  /** Parts the learner cannot move or remove. */
  locked?: readonly string[];
  powered: boolean;
  /** When given, the workbench draws its own Power switch in the tray. */
  onPowerChange?: (on: boolean) => void;
  /** Replace the simulator's result (fixtures, previews); `undefined` runs `simulate` while powered. */
  sim?: SimResult | null;
  /** Numbers and signs on the board (false during Stage 1). */
  labels?: boolean;
  /**
   * Wires drawn with their second end lifted off the board, left out of the circuit until `t` reaches 1:
   * Stage 1 swings one in (t 0 → 1); a lesson's "loose" toggle holds one at t = 0. An LED here turns round in place; with `drop`, any part comes down into its holes.
   */
  loose?: readonly { wireId: string; t: number; drop?: boolean }[];
  /** Holes whose strips glow, e.g. under a wire end the learner moves with a rail. */
  highlight?: readonly HoleId[];
  /** Room kept free of the board on the right and at the bottom (rails), read-only benches only. */
  inset?: { right?: number; bottom?: number };
  /** The part of the world the camera frames (an editable bench only starts there), and a read-only board's outer height. */
  frame?: Frame;
  /** Draw fault marks (false while the system demonstrates: a wire on its way in is no fault). */
  faults?: boolean;
  /** An open loop's dots stand still in every wire, not just up to the break: the ring was running and stopped. */
  frozen?: boolean;
  /** Wires that carry their current as a number (Stage 2 on). */
  meters?: readonly string[];
  /** The current those wires should carry: it turns emerald when met. */
  goal?: CurrentGoal;
  /** What a full turn of the board's knob does to that current: written instead of the instant's value. */
  range?: [number, number];
  /** The supply's push shared out under the parts. */
  share?: PushShare;
  /** Films: show the instant before an LED burns out. Left out, a board plays that surge by itself. */
  surge?: boolean;
  /** Written beside both battery terminals (Stage 4's "I = 0": the same on either side of the loop). */
  currentTag?: string;
  /** Show the clips under the plastic, 0 (hidden) → 1. */
  xray?: number;
  /** Print the row letters and column numbers on the plate. */
  grid?: boolean;
  /** Clips to name on the board (Stage 4): a hole on the strip and the formula's symbol; `null` names the gap. */
  clipTags?: readonly { hole: HoleId | null; text: string; color: string }[];
  /** Names on the LED's legs ("+" / "−", then "anode" / "cathode"), with the long leg and flat rim in their colours. */
  legTags?: LegTags;
  /** Drawn over the board in viewBox units (rails, in-plane handles); `toScreen` maps world points. */
  overlay?: (toScreen: (p: Pt) => Pt, geo: Geometry) => ReactNode;
  /** Accessible name of the board. */
  label: string;
}

export interface Frame {
  height: number;
  focus?: Rect;
  /** Room for a rail under the focus, kept in every stage so the board never shifts between them. */
  gutter?: number;
  /** A tighter crop for the gate's small boards, when the parts that differ fit in less. */
  gate?: Rect;
}

const DEFAULT_PROPS: Partial<Record<PartKind, Record<string, number>>> = {
  led: { color: 0 },
  resistor: { ohms: 330 },
  switch: { closed: 0 },
  button: { pressed: 0 },
  potentiometer: { ohms: 10000, turn: 0.5 },
  buzzer: {},
};

type Drag =
  | { k: "part"; partId: string | null; kind: PlaceableKind; rot: Rotation; props: Record<string, number>; grab: Pt; start: Pt; moved: boolean; snap: Record<string, HoleId> | null; overTray: boolean }
  /** A wire being drawn, or one end of a placed wire (`partId`, `end`) on its way to another hole. */
  | (WireInHand & { k: "wire"; to: HoleId | null; start: Pt; moved: boolean; overTray: boolean; /** Its first end was set by an earlier tap. */ second: boolean });

/** `from` is the end that stays. */
interface WireInHand {
  from: HoleId;
  partId?: string;
  end?: "a" | "b";
}

type Gesture =
  | { k: "none" }
  | { k: "pan"; last: Pt }
  | { k: "pinch"; dist: number; mid: Pt; view: View }
  | { k: "press"; partId: string }
  | Drag;

/** In hand between two keys or two taps: a part to drop at the cursor, or a wire with one end still to seat. */
type Held = { k: "part"; partId: string | null; kind: PlaceableKind; rot: Rotation; props: Record<string, number> } | (WireInHand & { k: "wire" });

const isTerminal = (hole: HoleId) => parseHole(hole)?.area === "pin";
const apart = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

function nextId(build: Build, kind: string): string {
  let n = 1;
  for (const p of build.parts) {
    const m = new RegExp(`^${kind}(\\d+)$`).exec(p.id);
    if (m) n = Math.max(n, Number(m[1]) + 1);
  }
  return `${kind}${n}`;
}

function samePins(a: Record<string, HoleId> | null, b: Record<string, HoleId> | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return Object.keys(a).every((k) => a[k] === b[k]);
}

export function Workbench({
  layout,
  build,
  onBuildChange,
  still = false,
  fault = null,
  tray = [],
  wires = false,
  defaults,
  locked = [],
  powered,
  onPowerChange,
  sim: simOverride,
  labels = true,
  loose = [],
  highlight = [],
  inset,
  frame,
  faults = true,
  legTags,
  frozen = false,
  currentTag,
  meters = [],
  goal,
  range,
  share,
  surge,
  xray = 0,
  grid = false,
  clipTags = [],
  overlay,
  label,
}: WorkbenchProps) {
  const { t } = useTranslation("learn");
  const speech = useContext(BoardSpeechContext);
  const reduced = usePrefersReducedMotion();
  const editable = !!onBuildChange;
  const outerH = editable ? BENCH_H : (frame?.height ?? BENCH_H);
  const vh = editable ? BENCH_H - TRAY_H : outerH;
  const focus = frame?.focus;
  const geo = useMemo(() => geometry(layout, build), [layout, build]);
  const insetR = editable ? 0 : (inset?.right ?? 0);
  const insetB = editable ? 0 : (inset?.bottom ?? frame?.gutter ?? 0);
  const bounds: ViewBounds = useMemo(() => {
    // An editable bench may look past its focus: only the first view is close up.
    const [ww, wh] = editable ? [geo.width, geo.height] : [focus?.w ?? geo.width, focus?.h ?? geo.height];
    const top = editable ? Math.max(0, -(focus?.y ?? 0)) : 0;
    const fit = Math.min((BENCH_W - insetR) / ww, (vh - insetB) / (wh + top));
    return { vw: BENCH_W - insetR, vh: vh - insetB, ww, wh, top, maxZ: Math.max(fit * 3.2, 2.2) };
  }, [editable, geo.width, geo.height, focus?.w, focus?.h, focus?.y, vh, insetR, insetB]);
  /** The whole-frame view: everything in focus, centred. */
  const home = (): View => {
    const v = fitView(bounds);
    if (editable && focus) {
      const z = Math.min(bounds.vw / focus.w, bounds.vh / focus.h);
      return clampView({ z, tx: -focus.x * z, ty: -focus.y * z }, bounds);
    }
    return focus ? { z: v.z, tx: v.tx - focus.x * v.z, ty: v.ty - focus.y * v.z } : v;
  };

  // Loose wires are drawn lifted and left out of the circuit until they land.
  const looseKey = loose.filter((l) => l.t < 1).map((l) => l.wireId).join();
  const looseWires = useMemo(
    () => loose.flatMap((l) => (l.t < 1 ? build.parts.filter((p) => p.id === l.wireId).map((part) => ({ part, t: l.t, drop: l.drop })) : [])),
    [build, loose],
  );
  const shown = useMemo(
    () => (looseKey ? { parts: build.parts.filter((p) => !looseKey.split(",").includes(p.id)) } : build),
    [build, looseKey],
  );
  const settled = useMemo(() => (simOverride !== undefined ? simOverride : powered ? simulate(shown, layout) : null), [simOverride, powered, shown, layout]);
  const surging = useSurge(burntLeds(settled), reduced);
  const flaring = surge ?? surging;
  const sim = useMemo(() => (flaring && settled ? simulate(shown, layout, { burn: false }) : settled), [flaring, settled, shown, layout]);
  const marks = useMemo(() => {
    if (!sim) return [];
    // A judged build gets one mark, where it goes wrong; an LED burning out first has its flare.
    if (fault) return flaring ? [] : buildMarks(fault, shown, geo);
    const found = faultMarks(sim, shown, geo);
    // A burnt LED smokes in a film too: it is what happens, not a verdict.
    if (!faults || !labels) return found.filter((m) => m.type === "burnt");
    const hanging = looseWires.filter((l) => l.t === 0).flatMap(({ part }): FaultMark[] => {
      const [a, b] = [geo.at(part.pins.a ?? ""), geo.at(part.pins.b ?? "")];
      return a && b ? [{ type: "gap", a: looseEnd(a, b, 0), b, holes: [part.pins.a!, part.pins.b!] }] : [];
    });
    // A part pulled out on purpose is no fault: its empty holes say where the loop is open.
    if (looseWires.some((l) => l.drop)) return found.filter((m) => m.type !== "gap");
    // A loose wire is the break: mark it from its own tip to its hole, not across the board.
    return hanging.length ? [...found.filter((m) => m.type !== "gap"), ...hanging] : found;
  }, [sim, faults, fault, flaring, labels, shown, geo, looseWires]);
  const currents = useMemo(() => (sim ? flows(sim, shown, geo) : []), [sim, shown, geo]);
  /** Dots standing still behind a break, in a loose + wire too: they stop at its tip. */
  const waiting = useMemo(() => {
    if (!sim) return [];
    const tips = looseWires.flatMap(({ part, t }) => {
      const [a, b] = [geo.at(part.pins.a ?? ""), geo.at(part.pins.b ?? "")];
      const fromPlus = build.parts.some((p) => p.kind === "supply" && `${p.id}.+` === part.pins.a);
      return a && b && fromPlus ? [{ partId: part.id, d: wirePath(a, looseEnd(a, b, t)), reverse: false, seconds: 0, length: 0 }] : [];
    });
    return [...stalledFlows(sim, shown, geo, frozen), ...tips];
  }, [sim, shown, geo, looseWires, build, frozen]);
  /** What a powered board shows, for screen readers: whether the LED lights, and where a judged build goes wrong. */
  const status =
    sim && shown.parts.some((p) => p.kind === "led")
      ? [
          ...(fault ? [describeFault(fault, t)] : []),
          t(litLeds(settled ?? sim, shown) > 0 ? "breadboard.say.lit" : "breadboard.say.dark"), ...meters.map((id) => (range ? formatRange(range) : formatAmps((settled ?? sim).parts[id]?.current ?? 0)))].join(", ")
      : "";
  const live = useMemo(() => (sim ? liveHoles(sim, shown) : []), [sim, shown]);

  // ── Viewport ──
  const svgRef = useRef<SVGSVGElement>(null);
  const viewRef = useRef<SVGGElement>(null);
  const view = useRef<View>(home());
  // A new board size starts from the whole-board view; the transform below is read from the ref, so
  // a re-render never undoes a pan or zoom written straight to the DOM.
  const lastBounds = useRef(bounds);
  if (lastBounds.current !== bounds) {
    lastBounds.current = bounds;
    view.current = home();
  }
  const [zoom, setZoom] = useState(view.current.z);
  useEffect(() => setZoom(view.current.z), [bounds]);
  const applyView = useCallback((v: View, commit = true) => {
    view.current = v;
    viewRef.current?.setAttribute("transform", `translate(${v.tx} ${v.ty}) scale(${v.z})`);
    if (commit) setZoom(v.z);
  }, []);

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: e.clientX, y: e.clientY };
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: pt.x, y: pt.y };
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !editable) return;
    const onWheel = (e: WheelEvent) => {
      const p = local(e);
      if (p.y > vh) return;
      e.preventDefault();
      applyView(zoomAt(view.current, Math.exp(-e.deltaY * 0.0015), p, bounds));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [bounds, vh, editable, applyView]); // eslint-disable-line react-hooks/exhaustive-deps

  // The bench keeps its touches. With `touch-action` alone, Chrome still reads the end of a drag as a fling, and the
  // next tap (on Power) only stops that fling. The bench's own buttons need the click a touch turns into.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !editable) return;
    const keep = (e: TouchEvent) => {
      if (e.cancelable && !(e.target as Element).closest("[data-bb-button]")) e.preventDefault();
    };
    svg.addEventListener("touchstart", keep, { passive: false });
    return () => svg.removeEventListener("touchstart", keep);
  }, [editable]);

  // ── Drag state ──
  const gesture = useRef<Gesture>({ k: "none" });
  const pointers = useRef(new Map<number, Pt>());
  const ghostRef = useRef<SVGGElement>(null);
  const bandRef = useRef<SVGPathElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [glow, setGlow] = useState<HoleId[]>([]);
  const kinds = tray.slice(0, wires ? 1 : 2);
  // With nothing but wires to place there is nothing to switch between.
  const [wireMode, setWireMode] = useState(wires && kinds.length === 0);
  /** The part tapped last: it can be put away, or sent to another hole with a tap. */
  const [selected, setSelected] = useState<string | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [cursor, setCursorState] = useState<HoleId>(() => `c${Math.ceil(layout.columns / 2)}`);
  // Keys can arrive faster than renders: the ref is the cursor the next key moves from.
  const cursorRef = useRef(cursor);
  const setCursor = (h: HoleId) => {
    cursorRef.current = h;
    setCursorState(h);
  };
  const [focused, setFocused] = useState(false);
  const [announce, setAnnounce] = useState("");
  const boardRef = useRef<SVGGElement>(null);
  const ids = useId();
  /** CSS pixels per viewBox unit: how large the board is drawn. */
  const [px, setPx] = useState(1);
  useEffect(() => {
    const el = svgRef.current;
    if (!editable || !el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const { width } = el.getBoundingClientRect();
      if (width > 0) setPx(width / BENCH_W);
    };
    measure();
    const size = new ResizeObserver(measure);
    size.observe(el);
    return () => size.disconnect();
  }, [editable]);
  /** Half a fingertip in board units: how far from a hole or an end a press may land. */
  const reach = Math.max(0.5 * P, FINGER / (px * zoom));
  const partName = (kind: PartKind) => t(`breadboard.part.${kind}`);

  const setGlowIfChanged = (holes: HoleId[]) => setGlow((g) => (g.join() === holes.join() ? g : holes));
  const commit = (parts: Part[]) => {
    if (!still) onBuildChange?.({ parts });
  };
  const named = (hole: HoleId) => holeName(hole, t);
  const isLocked = (id: string) => locked.includes(id);

  /** Part leg or wire end sitting in a hole. */
  const partAt = (hole: HoleId) => {
    const here = build.parts.filter((p) => p.kind !== "supply" && Object.values(p.pins).includes(hole));
    // A terminal holds several wires: the learner's own is the one they can take.
    return here.find((p) => !isLocked(p.id)) ?? here[0];
  };

  /** The end of a wire the learner may move, nearest a point. */
  const wireEndAt = (w: Pt): { part: Part; end: "a" | "b"; d: number } | null => {
    let best: { part: Part; end: "a" | "b"; d: number } | null = null;
    for (const part of build.parts) {
      if (part.kind !== "wire" || isLocked(part.id)) continue;
      for (const end of ["a", "b"] as const) {
        const at = geo.at(part.pins[end] ?? "");
        const d = at ? apart(at, w) : Infinity;
        if (d <= reach && (!best || d < best.d)) best = { part, end, d };
      }
    }
    return best;
  };

  const remove = (id: string) => {
    const part = build.parts.find((p) => p.id === id);
    if (!part) return;
    commit(build.parts.filter((x) => x.id !== id));
    setAnnounce(t("breadboard.say.removed", { part: partName(part.kind) }));
    setHeld(null);
    setSelected(null);
  };

  /** Seats the wire's free end: a new wire, or an old one with that end in another hole. */
  const seatWire = (g: WireInHand, to: HoleId) => {
    const moved = g.partId ? build.parts.find((x) => x.id === g.partId) : undefined;
    if (moved && g.end) {
      // Back where it was: nothing has changed, so there is nothing new to check.
      if (moved.pins[g.end] !== to) commit(build.parts.map((x) => (x.id === moved.id ? { ...x, pins: { ...x.pins, [g.end!]: to } } : x)));
    } else commit([...build.parts, { id: nextId(build, "wire"), kind: "wire", pins: { a: g.from, b: to }, props: {} }]);
    setAnnounce(t("breadboard.say.wirePlaced", { from: named(g.from), to: named(to) }));
    setHeld(null);
  };

  /** Where the wire in hand would go for a pointer here; its own first hole means "never mind". */
  const wireTarget = (w: Pt, g: WireInHand): HoleId | null => {
    if (nearestHole(w, geo, reach) === g.from) return g.from;
    const taken = occupiedHoles(build, g.partId ? [g.partId] : []);
    taken.add(g.from);
    return freeHole(w, geo, taken, reach);
  };

  /** Last ghost anchor and rubber-band path, so a re-render draws them where the pointer left them. */
  const ghostAt = useRef<Pt>({ x: 0, y: 0 });
  const bandD = useRef("");
  const moveGhost = (d: Drag & { k: "part" }, pointerWorld: Pt) => {
    const anchor = d.snap ? geo.at(Object.values(d.snap)[0]!)! : { x: pointerWorld.x - d.grab.x, y: pointerWorld.y - d.grab.y };
    ghostAt.current = anchor;
    ghostRef.current?.setAttribute("transform", `translate(${anchor.x} ${anchor.y})`);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!editable || e.button > 0) return;
    const target = e.target as Element;
    if (target.closest("[data-bb-button]")) return; // buttons handle their own clicks
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // No active pointer with that id (synthetic events): moves still reach the svg while over it.
    }
    if (pointers.current.size === 2) {
      // A second finger turns any gesture into a pinch; an unfinished drag is dropped where it began.
      const [a, b] = [...pointers.current.values()] as [Pt, Pt];
      gesture.current = { k: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: view.current };
      setDrag(null);
      setGlowIfChanged([]);
      return;
    }
    if (pointers.current.size > 2) return;
    e.preventDefault();
    const w = toWorld(view.current, p);
    if (still) {
      gesture.current = p.y <= vh ? { k: "pan", last: p } : { k: "none" };
      return;
    }
    const trayKind = target.closest("[data-bb-tray]")?.getAttribute("data-bb-tray");
    const partId = target.closest("[data-bb-part]")?.getAttribute("data-bb-part");
    if (trayKind && isPlaceable(trayKind as PartKind)) {
      const kind = trayKind as PlaceableKind;
      const fp = footprint(kind, 0);
      const last = fp[fp.length - 1]!;
      const d: Drag = { k: "part", partId: null, kind, rot: 0, props: { ...DEFAULT_PROPS[kind], ...defaults?.[kind] }, grab: { x: last.dx / 2, y: last.dy / 2 }, start: p, moved: false, snap: null, overTray: true };
      gesture.current = d;
      return;
    }
    if (p.y > vh) {
      gesture.current = { k: "none" };
      return;
    }
    const pullWire = (hand: WireInHand, to: HoleId | null, second = false) => {
      const d: Drag = { k: "wire", ...hand, to, start: p, moved: false, overTray: false, second };
      gesture.current = d;
      setSelected(null);
      setDrag(d);
      setGlowIfChanged(to ? [hand.from, to] : [hand.from]);
      drawBand(geo.at(hand.from)!, to ? geo.at(to)! : w);
    };
    if (held?.k === "wire") {
      const to = wireTarget(w, held);
      if (to) return pullWire({ from: held.from, partId: held.partId, end: held.end }, to, true);
    }
    // The nearest thing wins: a wire's end, or with the wire tool the free hole beside it.
    const end = wireEndAt(w);
    const hole = nearestHole(w, geo, reach);
    const holeAway = hole ? apart(geo.at(hole)!, w) : Infinity;
    const start = wireMode && hole && (isTerminal(hole) || !partAt(hole)) ? hole : null;
    if (end && !(start && holeAway < end.d)) {
      return pullWire({ from: end.part.pins[end.end === "a" ? "b" : "a"]!, partId: end.part.id, end: end.end }, end.part.pins[end.end]!);
    }
    if (partId && !(start && holeAway <= 0.5 * P)) {
      const part = build.parts.find((x) => x.id === partId);
      if (part && isPlaceable(part.kind)) {
        if (powered && part.kind === "button") {
          gesture.current = { k: "press", partId };
          commit(build.parts.map((x) => (x.id === partId ? { ...x, props: { ...x.props, pressed: 1 } } : x)));
          return;
        }
        const first = geo.at(Object.values(part.pins)[0] ?? "")!;
        const d: Drag = { k: "part", partId, kind: part.kind, rot: rotationOf(part, geo.at), props: part.props, grab: { x: w.x - first.x, y: w.y - first.y }, start: p, moved: false, snap: part.pins as Record<string, HoleId>, overTray: false };
        gesture.current = d;
        return;
      }
    }
    if (start) return pullWire({ from: start }, null);
    const chosen = selected && hole && !isTerminal(hole) ? build.parts.find((x) => x.id === selected) : undefined;
    if (chosen && isPlaceable(chosen.kind)) {
      // A tapped part follows the next tap: the way to move it without dragging.
      const rot = rotationOf(chosen, geo.at);
      const d: Drag = { k: "part", partId: chosen.id, kind: chosen.kind, rot, props: chosen.props, grab: { x: 0, y: 0 }, start: p, moved: true, snap: snapPart(chosen.kind, rot, w, geo, occupiedHoles(build, [chosen.id])), overTray: false };
      gesture.current = d;
      setDrag(d);
      setGlowIfChanged(d.snap ? Object.values(d.snap) : []);
      moveGhost(d, w);
      return;
    }
    setSelected(null);
    gesture.current = { k: "pan", last: p };
  };

  const drawBand = (a: Pt, b: Pt) => {
    bandD.current = wirePath(a, b);
    bandRef.current?.setAttribute("d", bandD.current);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (g.k === "pinch") {
      const [a, b] = [...pointers.current.values()] as [Pt, Pt];
      if (!a || !b) return;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const factor = Math.hypot(a.x - b.x, a.y - b.y) / g.dist;
      const z = zoomAt(g.view, factor, g.mid, bounds);
      applyView(clampView({ ...z, tx: z.tx + mid.x - g.mid.x, ty: z.ty + mid.y - g.mid.y }, bounds), false);
      return;
    }
    if (g.k === "pan") {
      const v = view.current;
      applyView(clampView({ ...v, tx: v.tx + p.x - g.last.x, ty: v.ty + p.y - g.last.y }, bounds), false);
      g.last = p;
      return;
    }
    const w = toWorld(view.current, p);
    if (g.k === "part") {
      if (!g.moved) {
        if (Math.hypot(p.x - g.start.x, p.y - g.start.y) < 6) return;
        g.moved = true;
        moveGhost(g, w);
        setDrag({ ...g });
      }
      const overTray = p.y > vh;
      const taken = occupiedHoles(build, g.partId ? [g.partId] : []);
      const snap = overTray ? null : snapPart(g.kind, g.rot, { x: w.x - g.grab.x, y: w.y - g.grab.y }, geo, taken);
      if (!samePins(snap, g.snap) || overTray !== g.overTray) {
        g.snap = snap;
        g.overTray = overTray;
        setDrag({ ...g });
        setGlowIfChanged(snap ? Object.values(snap) : []);
      }
      moveGhost(g, w);
      return;
    }
    if (g.k === "wire") {
      if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 6) return;
      const overTray = p.y > vh;
      const to = overTray ? null : wireTarget(w, g);
      drawBand(geo.at(g.from)!, to ? geo.at(to)! : w);
      if (!g.moved || to !== g.to || overTray !== g.overTray) {
        g.moved = true;
        g.to = to;
        g.overTray = overTray;
        setDrag({ ...g });
        setGlowIfChanged(to ? [g.from, to] : [g.from]);
      }
    }
  };

  const endGesture = (e: PointerEvent<SVGSVGElement>, cancelled = false) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g.k === "pinch") {
      if (pointers.current.size === 0) {
        gesture.current = { k: "none" };
        setZoom(view.current.z);
      }
      return;
    }
    gesture.current = { k: "none" };
    setDrag(null);
    setGlowIfChanged([]);
    if (cancelled) return;
    if (g.k === "pan") setZoom(view.current.z);
    else if (g.k === "press") commit(build.parts.map((x) => (x.id === g.partId ? { ...x, props: { ...x.props, pressed: 0 } } : x)));
    else if (g.k === "part") dropPart(g);
    else if (g.k === "wire") dropWire(g);
  };

  const dropWire = (g: Drag & { k: "wire" }) => {
    if (g.overTray) {
      if (g.partId) remove(g.partId);
    } else if (!g.moved && !g.second) {
      // A tap takes it in hand: the next tap says where it goes.
      setHeld({ k: "wire", from: g.from, partId: g.partId, end: g.end });
      setAnnounce(g.partId ? t("breadboard.say.picked", { part: partName("wire") }) : t("breadboard.say.wireFrom", { hole: named(g.from) }));
    } else if (g.to === g.from) setHeld(null);
    else if (g.to) seatWire(g, g.to);
  };

  const dropPart = (g: Drag & { k: "part" }) => {
    if (!g.moved) {
      // A tap: a tray tile adds the part at the nearest free spot; a placed part turns (or, powered, a switch flips).
      if (!g.partId) return addNear(g.kind);
      const part = build.parts.find((x) => x.id === g.partId)!;
      if (powered && part.kind === "switch") {
        commit(build.parts.map((x) => (x.id === part.id ? { ...x, props: { ...x.props, closed: x.props.closed === 1 ? 0 : 1 } } : x)));
        return;
      }
      setSelected(part.id);
      return turn(part);
    }
    if (g.overTray) {
      if (g.partId) remove(g.partId);
      return;
    }
    if (!g.snap) return;
    if (g.partId) {
      const before = build.parts.find((x) => x.id === g.partId);
      if (!samePins(g.snap, (before?.pins ?? null) as Record<string, HoleId> | null)) commit(build.parts.map((x) => (x.id === g.partId ? { ...x, pins: g.snap! } : x)));
    } else commit([...build.parts, { id: nextId(build, g.kind), kind: g.kind, pins: g.snap, props: g.props }]);
    setAnnounce(t("breadboard.say.placed", { part: partName(g.kind), hole: Object.values(g.snap)[0] }));
  };

  const addNear = (kind: PlaceableKind) => {
    // Beside the tray it came from, clear of the circuit that is already there.
    const v = view.current;
    const near = toWorld(v, { x: BENCH_W / 2, y: vh - P * v.z });
    const pins = autoPlace(kind, near, geo, occupiedHoles(build));
    if (!pins) return setAnnounce(t("breadboard.say.blocked"));
    const id = nextId(build, kind);
    commit([...build.parts, { id, kind, pins, props: { ...DEFAULT_PROPS[kind], ...defaults?.[kind] } }]);
    setSelected(id);
    setAnnounce(t("breadboard.say.placed", { part: partName(kind), hole: Object.values(pins)[0] }));
  };

  /** Turn a placed part a quarter turn about its first leg (the next turn that fits). */
  const turn = (part: Part) => {
    if (!isPlaceable(part.kind)) return;
    const first = geo.at(Object.values(part.pins)[0] ?? "");
    if (!first) return;
    const r0 = rotationOf(part, geo.at);
    const taken = occupiedHoles(build, [part.id]);
    for (let i = 1; i < 4; i++) {
      const r = ((r0 + i) % 4) as Rotation;
      const pins = snapPart(part.kind, r, first, geo, taken);
      if (pins && Object.values(pins)[0] === Object.values(part.pins)[0]) {
        commit(build.parts.map((x) => (x.id === part.id ? { ...x, pins } : x)));
        return;
      }
    }
    setAnnounce(t("breadboard.say.blocked"));
  };

  // ── Keyboard path ──
  const heldSnap = useMemo(() => {
    if (!held || held.k !== "part") return null;
    const at = geo.at(cursor);
    return at ? snapPart(held.kind, held.rot, at, geo, occupiedHoles(build, held.partId ? [held.partId] : [])) : null;
  }, [held, cursor, geo, build]);
  const keyGlow = !held ? [] : held.k === "wire" ? [held.from, ...(focused ? [cursor] : [])] : focused && heldSnap ? Object.values(heldSnap) : [];

  const describe = (hole: HoleId) => {
    const part = partAt(hole);
    if (isTerminal(hole)) return [named(hole), ...(part ? [partName(part.kind)] : [])].join(", ");
    return part ? t("breadboard.say.holeWith", { hole, part: partName(part.kind) }) : t("breadboard.say.hole", { hole });
  };

  const moveCursor = (next: HoleId) => {
    setCursor(next);
    setAnnounce(describe(next));
    const at = geo.at(next);
    if (at) applyView(revealPoint(view.current, at, bounds));
  };

  const onBoardKey = (e: KeyboardEvent<SVGGElement>) => {
    if (!editable || still) return;
    const k = e.key;
    if (k.startsWith("Arrow") || k === "Home" || k === "End") {
      e.preventDefault();
      moveCursor(stepCursor(cursorRef.current, k, geo, build));
    } else if (k === "Enter" || k === " ") {
      e.preventDefault();
      if (held?.k === "part") {
        if (!heldSnap) return setAnnounce(t("breadboard.say.blocked"));
        const before = build.parts.find((x) => x.id === held.partId)?.pins as Record<string, HoleId> | undefined;
        if (before && samePins(before, heldSnap)) setHeld(null);
        else if (held.partId) commit(build.parts.map((x) => (x.id === held.partId ? { ...x, pins: heldSnap } : x)));
        else commit([...build.parts, { id: nextId(build, held.kind), kind: held.kind, pins: heldSnap, props: held.props }]);
        setAnnounce(t("breadboard.say.placed", { part: partName(held.kind), hole: cursor }));
        setHeld(null);
      } else if (held?.k === "wire") {
        const other = isTerminal(cursor) ? undefined : partAt(cursor);
        if (cursor === held.from || (other && other.id !== held.partId)) return setAnnounce(t("breadboard.say.blocked"));
        seatWire(held, cursor);
      } else {
        const part = partAt(cursor);
        if (part && !isLocked(part.id) && isPlaceable(part.kind)) {
          setHeld({ k: "part", partId: part.id, kind: part.kind, rot: rotationOf(part, geo.at), props: part.props });
          setAnnounce(t("breadboard.say.picked", { part: partName(part.kind) }));
        } else if (part?.kind === "wire" && !isLocked(part.id) && !(wireMode && isTerminal(cursor))) {
          const end = part.pins.b === cursor ? "b" : "a";
          setHeld({ k: "wire", from: part.pins[end === "a" ? "b" : "a"]!, partId: part.id, end });
          setAnnounce(t("breadboard.say.picked", { part: partName("wire") }));
        } else if (wireMode && (!part || isTerminal(cursor))) {
          setHeld({ k: "wire", from: cursor });
          setAnnounce(t("breadboard.say.wireFrom", { hole: named(cursor) }));
        }
      }
    } else if (k === "r" || k === "R") {
      e.preventDefault();
      if (held?.k === "part") setHeld({ ...held, rot: ((held.rot + 1) % 4) as Rotation });
      else {
        const part = partAt(cursor);
        if (part && !isLocked(part.id)) turn(part);
      }
    } else if (k === "Delete" || k === "Backspace") {
      const part = held ? build.parts.find((x) => x.id === held.partId) : partAt(cursor);
      if (part && !isLocked(part.id)) {
        e.preventDefault();
        remove(part.id);
      }
    } else if (k === "Escape" && held) {
      e.preventDefault();
      setHeld(null);
    }
  };

  const pickFromTray = (kind: PlaceableKind) => {
    setSelected(null);
    setHeld({ k: "part", partId: null, kind, rot: 0, props: { ...DEFAULT_PROPS[kind], ...defaults?.[kind] } });
    setAnnounce(t("breadboard.say.picked", { part: partName(kind) }));
    boardRef.current?.focus();
  };

  // ── Render ──
  const draggingPart = drag?.k === "part" && drag.moved ? drag : null;
  const hiddenIds = [
    ...(draggingPart?.partId ? [draggingPart.partId] : []),
    ...(held?.partId ? [held.partId] : []),
    ...(drag?.k === "wire" && drag.partId ? [drag.partId] : []),
  ];
  const inHand = held?.partId ?? selected;
  const chosen = selected ? build.parts.find((p) => p.id === selected) : undefined;
  const chosenBox = chosen && !drag && !still ? partBox(chosen, geo) : null;
  // With its own Power switch in the tray, the bench keeps its zoom buttons over the board.
  const zoomAtTray = !onPowerChange;
  const cursorAt = geo.at(cursor);
  const fitZ = fitView(bounds).z;

  return (
    <div className="relative" data-workbench>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${BENCH_W} ${outerH}`}
        // A lesson's bench is named as a whole, rails included; the open bench names its board below.
        {...(editable
          ? {}
          : {
              role: speech.operable ? "group" : "img",
              "aria-label": speech.label || label,
              "aria-roledescription": t("breadboard.board"),
              "aria-describedby": speech.describedBy,
            })}
        className={`block h-auto w-full select-none${editable ? " touch-none" : ""}${labels ? "" : " gb-anchoring"}`}
        style={{ fontFamily: "var(--font-sans)", fontVariantNumeric: "tabular-nums" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endGesture(e)}
        onPointerCancel={(e) => endGesture(e, true)}
      >
        <BenchStyles />
        <GlowDefs />
        <clipPath id={`${ids}view`}>
          <rect x={0} y={0} width={BENCH_W} height={vh} />
        </clipPath>
        <g
          ref={boardRef}
          className="bb-board"
          {...(editable
            ? {
                ...(still ? { role: "img" } : { role: "application", tabIndex: 0 }),
                "aria-label": speech.label || label,
                "aria-roledescription": t("breadboard.board"),
                "aria-describedby": [speech.describedBy, `${ids}parts`, !still && `${ids}help`].filter(Boolean).join(" "),
              }
            : { "aria-hidden": true })}
          onKeyDown={onBoardKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          clipPath={`url(#${ids}view)`}
        >
          <rect x={0} y={0} width={BENCH_W} height={vh} fill="transparent" />
          <g ref={viewRef} transform={`translate(${view.current.tx} ${view.current.ty}) scale(${view.current.z})`}>
            <Plate geo={geo} />
            {grid && labels && <GridNames geo={geo} inGap={editable} />}
            {xray > 0 && <Clips geo={geo} t={xray} />}
            {live.length > 0 && <LiveStrips geo={geo} holes={live} />}
            <StripGlow geo={geo} holes={[...glow, ...keyGlow, ...highlight]} />
            <Supplies build={shown} labels={labels} />
            <Parts build={shown} geo={geo} sim={sim} hidden={hiddenIds} locked={locked} reduced={reduced} interactive={editable && !still} tags={labels} legTags={legTags} reach={reach} />
            {chosenBox && <rect x={chosenBox.x} y={chosenBox.y} width={chosenBox.w} height={chosenBox.h} rx={0.4 * P} fill="none" stroke={GLOW} strokeWidth={2} pointerEvents="none" data-chosen />}
            {looseWires.map((l) => (
              <LooseWire key={l.part.id} part={l.part} t={l.t} drop={l.drop} geo={geo} />
            ))}
            {faults &&
              labels &&
              looseWires.flatMap((l) =>
                l.drop ? pinPoints(l.part, geo).map((p, i) => <circle key={`${l.part.id}${i}`} cx={p.x} cy={p.y} r={0.42 * P} fill="none" stroke={INK} strokeWidth={1.8} strokeDasharray="3 2.5" pointerEvents="none" data-empty-hole />) : [],
              )}
            <FlowDots flows={currents} reduced={reduced} />
            <FlowDots flows={waiting} reduced={reduced} stalled />
            <Faults marks={marks} reduced={reduced} />
            {share && <PushBar geo={geo} share={share} />}
            {labels && (sim || goal) && meters.length > 0 && <Meters build={shown} geo={geo} sim={sim} wires={meters} goal={goal} range={range} />}
            {clipTags.map(({ hole, text, color }) => {
              // Beside the strip it names, or in the centre gap.
              const r = hole ? geo.stripRect(hole) : null;
              const at = r ? { x: r.x - 6, y: r.y + r.h / 2 } : { x: geo.channel.x + 12, y: geo.channel.y + geo.channel.h / 2 };
              return (
                <text key={text} x={at.x} y={at.y + 5} fontSize={14} fontWeight={700} textAnchor={r ? "end" : "start"} fill={color} paintOrder="stroke" stroke={PANEL} strokeWidth={5} strokeLinejoin="round" data-clip-tag={hole ?? "gap"}>
                  {text}
                </text>
              );
            })}
            {currentTag &&
              suppliesOf(build).flatMap((s) =>
                [Math.min(s.plus.y, s.minus.y) - 18, Math.max(s.plus.y, s.minus.y) + 26].map((y, i) => (
                  <text key={`${s.id}${i}`} x={s.plus.x - 4} y={y} fontSize={14} fontWeight={700} textAnchor="middle" fill={bandColor("violet")} paintOrder="stroke" stroke={GROUND} strokeWidth={4} strokeLinejoin="round" data-current-tag>
                    {currentTag}
                  </text>
                )),
              )}
            {/* Rubber band of a wire being drawn, or of a wire end being moved. */}
            <path ref={bandRef} d={drag?.k === "wire" ? bandD.current : ""} fill="none" stroke={GLOW} strokeWidth={4} strokeLinecap="round" strokeDasharray="6 5" pointerEvents="none" />
            {draggingPart && (
              <g ref={ghostRef} transform={`translate(${ghostAt.current.x} ${ghostAt.current.y})`} pointerEvents="none" opacity={draggingPart.overTray ? 0.35 : draggingPart.snap ? 0.95 : 0.6}>
                <PartGlyph part={{ id: "ghost", kind: draggingPart.kind, pins: {}, props: draggingPart.props }} pts={footprint(draggingPart.kind, draggingPart.rot).map((f) => ({ x: f.dx, y: f.dy }))} />
              </g>
            )}
            {focused && held?.k === "part" && cursorAt && (
              <g pointerEvents="none" opacity={heldSnap ? 0.95 : 0.5} transform={`translate(${cursorAt.x} ${cursorAt.y})`}>
                <PartGlyph part={{ id: "held", kind: held.kind, pins: {}, props: held.props }} pts={footprint(held.kind, held.rot).map((f) => ({ x: f.dx, y: f.dy }))} />
              </g>
            )}
            {focused && editable && cursorAt && <circle cx={cursorAt.x} cy={cursorAt.y} r={0.5 * P} fill="none" stroke={GLOW} strokeWidth={2.5} pointerEvents="none" data-cursor={cursor} />}
          </g>
        </g>

        {overlay?.((p) => ({ x: p.x * view.current.z + view.current.tx, y: p.y * view.current.z + view.current.ty }), geo)}
        {editable && (
          <>
            <Tray
              y={vh}
              kinds={still ? [] : kinds}
              wires={wires && !still}
              wireMode={wireMode}
              onWireMode={(byKey) => {
                setWireMode((m) => !m);
                setSelected(null);
                if (held?.k === "wire") setHeld(null);
                if (byKey && !wireMode) boardRef.current?.focus();
              }}
              onRemove={
                inHand && !still
                  ? () => {
                      remove(inHand);
                      boardRef.current?.focus();
                    }
                  : undefined
              }
              onPick={pickFromTray}
              powered={powered}
              onPowerChange={onPowerChange}
              nameOf={partName}
              t={t}
              dropping={draggingPart ? !!draggingPart.partId && draggingPart.overTray : drag?.k === "wire" && !!drag.partId && drag.overTray}
            />
            <ZoomButton
              x={BENCH_W - 12 - TILE}
              y={zoomAtTray ? vh + (TRAY_H - TILE) / 2 : vh - 2 * TILE - 16}
              label={t("breadboard.zoomIn")}
              disabled={zoom >= bounds.maxZ - 1e-6}
              onPress={() => applyView(zoomAt(view.current, ZOOM_STEP, { x: BENCH_W / 2, y: vh / 2 }, bounds))}
              plus
            />
            <ZoomButton
              x={zoomAtTray ? BENCH_W - 20 - 2 * TILE : BENCH_W - 12 - TILE}
              y={zoomAtTray ? vh + (TRAY_H - TILE) / 2 : vh - TILE - 8}
              label={t("breadboard.zoomOut")}
              disabled={zoom <= fitZ + 1e-6}
              onPress={() => applyView(zoomAt(view.current, 1 / ZOOM_STEP, { x: BENCH_W / 2, y: vh / 2 }, bounds))}
            />
          </>
        )}
      </svg>
      {editable && (
        <>
          <p id={`${ids}help`} className="sr-only">
            {t("breadboard.help")}
          </p>
          <p id={`${ids}parts`} className="sr-only">
            {describeBuild(build, t)}
          </p>
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {flaring ? "" : status}
      </p>
    </div>
  );
}

/** Where a loose wire's free end hangs: lifted off the board, part way to its hole (`t` = 1: in it). */
export function looseEnd(a: Pt, b: Pt, t: number): Pt {
  const lift = (1 - t) * 1.6 * P;
  return { x: a.x + (b.x - a.x) * (0.35 + 0.65 * t), y: a.y + (b.y - a.y) * (0.35 + 0.65 * t) - lift };
}

/** An LED lifted out and turning about its own upright axis: edge on at `t` = 0, back in its holes at 1. */
function TurningLed({ part, t, geo }: { part: Part; t: number; geo: Geometry }) {
  const pts = pinPoints(part, geo);
  if (pts.length < 2) return null;
  const x = (pts[0]!.x + pts[1]!.x) / 2;
  return (
    <g data-bb-loose={part.id} transform={`translate(${x} ${-(1 - t) * 0.35 * P}) scale(${Math.max(0.04, t)} 1) translate(${-x} 0)`}>
      <PartGlyph part={part} pts={pts} />
    </g>
  );
}

/** A part on its way in: a wire swings in from its first end as `t` goes to 1; with `drop` the whole part comes down. */
function LooseWire({ part, t, drop = false, geo }: { part: Part; t: number; drop?: boolean; geo: Geometry }) {
  if (drop) {
    return (
      <g data-bb-loose={part.id} transform={`translate(0 ${-(1 - t) * 2 * P})`} opacity={Math.min(1, t * 4)}>
        <PartGlyph part={part} pts={pinPoints(part, geo)} />
      </g>
    );
  }
  if (part.kind === "led") return <TurningLed part={part} t={t} geo={geo} />;
  const a = geo.at(part.pins.a ?? "");
  const b = geo.at(part.pins.b ?? "");
  if (!a || !b) return null;
  const end = looseEnd(a, b, t);
  return (
    <g data-bb-loose={part.id}>
      <PartGlyph part={part} pts={[a, end]} />
      {/* The open tip: a small ring where the end would seat, so a loose end reads as a gap. */}
      {t === 0 && <circle cx={end.x} cy={end.y} r={0.28 * P} fill="none" stroke="var(--color-gb-mute)" strokeWidth={1.5} strokeDasharray="2 2" pointerEvents="none" />}
    </g>
  );
}

function ZoomButton({ x, y, label, disabled, onPress, plus = false }: { x: number; y: number; label: string; disabled: boolean; onPress: () => void; plus?: boolean }) {
  const s = TILE;
  const press = () => !disabled && onPress();
  return (
    <g
      className="bb-btn"
      data-bb-button
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={press}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          press();
        }
      }}
    >
      <rect className="bb-btn-face" x={x} y={y} width={s} height={s} rx={5} fill={PANEL} stroke={SEAM} strokeWidth={1} />
      <line x1={x + 20} x2={x + s - 20} y1={y + s / 2} y2={y + s / 2} stroke={INK} strokeWidth={2} strokeLinecap="round" />
      {plus && <line x1={x + s / 2} x2={x + s / 2} y1={y + 20} y2={y + s - 20} stroke={INK} strokeWidth={2} strokeLinecap="round" />}
    </g>
  );
}

function Tray({
  y,
  kinds,
  wires,
  wireMode,
  onWireMode,
  onRemove,
  onPick,
  powered,
  onPowerChange,
  nameOf,
  t,
  dropping,
}: {
  y: number;
  kinds: readonly PlaceableKind[];
  wires: boolean;
  wireMode: boolean;
  onWireMode: (byKey: boolean) => void;
  /** Puts away what is in hand; absent when nothing is. */
  onRemove?: () => void;
  onPick: (kind: PlaceableKind) => void;
  powered: boolean;
  onPowerChange?: (on: boolean) => void;
  nameOf: (kind: PartKind) => string;
  t: (key: string) => string;
  dropping: boolean;
}) {
  const tile = TILE;
  const top = y + (TRAY_H - tile) / 2;
  const items = [...kinds.map((k) => ({ kind: k as PlaceableKind | "wire" })), ...(wires ? [{ kind: "wire" as const }] : [])];
  return (
    <g role="group" aria-label={t("breadboard.tray")}>
      <rect x={0} y={y} width={BENCH_W} height={TRAY_H} fill={dropping ? bandFill("red", 8) : GROUND} />
      <line x1={0} x2={BENCH_W} y1={y + 0.5} y2={y + 0.5} stroke={dropping ? bandColor("red") : SEAM} strokeWidth={1} />
      {items.map((item, i) => {
        const x = 12 + i * (tile + 8);
        const isWire = item.kind === "wire";
        const active = isWire && wireMode;
        const activate = (byKey: boolean) => (isWire ? onWireMode(byKey) : onPick(item.kind as PlaceableKind));
        return (
          <g
            key={item.kind}
            className="bb-btn"
            data-bb-tray={isWire ? undefined : item.kind}
            data-bb-button={isWire ? true : undefined}
            role="button"
            tabIndex={0}
            aria-label={nameOf(item.kind)}
            aria-pressed={isWire ? wireMode : undefined}
            // A finger on a part is a drag or a tap of the board's; a screen reader's click comes with no finger.
            onClick={(e) => (isWire || e.detail === 0) && activate(e.detail === 0)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                activate(true);
              }
            }}
            style={{ cursor: isWire ? "pointer" : "grab" }}
          >
            <rect className="bb-btn-face" x={x} y={top} width={tile} height={tile} rx={5} fill={active ? bandFill("blue", 14) : PANEL} stroke={active ? GLOW : SEAM} strokeWidth={active ? 2 : 1} />
            <TrayIcon kind={item.kind} x={x + tile / 2} y={top + tile / 2} />
          </g>
        );
      })}
      {onRemove && <BinButton x={12 + items.length * (tile + 8)} y={top} label={t("breadboard.remove")} onPress={onRemove} />}
      {onPowerChange && <PowerSwitch y={top} h={tile} on={powered} onChange={onPowerChange} label={t("breadboard.power")} />}
    </g>
  );
}

/** Puts away the part or the wire in hand: the way to do it without dragging it to the tray. */
function BinButton({ x, y, label, onPress }: { x: number; y: number; label: string; onPress: () => void }) {
  const [cx, cy] = [x + TILE / 2, y + TILE / 2];
  return (
    <g
      className="bb-btn"
      data-bb-button
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onPress}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPress();
        }
      }}
    >
      <rect className="bb-btn-face" x={x} y={y} width={TILE} height={TILE} rx={5} fill={PANEL} stroke={SEAM} strokeWidth={1} />
      <g pointerEvents="none" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={`M${cx - 10} ${cy - 7} H${cx + 10} M${cx - 4} ${cy - 7} V${cy - 11} H${cx + 4} V${cy - 7}`} />
        <path d={`M${cx - 7.5} ${cy - 7} L${cx - 6.5} ${cy + 11} H${cx + 6.5} L${cx + 7.5} ${cy - 7} M${cx - 2.5} ${cy - 2} V${cy + 6} M${cx + 2.5} ${cy - 2} V${cy + 6}`} />
      </g>
    </g>
  );
}

/** A tray tile's picture: the part itself, shrunk, centred on the tile. */
function TrayIcon({ kind, x, y }: { kind: PlaceableKind | "wire"; x: number; y: number }) {
  if (kind === "wire") {
    return (
      <g pointerEvents="none">
        <path d={`M${x - 15} ${y + 9} Q${x} ${y - 16} ${x + 15} ${y + 9}`} fill="none" stroke={GLOW} strokeWidth={4} strokeLinecap="round" />
        <circle cx={x - 15} cy={y + 9} r={2.6} fill={INK} />
        <circle cx={x + 15} cy={y + 9} r={2.6} fill={INK} />
      </g>
    );
  }
  const fp = footprint(kind, 0);
  const span = fp[fp.length - 1]!.dx;
  const k = Math.min(1, 40 / Math.max(span, P));
  // Bodies that stand off their legs (LED dome, switch, button, knob) are shifted down to centre on the tile.
  const lift = kind === "led" ? 0.5 * P : kind === "switch" ? 0.45 * P : kind === "button" ? 0.55 * P : kind === "potentiometer" ? 1.1 * P : 0;
  return (
    <g pointerEvents="none" transform={`translate(${x - (span * k) / 2} ${y + lift * k}) scale(${k})`}>
      <PartGlyph part={{ id: "tray", kind, pins: {}, props: DEFAULT_PROPS[kind] ?? {} }} pts={fp.map((f) => ({ x: f.dx, y: f.dy }))} />
    </g>
  );
}

function PowerSwitch({ y, h, on, onChange, label }: { y: number; h: number; on: boolean; onChange: (on: boolean) => void; label: string }) {
  // Wide enough for the longest translation ("Alimentation"); long labels step down a size.
  const w = 140;
  const x = BENCH_W - 12 - w;
  const size = label.length > 9 ? 14 : 16;
  const toggle = () => onChange(!on);
  return (
    <g
      className="bb-btn"
      data-bb-button
      role="switch"
      tabIndex={0}
      aria-checked={on}
      aria-label={label}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
    >
      <rect className="bb-btn-face" x={x} y={y} width={w} height={h} rx={5} fill={on ? PANEL : INK} stroke={INK} strokeWidth={1} />
      <circle cx={x + 22} cy={y + h / 2} r={6} fill={on ? bandColor("amber") : "none"} stroke={on ? bandColor("amber") : GROUND} strokeWidth={2} />
      <text x={x + 38} y={y + h / 2 + size / 3} fontSize={size} fontWeight={700} fill={on ? INK : GROUND} pointerEvents="none">
        {label}
      </text>
    </g>
  );
}
