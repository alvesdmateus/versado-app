import { createRoot } from "react-dom/client";
import { Logo } from "@versado/ui";
import { learningModuleSchema, type LearningModuleInput } from "@versado/validation";
import { aiModules, algebraModules, calculusModules, electronicsModules, neuronsModules, programmingModules, trainingModules, attentionModules, trigonometryModules, vectorsModules } from "./lessons";
import i18n from "../../src/i18n";
import "../../src/index.css";
import { bandColor, INK, MUTE, QUANTITY } from "../../src/components/learning/bands";
import { getInteractive, type Values } from "../../src/components/learning/interactives";
import { Formula } from "../../src/components/learning/controls";
import { SAMPLE_LESSON } from "../../src/lib/sample-lesson";

/**
 * The shipped pictures of the public pages, drawn by the real boards. `capture.ts` photographs `#shot`.
 * Served by the dev server only; never part of a build.
 */
function Board({ module, stage, values, target = {}, missedBy }: { module: LearningModuleInput; stage: 2 | 3 | 4; values: Values; target?: Values; missedBy?: number }) {
  const { interactive, spec } = learningModuleSchema.parse(module);
  const { Board: Picture } = getInteractive(interactive)!;
  return <Picture spec={spec} stage={stage} values={values} target={target} verdict={missedBy === undefined ? null : { correct: false, delta: missedBy }} anchorT={1} changed={null} />;
}

const find = (modules: LearningModuleInput[], id: string) => modules.find((m) => m.id === id)!;

/** Link preview, 1200 x 630: read at thumbnail size in a chat, so few words and a large board. */
function Preview({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <div id="shot" className="gb-surface relative flex h-[630px] w-[1200px] overflow-hidden">
      <div className="flex w-[560px] flex-col justify-between p-16 pr-0">
        <span className="flex items-center gap-4 text-[34px] font-extrabold tracking-tight">
          <Logo size="md" />
          Versado
        </span>
        <div>
          <p className="text-balance text-[76px] font-extrabold leading-[1.02] tracking-[-0.03em]">{title}</p>
          <p className="mt-6 text-balance text-[32px] leading-snug text-gb-mute">{line}</p>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center">{children}</div>
    </div>
  );
}

const lesson = learningModuleSchema.parse(SAMPLE_LESSON).spec;
const target = { a: 3, b: 2 };

const shots: Record<string, () => React.ReactNode> = {
  /** Not shipped: the colour roles of a quantity side by side, to check by eye in both themes and in greyscale. */
  roles: () => (
    <div id="shot" className="gb-surface grid w-[1200px] grid-cols-3 gap-6 p-6">
      <Board module={SAMPLE_LESSON} stage={2} values={{ a: 6, b: 3 }} />
      <Board module={SAMPLE_LESSON} stage={3} values={{ ...target, total: 13 }} target={target} missedBy={-12} />
      <Board module={SAMPLE_LESSON} stage={3} values={{ a: 6, b: 2, total: 40 }} target={{ a: 6, b: 2 }} missedBy={-24} />
      <div className="flex flex-col gap-4">
        <Board module={SAMPLE_LESSON} stage={4} values={target} target={target} />
        <Formula expression={lesson.stage4Formalization.formalExpression} mapping={lesson.stage4Formalization.colorMapping} />
      </div>
      <Axes />
    </div>
  ),
  /** Not shipped: every lesson of a chapter as it opens, while explored, after a miss and with its formula (VI 8.1). */
  vectors: () => <Chapter modules={vectorsModules} />,
  algebra: () => <Chapter modules={algebraModules} />,
  intelligence: () => <Chapter modules={aiModules} />,
  neurons: () => <Chapter modules={neuronsModules} />,
  training: () => <Chapter modules={trainingModules} />,
  words: () => <Chapter modules={attentionModules} />,
  calculus: () => <Chapter modules={calculusModules} />,
  trigonometry: () => <Chapter modules={trigonometryModules} />,
  home: () => (
    <Preview title="The formula comes last." line="Move it. Predict it. Then read the formula.">
      <div className="w-[590px]">
        <Board module={SAMPLE_LESSON} stage={2} values={{ a: 8, b: 5 }} />
      </div>
    </Preview>
  ),
  "square-of-a-sum": () => (
    <Preview title={"A square is 3\u00a0+\u00a02 wide. What is its area?"} line="Predict it. No account needed.">
      <div className="h-[560px] w-[540px] overflow-hidden">
        <Board module={SAMPLE_LESSON} stage={3} values={{ a: 3, b: 2 }} target={{ a: 3, b: 2 }} />
      </div>
    </Preview>
  ),
  mathematics: () => <Course width={760} down={44}><Board module={find(trigonometryModules, "math-trig-sincos-01")} stage={2} values={{ theta: 0.9 }} /></Course>,
  programming: () => <Course width={800} across={-42} down={-46}><Board module={find(programmingModules, "py-update-01")} stage={2} values={{ add: 2, step: 4 }} /></Course>,
  "artificial-intelligence": () => <Course width={690} down={52}><Board module={find(aiModules, "ai-downhill-01")} stage={2} values={{ w: 1.25 }} /></Course>,
  electronics: () => <Course width={880} down={14}><Board module={find(electronicsModules, "el-led-direction-01")} stage={2} values={{ flip: 0 }} /></Course>,
};

