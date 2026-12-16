import type { ModuleSpec } from "@versado/core";
import type { InteractiveDefinition, Values } from "./interactives";

type PracticeItem = NonNullable<ModuleSpec["practice"]>["items"][number];

/** Where a practice item opens: neutral controls, with assisted presets already solved. */
export function practiceStart(def: InteractiveDefinition, spec: ModuleSpec, item: PracticeItem): Values {
  const values = def.initialValues(spec, 3, item.target);
  const solution = def.solve(item.target, spec);
  for (const name of item.presetControls) values[name] = solution[name] ?? values[name]!;
  return values;
}
