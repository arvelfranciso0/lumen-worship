"use client";

import type { ReactNode } from "react";

// The editors' Save button at the right of the ribbon's tab row; shows Saved when there's nothing to save, and is off when empty is never saved.
export function EditorSaveButton({ onClick, saved, empty, tourId }: { onClick: () => void; saved?: boolean; empty?: boolean; tourId?: string }) {
  return (
    <button
      data-tour={tourId}
      onClick={onClick}
      disabled={saved || empty}
      title={empty ? "Nothing to save yet" : saved ? "Everything is saved" : "Save your changes (Ctrl+S)"}
      className="h-7 px-3.5 border-none bg-accent text-white text-[12px] font-semibold cursor-pointer disabled:bg-panel2 disabled:text-muted disabled:font-medium disabled:cursor-default"
    >
      {saved && !empty ? "Saved" : "Save"}
    </button>
  );
}

// A quieter button beside Save, like Cancel or Discard.
export function EditorSecondaryButton({ onClick, children, title, disabled }: { onClick: () => void; children: ReactNode; title?: string; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className="h-7 px-3 border border-border bg-panel text-[12px] text-muted cursor-pointer hover:text-text disabled:text-faint disabled:cursor-default disabled:hover:text-faint"
    >
      {children}
    </button>
  );
}