/** One row per lesson. The miss is the answer as it opens, so what is left out shows too. */
function Chapter({ modules }: { modules: LearningModuleInput[] }) {
  return (
    <div id="shot" className="gb-surface grid w-[1600px] grid-cols-4 gap-x-6 gap-y-10 p-6">
      {modules.map((module) => {
        const { interactive, spec } = learningModuleSchema.parse(module);
        const { initialValues, solve, evaluate, Board: Picture } = getInteractive(interactive)!;
        const { target, tolerance } = spec.stage3Prediction;
        const opened = initialValues(spec, 3, target);
        const still = { spec, anchorT: 1, changed: null } as const;
        return [
          <div key={`${module.id}-anchor`}>
            <p className="mb-2 font-bold">{module.title}</p>
            <Picture {...still} stage={1} values={initialValues(spec, 1, {})} target={{}} verdict={null} />
          </div>,
          <div key={`${module.id}-explore`} className="pt-8">
            <Picture {...still} stage={2} values={initialValues(spec, 2, {})} target={{}} verdict={null} />
          </div>,
          <div key={`${module.id}-miss`} className="pt-8">
            <Picture {...still} stage={3} values={opened} target={target} verdict={evaluate(opened, target, tolerance, spec)} />
          </div>,
          <div key={`${module.id}-formula`} className="flex flex-col gap-3 pt-8">
            <Picture {...still} stage={4} values={solve(target, spec)} target={target} verdict={null} />
            <Formula expression={spec.stage4Formalization.formalExpression} mapping={spec.stage4Formalization.colorMapping} />
          </div>,
        ];
      })}
    </div>
  );
}

/** Three independent quantities, each named where its axis ends; the dashes drop a point to the floor. */
function Axes() {
  const ends = [
    { name: "x", band: QUANTITY.first, x: 300, y: 250 },
    { name: "y", band: QUANTITY.second, x: 70, y: 275 },
    { name: "z", band: QUANTITY.third, x: 150, y: 40 },
  ];
  return (
    <svg viewBox="0 0 340 340" className="w-full" fill="none" strokeWidth={5} strokeLinecap="round">
      <path d="M150 210L177 290" stroke={MUTE} strokeWidth={2} strokeDasharray="5 5" />
      <path d="M177 290V160" stroke={MUTE} strokeWidth={2} strokeDasharray="5 5" />
      {ends.map((e) => (
        <g key={e.name}>
          <path d={`M150 210L${e.x} ${e.y}`} stroke={bandColor(e.band)} />
          <text x={e.x < 150 ? e.x - 22 : e.x + 12} y={e.y + 4} fontSize={22} fontWeight={700} fontFamily="var(--font-mono)" fill={bandColor(e.band)}>
            {e.name}
          </text>
        </g>
      ))}
      <circle cx={177} cy={160} r={6} fill={INK} />
    </svg>
  );
}

/** `across` and `down` centre the figure: a board keeps empty room for its other stages. */
function Course({ width, across = 0, down, children }: { width: number; across?: number; down: number; children: React.ReactNode }) {
  return (
    <div id="shot" className="gb-surface flex h-[600px] w-[800px] items-center justify-center overflow-hidden">
      <div className="shrink-0" style={{ width, transform: `translate(${across}px, ${down}px)` }}>
        {children}
      </div>
    </div>
  );
}

// Lesson boards are in English, whatever this browser speaks.
await i18n.changeLanguage("en");
const query = new URLSearchParams(location.search);
document.documentElement.classList.toggle("dark", query.get("theme") === "dark");
createRoot(document.getElementById("root")!).render(shots[query.get("shot") ?? "home"]!());
