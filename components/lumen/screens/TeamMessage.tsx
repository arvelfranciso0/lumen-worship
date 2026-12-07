"use client";

import { useState } from "react";
import { cx } from "../cx";

const BUTTON_CLASS =
  "h-8 px-3 rounded-2 border border-border bg-panel2 text-[12.5px] text-muted cursor-pointer transition-colors hover:text-text disabled:opacity-40 disabled:cursor-default";

// Message to the team: shown on every stage screen that has the Message piece.
export function TeamMessage({ message, onShow }: { message: string; onShow: (message: string) => void }) {
  const [draft, setDraft] = useState(message);
  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={draft}
        onChange={(changeEvent) => {
          const nextDraft = changeEvent.target.value;
          setDraft(nextDraft);
          // Emptying the box also takes the message off the screens.
          if (message && !nextDraft.trim()) onShow("");
        }}
        onKeyDown={(keyEvent) => {
          keyEvent.stopPropagation();
          if (keyEvent.key === "Enter" && !keyEvent.shiftKey) {
            keyEvent.preventDefault();
            onShow(draft);
          }
        }}
        rows={2}
        maxLength={140}
        aria-label="Message to the team"
        placeholder="e.g. Repeat the chorus"
        className="w-full p-2 rounded-2 border border-border bg-panel2 text-[12.5px] resize-none outline-none focus:border-accent"
      />
      <div className="flex gap-1.5">
        <button
          onClick={() => onShow(draft)}
          disabled={!draft.trim() || draft.trim() === message}
          className={cx(BUTTON_CLASS, "flex-1 border-none bg-accent text-white font-semibold hover:text-white hover:brightness-110")}
        >
          Show
        </button>
        <button onClick={() => { setDraft(""); onShow(""); }} disabled={!message} className={BUTTON_CLASS}>Clear</button>
      </div>
      {message && <div className="text-[11.5px] text-accent truncate" title={message}>Showing: {message}</div>}
    </div>
  );
}
