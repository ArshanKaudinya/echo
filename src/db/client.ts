import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not set");
    this.name = "DatabaseNotConfiguredError";
  }
}

let cached: { pool: Pool; db: Database } | undefined;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function connect(): { pool: Pool; db: Database } {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new DatabaseNotConfiguredError();
  if (!cached) {
    const pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 5_000 });
    pool.on("error", (error) => console.error("[db] idle client error", error));
    attachDatabasePool(pool);
    cached = { pool, db: drizzle(pool, { schema }) };
  }
  return cached;
}

export function getDb(): Database {
  return connect().db;
}

export function getPool(): Pool {
  return connect().pool;
}
