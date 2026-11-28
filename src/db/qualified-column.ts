import { getTableName, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

/**
 * `"table"."column"` for the outer column of a correlated subquery. Drizzle omits table names in a select from a single
 * table, which would make the subquery compare its own columns.
 */
export function qualifiedColumn(column: AnyPgColumn): SQL {
  return sql`${sql.identifier(getTableName(column.table))}.${sql.identifier(column.name)}`;
}
