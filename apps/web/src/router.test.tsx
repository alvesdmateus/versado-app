import { expect, test } from "bun:test";
import { router } from "./router";

test("every page sits under our error page", () => {
  expect(router.routes).toHaveLength(1);
  expect(router.routes[0]?.hasErrorBoundary).toBe(true);
});
