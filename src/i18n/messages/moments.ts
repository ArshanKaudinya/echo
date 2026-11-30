import type { Catalog } from "../catalog";

const en = {
  startHere: "Start here",
  playMoment: (title: string, clock: string) => `Play “${title}” from ${clock}`,
  tryThisYourself: "Try this yourself",
};

export const momentsMessages: Catalog<typeof en> = {
  en,
  hi: {
    startHere: "यहाँ से शुरू करें",
    playMoment: (title: string, clock: string) => `“${title}” ${clock} से चलाएँ`,
    tryThisYourself: "खुद करके देखें",
  },
};
