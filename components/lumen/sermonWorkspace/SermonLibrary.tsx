"use client";

import { useMemo, useState } from "react";
import { filterSermons, sermonSubtitle, sortSermons } from "../sermons/sermons";
import { slideFromLayout } from "../sermons/slideDesign";
import { InteractiveInput } from "../ui/Interactive";
import { SermonInfoDialog, todayIsoDate } from "./SermonInfoDialog";
import { useSermonImportFlow } from "./SermonImportFlow";
import { SlidePicture, useSermonDisplay } from "./SlidePicture";
import type { UseLumen } from "../useLumen";

// Makes a sermon with one title slide and opens it in the editor.
export function useNewSermon(lumen: UseLumen) {
  const [asking, setAsking] = useState(false);
  const element = asking ? (
    <SermonInfoDialog
      creating
      initial={{ title: "", preacher: "", date: todayIsoDate(), series: "" }}
      onCancel={() => setAsking(false)}
      onDone={(details) => {
        const titleSlide = slideFromLayout("title", "Title", lumen.sermonTextColor);
        titleSlide.textBoxes = titleSlide.textBoxes?.map((box, boxIndex) => ({
          ...box, text: boxIndex === 0 ? details.title : boxIndex === 1 ? details.preacher : "",
        }));
        titleSlide.lines = [details.title, details.preacher].filter(Boolean);
        const sermonId = lumen.saveSermon(null, { ...details, sections: [titleSlide], slideFit: "fit" }, [null]);
        lumen.patch({ openSermonId: sermonId, sermonSlideIndex: 0, sermonRibbonTab: "home", sidebarDrawerOpen: false });
        setAsking(false);
      }}
    />
  ) : null;
  return { start: () => setAsking(true), element };
}

// The Sermons tab with no sermon open: make a new one, import one, or open one to edit.
export function SermonLibrary({ lumen }: { lumen: UseLumen }) {
  const { state, patch } = lumen;
  const display = useSermonDisplay(lumen);
  const newSermon = useNewSermon(lumen);
  const importFlow = useSermonImportFlow(lumen);
  const visibleSermons = useMemo(() => filterSermons(sortSermons(state.sermons), state.sermonQuery), [state.sermons, state.sermonQuery]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-bg">
      <div className="max-w-[1100px] mx-auto p-[28px_32px] flex flex-col gap-5">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[20px] font-semibold tracking-[-0.02em]">Sermons</div>
            <div className="text-[12.5px] text-muted mt-0.5">Open a sermon to edit its slides. Show it from Slide Show, or add it to a lineup.</div>
          </div>
          <div className="flex gap-2">
            <button onClick={importFlow.pick} disabled={importFlow.busy} className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-text cursor-pointer hover:bg-raise disabled:opacity-50">
              {importFlow.busy ? "Importing…" : "Import sermon…"}
            </button>
            <button onClick={newSermon.start} className="h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">
              + New sermon
            </button>
          </div>
        </div>

        {state.sermons.length > 0 && (
          <InteractiveInput
            value={state.sermonQuery}
            onChange={(changeEvent) => patch({ sermonQuery: changeEvent.target.value })}
            placeholder="Search title, preacher, series, or text"
            aria-label="Search sermons"
            className="h-9 max-w-md px-3 rounded-2.25 border border-border bg-panel text-[13px] outline-none focus:border-accent"
          />
        )}

        {state.sermons.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center py-16 text-muted">
            <div className="text-[14px] font-semibold text-text">No sermons yet</div>
            <div className="text-[12.5px] max-w-sm leading-normal">Make slides for a sermon once, then show them here or add them to any lineup.</div>
          </div>
        ) : visibleSermons.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center py-16 text-muted">
            <div className="text-[13px] font-semibold text-text">No sermons found</div>
            <button onClick={() => patch({ sermonQuery: "" })} className="mt-1 h-7.5 px-3 rounded-2 border border-border bg-panel text-[12px] text-muted cursor-pointer hover:text-text">
              Clear search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {visibleSermons.map((sermon) => {
              const subtitle = sermonSubtitle(sermon);
              const slideCount = sermon.sections.length;
              const live = state.mode === "songs" && state.songId === sermon.id;
              return (
                <button
                  key={sermon.id}
                  onClick={() => patch({ openSermonId: sermon.id, sermonSlideIndex: 0 })}
                  title={"Open " + (sermon.title || "sermon")}
                  className="group flex flex-col gap-2 p-2 rounded-3 border border-border bg-panel text-left cursor-pointer hover:border-accent hover:shadow-app"
                >
                  <div className="relative rounded-1.5 overflow-hidden">
                    {sermon.sections[0] && <SlidePicture lumen={lumen} display={display} section={sermon.sections[0]} slideFit={sermon.slideFit ?? "fit"} className="w-full" />}
                    {live && <span className="absolute top-1.5 right-1.5 px-1.5 rounded-1 bg-danger text-white text-[9.5px] font-bold uppercase tracking-[.06em] leading-4">Live</span>}
                  </div>
                  <div className="px-1 min-w-0">
                    <div className="text-[13.5px] font-semibold truncate">{sermon.title || "Untitled sermon"}</div>
                    <div className="text-[11.5px] text-muted truncate">
                      {[subtitle, slideCount === 1 ? "1 slide" : slideCount + " slides"].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {newSermon.element}
      {importFlow.element}
    </div>
  );
}
