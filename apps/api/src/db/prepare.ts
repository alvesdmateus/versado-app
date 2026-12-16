import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";
import { runMigrations } from "./migrate";
import { seedStarterDecks } from "./seed-starter-decks";
import { logLearningSeed, seedLearning } from "./seed-learning";

/**
 * Brings the database up to date before the server starts: migrations, starter decks, then
 * the learning content. Runs on every production boot (`start:prod`), so it uses one process
 * and one connection and does only reads when nothing changed. A failure exits non-zero, so
 * the server never starts on an unprepared database and Render keeps the previous deploy.
 */
const startedAt = performance.now();
const client = postgres(env.DATABASE_URL, { max: 1, onnotice: () => {} });

try {
  await runMigrations(client);
  console.log("Migrations: up to date");
  await seedStarterDecks(drizzle(client));
  logLearningSeed(await seedLearning(drizzle(client, { schema })));
  console.log(`Database ready in ${Math.round(performance.now() - startedAt)} ms`);
} catch (err) {
  console.error("Database preparation failed:", err);
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
