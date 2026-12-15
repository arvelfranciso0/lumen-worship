"use client";

import { useMemo } from "react";
import { cx } from "../../cx";
import { InteractiveButton, InteractiveInput } from "../../ui/Interactive";
import { EditIcon } from "../../ui/icons";
import { LiveBadge } from "../../ui/LiveBadge";
import { previewPatch, sameTarget } from "../../song/liveView";
import { filterSermons, sermonSubtitle, sortSermons } from "../../sermons/sermons";
import { useNewSermon } from "../../sermonWorkspace/SermonLibrary";
import type { UseLumen } from "../../useLumen";

// Sermon list for narrow screens: search, pick one to load, or open it in the slide editor where there's room for it.
export function SermonList({ lumen, canEdit }: { lumen: UseLumen; canEdit: boolean }) {
  const { state, patch } = lumen;
  const newSermon = useNewSermon(lumen);
  const visibleSermons = useMemo(
    () => filterSermons(sortSermons(state.sermons), state.sermonQuery),
    [state.sermons, state.sermonQuery]
  );

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-none flex flex-col gap-2 p-[10px_10px_6px]">
        <div className="flex items-center justify-between p-[0_6px]">
          <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">
            Sermons{state.sermons.length > 0 && " · " + state.sermons.length}
          </div>
          {canEdit && (
            <InteractiveButton
              onClick={newSermon.start}
              className="border-none bg-transparent cursor-pointer p-[4px_2px] text-[12px] font-semibold text-accent hover:text-text"
            >
              + New sermon
            </InteractiveButton>
          )}
        </div>
        {state.sermons.length > 0 && (
          <InteractiveInput
            value={state.sermonQuery}
            onChange={(changeEvent) => patch({ sermonQuery: changeEvent.target.value })}
            placeholder="Search title, preacher, series, or text"
            aria-label="Search sermons"
            className="h-8 px-2.5 rounded-2 border border-border bg-panel2 text-[12.5px] outline-none focus:border-accent"
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-[4px_10px_20px]">
        {state.sermons.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center p-[40px_18px] text-muted">
            <div className="text-[13px] font-semibold text-text">No sermons yet</div>
            <div className="text-[12px] leading-normal">
              {canEdit ? "Make sermon slides in the Sermons editor, then show them here or add them to any lineup." : "Make sermon slides on a computer, then show them here."}
            </div>
          </div>
        ) : visibleSermons.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center p-[40px_18px] text-muted">
            <div className="text-[13px] font-semibold text-text">No sermons found</div>
            <InteractiveButton
              onClick={() => patch({ sermonQuery: "" })}
              className="mt-1 h-7.5 px-3 rounded-2 border border-border bg-panel2 text-[12px] text-muted cursor-pointer hover:text-text hover:bg-raise"
            >
              Clear search
            </InteractiveButton>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {visibleSermons.map((sermon) => {
              // Marks the sermon the slides show, and the one on screen.
              const target = { kind: "song" as const, songId: sermon.id };
              const on = !lumen.bible && !lumen.lineupScope && sermon.id === lumen.song.id;
              const live = lumen.isPresenting && sameTarget(lumen.liveTarget, target);
              const subtitle = sermonSubtitle(sermon);
              const slideCount = sermon.sections.length;
              return (
                <div
                  key={sermon.id}
                  onClick={() => patch((previousState) => previewPatch(previousState, "sermons", target))}
                  title={[sermon.title, subtitle].filter(Boolean).join(" · ")}
                  className={cx(
                    "group flex items-center gap-2 p-[8px_10px] rounded-xl cursor-pointer border select-none",
                    on ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]" : "border-border bg-panel2 shadow-none"
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-semibold tracking-[-0.01em] truncate">{sermon.title || "Untitled sermon"}</div>
                    <div className="text-[12px] text-muted truncate">
                      {[subtitle, slideCount === 1 ? "1 slide" : slideCount + " slides"].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {live && <LiveBadge />}
                  {canEdit && <button
                    onClick={(clickEvent) => { clickEvent.stopPropagation(); patch({ openSermonId: sermon.id, sermonSlideIndex: 0, sidebarDrawerOpen: false }); }}
                    title="Edit sermon"
                    aria-label={"Edit " + (sermon.title || "sermon")}
                    className="flex-none w-6 h-6 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-faint transition-colors hover:text-text"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                  </button>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
