import type { TextSize } from "@/contracts/enums";

export type DoubtCardVariant = "sheet" | "panel";

/** The bottom sheet's card is roomier than the desktop panel's. */
export const look = {
  sheet: {
    card: "flex flex-col gap-4 px-5 pt-2 pb-5.5",
    question: "font-serif text-20 leading-6.75 font-semibold",
    context: "rounded-control border border-paper-edge bg-paper px-3 py-2.5 text-15 leading-5.75",
    loading: "py-2 text-16",
    hear: "gap-3 rounded-menu px-3 py-2.5",
    hearCircle: "size-10",
    hearTriangle: "border-y-7 border-l-11",
    hearLabel: "text-15",
    retrySize: 48,
    buttonSize: 52,
    note: "text-center",
  },
  panel: {
    card: "flex flex-col gap-3 rounded-menu border border-line bg-canvas p-4",
    question: "text-17 leading-5.75 font-semibold",
    context: "text-14 leading-5.5 text-context-ink",
    loading: "text-15",
    hear: "gap-2.5 rounded-control py-2 pr-3 pl-2 hover:border-ink",
    hearCircle: "size-9",
    hearTriangle: "border-y-6 border-l-10",
    hearLabel: "text-14",
    retrySize: 44,
    buttonSize: 44,
    note: "",
  },
} as const;

export const answerSize: Record<TextSize, string> = {
  S: "text-15 leading-6",
  M: "text-17 leading-6.75",
  L: "text-19 leading-7.5",
};

export const quoteSize: Record<TextSize, string> = {
  S: "text-14 leading-5.5",
  M: "text-15 leading-5.75",
  L: "text-17 leading-6.5",
};
