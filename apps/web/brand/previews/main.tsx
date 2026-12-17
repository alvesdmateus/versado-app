import { createRoot } from "react-dom/client";
import { Logo } from "@versado/ui";
import { learningModuleSchema, type LearningModuleInput } from "@versado/validation";
import { electronicsModules, programmingModules, trigonometryModules } from "./lessons";
import i18n from "../../src/i18n";
import "../../src/index.css";
import { getInteractive, type Values } from "../../src/components/learning/interactives";
import { SAMPLE_LESSON } from "../../src/lib/sample-lesson";

/**
 * The shipped pictures of the public pages, drawn by the real boards. `capture.ts` photographs `#shot`.
 * Served by the dev server only; never part of a build.
 */
function Board({ module, stage, values, target = {} }: { module: LearningModuleInput; stage: 2 | 3; values: Values; target?: Values }) {
  const { interactive, spec } = learningModuleSchema.parse(module);
  const { Board: Picture } = getInteractive(interactive)!;
  return <Picture spec={spec} stage={stage} values={values} target={target} verdict={null} anchorT={1} changed={null} />;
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

const shots: Record<string, () => React.ReactNode> = {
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
  electronics: () => <Course width={880} down={14}><Board module={find(electronicsModules, "el-led-direction-01")} stage={2} values={{ flip: 0 }} /></Course>,
};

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
