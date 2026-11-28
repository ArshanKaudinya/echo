import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { AppLanguage } from "@/contracts/enums";
import { getSession } from "@/server/auth/session";
import { viewerLanguage } from "@/i18n/viewer-language";

/** For screens every visitor sees: English when nobody is signed in or the database can't be read. */
export async function viewerLanguageOrEnglish(): Promise<AppLanguage> {
  try {
    return await viewerLanguage(await getSession());
  } catch (error) {
    unstable_rethrow(error);
    console.error("[viewer language] falling back to English", error);
    return "en";
  }
}
