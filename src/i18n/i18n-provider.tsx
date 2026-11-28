"use client";

import { createContext, use, type ReactNode } from "react";
import type { AppLanguage } from "@/contracts/enums";
import { getMessages, type Messages } from "./messages";

const LanguageContext = createContext<AppLanguage>("en");

export function I18nProvider({ language, children }: { language: AppLanguage; children: ReactNode }) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

/** The viewer's app language in client components. Server components call `viewerLanguage`. */
export function useLanguage(): AppLanguage {
  return use(LanguageContext);
}

/** The viewer's messages in client components. Server components call `getMessages` with the viewer's language. */
export function useMessages(): Messages {
  return getMessages(useLanguage());
}
