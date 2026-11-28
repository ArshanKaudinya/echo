"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

export type MenuItem =
  | { kind: "link"; label: string; href: string }
  | { kind: "action"; label: string; onSelect: () => void };

type MenuAlign = "start" | "end";

const alignClass: Record<MenuAlign, string> = {
  start: "left-0",
  end: "right-0",
};

const itemClass =
  "flex min-h-11 w-full shrink-0 items-center rounded-row px-3 py-2 text-left font-sans text-15 leading-snug text-ink no-underline -outline-offset-3 hover:text-ink focus:bg-hover-fill";

type MenuButtonProps = {
  label: string;
  trigger: ReactNode;
  items: readonly MenuItem[];
  align?: MenuAlign;
  header?: ReactNode;
};

/** APG menu button: focus moves into the menu and roves between items; `label` names the trigger and the menu. */
export function MenuButton({ label, trigger, items, align = "start", header }: MenuButtonProps) {
  const triggerId = useId();
  const menuId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const open = activeIndex !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const lastIndex = items.length - 1;

  useEffect(() => {
    if (!open) return;
    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return;
      setActiveIndex(null);
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  useEffect(() => {
    if (activeIndex === null) return;
    menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]').item(activeIndex)?.focus();
  }, [activeIndex]);

  function openAt(index: number) {
    if (items.length > 0) setActiveIndex(index);
  }

  function closeToTrigger() {
    setActiveIndex(null);
    triggerRef.current?.focus();
  }

  function select(item: MenuItem) {
    closeToTrigger();
    if (item.kind === "action") item.onSelect();
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") openAt(0);
    else if (event.key === "ArrowUp") openAt(lastIndex);
    else return;
    event.preventDefault();
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (activeIndex === null) return;
    switch (event.key) {
      case "ArrowDown":
        setActiveIndex(activeIndex === lastIndex ? 0 : activeIndex + 1);
        break;
      case "ArrowUp":
        setActiveIndex(activeIndex === 0 ? lastIndex : activeIndex - 1);
        break;
      case "Home":
        setActiveIndex(0);
        break;
      case "End":
        setActiveIndex(lastIndex);
        break;
      case "Escape":
        closeToTrigger();
        break;
      case " ":
        if (event.target instanceof HTMLElement) event.target.click();
        break;
      case "Tab":
        closeToTrigger();
        return;
      default:
        return;
    }
    event.preventDefault();
  }

  function itemProps(item: MenuItem, index: number) {
    return {
      role: "menuitem" as const,
      tabIndex: index === activeIndex ? 0 : -1,
      className: itemClass,
      onClick: () => select(item),
      onPointerMove: () => {
        if (index !== activeIndex) setActiveIndex(index);
      },
    };
  }

  return (
    <div ref={rootRef} className="relative flex">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? setActiveIndex(null) : openAt(0))}
        onKeyDown={onTriggerKeyDown}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-pill p-1 text-ink hover:bg-hover-fill aria-expanded:bg-hover-fill"
      >
        {trigger}
      </button>
      <div
        hidden={!open}
        className={cx(
          "absolute top-full z-30 mt-1.5 flex w-60 flex-col rounded-menu border border-line bg-surface p-1.5 shadow-menu",
          alignClass[align],
        )}
      >
        {header && <div className="mb-1 border-b border-row-line px-3 pt-1.5 pb-2.5">{header}</div>}
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-labelledby={triggerId}
          onKeyDown={onMenuKeyDown}
          onKeyUp={(event) => {
            if (event.key === " ") event.preventDefault();
          }}
          className="flex flex-col gap-0.5"
        >
          {items.map((item, index) =>
            item.kind === "link" ? (
              <Link key={item.label} href={item.href} {...itemProps(item, index)}>
                {item.label}
              </Link>
            ) : (
              <button key={item.label} type="button" {...itemProps(item, index)}>
                {item.label}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
