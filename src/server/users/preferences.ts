import "server-only";
import { eq } from "drizzle-orm";
import { cache } from "react";
import type { Preferences } from "@/contracts/session";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";

export const DEFAULT_PREFERENCES: Preferences = { appLanguage: "en", answerLanguage: "en", textSize: "M" };

/** The defaults when the user no longer exists, so a stale session still renders. Cached per request. */
export const findPreferences = cache(async (userId: string): Promise<Preferences> => {
  const [row] = await getDb()
    .select({ appLanguage: users.appLanguage, answerLanguage: users.answerLanguage, textSize: users.textSize })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? DEFAULT_PREFERENCES;
});
