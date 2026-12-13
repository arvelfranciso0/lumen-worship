"use client";

import { useState } from "react";
import { cx } from "../cx";
import type { Sermon } from "../data";

type SermonDetails = Pick<Sermon, "title" | "preacher" | "date" | "series">;

const FIELD_CLASS = "h-9 px-2.5 rounded-2 border border-border bg-panel2 text-text text-[13px] outline-none focus:border-accent";

export function todayIsoDate(): string {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

// The sermon's title, preacher, date and series, asked for when it's created and changed from the Sermon menu.
export function SermonInfoDialog({ initial, creating, onDone, onCancel }: {
  initial: SermonDetails;
  creating: boolean;
  onDone: (details: SermonDetails) => void;
  onCancel: () => void;
}) {
  const [details, setDetails] = useState(initial);
  const [error, setError] = useState("");
  const set = (change: Partial<SermonDetails>) => { setDetails((previous) => ({ ...previous, ...change })); setError(""); };
  const submit = () => {
    if (!details.title.trim()) { setError("Give the sermon a title."); return; }
    onDone({ title: details.title.trim(), preacher: details.preacher.trim(), date: details.date, series: details.series.trim() });
  };

  return (
    <div
      className="fixed inset-0 z-160 bg-[rgba(6,6,8,.6)] backdrop-blur-[4px] flex items-center justify-center p-6"
      onKeyDown={(keyEvent) => {
        keyEvent.stopPropagation();
        if (keyEvent.key === "Escape") onCancel();
      }}
    >
      <form
        role="dialog"
        aria-label={creating ? "New sermon" : "Sermon info"}
        onSubmit={(submitEvent) => { submitEvent.preventDefault(); submit(); }}
        className="w-full max-w-[460px] rounded-4 border border-border2 bg-panel shadow-app p-5 flex flex-col gap-3 animate-[fadeUp_.18s_ease_both]"
      >
        <div>
          <div className="text-[15px] font-semibold tracking-[-0.02em]">{creating ? "New sermon" : "Sermon info"}</div>
          <div className="text-[12px] text-muted mt-0.5">Shown in the sermon library, lineups, and the phone remote.</div>
        </div>
        <input autoFocus value={details.title} onChange={(changeEvent) => set({ title: changeEvent.target.value })} placeholder="Sermon title" aria-label="Sermon title" className={FIELD_CLASS} />
        <div className="flex gap-2">
          <input value={details.preacher} onChange={(changeEvent) => set({ preacher: changeEvent.target.value })} placeholder="Preacher" aria-label="Preacher" className={cx(FIELD_CLASS, "flex-1 min-w-0")} />
          <input type="date" value={details.date} onChange={(changeEvent) => set({ date: changeEvent.target.value })} aria-label="Sermon date" className={cx(FIELD_CLASS, "flex-none w-40")} />
        </div>
        <input value={details.series} onChange={(changeEvent) => set({ series: changeEvent.target.value })} placeholder="Series (optional)" aria-label="Series" className={FIELD_CLASS} />
        <div className="flex items-center gap-2 pt-1">
          <div role="alert" className="flex-1 min-w-0 text-[12px] text-danger truncate">{error}</div>
          <button type="button" onClick={onCancel} className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text">
            Cancel
          </button>
          <button type="submit" className="h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">
            {creating ? "Create" : "Done"}
          </button>
        </div>
      </form>
    </div>
  );
}
