"use client";

import { cx } from "../cx";

// Shown while several rows are picked: how many, one action for them all, and ✕ to clear the pick.
export function PickedBar({
  count, hint, actionLabel, danger, onAction, onClear, className,
}: {
  count: number;
  hint: string;
  actionLabel: string;
  danger?: boolean;
  onAction: () => void;
  onClear: () => void;
  className?: string;
}) {
  return (
    <div role="status" className={cx("flex-none flex items-center gap-2 p-[6px_8px] border border-accent bg-accent-soft text-[12px]", className)}>
      <span className="flex-1 min-w-0 truncate">{count} picked · {hint}</span>
      <button
        onClick={onAction}
        className={cx(
          "flex-none h-6 px-2 border border-border bg-panel text-[11.5px] text-text cursor-pointer",
          danger ? "hover:border-danger hover:text-danger" : "hover:border-accent"
        )}
      >
        {actionLabel}
      </button>
      <button
        onClick={onClear}
        title="Clear the pick"
        aria-label="Clear the pick"
        className="flex-none border-none bg-transparent cursor-pointer text-[12px] leading-none p-0.5 text-faint hover:text-text"
      >
        ✕
      </button>
    </div>
  );
}
