import type { Pool } from "pg";

export async function latestAppliedMigrationAt(pool: Pool): Promise<number | null> {
  const { rows } = await pool.query<{ latest: string | null }>(
    "select max(created_at)::text as latest from drizzle.__drizzle_migrations",
  );
  const latest = rows[0]?.latest;
  return latest == null ? null : Number(latest);
}
