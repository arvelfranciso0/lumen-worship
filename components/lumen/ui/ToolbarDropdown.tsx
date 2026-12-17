"use client";

import { useEffect, useState } from "react";
import { cx } from "../cx";

// Labeled toolbar button ("Label ▾") that opens a popover; children receive a close callback.
export function ToolbarDropdown({
  label, title, dataTour, panelClassName, children,
}: {
  label: string;
  title?: string;
  dataTour?: string;
  panelClassName?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  // Escape closes the open menu; captured first so it doesn't also reach the app's stop-presenting shortcut.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  return (
    <div className="relative flex-none">
      <button
        onClick={() => setOpen((isOpen) => !isOpen)}
        data-tour={dataTour}
        title={title}
        aria-expanded={open}
        className={cx(
          "h-6 flex items-center gap-1.25 border-none bg-transparent p-0 cursor-pointer text-[12px] transition-colors",
          open ? "text-text" : "text-muted hover:text-text"
        )}
      >
        {label}
        <span className={cx("text-[9px] transition-transform duration-150", open && "rotate-180")}>▼</span>
      </button>

      {open && (
        <>
          <div onClick={close} className="fixed inset-0 z-90" />
          <div
            data-key-overlay
            className={cx(
              "absolute top-[calc(100%+8px)] left-0 z-100 border border-border2 bg-panel shadow-app p-1.5 flex flex-col gap-0.5",
              panelClassName
            )}
          >
            {children(close)}
          </div>
        </>
      )}
    </div>
  );
}
