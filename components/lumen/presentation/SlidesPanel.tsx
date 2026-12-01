"use client";

import { useMemo, useState } from "react";
import { cx } from "../cx";
import { LookBackground } from "./LookBackground";
import { SlideStage } from "./SlideStage";
import { sectionColor } from "../song/sectionColors";
import { groupSlides } from "../song/slideGrouping";
import { isLineupItemSongId } from "../song/lineupItems";
import type { UseLumen } from "../useLumen";

// Minimum caption font size for the thumbnail-sized slide preview.
const THUMBNAIL_CAPTION_MIN_SIZE = "5px";

// Hex alpha appended to a section color for its label-row tint.
const SECTION_TINT_ALPHA = "33";

const SLIDE_ACTION_CLASS =
  "w-5 h-5 flex items-center justify-center border-none bg-transparent p-0 text-[12px] leading-none text-muted transition-colors disabled:opacity-30 not-disabled:cursor-pointer not-disabled:hover:text-text";

// The slides grid, filling the rest of the main column.
export function SlidesPanel({ lumen }: { lumen: UseLumen }) {
  const {
    state, slides, idx: currentSlideIndex, patch, look, allLooks, bible, lyricFamily, song,
    outputAspectRatio, reorderSlides, duplicateSlide, mergeSlideWithNext, splitSlide,
  } = lumen;
  // Bible verses and lineup items are shown as-is; only real songs can be rearranged.
  const songIsEditable = !bible && !isLineupItemSongId(song.id);

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const grouping = bible ? "none" : state.slideGrouping;
  const showGroupLabels = grouping !== "none";
  const groups = useMemo(() => groupSlides(slides, grouping), [slides, grouping]);

  // Maps look id to look, built once per allLooks change.
  const looksById = useMemo(() => new Map(allLooks.map((lookOption) => [lookOption.id, lookOption])), [allLooks]);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pt-2.5 pr-1 pl-2 pb-3"
        data-tour="slides"
      >
        {groups.map((group, groupIndex) => (
          <div key={groupIndex} className={showGroupLabels ? "mb-3.5" : ""}>
            {showGroupLabels && (
              <div
                className="text-[10.5px] font-semibold tracking-[.06em] uppercase text-accent mb-2"
                style={{ color: sectionColor(group.label) ?? undefined }}
              >
                {group.label}
              </div>
            )}
            <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(210px,1fr))]">
              {group.items.map(({ slide, index }) => {
                const effectiveLook = slide.lookId ? looksById.get(slide.lookId) : undefined;
                const isLive = index === currentSlideIndex;
                const slideSectionColor = bible ? null : sectionColor(slide.label);
                const canMerge = !bible && index < slides.length - 1 && slides[index + 1].label === slide.label;
                const canSplit = !bible && slide.lines.length >= 2;
                return (
                  <div
                    key={index}
                    draggable={songIsEditable}
                    onDragStart={() => setDraggedIndex(index)}
                    onDragOver={(dragEvent) => dragEvent.preventDefault()}
                    onDrop={() => { if (draggedIndex !== null) reorderSlides(draggedIndex, index); setDraggedIndex(null); }}
                    onDragEnd={() => setDraggedIndex(null)}
                    onClick={() => patch({ idx: index })}
                    className={cx(
                      "relative rounded-2.5 cursor-pointer bg-panel border",
                      isLive ? "border-accent shadow-[0_0_0_3px_var(--accent-soft)]" : "border-border",
                      draggedIndex === index && "opacity-40"
                    )}
                  >
                    <div
                      className={cx(
                        "flex items-center gap-1.5 p-[5px_9px_6px] text-[11px] rounded-t-[9px]",
                        isLive ? "text-accent" : "text-muted",
                        slideSectionColor && "font-semibold"
                      )}
                      style={slideSectionColor ? { background: slideSectionColor + SECTION_TINT_ALPHA, color: slideSectionColor } : undefined}
                    >
                      <span className="flex-1 min-w-0 truncate">{slide.label}</span>
                      {songIsEditable && (
                        <span className="flex-none flex items-center gap-0.5 font-normal">
                          <button
                            onClick={(clickEvent) => { clickEvent.stopPropagation(); duplicateSlide(index); }}
                            title="Duplicate slide"
                            aria-label="Duplicate slide"
                            className={SLIDE_ACTION_CLASS}
                          >
                            ⧉
                          </button>
                          <button
                            onClick={(clickEvent) => { clickEvent.stopPropagation(); mergeSlideWithNext(index); }}
                            disabled={!canMerge}
                            title="Merge with next"
                            aria-label="Merge with next"
                            className={SLIDE_ACTION_CLASS}
                          >
                            ⤓
                          </button>
                          <button
                            onClick={(clickEvent) => { clickEvent.stopPropagation(); splitSlide(index, Math.ceil(slide.lines.length / 2)); }}
                            disabled={!canSplit}
                            title="Split slide"
                            aria-label="Split slide"
                            className={SLIDE_ACTION_CLASS}
                          >
                            ✂
                          </button>
                        </span>
                      )}
                      <span className="font-mono text-faint font-normal flex-none">{index + 1}</span>
                    </div>
                    {/* Scales the thumbnail to match the output's aspect ratio. */}
                    <div
                      className="relative rounded-b-[9px] overflow-hidden"
                      style={{ aspectRatio: outputAspectRatio, containerType: "size" }}
                    >
                      <LookBackground look={effectiveLook || look} preview />
                      <SlideStage
                        lines={slide.lines}
                        lineHighlights={slide.lineHighlights}
                        compareVerseNumber={slide.compare?.verseNumber}
                        caption={slide.caption}
                        lyricStyle={state.lyricStyle}
                        fontClassName={lyricFamily}
                        scale={state.scale}
                        captionMinFontSize={THUMBNAIL_CAPTION_MIN_SIZE}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
