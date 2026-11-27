import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const MAX_ATTEMPTS = 10;
const RETRY_DELAY_MS = 2_000;

function describeTarget(connectionString: string): string {
  const { hostname, pathname } = new URL(connectionString);
  return `${hostname}${pathname}`;
}

async function migrateOnce(connectionString: string, migrationsFolder: string): Promise<void> {
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
}

async function main(): Promise<number> {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    console.warn("[migrate] neither DATABASE_URL_UNPOOLED nor DATABASE_URL is set; skipping migrations.");
    return 0;
  }
  const migrationsFolder = path.resolve(process.env.MIGRATIONS_DIR ?? "drizzle");
  const target = describeTarget(connectionString);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await migrateOnce(connectionString, migrationsFolder);
      console.log(`[migrate] migrations applied to ${target}`);
      return 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[migrate] attempt ${attempt}/${MAX_ATTEMPTS} against ${target} failed: ${message}`);
      if (attempt < MAX_ATTEMPTS) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  return 1;
}

main().then((code) => process.exit(code));
