import { useEffect } from "react";
import type { PageKey } from "./shared";

export function useKeyboardShortcuts(options: {
  onSave: () => void;
  onNew: () => void;
  onPageChange: (page: PageKey) => void;
}) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target;
      const editable =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (
        event.target instanceof HTMLElement &&
        event.target.closest(".modal-backdrop")
      )
        return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === "s") {
        event.preventDefault();
        options.onSave();
      } else if (!editable && event.altKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        options.onNew();
      } else if (
        !editable &&
        event.altKey &&
        event.key >= "1" &&
        event.key <= "4"
      ) {
        event.preventDefault();
        options.onPageChange(
          (["studio", "reference", "library", "review"] as const)[
            Number(event.key) - 1
          ],
        );
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [options]);
}
