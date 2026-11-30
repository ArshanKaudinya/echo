"use client";

import type { KeyboardEvent } from "react";
import { cx } from "./cx";

export type Tab<T extends string> = { value: T; label: string; count?: number };

type TabsProps<T extends string> = {
  label: string;
  /** Prefix for the tab and panel ids; panels use `tabPanelId(idPrefix, value)` and `tabId(idPrefix, value)`. */
  idPrefix: string;
  tabs: Tab<T>[];
  selected: T;
  onSelect: (value: T) => void;
  className?: string;
};

export function tabId(idPrefix: string, value: string): string {
  return `${idPrefix}-tab-${value}`;
}

export function tabPanelId(idPrefix: string, value: string): string {
  return `${idPrefix}-panel-${value}`;
}

/** Views inside one place, switched in the page (for links between places, use `TopTabs`). Arrows, Home and End move. */
export function Tabs<T extends string>({ label, idPrefix, tabs, selected, onSelect, className }: TabsProps<T>) {
  function moveTo(index: number) {
    const tab = tabs[(index + tabs.length) % tabs.length];
    if (!tab) return;
    select(tab.value);
    document.getElementById(tabId(idPrefix, tab.value))?.focus();
  }

  /** A tab bar wider than the screen scrolls; the picked tab always comes fully into view. */
  function select(value: T) {
    onSelect(value);
    document.getElementById(tabId(idPrefix, value))?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = tabs.findIndex((tab) => tab.value === selected);
    const target =
      event.key === "ArrowRight"
        ? current + 1
        : event.key === "ArrowLeft"
          ? current - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : null;
    if (target === null) return;
    event.preventDefault();
    moveTo(target);
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx("flex gap-4 overflow-x-auto border-b border-line [scrollbar-width:none]", className)}
    >
      {tabs.map((tab) => {
        const active = tab.value === selected;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={tabId(idPrefix, tab.value)}
            aria-selected={active}
            aria-controls={tabPanelId(idPrefix, tab.value)}
            tabIndex={active ? 0 : -1}
            onClick={() => select(tab.value)}
            className={cx(
              "relative flex h-12 shrink-0 items-center gap-1.5 px-0.5 text-15 font-semibold whitespace-nowrap -outline-offset-3",
              active ? "text-ink" : "text-ink-soft hover:text-ink",
            )}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span className="font-mono text-12 font-medium text-ink-soft tabular-nums">{tab.count}</span>
            )}
            {active && (
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 rounded-t-bar bg-highlight-strong" />
            )}
          </button>
        );
      })}
    </div>
  );
}
