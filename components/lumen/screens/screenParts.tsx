"use client";

import { useState } from "react";
import { cx } from "../cx";
import type { ScreenStatus } from "./screenStatus";

// Buttons, status chip and switch shared by the Screens tab's panels.
export const BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-border bg-panel2 text-[12.5px] text-muted cursor-pointer transition-colors hover:text-text disabled:opacity-40 disabled:cursor-default";
export const PRIMARY_BUTTON_CLASS =
  "h-8 px-3.5 rounded-2 border-none bg-accent text-white text-[12.5px] font-semibold cursor-pointer hover:brightness-110 disabled:opacity-40 disabled:cursor-default";
export const STOP_BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-danger bg-transparent text-danger text-[12.5px] font-semibold cursor-pointer hover:bg-danger hover:text-white";
export const SECTION_TITLE_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-faint";

export function StatusChip({ status }: { status: ScreenStatus }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-[11.5px] min-w-0", status.live ? "text-ok" : "text-muted")}>
      <span className={cx("w-1.75 h-1.75 rounded-full flex-none", status.live ? "bg-ok" : "bg-border2")} />
      <span className="truncate">{status.text}</span>
    </span>
  );
}

export function Toggle({ on, onToggle, label, disabled }: { on: boolean; onToggle: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={cx(
        "w-11 h-6.5 flex-none rounded-5 border-none cursor-pointer p-0.75 flex disabled:opacity-40 disabled:cursor-default",
        on ? "justify-end bg-accent" : "justify-start bg-border2"
      )}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
    </button>
  );
}


// Copies text to the clipboard and says so for a moment.
export function CopyButton({ text, label = "Copy link" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => navigator.clipboard?.writeText(text).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }).catch(() => {})}
      className={BUTTON_CLASS}
    >
      {copied ? "Copied" : label}
    </button>
  );
}
