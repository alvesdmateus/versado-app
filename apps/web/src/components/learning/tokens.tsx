import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { bandColor } from "./bands";
import type { ControlDef, Values } from "./interactives";

/**
 * Pieces for blanks: an answer the learner assembles instead of picking. The board draws a blank for
 * each control (`data-slot` = its variable name) and this tray holds the pieces that fit them: values
 * for the gaps in a line, or whole lines for the gaps in a program. A piece is dragged onto a blank, or
 * tapped to drop into the first empty one; each exists once, so a placed piece leaves a hole in the tray
 * and a tap on the hole (or on the filled blank) brings it back.
 */

/** Furthest a dropped piece may be from a blank and still snap into it, in CSS pixels. */
const REACH = 40;
/** Movement that turns a tap into a drag, in CSS pixels. */
const DRAG_FROM = 6;

/** The blank a piece sits in, if any. */
export const holderOf = (controls: ControlDef[], values: Values, piece: number) =>
  controls.find((c) => values[c.variableName] === piece);

/** Where a tapped piece goes: the first empty blank, or the last open one when all are full. */
export function slotForTap(controls: ControlDef[], values: Values, locked: readonly string[] = []): string | undefined {
  const open = controls.filter((c) => !locked.includes(c.variableName));
  return (open.find((c) => values[c.variableName] === undefined) ?? open[open.length - 1])?.variableName;
}

/** Values with one control set, or emptied again when a piece is taken back. */
export function withValue(values: Values, name: string, value: number | undefined): Values {
  const next = { ...values };
  if (value === undefined) delete next[name];
  else next[name] = value;
  return next;
}

/** The nearest of some boxes to a point, if one is within reach. */
export function nearestBox<T extends { left: number; right: number; top: number; bottom: number }>(boxes: T[], x: number, y: number, reach = REACH): T | undefined {
  let best: T | undefined;
  let near = reach;
  for (const b of boxes) {
    const d = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
    if (d < near || (d === 0 && best === undefined)) {
      near = d;
      best = b;
    }
  }
  return best;
}

export function TokenTray({
  controls,
  values,
  onChange,
  onClear,
  disabled,
  locked = [],
}: {
  /** The blanks, in reading order. They share one set of pieces (`choices`). */
  controls: ControlDef[];
  values: Values;
  onChange: (name: string, value: number) => void;
  onClear?: (name: string) => void;
  disabled?: boolean;
  locked?: string[];
}) {
  const { t } = useTranslation("learn");
  const first = controls[0];
  if (!first) return null;
  const label = (piece: number) => first.optionLabels?.[first.choices!.indexOf(piece)] ?? String(piece);
  const pieces = first.choices!.filter((p) => {
    const holder = holderOf(controls, values, p);
    return !holder || !locked.includes(holder.variableName);
  });
  return (
    <div role="group" aria-label={t("tokens.tray")} className="flex min-h-[44px] flex-wrap items-center justify-center gap-2">
      {pieces.map((piece) => {
        const holder = holderOf(controls, values, piece);
        return (
          <Piece
            key={piece}
            text={label(piece)}
            line={first.piece === "line"}
            name={holder ? t("tokens.placed", { piece: label(piece), slot: holder.label }) : label(piece)}
            placed={!!holder}
            disabled={disabled}
            onTap={() => {
              if (holder) onClear?.(holder.variableName);
              else {
                const slot = slotForTap(controls, values, locked);
                if (slot) onChange(slot, piece);
              }
            }}
            onDrop={(slot) => {
              if (controls.some((c) => c.variableName === slot) && !locked.includes(slot)) onChange(slot, piece);
            }}
          />
        );
      })}
    </div>
  );
}

function Piece({
  text,
  name,
  line,
  placed,
  disabled,
  onTap,
  onDrop,
}: {
  text: string;
  name: string;
  line: boolean;
  placed: boolean;
  disabled?: boolean;
  onTap: () => void;
  onDrop: (slot: string) => void;
}) {
  const from = useRef<{ x: number; y: number } | null>(null);
  /** The browser sends a click after a drag too: that one is not a tap. */
  const dragged = useRef(false);
  const hot = useRef<Element | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  const mark = (el: Element | null) => {
    if (hot.current === el) return;
    hot.current?.removeAttribute("data-hot");
    el?.setAttribute("data-hot", "");
    hot.current = el;
  };
  const under = (e: PointerEvent) => {
    const slots = [...document.querySelectorAll<SVGElement>("[data-slot]")].map((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { el, left, right, top, bottom };
    });
    return nearestBox(slots, e.clientX, e.clientY)?.el ?? null;
  };
  const end = () => {
    from.current = null;
    mark(null);
    setOffset(null);
  };

  return (
    <button
      type="button"
      className="gb-piece"
      data-line={line || undefined}
      data-placed={placed || undefined}
      data-dragging={offset ? "" : undefined}
      disabled={disabled}
      aria-pressed={placed}
      aria-label={name}
      style={{ ["--band" as string]: bandColor(line ? "slate" : "amber"), transform: offset ? `translate(${offset.x}px, ${offset.y}px) scale(1.06)` : undefined }}
      onPointerDown={(e) => {
        dragged.current = false;
        if (placed || e.button !== 0) return;
        from.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!from.current) return;
        const x = e.clientX - from.current.x;
        const y = e.clientY - from.current.y;
        if (!dragged.current && Math.hypot(x, y) < DRAG_FROM) return;
        dragged.current = true;
        setOffset({ x, y });
        mark(under(e));
      }}
      onPointerUp={(e) => {
        const slot = from.current && dragged.current ? under(e)?.getAttribute("data-slot") : null;
        end();
        if (slot) onDrop(slot);
      }}
      onPointerCancel={end}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") dragged.current = false;
      }}
      onClick={() => {
        if (dragged.current) dragged.current = false;
        else onTap();
      }}
    >
      <span className={placed ? "invisible" : undefined}>{text}</span>
    </button>
  );
}
