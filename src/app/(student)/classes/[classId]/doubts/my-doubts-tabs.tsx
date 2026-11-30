"use client";

import { useId, useState, type ReactNode } from "react";
import { Tabs, tabId, tabPanelId } from "@/components/ui/tabs";
import type { MyDoubtGroup } from "./my-doubt-groups";

export type MyDoubtsTab = { group: MyDoubtGroup; label: string; count: number; list: ReactNode };

/** One group of the student's doubts at a time; the page renders each group's list on the server. */
export function MyDoubtsTabs({ label, tabs }: { label: string; tabs: MyDoubtsTab[] }) {
  const idPrefix = useId();
  const [selected, setSelected] = useState<MyDoubtGroup | undefined>(tabs[0]?.group);
  const shown = tabs.find((tab) => tab.group === selected) ?? tabs[0];
  if (!shown) return null;

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        label={label}
        idPrefix={idPrefix}
        tabs={tabs.map(({ group, label: tabLabel, count }) => ({ value: group, label: tabLabel, count }))}
        selected={shown.group}
        onSelect={setSelected}
      />
      <div
        role="tabpanel"
        id={tabPanelId(idPrefix, shown.group)}
        aria-labelledby={tabId(idPrefix, shown.group)}
        tabIndex={-1}
      >
        {shown.list}
      </div>
    </div>
  );
}
