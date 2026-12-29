import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { bandColor, QUANTITY } from "@/components/learning/bands";
import { getInteractive } from "@/components/learning/interactives";
import type { BoardProps } from "@/components/learning/interactives/types";
import { SAMPLE_LESSON } from "@/lib/sample-lesson";

const { interactive, spec } = SAMPLE_LESSON;
const { Board } = getInteractive(interactive)!;

/** Not the lesson's numbers (3 + 2) or its review's (5 + 1), nor their totals: nothing here gives an answer away. */
const SQUARE = { a: 4, b: 3 };

function Miniature(props: Pick<BoardProps, "stage" | "values"> & Partial<BoardProps>) {
  return (
    <div className="gb-miniature" data-gap={props.verdict ? "" : undefined}>
      <Board spec={spec} target={SQUARE} verdict={null} anchorT={1} changed={null} {...props} />
    </div>
  );
}

/** 4² + 4·3 + 3²: an answer that counts one strip of the two. */
const ONE_STRIP_MISSED = 37;

const steps: { key: "anchor" | "explore" | "predict" | "formalize"; picture: ReactNode }[] = [
  { key: "anchor", picture: <Miniature stage={1} values={SQUARE} anchorT={0.4} /> },
  { key: "explore", picture: <Miniature stage={2} values={{ a: 7, b: 4 }} /> },
  {
    key: "predict",
    picture: <Miniature stage={3} values={{ ...SQUARE, total: ONE_STRIP_MISSED }} verdict={{ correct: false, delta: -12 }} />,
  },
  { key: "formalize", picture: <BlankFormula /> },
];

/** The formula with its terms still missing: the page never shows what the lesson ends on. */
function BlankFormula() {
  return (
    <svg viewBox="0 0 200 200" className="block h-auto w-full" style={{ fontFamily: "var(--font-sans)" }}>
      <text x={100} y={80} textAnchor="middle" fontSize={30} fontWeight={800} fill="var(--color-gb-ink)">
        (a + b)² =
      </text>
      {([QUANTITY.first, QUANTITY.product, QUANTITY.second] as const).map((band, i) => (
        <g key={band}>
          <rect
            x={14 + i * 64}
            y={106}
            width={44}
            height={40}
            rx={3}
            fill="none"
            stroke={bandColor(band)}
            strokeWidth={3}
            strokeDasharray="7 5"
          />
          {i < 2 && (
            <text x={68 + i * 64} y={136} textAnchor="middle" fontSize={26} fontWeight={800} fill="var(--color-gb-ink)">
              +
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** The four stages every lesson runs through, each shown by a real board at that stage. */
export function LessonSteps() {
  const { t } = useTranslation(["landing", "learn"]);
  return (
    <ol className="grid border-t border-gb-seam lg:grid-cols-4 lg:divide-x lg:divide-gb-seam lg:border-b">
      {steps.map(({ key, picture }) => (
        <li
          key={key}
          className="flex items-center gap-5 border-b border-gb-seam py-4 lg:flex-col lg:items-stretch lg:gap-4 lg:border-b-0 lg:px-5 lg:py-6 lg:first:pl-0 lg:last:pr-0"
        >
          <div aria-hidden className="flex w-[min(8rem,36vw)] shrink-0 items-center justify-center sm:w-40 lg:h-72 lg:w-full">
            <div className="w-full lg:max-w-64">{picture}</div>
          </div>
          <div className="min-w-0 hyphens-auto wrap-break-word">
            <h3 className="text-lg font-extrabold">{t(`learn:stage.${key}`)}</h3>
            <p className="mt-1 text-pretty text-base text-gb-mute">{t(`steps.${key}`)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
