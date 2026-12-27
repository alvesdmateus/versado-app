import { expect, test } from "@playwright/test";
import { course, DAY, serve, SQUARE } from "./learn-server";

/**
 * The whole way a learner goes with one lesson: course, chapter, a miss, the right answer, practice, finish, and
 * the checks that come back later. The rules are the API's own LearningService; only the network, the
 * database and the date are stand-ins, so what is on screen can be compared with what was really stored.
 */
test("a lesson from the course to its checks, with a miss and two outages on the way", async ({ page }) => {
  test.setTimeout(120_000);
  const server = await serve(page);
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const total = (n: number) => page.getByRole("radio", { name: String(n), exact: true });

  /** A tap by someone who read the button: one that comes just as the button changes is ignored by design. */
  const press = async (name: string) => {
    await expect(button(name)).toBeEnabled();
    await page.waitForTimeout(500);
    await button(name).click();
  };
  const says = (prompt: string) => expect(page.getByRole("heading", { level: 2, name: prompt })).toBeVisible();
  const watch = async () => {
    while ((await button("Next step").or(button("Continue")).textContent()) === "Next step") await press("Next step");
    await press("Continue");
  };

  // The course opens into the lesson that comes next.
  await page.goto(`/tracks/${course.track.id}`);
  await page.getByRole("button", { name: /Start|Continue/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: SQUARE.title })).toBeVisible();

  // Watch (one step per tap, as motion is reduced), then explore: the way on opens once a control moved.
  await watch();
  await expect(button("Move a control first")).toBeVisible();
  await expect(button("Increase a")).toHaveCount(0); // b alone first, then both
  await press("Increase b");
  await press("Continue");
  await press("Increase a");
  await press("Continue");

  // Predict: 13 forgets both strips. The board shows them, and nothing counts as learned.
  await total(13).click();
  await press("Check my prediction");
  await says(SQUARE.spec.stage3Prediction.adaptiveFeedback.onCommonMisconception);
  await expect(page.locator("svg").getByText("6 missing")).toHaveCount(2);
  await expect.poll(async () => (await server.stored())?.predictionAttempts).toBe(1);
  expect((await server.stored())!.predictionCorrect).toBe(0);

  await total(25).click();
  await press("Check my prediction");
  await expect.poll(async () => (await server.stored())?.predictionCorrect).toBe(1);
  expect((await server.stored())!.predictionAttempts).toBe(2);
  await press("Continue");
  await says(SQUARE.spec.stage4Formalization.caption);

  // Practice: watched, helped, alone.
  const [guided, assisted, alone] = SQUARE.spec.practice!.items;
  await press("Practice");
  await says(guided!.prompt);
  await watch();
  for (const [item, answer, onward] of [[assisted!, 49, "Next exercise"], [alone!, 81, "Finish module"]] as const) {
    await says(item.prompt);
    await total(answer).click();
    await press("Check my prediction");
    if (onward === "Finish module") server.failing = 9; // the app tries more than once by itself
    await press(onward);
  }

  // The save is lost: nothing is claimed, and the same button tries again.
  await expect(page.getByRole("alert")).toContainText("We couldn't save this module.");
  expect((await server.stored())!.completedAt).toBeNull();
  server.failing = 0;
  await press("Try again");
  await expect(page.getByText("Module complete")).toBeVisible();
  const done = (await server.stored())!;
  expect(done.completedAt).not.toBeNull();
  expect(Math.round((done.nextReviewAt!.getTime() - Date.now()) / DAY)).toBe(1);

  // The same day there is nothing to check; the next day there is one.
  await page.goto("/review");
  await expect(page.getByText("Nothing due")).toBeVisible();
  server.day = 1.1;
  await page.reload();
  await says(SQUARE.spec.retentionHooks.spacedReviewPrompt);
  await expect(page.locator("svg[viewBox]").first()).not.toContainText("36");
  await total(36).click();
  server.failing = 9;
  await press("Check my prediction");
  await expect(page.getByRole("alert")).toContainText("Your answer is kept; try again.");
  expect((await server.stored())!.repetitions).toBe(done.repetitions);
  server.failing = 0;
  await press("Try again");
  await expect(page.getByRole("status").filter({ hasText: "Next check:" })).toBeVisible();
  await press("Next");
  await expect(page.getByText("All checks done")).toBeVisible();

  // Counted once in spite of the retries: back in one day, and after the second right answer in six.
  expect(await server.stored()).toMatchObject({ repetitions: done.repetitions + 1, interval: 1 });
  server.day = 2.3;
  await page.reload();
  const { spacedReviewPrompt, reviewTarget, reviewVariants } = SQUARE.spec.retentionHooks;
  const prompt = await page.getByRole("heading", { level: 2, name: /Predict the total area/ }).innerText();
  const { a, b } = (prompt === spacedReviewPrompt ? reviewTarget! : reviewVariants!.find((v) => v.prompt === prompt)!.target) as { a: number; b: number };
  await total((a + b) ** 2).click();
  await press("Check my prediction");
  await expect(page.getByRole("status").filter({ hasText: "Next check:" })).toBeVisible();
  expect(await server.stored()).toMatchObject({ repetitions: done.repetitions + 2, interval: 6 });
});
