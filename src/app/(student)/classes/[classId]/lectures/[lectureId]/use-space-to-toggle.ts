import { useEffect, useEffectEvent } from "react";
import type { PlayerControls } from "./player-types";

const KEEPS_SPACE = 'input, textarea, select, button, [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="listbox"]';

/** Space plays or pauses the lecture, unless a control that uses Space has focus, a modifier is held or a dialog is open. */
export function useSpaceToToggle(controls: Pick<PlayerControls, "toggle">) {
  const toggle = useEffectEvent(() => controls.toggle());

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== " " || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest(KEEPS_SPACE)) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (!event.repeat) toggle();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
}
