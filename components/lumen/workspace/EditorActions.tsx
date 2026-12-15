"use client";

import type { ReactNode } from "react";

// The editors' Save button at the right of the ribbon's tab row; shows Saved when there's nothing to save.
export function EditorSaveButton({ onClick, saved, tourId }: { onClick: () => void; saved?: boolean; tourId?: string }) {
  return (
    <button
      data-tour={tourId}
      onClick={onClick}
      disabled={saved}
      title={saved ? "Everything is saved" : "Save your changes (Ctrl+S)"}
      className="h-7 px-3.5 rounded-2 border-none bg-accent text-white text-[12px] font-semibold cursor-pointer disabled:bg-panel2 disabled:text-muted disabled:font-medium disabled:cursor-default"
    >
      {saved ? "Saved" : "Save"}
    </button>
  );
}

// A quieter button beside Save, like Cancel or Discard.
export function EditorSecondaryButton({ onClick, children, title }: { onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="h-7 px-3 rounded-2 border border-border bg-panel text-[12px] text-muted cursor-pointer hover:text-text"
    >
      {children}
    </button>
  );
}
