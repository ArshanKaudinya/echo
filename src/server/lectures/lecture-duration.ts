import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { qualifiedColumn } from "@/db/qualified-column";
import { segments } from "@/db/schema";

/** A lecture's length is where its last recorded segment ends; use as a correlated subquery selecting from `lectures`. */
export function lectureDurationMsSql(lectureIdColumn: AnyPgColumn) {
  return sql<number>`coalesce((select max(${segments.endMs}) from ${segments} where ${segments.lectureId} = ${qualifiedColumn(lectureIdColumn)}), 0)::int`;
}
