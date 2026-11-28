import type { ReactNode } from "react";

/** A full-pane message in place of a screen that could not be shown, with the ways out as `children`. */
export function RouteMessage({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-100 flex-col items-center justify-center gap-3 px-4 py-10 text-center">
        <h1 className="font-serif text-24 font-semibold">{title}</h1>
        <p className="text-16 leading-normal text-ink-soft">{body}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div>
      </div>
    </div>
  );
}
