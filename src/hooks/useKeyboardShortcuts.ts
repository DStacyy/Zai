import { useEffect } from "react";
import { ShortcutAction, ShortcutMap } from "../types/app";

export function eventToShortcutCombo(e: KeyboardEvent): string | null {
  if (
    e.key === "Control" ||
    e.key === "Shift" ||
    e.key === "Alt" ||
    e.key === "Meta"
  ) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");

  const code = e.code || e.key;
  parts.push(code);
  return parts.join("+");
}

export function formatShortcutCombo(combo: string): string {
  if (!combo) return "Unassigned";
  return combo
    .split("+")
    .map((part) => {
      if (part.startsWith("Key") && part.length === 4) return part.slice(3);
      if (part.startsWith("Digit") && part.length === 6) return part.slice(5);
      switch (part) {
        case "ArrowLeft":
          return "←";
        case "ArrowRight":
          return "→";
        case "ArrowUp":
          return "↑";
        case "ArrowDown":
          return "↓";
        case "Comma":
          return ",";
        case "Period":
          return ".";
        case "BracketLeft":
          return "[";
        case "BracketRight":
          return "]";
        case "Slash":
          return "/";
        case "Backslash":
          return "\\";
        case "Minus":
          return "-";
        case "Equal":
          return "=";
        default:
          return part;
      }
    })
    .join(" + ");
}

export function isEditableElementActive(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "input") {
    const type = (el as HTMLInputElement).type?.toLowerCase();
    // Allow global shortcuts when focus is on range slider, checkbox, or button
    return !["range", "checkbox", "radio", "button"].includes(type);
  }
  if (tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest("[data-shortcut-recorder='true']"));
}

export function useKeyboardShortcuts(
  shortcuts: ShortcutMap,
  handlers: Partial<Record<ShortcutAction, () => void>>,
  enabled = true
): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElementActive()) return;

      const combo = eventToShortcutCombo(e);
      if (!combo) return;

      const entries = Object.entries(shortcuts) as Array<[ShortcutAction, string]>;
      const match = entries.find(([, bind]) => bind && bind === combo);
      if (!match) return;

      const [action] = match;
      const fn = handlers[action];
      if (fn) {
        e.preventDefault();
        e.stopPropagation();
        fn();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcuts, handlers, enabled]);
}
