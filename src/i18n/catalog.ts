import type { AppLanguage } from "@/contracts/enums";

/** A message is fixed text, or a function for text with numbers or names in it. */
export type Message = string | ((...args: never[]) => string);
export type MessageSet = Record<string, Message>;

/** Every feature's messages in both languages; Hindi must provide every English key with the same shape. */
export type Catalog<T extends MessageSet> = Record<AppLanguage, T>;
