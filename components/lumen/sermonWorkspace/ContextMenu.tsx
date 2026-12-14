"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { MENU_ITEM_CLASS } from "../workspace/RibbonParts";

export type MenuEntry =
  | { label: string; onSelect: () => void; shortcut?: string; disabled?: boolean; danger?: boolean }
  | "separator";

export type MenuPosition = { x: number; y: number };

// Where a context menu opens: at the pointer, or inside the element when opened from the keyboard.
export function menuPositionOf(mouseEvent: React.MouseEvent): MenuPosition {
  if (mouseEvent.clientX !== 0 || mouseEvent.clientY !== 0) return { x: mouseEvent.clientX, y: mouseEvent.clientY };
  const rect = (mouseEvent.target as HTMLElement).getBoundingClientRect();
  return { x: rect.left + Math.min(rect.width / 2, 40), y: rect.top + Math.min(rect.height / 2, 40) };
}

// A right-click menu: arrow keys move between commands, Enter runs one, Escape or a click outside closes it.
export function ContextMenu({ position, entries, label, onClose }: {
  position: MenuPosition;
  entries: MenuEntry[];
  label: string;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [previousFocus] = useState(() => document.activeElement as HTMLElement | null);

  // Keeps the menu on screen and focuses its first command.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const margin = 6;
    menu.style.left = Math.max(margin, Math.min(position.x, window.innerWidth - menu.offsetWidth - margin)) + "px";
    menu.style.top = Math.max(margin, Math.min(position.y, window.innerHeight - menu.offsetHeight - margin)) + "px";
    menu.querySelector<HTMLElement>("[role=menuitem]:not(:disabled)")?.focus({ preventScroll: true });
  }, [position]);

  // Focus goes back where it was, unless a command moved it, so shortcuts keep working.
  useEffect(() => () => {
    const active = document.activeElement;
    if (!active || active === document.body || menuRef.current?.contains(active)) previousFocus?.focus({ preventScroll: true });
  }, [previousFocus]);

  const onKeyDown = (keyEvent: React.KeyboardEvent) => {
    keyEvent.stopPropagation();
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)") ?? [])];
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const focusAt = (index: number) => items[(index + items.length) % items.length].focus();
    if (keyEvent.key === "ArrowDown") { keyEvent.preventDefault(); focusAt(current + 1); }
    else if (keyEvent.key === "ArrowUp") { keyEvent.preventDefault(); focusAt(current - 1); }
    else if (keyEvent.key === "Home") { keyEvent.preventDefault(); focusAt(0); }
    else if (keyEvent.key === "End") { keyEvent.preventDefault(); focusAt(items.length - 1); }
    else if (keyEvent.key === "Escape" || keyEvent.key === "Tab") { keyEvent.preventDefault(); onClose(); }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-140"
        onClick={onClose}
        onContextMenu={(mouseEvent) => { mouseEvent.preventDefault(); onClose(); }}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        onContextMenu={(mouseEvent) => mouseEvent.preventDefault()}
        className="fixed z-150 min-w-56 rounded-xl border border-border2 bg-panel shadow-app p-1.5 flex flex-col gap-0.5"
        style={{ left: position.x, top: position.y }}
      >
        {entries.map((entry, entryIndex) => entry === "separator" ? (
          <div key={"separator-" + entryIndex} role="separator" className="h-px bg-border my-1" />
        ) : (
          <button
            key={entry.label}
            role="menuitem"
            disabled={entry.disabled}
            onClick={() => { onClose(); entry.onSelect(); }}
            className={cx(MENU_ITEM_CLASS, "py-1.25 focus-visible:bg-raise outline-none", entry.danger && "text-danger!")}
          >
            <span className="flex-1">{entry.label}</span>
            {entry.shortcut && <span className="text-[11px] text-faint">{entry.shortcut}</span>}
          </button>
        ))}
      </div>
    </>
  );
}
