"use client";

import { useId, useState, type ReactNode } from "react";
import { SectionLabel } from "@/components/ui/section-label";
import { Tabs, tabId, tabPanelId } from "@/components/ui/tabs";
import type { MyDoubtGroup } from "./my-doubt-groups";

export type MyDoubtsTab = { group: MyDoubtGroup; label: string; count: number; list: ReactNode };

/**
 * One group of the student's doubts at a time; the page renders each group's list on the server. A single group needs
 * no tabs, so it gets a plain heading.
 */
export function MyDoubtsTabs({ label, tabs }: { label: string; tabs: MyDoubtsTab[] }) {
  const idPrefix = useId();
  const [selected, setSelected] = useState<MyDoubtGroup | undefined>(tabs[0]?.group);
  const shown = tabs.find((tab) => tab.group === selected) ?? tabs[0];
  if (!shown) return null;

  if (tabs.length === 1) {
    return (
      <section aria-labelledby={idPrefix} className="flex flex-col gap-4">
        <SectionLabel level={2} id={idPrefix}>
          {shown.label} · {shown.count}
        </SectionLabel>
        {shown.list}
      </section>
    );
  }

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
