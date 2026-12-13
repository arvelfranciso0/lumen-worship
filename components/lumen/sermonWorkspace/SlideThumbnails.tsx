"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { revealStepCount } from "../sermons/slideAnimation";
import { ContextMenu, menuPositionOf, type MenuPosition } from "./ContextMenu";
import { passesToApp } from "./SlideCanvas";
import { SlidePicture } from "./SlidePicture";
import { addSlideWithLayout, moveSelectedSlides, slideMenuEntries } from "./slideCommands";
import type { SermonEditor } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

type SlideMenu = { slideIndex: number; position: MenuPosition };

// The numbered slide pictures down the left: click to edit, drag to reorder, right-click for slide commands.
export function SlideThumbnails({ lumen, editor, header, onDropFiles }: {
  lumen: UseLumen;
  editor: SermonEditor;
  header: React.ReactNode;
  onDropFiles: (files: File[], atIndex: number) => void;
}) {
  const { state } = lumen;
  const { slides, slideIndex, info, selectedSlideIndexes } = editor;
  const [contextMenu, setContextMenu] = useState<SlideMenu | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  // Where a dragged slide or file would land: before this index.
  const [dropAt, setDropAt] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isLive = lumen.isPresenting && state.mode === "songs" && state.songId === editor.sermonId;

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[data-selected-slide]")?.scrollIntoView({ block: "nearest" });
  }, [slideIndex]);

  const dropIndexAt = (dragEvent: React.DragEvent, index: number) => {
    const rect = dragEvent.currentTarget.getBoundingClientRect();
    return dragEvent.clientY < rect.top + rect.height / 2 ? index : index + 1;
  };

  const finishDrop = (dragEvent: React.DragEvent) => {
    dragEvent.preventDefault();
    const target = dropAt ?? slides.length;
    const files = [...dragEvent.dataTransfer.files];
    if (files.length > 0) onDropFiles(files, target);
    else if (dragFrom !== null) editor.moveSlides(selectedSlideIndexes.includes(dragFrom) ? selectedSlideIndexes : [dragFrom], target);
    setDragFrom(null);
    setDropAt(null);
  };

  const onKeyDown = (keyEvent: React.KeyboardEvent) => {
    if (passesToApp(keyEvent)) return;
    keyEvent.stopPropagation();
    const isCommand = keyEvent.ctrlKey || keyEvent.metaKey;
    if (isCommand && (keyEvent.key === "ArrowUp" || keyEvent.key === "ArrowDown")) {
      keyEvent.preventDefault();
      moveSelectedSlides(editor, keyEvent.key === "ArrowUp", keyEvent.shiftKey);
    } else if (isCommand && keyEvent.key.toLowerCase() === "a") {
      keyEvent.preventDefault();
      editor.selectAllSlides();
    } else if (keyEvent.shiftKey && (keyEvent.key === "ArrowDown" || keyEvent.key === "ArrowUp")) {
      keyEvent.preventDefault();
      const target = slideIndex + (keyEvent.key === "ArrowDown" ? 1 : -1);
      if (target >= 0 && target < slides.length) editor.selectSlideRange(target);
    } else if (keyEvent.key === "ArrowDown" || keyEvent.key === "ArrowRight" || keyEvent.key === "PageDown") {
      keyEvent.preventDefault();
      if (slideIndex + 1 < slides.length) editor.goToSlide(slideIndex + 1);
    } else if (keyEvent.key === "ArrowUp" || keyEvent.key === "ArrowLeft" || keyEvent.key === "PageUp") {
      keyEvent.preventDefault();
      editor.goToSlide(slideIndex - 1);
    } else if (keyEvent.key === "Home") {
      keyEvent.preventDefault();
      editor.goToSlide(0);
    } else if (keyEvent.key === "End") {
      keyEvent.preventDefault();
      editor.goToSlide(slides.length - 1);
    } else if ((keyEvent.key === "Delete" || keyEvent.key === "Backspace") && selectedSlideIndexes.length < slides.length) {
      keyEvent.preventDefault();
      editor.deleteSlides(selectedSlideIndexes);
    } else if (keyEvent.key === "Escape" && selectedSlideIndexes.length > 1) {
      editor.goToSlide(slideIndex);
    } else if (keyEvent.key === "Enter") {
      keyEvent.preventDefault();
      addSlideWithLayout(editor, "titleContent");
    } else if (isCommand && keyEvent.key.toLowerCase() === "d") {
      keyEvent.preventDefault();
      editor.duplicateSlides(selectedSlideIndexes);
    }
  };

  return (
    <div className="w-52 flex-none flex flex-col min-h-0 border-r border-border bg-panel">
      {header}
      <div
        ref={listRef}
        tabIndex={0}
        role="listbox"
        aria-label="Slides"
        aria-multiselectable="true"
        data-sermon-slides=""
        onContextMenu={(mouseEvent) => {
          mouseEvent.preventDefault();
          setContextMenu({ slideIndex, position: menuPositionOf(mouseEvent) });
        }}
        onKeyDown={onKeyDown}
        onDragOver={(dragEvent) => {
          dragEvent.preventDefault();
          if (dropAt === null) setDropAt(slides.length);
        }}
        onDragLeave={(dragEvent) => {
          if (!dragEvent.currentTarget.contains(dragEvent.relatedTarget as Node)) setDropAt(null);
        }}
        onDrop={finishDrop}
        className="flex-1 min-h-0 overflow-y-auto p-[8px_10px_16px_4px] outline-none flex flex-col gap-2"
      >
        {slides.map((slide, index) => {
          const isCurrent = index === slideIndex;
          const selected = selectedSlideIndexes.includes(index);
          const live = isLive && state.idx === index;
          const steps = revealStepCount(slide.section);
          return (
            <div key={slide.key} className="relative">
              {dropAt === index && <div className="absolute -top-1.25 left-6 right-0 h-0.5 rounded-full bg-accent" />}
              <div
                role="option"
                aria-selected={selected}
                aria-current={isCurrent ? "true" : undefined}
                aria-label={"Slide " + (index + 1) + (slide.section.label ? ", " + slide.section.label : "")}
                data-selected-slide={isCurrent ? "" : undefined}
                draggable
                onDragStart={(dragEvent) => {
                  if (!selected) editor.goToSlide(index);
                  setDragFrom(index);
                  dragEvent.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(dragEvent) => { dragEvent.preventDefault(); dragEvent.stopPropagation(); setDropAt(dropIndexAt(dragEvent, index)); }}
                onDragEnd={() => { setDragFrom(null); setDropAt(null); }}
                onClick={(mouseEvent) => {
                  if (mouseEvent.shiftKey) editor.selectSlideRange(index);
                  else if (mouseEvent.ctrlKey || mouseEvent.metaKey) editor.toggleSlideSelection(index);
                  else editor.goToSlide(index);
                }}
                onContextMenu={(mouseEvent) => {
                  mouseEvent.preventDefault();
                  mouseEvent.stopPropagation();
                  if (!selected) editor.goToSlide(index);
                  listRef.current?.focus({ preventScroll: true });
                  setContextMenu({ slideIndex: index, position: menuPositionOf(mouseEvent) });
                }}
                title={slide.section.label || undefined}
                className={cx("flex items-start gap-1.5 cursor-pointer", dragFrom !== null && (dragFrom === index || (selected && selectedSlideIndexes.includes(dragFrom))) && "opacity-40")}
              >
                <div className="w-5 flex-none flex flex-col items-end gap-0.5 pt-0.5">
                  <span className={cx("text-[11px] font-mono", isCurrent ? "text-text font-semibold" : "text-faint")}>{index + 1}</span>
                  {steps > 0 && <span className="text-[10px] text-accent" title={"Next plays " + steps + (steps === 1 ? " animation step" : " animation steps")}>★</span>}
                </div>
                <div
                  className={cx(
                    "relative flex-1 min-w-0 rounded-1.5 overflow-hidden border-2",
                    isCurrent ? "border-accent" : selected ? "border-accent/55" : "border-transparent hover:border-border2",
                  )}
                >
                  <SlidePicture lumen={lumen} section={slide.section} slideFit={info.slideFit} className="w-full pointer-events-none" />
                  {live && (
                    <span className="absolute top-1 right-1 px-1 rounded-1 bg-danger text-white text-[9px] font-bold tracking-[.06em] uppercase leading-3.5">
                      Live
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {dropAt === slides.length && <div className="ml-6 h-0.5 rounded-full bg-accent" />}
      </div>

      {contextMenu && (
        <ContextMenu
          label="Slide"
          position={contextMenu.position}
          entries={slideMenuEntries(lumen, editor, "slides", contextMenu.slideIndex)}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
