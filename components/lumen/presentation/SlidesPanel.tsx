"use client";

import { useMemo, useState } from "react";
import { cx } from "../cx";
import { LookBackground } from "./LookBackground";
import { SlideStage } from "./SlideStage";
import { sectionColor } from "../song/sectionColors";
import { groupSlides } from "../song/slideGrouping";
import { chordSummary, hasChords } from "../song/chords";
import { isLineupItemSongId, lineupItemTitle } from "../song/lineupItems";
import { EditIcon, TrashIcon } from "../ui/icons";
import { BLANK_LOOK } from "../sampleLooks";
import type { UseLumen } from "../useLumen";

// Minimum caption font size for the thumbnail-sized slide preview.
const THUMBNAIL_CAPTION_MIN_SIZE = "5px";

// Longest note that still fits a stage screen.
const MAX_NOTE_LENGTH = 120;

// Hex alpha appended to a section color for its label-row tint.
const SECTION_TINT_ALPHA = "33";

const SLIDE_ACTION_CLASS =
  "w-5 h-5 flex items-center justify-center border-none bg-transparent p-0 text-[12px] leading-none text-muted transition-colors disabled:opacity-30 not-disabled:cursor-pointer not-disabled:hover:text-text";

// The slides grid, filling the rest of the main column.
export function SlidesPanel({ lumen }: { lumen: UseLumen }) {
  const {
    state, slides, idx: currentSlideIndex, patch, look, allLooks, bible, lyricFamily, song,
    outputAspectRatio, reorderSlides, duplicateSlide, mergeSlideWithNext, splitSlide, setSlideNote,
    lineupScope, addStandbySlide, removeStandbySlide, renameStandbySlide,
  } = lumen;
  // Bible verses and lineup items are shown as-is; only real songs can be rearranged.
  const songIsEditable = !bible && !isLineupItemSongId(song.id);

  // The standby item being shown, when its background-only slides can be added to, removed, or named.
  const standby = useMemo(() => {
    if (!lineupScope || !isLineupItemSongId(song.id)) return null;
    const entry = state.lineups
      .find((lineup) => lineup.id === lineupScope.lineupId)?.entries
      .find((candidate) => candidate.id === lineupScope.entryId);
    if (entry?.item?.type !== "standby") return null;
    return { scope: lineupScope, itemTitle: lineupItemTitle(entry.item), slideNames: entry.item.slideNames ?? [] };
  }, [lineupScope, song.id, state.lineups]);
  const standbyScope = standby?.scope ?? null;

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [renamingSlideIndex, setRenamingSlideIndex] = useState<number | null>(null);
  const [slideNameDraft, setSlideNameDraft] = useState("");

  // The slide whose note is being typed; tied to its song so switching songs can't save it on another one.
  const [noteDraft, setNoteDraft] = useState<{ songId: string; index: number; text: string } | null>(null);

  const commitNote = () => {
    if (noteDraft && noteDraft.songId === song.id) setSlideNote(noteDraft.index, noteDraft.text);
    setNoteDraft(null);
  };

  const commitSlideRename = () => {
    if (standby && renamingSlideIndex !== null) {
      renameStandbySlide(standby.scope.lineupId, standby.scope.entryId, renamingSlideIndex, slideNameDraft);
    }
    setRenamingSlideIndex(null);
  };

  const grouping = bible ? "none" : state.slideGrouping;
  const showGroupLabels = grouping !== "none";
  // A standby item's slides stay together under the item's name, whatever each slide is called.
  const standbyTitle = standby?.itemTitle ?? null;
  const groups = useMemo(() => {
    if (standbyTitle === null) return groupSlides(slides, grouping);
    const items = slides.map((slide, index) => ({ slide, index }));
    return [{ label: grouping === "none" ? "" : standbyTitle, items }];
  }, [slides, grouping, standbyTitle]);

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
                const isEditingNote = songIsEditable && noteDraft?.songId === song.id && noteDraft.index === index;
                const startNote = () => setNoteDraft({ songId: song.id, index, text: slide.note ?? "" });
                const isLive = index === currentSlideIndex;
                const slideSectionColor = bible ? null : sectionColor(slide.label);
                const canMerge = !bible && index < slides.length - 1 && slides[index + 1].label === slide.label;
                const canSplit = !bible && slide.lines.length >= 2;
                return (
                  <div
                    key={index}
                    draggable={songIsEditable && !isEditingNote}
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
                      {renamingSlideIndex === index ? (
                        <input
                          autoFocus
                          value={slideNameDraft}
                          maxLength={60}
                          placeholder={standby?.itemTitle}
                          aria-label="Slide name"
                          onClick={(clickEvent) => clickEvent.stopPropagation()}
                          onChange={(changeEvent) => setSlideNameDraft(changeEvent.target.value)}
                          onBlur={commitSlideRename}
                          onKeyDown={(keyEvent) => {
                            keyEvent.stopPropagation();
                            if (keyEvent.key === "Enter") commitSlideRename();
                            if (keyEvent.key === "Escape") setRenamingSlideIndex(null);
                          }}
                          className="flex-1 min-w-0 h-5 px-1 rounded-1 border border-accent bg-panel2 text-[11px] font-normal text-text outline-none"
                        />
                      ) : (
                        <span className="flex-1 min-w-0 truncate">{slide.label}</span>
                      )}
                      {standby && renamingSlideIndex !== index && (
                        <button
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            setSlideNameDraft(standby.slideNames[index] ?? "");
                            setRenamingSlideIndex(index);
                          }}
                          title="Rename slide"
                          aria-label="Rename slide"
                          className={SLIDE_ACTION_CLASS}
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {songIsEditable && (
                        <span className="flex-none flex items-center gap-0.5 font-normal">
                          <button
                            onClick={(clickEvent) => { clickEvent.stopPropagation(); startNote(); }}
                            title={slide.note ? "Edit note" : "Add note for the team"}
                            aria-label={slide.note ? "Edit note" : "Add note for the team"}
                            className={SLIDE_ACTION_CLASS}
                          >
                            <EditIcon className="w-3.5 h-3.5" />
                          </button>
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
                      {standbyScope && slides.length > 1 && (
                        <button
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            removeStandbySlide(standbyScope.lineupId, standbyScope.entryId, index);
                          }}
                          title="Remove slide"
                          aria-label="Remove slide"
                          className={cx(SLIDE_ACTION_CLASS, "hover:text-danger")}
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="font-mono text-faint font-normal flex-none">{index + 1}</span>
                    </div>
                    {state.showChords && !bible && hasChords(slide.lineChords) && (
                      <div
                        title="Chords (operator only)"
                        className="px-2 py-1 border-b border-border font-mono text-[11px] text-accent truncate"
                      >
                        {chordSummary(slide.lineChords, state.transposeSemitones).join("  ")}
                      </div>
                    )}
                    {isEditingNote ? (
                      <input
                        autoFocus
                        value={noteDraft.text}
                        maxLength={MAX_NOTE_LENGTH}
                        placeholder="Note for the team, e.g. Drums build here"
                        aria-label="Slide note"
                        onClick={(clickEvent) => clickEvent.stopPropagation()}
                        onChange={(changeEvent) => setNoteDraft({ ...noteDraft, text: changeEvent.target.value })}
                        onBlur={commitNote}
                        onKeyDown={(keyEvent) => {
                          keyEvent.stopPropagation();
                          if (keyEvent.key === "Enter") commitNote();
                          if (keyEvent.key === "Escape") setNoteDraft(null);
                        }}
                        className="block w-full h-7 px-2 border border-accent bg-panel2 text-[11.5px] text-text outline-none"
                      />
                    ) : slide.note && !bible && (
                      <div title={slide.note} className="px-2 py-1 border-b border-border text-[11.5px] text-muted truncate">
                        {slide.note}
                      </div>
                    )}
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
              {standbyScope && groupIndex === groups.length - 1 && (
                <button
                  onClick={() => addStandbySlide(standbyScope.lineupId, standbyScope.entryId, BLANK_LOOK.id)}
                  title="Add a blank slide"
                  className="flex flex-col rounded-2.5 border border-dashed border-border2 bg-transparent p-0 cursor-pointer text-muted transition-colors hover:text-accent hover:border-accent"
                >
                  <span className="block h-6.5" aria-hidden="true" />
                  <span
                    className="w-full flex flex-col items-center justify-center gap-1.5"
                    style={{ aspectRatio: outputAspectRatio }}
                  >
                    <span className="text-[28px] leading-none font-light">+</span>
                    <span className="text-[12px] font-medium">Add more slide</span>
                  </span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
