// Creates (or resets) the demo learner the screenshots are taken with. Fictional data only.
// Run against a throwaway database:  DATABASE_URL=… API_URL=… node demo-account.mjs
import { createRequire } from "node:module";
const require = createRequire(new URL("../../../apps/api/package.json", import.meta.url));
const postgres = require("postgres");

export const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/versado_store";
export const API_URL = process.env.API_URL ?? "http://localhost:3111";
if (/\/versado(\?|$)/.test(DATABASE_URL)) throw new Error("Use a separate database, not the shared `versado` one.");

export const DEMO = { email: "demo.learner@example.com", password: "DemoLearner1", displayName: "Demo Learner" };

/** Lessons finished before this one; it is the lesson "Continue" points at. */
const CURRENT = "math-trig-waves-01";
/** Programming lessons already finished. */
const PROGRAMMING_DONE = ["py-variable-01", "py-update-01"];
/** Finished lessons whose spaced check is due now, oldest first (the first one opens /review). */
const DUE = ["math-area-product-01", "math-vector-sum-01", "math-quad-vertex-01", "py-variable-01"];

export async function seedDemo() {
  const sql = postgres(DATABASE_URL, { max: 1 });
  try {
    let [user] = await sql`select id from users where email = ${DEMO.email}`;
    if (!user) {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...DEMO, acceptedTerms: true }),
      });
      if (!res.ok) throw new Error(`register: ${res.status} ${await res.text()}`);
      [user] = await sql`select id from users where email = ${DEMO.email}`;
    }
    await sql`update users set email_verified = true, preferences = preferences || ${sql.json({
      activeLearningTrackId: "mathematics",
      onboardingCompleted: true,
      themePreference: "light",
    })} where id = ${user.id}`;

    const lessons = await sql`
      select m.id from learning_modules m join learning_chapters c on c.id = m.chapter_id
      where m.track_id = 'mathematics' and m.status = 'published' and c.status = 'published'
      order by c.position, m.position`;
    const ids = lessons.map((l) => l.id);
    const done = [...ids.slice(0, ids.indexOf(CURRENT)), ...PROGRAMMING_DONE];
    await sql`delete from module_progress where user_id = ${user.id}`;
    for (const id of done) {
      const due = DUE.indexOf(id);
      const next = due < 0 ? sql`now() + interval '6 days'` : sql`now() - interval '1 hour' * ${DUE.length - due}`;
      await sql`insert into module_progress
        (user_id, module_id, stage, prediction_attempts, prediction_correct, completed_at, interval, repetitions, next_review_at)
        values (${user.id}, ${id}, 4, 1, 1, now() - interval '3 days', 1, 1, ${next})`;
    }
    return { userId: user.id, done: done.length };
  } finally {
    await sql.end();
  }
}

if (process.argv[1]?.endsWith("demo-account.mjs")) console.log(await seedDemo());
