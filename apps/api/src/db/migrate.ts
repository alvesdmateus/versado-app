import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** Applies pending migrations. `client` must be a single connection (`max: 1`). */
export async function runMigrations(client: postgres.Sql): Promise<void> {
  await migrate(drizzle(client), { migrationsFolder: "./src/db/migrations" });
}

if (import.meta.main) {
  const DATABASE_URL = process.env.DATABASE_URL;
  if (!DATABASE_URL) {
    console.error("DATABASE_URL environment variable is required");
    process.exit(1);
  }

  const client = postgres(DATABASE_URL, { max: 1 });
  try {
    console.log("Running migrations...");
    await runMigrations(client);
    console.log("Migrations complete.");
    await client.end();
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}
