"use client";

import { ColorInput } from "../ui/ColorInput";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import type { UseLumen } from "../useLumen";
import { SectionsIcon } from "../ui/icons";
import { SongDetailsDropdown, SongToolbarActions } from "./SongDetailsControls";
import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import { SLIDE_GROUPINGS } from "../song/slideGrouping";
import { isLineupItemSongId } from "../song/lineupItems";
import { isSermonSongId } from "../sermons/sermons";
import { BackgroundDropdown } from "./BackgroundDropdown";
import { BibleDesignDropdown } from "./BibleDesignDropdown";

const GROUP_CLASS = "flex-none flex items-center gap-2";

// Separator between toolbar groups; on a single row it grows to spread the groups across the toolbar.
function ToolbarDivider({ grow }: { grow: boolean }) {
  return (
    <div className={cx("min-w-1 flex justify-center", grow ? "flex-[1_1_0] max-w-16" : "flex-none")} aria-hidden="true">
      <div className="w-px h-5.5 bg-border" />
    </div>
  );
}

// Whether the toolbar's items have wrapped onto more than one row.
function useWrapsToRows(containerRef: RefObject<HTMLDivElement | null>) {
  const [wraps, setWraps] = useState(false);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      const tops = Array.from(container.children, (child) => (child as HTMLElement).offsetTop);
      setWraps(Math.max(...tops) - Math.min(...tops) > 12);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);
  return wraps;
}

// Main toolbar: song details, highlight tools for selected words, slide grouping, the slide background, the Bible text design, and song actions.
export function MainPanelToolbar({ lumen }: { lumen: UseLumen }) {
  const { state, patch, applyLiveHighlight, removeLiveHighlight, bible } = lumen;
  // Highlighting is for songs; Bible verses have none.
  const selection = bible || lumen.live.bible ? null : state.liveSelection;
  const toolbarRef = useRef<HTMLDivElement>(null);
  const wraps = useWrapsToRows(toolbarRef);

  return (
    <div
      ref={toolbarRef}
      className="flex-none flex items-center gap-x-1.5 gap-y-2 p-[10px_12px] short:py-1.5 border-b border-border bg-panel2 flex-wrap relative z-20"
    >
      <SongDetailsDropdown lumen={lumen} />
      {/* Highlight tools only appear once words are selected on the Live output box. */}
      {selection && (
        <>
          <ToolbarDivider grow={!wraps} />
          <div className={GROUP_CLASS} role="group" aria-label="Highlight selected words">
            <span className="text-[11px] text-faint">Highlight</span>
            <label
              title="Highlight color"
              className="relative flex-none w-7.5 h-7.5 border border-border overflow-hidden cursor-pointer"
              style={{ background: state.highlightColor }}
            >
              <ColorInput
                value={state.highlightColor}
                onChange={(color) => {
                  patch({ highlightColor: color });
                  applyLiveHighlight(selection, color);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
            <InteractiveButton
              onClick={() => applyLiveHighlight(selection, state.highlightColor)}
              className="h-6.5 px-2 border border-border bg-panel text-muted text-[11px] cursor-pointer hover:text-text"
            >
              Apply
            </InteractiveButton>
            <InteractiveButton
              onClick={() => removeLiveHighlight(selection)}
              className="h-6.5 px-2 border border-border bg-panel text-muted text-[11px] cursor-pointer hover:text-text"
            >
              Clear
            </InteractiveButton>
          </div>
        </>
      )}
      {!bible && (
        <>
          <ToolbarDivider grow={!wraps} />
          <ToolbarDropdown label="Group" title="How slides are grouped in the slides area" panelClassName="w-60">
            {(close) => SLIDE_GROUPINGS.map((grouping) => {
              const isActive = state.slideGrouping === grouping.id;
              return (
                <button
                  key={grouping.id}
                  onClick={() => { patch({ slideGrouping: grouping.id }); close(); }}
                  className={cx(
                    "flex items-start gap-2.5 w-full p-[7px_9px] border-none cursor-pointer text-left",
                    isActive ? "bg-accent-soft" : "bg-transparent hover:bg-panel2"
                  )}
                >
                  <SectionsIcon className={cx("w-3.5 h-3.5 flex-none mt-0.5", isActive ? "text-accent" : "text-muted")} />
                  <span className="flex-1 min-w-0">
                    <span className={cx("block text-[12.5px]", isActive ? "text-accent font-semibold" : "text-text")}>
                      {grouping.label}
                    </span>
                    <span className="block text-[11px] text-faint mt-0.5">{grouping.description}</span>
                  </span>
                  {isActive && <span className="text-accent text-[12px]">✓</span>}
                </button>
              );
            })}
          </ToolbarDropdown>
        </>
      )}
      {(bible || !isSermonSongId(lumen.song.id)) && (
        <>
          <ToolbarDivider grow={!wraps} />
          <BackgroundDropdown lumen={lumen} />
          {bible && (
            <>
              <ToolbarDivider grow={!wraps} />
              <BibleDesignDropdown lumen={lumen} />
            </>
          )}
        </>
      )}
      {!bible && !isLineupItemSongId(lumen.song.id) && (
        <>
          <ToolbarDivider grow={!wraps} />
          <SongToolbarActions lumen={lumen} />
        </>
      )}
    </div>
  );
}
