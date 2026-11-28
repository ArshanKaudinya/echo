import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

export type ListboxOption<V extends string> = { value: V; label: string };

const TYPEAHEAD_RESET_MS = 500;

/**
 * Index of the option a type-ahead query lands on, or -1. A query of one repeated character
 * cycles through the options starting with it; a longer query keeps matching from the active option.
 */
export function typeaheadMatch(labels: readonly string[], query: string, activeIndex: number): number {
  const normalized = query.toLocaleLowerCase();
  const firstChar = normalized[0];
  if (firstChar === undefined) return -1;
  const cyclesOneChar = [...normalized].every((char) => char === firstChar);
  const search = cyclesOneChar ? firstChar : normalized;
  const start = cyclesOneChar ? activeIndex + 1 : Math.max(activeIndex, 0);
  for (let offset = 0; offset < labels.length; offset++) {
    const index = (start + offset) % labels.length;
    if (labels[index]?.toLocaleLowerCase().startsWith(search)) return index;
  }
  return -1;
}

function isTypeaheadKey(event: KeyboardEvent, typing: boolean): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || event.key.length !== 1) return false;
  return event.key !== " " || typing;
}

/** Behaviour of an APG select-only combobox. Focus stays on the trigger; the active option is announced through aria-activedescendant. */
export function useListbox<V extends string>({
  triggerId,
  options,
  value,
  onChange,
}: {
  triggerId?: string;
  options: readonly ListboxOption<V>[];
  value: V;
  onChange: (value: V) => void;
}) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const open = activeIndex !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const typeahead = useRef({ query: "", lastKeyAt: 0 });

  const lastIndex = options.length - 1;
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOrFirst = Math.max(selectedIndex, 0);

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
    const listbox = listboxRef.current;
    const option = activeIndex === null ? null : listbox?.children.item(activeIndex);
    if (!listbox || !(option instanceof HTMLElement)) return;
    if (option.offsetTop < listbox.scrollTop) {
      listbox.scrollTop = option.offsetTop;
    } else if (option.offsetTop + option.offsetHeight > listbox.scrollTop + listbox.clientHeight) {
      listbox.scrollTop = option.offsetTop + option.offsetHeight - listbox.clientHeight;
    }
  }, [activeIndex]);

  function openAt(index: number) {
    if (options.length > 0) setActiveIndex(index);
  }

  function pick(index: number) {
    const option = options[index];
    setActiveIndex(null);
    triggerRef.current?.focus();
    if (option && option.value !== value) onChange(option.value);
  }

  function typeAhead(key: string, timeStamp: number) {
    const state = typeahead.current;
    state.query = timeStamp - state.lastKeyAt > TYPEAHEAD_RESET_MS ? key : state.query + key;
    state.lastKeyAt = timeStamp;
    const match = typeaheadMatch(
      options.map((option) => option.label),
      state.query,
      activeIndex ?? selectedIndex,
    );
    openAt(match >= 0 ? match : (activeIndex ?? selectedOrFirst));
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const typing = event.timeStamp - typeahead.current.lastKeyAt <= TYPEAHEAD_RESET_MS;
    if (isTypeaheadKey(event, typing)) {
      event.preventDefault();
      typeAhead(event.key, event.timeStamp);
      return;
    }
    if (activeIndex === null) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
        openAt(selectedOrFirst);
      } else if (event.key === "Home") {
        openAt(0);
      } else if (event.key === "End") {
        openAt(lastIndex);
      } else {
        return;
      }
      event.preventDefault();
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        setActiveIndex(Math.min(activeIndex + 1, lastIndex));
        break;
      case "ArrowUp":
        setActiveIndex(Math.max(activeIndex - 1, 0));
        break;
      case "Home":
        setActiveIndex(0);
        break;
      case "End":
        setActiveIndex(lastIndex);
        break;
      case "Enter":
      case " ":
        pick(activeIndex);
        break;
      case "Escape":
        setActiveIndex(null);
        break;
      case "Tab":
        pick(activeIndex);
        return;
      default:
        return;
    }
    event.preventDefault();
  }

  return {
    open,
    activeIndex,
    getRootProps: () => ({ ref: rootRef }),
    getLabelProps: () => ({ id: labelId }),
    getTriggerProps: () => ({
      ref: triggerRef,
      id: triggerId,
      type: "button" as const,
      role: "combobox" as const,
      "aria-haspopup": "listbox" as const,
      "aria-expanded": open,
      "aria-controls": listboxId,
      "aria-labelledby": labelId,
      "aria-activedescendant": activeIndex === null ? undefined : optionId(activeIndex),
      onClick: () => (open ? setActiveIndex(null) : openAt(selectedOrFirst)),
      onKeyDown: onTriggerKeyDown,
      onKeyUp: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === " ") event.preventDefault();
      },
    }),
    getListboxProps: () => ({
      ref: listboxRef,
      id: listboxId,
      role: "listbox" as const,
      "aria-labelledby": labelId,
      hidden: !open,
    }),
    getOptionProps: (index: number) => ({
      id: optionId(index),
      role: "option" as const,
      "aria-selected": index === selectedIndex,
      "data-active": index === activeIndex || undefined,
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
      onPointerMove: () => {
        if (index !== activeIndex) setActiveIndex(index);
      },
      onClick: () => pick(index),
    }),
  };
}
