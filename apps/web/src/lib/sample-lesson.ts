import { learningModuleSchema } from "@versado/validation";
import { squareOfASum } from "../../../api/src/content/square-of-a-sum";
import type { WireModule } from "./learning-api";

const lesson = learningModuleSchema.parse(squareOfASum);

/**
 * The one lesson anyone can play without an account, bundled from the same file the API seeds. It must open
 * at once for a visitor from a shared link, whatever the API is doing. Practice comes with an account: the sample ends once the idea is written down.
 */
export const SAMPLE_LESSON: WireModule = {
  ...lesson,
  spec: { ...lesson.spec, practice: undefined },
  progressStatus: "available",
  progress: null,
};
