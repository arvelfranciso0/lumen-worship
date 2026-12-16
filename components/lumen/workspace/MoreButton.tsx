"use client";

import { cx } from "../cx";
import type { MenuPosition } from "../sermonWorkspace/ContextMenu";

// The "⋯" button that opens an item's menu under itself.
export function MoreButton({ title, onMenu, className }: { title: string; onMenu: (position: MenuPosition) => void; className?: string }) {
  return (
    <button
      aria-label={"More options for " + title}
      title="More options"
      aria-haspopup="menu"
      onClick={(clickEvent) => {
        const rect = clickEvent.currentTarget.getBoundingClientRect();
        onMenu({ x: rect.left, y: rect.bottom + 4 });
      }}
      className={cx("w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent text-[16px] leading-none text-faint cursor-pointer group-hover:text-muted hover:bg-panel2 hover:text-text", className)}
    >
      ⋯
    </button>
  );
}
