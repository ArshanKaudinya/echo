import "server-only";
import type { AppLanguage } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { findPreferences } from "@/server/users/preferences";

/** Teachers have no language setting and always see English. */
export async function viewerLanguage(user: SessionUser | null): Promise<AppLanguage> {
  if (!user || user.role === "teacher") return "en";
  return (await findPreferences(user.userId)).appLanguage;
}
