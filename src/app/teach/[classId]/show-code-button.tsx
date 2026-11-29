"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";
import { joinLink } from "./join-link";

/** A projector view of the code. The link is built on open, since the server doesn't know the origin students use. */
export function ShowCodeButton({ code, classLabel }: { code: string; classLabel: string }) {
  const { teacherHome: t, account } = useMessages();
  const titleId = useId();
  const [shownLink, setShownLink] = useState<string | null>(null);

  return (
    <>
      <Button variant="quiet" size={44} onClick={() => setShownLink(joinLink(location.origin, code))}>
        {t.showToClass}
      </Button>
      <Sheet
        open={shownLink !== null}
        onOpenChange={(open) => {
          if (!open) setShownLink(null);
        }}
        labelledBy={titleId}
        maxHeight="86vh"
        closeLabel={account.close}
      >
        <div className="flex flex-col items-center gap-5 px-5 pt-6 pb-10 text-center sm:pt-10 sm:pb-14">
          <h2 id={titleId} className="font-serif text-24 leading-8 font-semibold">
            {t.joinTitle(classLabel)}
          </h2>
          <p className="rounded-card border border-line bg-canvas px-6 py-4 font-mono text-30 leading-none font-semibold tracking-widest sm:px-10 sm:py-6">
            {code}
          </p>
          <p className="font-mono text-16 break-all text-ink">{shownLink}</p>
          <p className="max-w-100 text-15 leading-normal text-ink-soft">{t.joinHint}</p>
        </div>
      </Sheet>
    </>
  );
}
