"use client";

import { isSermonSongId } from "../sermons/sermons";
import type { UseLumen } from "../useLumen";

// True when a sermon is loaded but the Songs or Bible tab is open, where its slides shouldn't take over the slides area.
export function isSermonShownElsewhere(lumen: UseLumen): boolean {
  const { state, song, lineupScope, bible } = lumen;
  return (state.sidebarTab === "songs" || state.sidebarTab === "bible") && isSermonSongId(song.id) && !lineupScope && !bible;
}

// Stands in for a sermon's slides on the Songs and Bible tabs; the sermon stays on screen and Next/Previous still move it.
export function SermonLiveNotice({ lumen }: { lumen: UseLumen }) {
  const { song, state, slides, patch } = lumen;
  const openInSermons = () => patch((previousState) => ({
    sidebarTab: "sermons", mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false,
    openSermonId: song.id, sermonSlideIndex: Math.max(0, previousState.idx),
  }));

  return (
    <div className="flex-1 min-h-0 flex items-center justify-center p-8">
      <div className="max-w-sm flex flex-col items-center gap-2.5 text-center">
        <div className="text-[11px] font-semibold tracking-[.08em] uppercase text-accent">{lumen.isPresenting ? "Sermon on screen" : "Sermon loaded"}</div>
        <div className="text-[17px] font-semibold text-text">{song.title || "Untitled sermon"}</div>
        <p className="text-[13px] leading-normal text-muted">
          {lumen.isPresenting
            ? "Slide " + Math.min(state.idx + 1, slides.length) + " of " + slides.length + " is on screen. Previous and Next on the right still move through it."
            : "Press Present to show it from the selected slide."}{" "}
          Pick a song from the library to preview it.
        </p>
        <button
          onClick={openInSermons}
          className="mt-1 h-8 px-3.5 rounded-2 border border-border2 bg-panel2 text-[12.5px] font-medium text-text cursor-pointer hover:bg-raise"
        >
          Open in Sermons
        </button>
      </div>
    </div>
  );
}
