import type { OriCompanion } from "./OriCompanion";

/**
 * Ori's drawing is a file of its own, outside the first load. He is never worth waiting for on a learning
 * screen, and never worth a message or a reload: until his file is there his perch stands empty, at its
 * full size. It is asked for once per page load: after a failure Chrome never asks again for the script, and
 * Vite never again for the styles, so a second try could only draw him unstyled.
 */
let drawing: typeof OriCompanion | null = null;
let loading: Promise<void> | null = null;

export const oriDrawing = () => drawing;

/** Never rejects. */
export function loadOri(): Promise<void> {
  loading ??= import("./OriCompanion").then(
    (file) => void (drawing = file.OriCompanion),
    () => {}
  );
  return loading;
}
