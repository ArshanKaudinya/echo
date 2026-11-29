import { z } from "zod";
import { APP_LANGUAGES, type AppLanguage } from "@/contracts/enums";

/** The `?lang=` a signed-out or role-less visitor picked; English otherwise. */
export function queryLanguage(lang: string | string[] | undefined): AppLanguage {
  const parsed = z.enum(APP_LANGUAGES).safeParse(lang);
  return parsed.success ? parsed.data : "en";
}
