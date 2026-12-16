"use client";

import { cx } from "../cx";
import { lineupEntryIcon } from "../layout/sidebar/LineupDetail";
import { lineupItemTitle } from "../song/lineupItems";
import { previewPatch } from "../song/liveView";
import type { UseLumen } from "../useLumen";

// How many of the set's next items are listed.
const SHOWN_ITEMS = 5;

// The running lineup's next items; a click opens one's preview in the Lineups tab, as clicking it there does.
export function ServiceQueue({ lumen }: { lumen: UseLumen }) {
  const { state, patch, findSong, isPresenting } = lumen;
  const lineupId = state.liveLineupId;
  if (!isPresenting || state.mode !== "lineups" || !lineupId) return null;
  const liveIndex = state.setEntries.findIndex((entry) => entry.id === state.liveEntryId);
  const upcoming = state.setEntries.slice(liveIndex + 1).flatMap((entry) => {
    const title = entry.item ? lineupItemTitle(entry.item) : findSong(entry.songId)?.title;
    return title ? [{ entry, title }] : [];
  });
  const shown = upcoming.slice(0, SHOWN_ITEMS);
  const previewed = state.views.lineups;

  return (
    <div className="flex-none flex flex-col gap-1.5 pt-2.5 border-t border-border">
      <div className="flex items-baseline gap-2">
        <span className="text-[10.5px] font-semibold tracking-[.06em] uppercase text-faint">Up next in the service</span>
        <span className="ml-auto text-[10.5px] text-faint truncate">{state.setName}</span>
      </div>
      {shown.length === 0 ? (
        <span className="text-[11.5px] text-muted">This is the last item in the set.</span>
      ) : (
        <ol className="flex flex-col gap-1 m-0 p-0 list-none">
          {shown.map(({ entry, title }, shownIndex) => {
            const Icon = lineupEntryIcon(entry);
            const target = { kind: "song" as const, songId: entry.songId, lineupId, entryId: entry.id };
            const open = previewed?.kind === "song" && previewed.entryId === entry.id;
            return (
              <li key={entry.id}>
                <button
                  onClick={() => patch((previousState) => ({
                    ...previewPatch(previousState, "lineups", target),
                    sidebarTab: "lineups", viewingLineupId: lineupId, mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false,
                  }))}
                  title={"Preview " + title + "; Go live or Enter puts it on screen"}
                  className={cx(
                    "w-full flex items-center gap-2 h-7 px-2 border text-left cursor-pointer transition-colors",
                    open ? "border-accent bg-accent-soft" : "border-border bg-transparent hover:border-border2 hover:bg-raise"
                  )}
                >
                  <span className="flex-none w-9 text-[10px] font-semibold uppercase tracking-[.04em] text-faint">
                    {shownIndex === 0 ? "Next" : shownIndex + 1}
                  </span>
                  {Icon && <Icon className="w-3.5 h-3.5 flex-none text-accent" />}
                  <span className="flex-1 min-w-0 truncate text-[12px] text-text">{title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {upcoming.length > shown.length && (
        <span className="text-[11px] text-faint">and {upcoming.length - shown.length} more</span>
      )}
    </div>
  );
}
