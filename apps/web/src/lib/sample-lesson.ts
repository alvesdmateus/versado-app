import { learningModuleSchema } from "@versado/validation";
import { squareOfASum } from "../../../api/src/content/square-of-a-sum";
import type { WireModule } from "./learning-api";

/**
 * The one lesson anyone can play without an account, bundled from the same file the API seeds. It must open
 * at once for a visitor from a shared link, whatever the API is doing.
 */
export const SAMPLE_LESSON: WireModule = {
  ...learningModuleSchema.parse(squareOfASum),
  progressStatus: "available",
  progress: null,
};
