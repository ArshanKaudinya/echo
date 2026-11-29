import { LoadingRegion } from "@/components/loading-region";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";
import { LectureListSkeleton } from "../../lecture-list-skeleton";
import { LectureBackLink } from "./lecture-back-link";

/** The same ruled paper as `NotebookTranscript` at the default text size, so the real lines land on these rules. */
const notebookClass = cx(
  "h-full pt-2 [--line-height:40px] [--margin:52px] lg:[--margin:72px]",
  "bg-[linear-gradient(to_right,transparent_var(--margin),var(--color-margin)_var(--margin),var(--color-margin)_calc(var(--margin)+1px),transparent_calc(var(--margin)+1px)),linear-gradient(to_bottom,transparent_calc(var(--line-height)-1px),var(--color-rule)_calc(var(--line-height)-1px))]",
  "bg-size-[100%_100%,100%_var(--line-height)] bg-position-[0_0,0_8px]",
);

/** One entry per ruled line: whether a new moment starts there (and shows its time), and how far its text runs. */
const NOTEBOOK_LINES = [
  { startsMoment: true, width: "w-4/5" },
  { startsMoment: true, width: "w-11/12" },
  { startsMoment: false, width: "w-3/4" },
  { startsMoment: true, width: "w-full" },
  { startsMoment: false, width: "w-1/5" },
  { startsMoment: true, width: "w-2/3" },
  { startsMoment: true, width: "w-11/12" },
  { startsMoment: false, width: "w-1/2" },
  { startsMoment: true, width: "w-5/6" },
  { startsMoment: false, width: "w-3/5" },
  { startsMoment: true, width: "w-3/4" },
  { startsMoment: true, width: "w-full" },
  { startsMoment: false, width: "w-2/5" },
  { startsMoment: true, width: "w-4/5" },
  { startsMoment: false, width: "w-2/3" },
  { startsMoment: true, width: "w-5/6" },
  { startsMoment: true, width: "w-3/5" },
  { startsMoment: false, width: "w-11/12" },
];

/** A lecture while it loads: header bar, ruled paper, a disabled player and the ask field. On phones it is full-screen, like the lecture. */
export function LectureSkeleton() {
  return (
    <LoadingRegion className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-1 sm:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_380px]">
      <LectureListSkeleton showContinue={false} className="hidden sm:flex" />
      <div className="flex min-h-0 flex-col">
        <div className="flex shrink-0 items-start gap-1 border-b border-paper-edge bg-surface pt-1.5 pr-3 pb-2.5 pl-1.5 sm:bg-paper sm:pt-4.5 sm:pr-6 sm:pb-3.5 sm:pl-16.5 lg:pt-5 lg:pr-10 lg:pl-23">
          <LectureBackLink />
          <div className="flex min-w-0 flex-1 flex-col gap-px pt-0.75 sm:pt-0">
            <Skeleton className="my-0.75 h-3.5 w-48 sm:h-5.5 sm:w-72" />
            <Skeleton className="my-0.75 h-3.75 w-40" />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden bg-paper">
          <div className={notebookClass}>
            {NOTEBOOK_LINES.map(({ startsMoment, width }, index) => (
              <div key={index} className="grid h-(--line-height) grid-cols-[var(--margin)_minmax(0,720px)] items-center">
                {startsMoment ? <Skeleton className="mx-auto h-2.5 w-7" /> : <span />}
                <div className="pr-5 pl-3.5">
                  <Skeleton className={cx("h-3.5", width)} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <DisabledPlayerBar />
        <div className="flex flex-col gap-2 bg-surface px-3 pb-3.5 xl:hidden">
          <AskFieldPlaceholder />
        </div>
      </div>
      <div className="hidden min-h-0 flex-col border-l border-line bg-surface xl:flex">
        <div className="flex items-center justify-between px-5.5 pt-5 pb-3">
          <Skeleton className="my-1 h-5 w-20" />
          <Skeleton className="h-3 w-24" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4.5 px-5.5 pb-4">
          <span aria-hidden="true" className="h-19.5 rounded-control border border-dashed border-control-edge" />
          <div className="flex flex-col">
            <Skeleton className="mb-1.5 h-3 w-28" />
            {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
              <div key={width} className="border-t border-row-line py-3.5">
                <Skeleton className={cx("h-3.5", width)} />
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-line px-5.5 pt-3 pb-4.5">
          <AskFieldPlaceholder />
        </div>
      </div>
    </LoadingRegion>
  );
}

function DisabledPlayerBar() {
  return (
    <div aria-hidden="true" className="flex shrink-0 items-center gap-3 border-t border-line bg-surface px-4 py-2.5">
      <span className="grid size-11 shrink-0 place-items-center rounded-pill bg-disabled">
        <span className="ml-1 size-0 border-y-8 border-l-13 border-y-transparent border-l-paper" />
      </span>
      <span className="h-8 w-12.5 shrink-0 rounded-small border border-control-edge" />
      <Skeleton className="h-3 w-7.5" />
      <span className="h-1.5 min-w-10 flex-1 rounded-bar bg-progress-track" />
      <Skeleton className="h-3 w-7.5" />
      <span className="h-8 w-11 shrink-0 rounded-small border border-control-edge" />
      <Skeleton className="hidden h-3 w-25 lg:block" />
    </div>
  );
}

/** The answer-language chip's row above the field, as in the ask bar and the doubts panel footer. */
function AskFieldPlaceholder() {
  return (
    <>
      <span aria-hidden="true" className="h-9 w-28 self-end rounded-pill border border-control-edge bg-surface" />
      <div className="flex gap-2">
        <span aria-hidden="true" className="h-12 min-w-0 flex-1 rounded-control border border-control-edge bg-canvas" />
        <span aria-hidden="true" className="size-12 shrink-0 rounded-control bg-disabled" />
      </div>
    </>
  );
}
