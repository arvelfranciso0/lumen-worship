"use client";

import { useState } from "react";

// Asks for a name; an empty name, or an unchanged one when renaming, does nothing.
export function NameDialog({ title, fieldLabel, submitLabel, name, maxLength, keepUnchanged = false, onSubmit, onCancel }: {
  title: string;
  fieldLabel: string;
  submitLabel: string;
  name: string;
  maxLength?: number;
  // Submits the name as given, even when it wasn't changed (saving something new).
  keepUnchanged?: boolean;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const submit = () => {
    const trimmed = draft.trim();
    if (trimmed && (keepUnchanged || trimmed !== name)) onSubmit(trimmed); else onCancel();
  };
  return (
    <div
      className="fixed inset-0 z-160 bg-[rgba(6,6,8,.6)] backdrop-blur-[4px] flex items-center justify-center p-6"
      onPointerDown={(pointerEvent) => { if (pointerEvent.target === pointerEvent.currentTarget) onCancel(); }}
      onKeyDown={(keyEvent) => { keyEvent.stopPropagation(); if (keyEvent.key === "Escape") onCancel(); }}
    >
      <form
        role="dialog"
        aria-label={title}
        onSubmit={(submitEvent) => { submitEvent.preventDefault(); submit(); }}
        className="w-full max-w-[400px] border border-border2 bg-panel shadow-app p-5 flex flex-col gap-3 animate-[fadeUp_.18s_ease_both]"
      >
        <div className="text-[15px] font-semibold tracking-[-0.02em]">{title}</div>
        <input
          autoFocus
          value={draft}
          maxLength={maxLength}
          onFocus={(focusEvent) => focusEvent.currentTarget.select()}
          onChange={(changeEvent) => setDraft(changeEvent.target.value)}
          aria-label={fieldLabel}
          className="h-9 px-2.5 border border-border bg-panel2 text-text text-[13px] outline-none focus:border-accent"
        />
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="h-9 px-3.5 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text">
            Cancel
          </button>
          <button type="submit" className="h-9 px-4 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
