import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { bandColor, bandFill, INK, QUANTITY } from "../../bands";
import { sceneLabel, Svg, Tag } from "../board-kit";
import type { BoardProps } from "../types";
import { boxOf, largestOf } from "./model";
import { ANGLED, edges, frameOf, outline, path, projector, type Dims } from "./projection";

export const BAND = { w: QUANTITY.first, d: QUANTITY.second, h: QUANTITY.third } as const satisfies Record<keyof Dims, string>;
/** Prints at 13 px or more on the narrowest phone. */
export const LABEL_SIZE = 18;

/** The board's own controls under the drawing. The same room in every stage and before they arrive, so the board never moves. */
export function ToolsRoom({ children, hidden }: { children?: ReactNode; hidden?: boolean }) {
  return (
    <div
      className={`relative left-1/2 mt-2 flex min-h-24 w-[var(--scene-width,100%)] -translate-x-1/2 flex-col justify-center gap-2 px-1 short:mt-1 short:min-h-23 short:gap-1 ${hidden ? "invisible" : ""}`}
    >
      {children}
    </div>
  );
}

/**
 * The solid as one still picture, from its corner: what stands on the board until the turning view is
 * downloaded, and what stays if it cannot be. The measures are on it, so the question can still be answered.
 */
export function SolidStill({ spec, stage, values, target, onRetry }: BoardProps & { onRetry?: () => void }) {
  const { t } = useTranslation("learn");
  const box = boxOf(spec, stage, values, target);
  const { w, d, h } = box;
  const frame = frameOf(largestOf(spec, target));
  const at = projector(ANGLED, box, frame);
  const layers = Array.from({ length: h - 1 }, (_, i) => path([at(0, d, i + 1), at(w, d, i + 1), at(w, 0, i + 1)], false));
  const label = stage === 1 ? sceneLabel(spec, stage) : t("solid.box", { w, d, h });
  return (
    <>
      <Svg width={frame.width} height={frame.height} label={label} anchoring={stage === 1}>
        <g fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" data-solid-still>
          <path d={path(outline(at, box))} fill={bandFill("slate", 12)} />
          <path d={`${layers.join("")}${path([at(0, d, h), at(w, d, h), at(w, 0, h)], false)}${path([at(w, d, 0), at(w, d, h)], false)}`} />
        </g>
        {edges(at, box, (name) => String(box[name]), LABEL_SIZE).map((e) => (
          <Tag key={e.name} x={e.label.x} y={e.label.y + LABEL_SIZE * 0.36} size={LABEL_SIZE} color={bandColor(BAND[e.name])}>
            {box[e.name]}
          </Tag>
        ))}
      </Svg>
      <ToolsRoom>
        {onRetry && (
          <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-sm text-gb-mute">
            {t("solid.failed")}
            <button type="button" onClick={onRetry} className="min-h-11 rounded-control border border-gb-seam px-4 font-semibold text-gb-ink hover:border-gb-mute">
              {t("page.retry", { ns: "errors" })}
            </button>
          </div>
        )}
      </ToolsRoom>
    </>
  );
}
