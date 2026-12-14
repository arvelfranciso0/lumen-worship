"use client";

import { cx } from "../cx";

function NoteCard({ heading, text, muted }: { heading: string; text: string; muted?: boolean }) {
  return (
    <div className="rounded-2 border border-border bg-panel2 px-3 py-2">
      <div className="text-[10.5px] font-semibold tracking-[.06em] uppercase text-faint mb-1">✎ {heading}</div>
      <p className={cx("m-0 text-[13px] leading-normal whitespace-pre-wrap break-words", muted ? "text-muted" : "text-text")}>{text}</p>
    </div>
  );
}

// The speaker notes of the live slide and the next one, for the operator only; nothing when neither has any.
export function SlideNotes({ note, nextNote, className }: { note?: string; nextNote?: string; className?: string }) {
  const live = note?.trim();
  const next = nextNote?.trim();
  if (!live && !next) return null;
  return (
    <div className={cx("flex flex-col gap-2 text-left", className)} aria-label="Speaker notes" role="group">
      {live && <NoteCard heading="Notes for this slide" text={live} />}
      {next && <NoteCard heading="Next slide" text={next} muted />}
    </div>
  );
}
