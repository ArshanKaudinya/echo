import "server-only";
import { eq } from "drizzle-orm";
import type { HomeLanguage } from "@/contracts/enums";
import type { Profile } from "@/contracts/session";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";

/** Null when the user has chosen English only, or no longer exists. */
export async function findHomeLanguage(userId: string): Promise<HomeLanguage | null> {
  const [row] = await getDb().select({ homeLanguage: users.homeLanguage }).from(users).where(eq(users.id, userId)).limit(1);
  return row?.homeLanguage ?? null;
}

/** Resolves null when the user no longer exists. */
export async function setHomeLanguage(userId: string, homeLanguage: HomeLanguage | null): Promise<Profile | null> {
  const [row] = await getDb()
    .update(users)
    .set({ homeLanguage })
    .where(eq(users.id, userId))
    .returning({ id: users.id, name: users.name, role: users.role, homeLanguage: users.homeLanguage });
  return row ?? null;
}
