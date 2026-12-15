"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { CornerHandles } from "./CornerHandles";
import { StageElementView } from "./StageElementView";
import { useStageTicker } from "./useStageTicker";
import {
  DEFAULT_OVERLAY_SETTINGS, defaultElement, elementLabel, isOverlay, moveElement, OVERLAY_ONLY_KINDS, OVERLAY_PIECE_GROUPS,
  overlayContentOf, overlayElement, resizeElement, STAGE_ELEMENT_CATALOG, TRANSPARENT_BACKGROUND,
  type Corner, type OverlayContent, type StageAlign, type StageElement, type StageElementKind, type StageScreen,
} from "./stageLayout";
import type { StageState } from "./stageSnapshot";

type Drag = { kind: StageElementKind; mode: "move" | "resize"; corner: Corner; startX: number; startY: number; origin: StageElement };

const ALIGN_OPTIONS: { value: StageAlign; label: string }[] = [
  { value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" },
];

const PANEL_LABEL_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-muted";


const DEFAULT_BAR = { color: "#000000", opacity: 0.6 };

const PREVIEW_LABELS: Record<OverlayContent, string> = { song: "Song", bible: "Bible verse", sermon: "Sermon" };

const TAB_HINTS: Record<OverlayContent, string> = {
  song: "Words while a song is on screen",
  bible: "Words while a Bible verse is on screen",
  sermon: "The real slide while a sermon is on screen",
};

// Whether an overlay piece shows on the canvas while previewing the given content.
function onCanvasFor(kind: StageElementKind, content: OverlayContent) {
  const pieceContent = overlayContentOf(kind);
  return !pieceContent || pieceContent === content;
}

// An overlay piece's bar behind its words: on or off, its colour and how see-through it is.
function BarSettings({ element, onChange }: { element: StageElement; onChange: (update: (element: StageElement) => StageElement) => void }) {
  const bar = element.box ?? null;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
        <input
          type="checkbox"
          checked={!!bar}
          onChange={() => onChange((current) => ({ ...current, box: current.box ? null : DEFAULT_BAR }))}
          className="accent-accent w-4 h-4"
        />
        Bar behind the words
      </label>
      {bar && (
        <>
          <label className="flex items-center justify-between text-[12px] text-muted">
            Bar color
            <input
              type="color"
              value={bar.color}
              onChange={(changeEvent) => onChange((current) => ({ ...current, box: { ...bar, color: changeEvent.target.value } }))}
              className="w-10 h-7 rounded-1.5 border border-border bg-panel2 p-0.5 cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            <span className="flex justify-between">Bar opacity <span className="font-mono">{Math.round(bar.opacity * 100)}%</span></span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bar.opacity}
              onChange={(changeEvent) => onChange((current) => ({ ...current, box: { ...bar, opacity: Number(changeEvent.target.value) } }))}
              className="accent-accent"
            />
          </label>
        </>
      )}
    </div>
  );
}

// Drag-and-drop editor for one stage screen: move and resize pieces, choose what shows and how it looks.
// layoutPicker sits by the pieces; a livestream source's Sermon tab shows sermonCanvas and sermonSettings in place of them,
// and its other tabs show wordsSettings below.
export function StageDesigner({
  screen, stageState, onChange, layoutPicker, sermonCanvas, sermonSettings, wordsSettings,
}: {
  screen: StageScreen;
  stageState: StageState;
  onChange: (update: (screen: StageScreen) => StageScreen) => void;
  layoutPicker?: React.ReactNode;
  sermonCanvas?: React.ReactNode;
  sermonSettings?: React.ReactNode;
  wordsSettings?: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [selectedKind, setSelectedKind] = useState<StageElementKind | null>(null);
  const { clock, timerText, timerTone } = useStageTicker(stageState.timer);
  const selected = screen.elements.find((element) => element.kind === selectedKind) ?? null;
  const overlay = isOverlay(screen) ? screen.overlay ?? DEFAULT_OVERLAY_SETTINGS : undefined;
  const labelOf = (kind: StageElementKind) => elementLabel(kind, !!overlay);
  // An overlay's canvas shows the song pieces or the Bible pieces, which may share a place.
  const [previewContent, setPreviewContent] = useState<OverlayContent>(stageState.contentKind);
  // An overlay lists only the pieces of the content its tab shows.
  const pieceGroups = overlay
    ? [{ label: "", kinds: OVERLAY_PIECE_GROUPS.filter((group) => !group.content || group.content === previewContent).flatMap((group) => group.kinds) }]
    : [{ label: "", kinds: STAGE_ELEMENT_CATALOG.map((entry) => entry.kind).filter((kind) => !OVERLAY_ONLY_KINDS.includes(kind)) }];
  const onCanvas = (kind: StageElementKind) => !overlay || onCanvasFor(kind, previewContent);
  const showingSermon = !!overlay && previewContent === "sermon";
  const selectPiece = (kind: StageElementKind) => {
    const content = overlay ? overlayContentOf(kind) : null;
    if (content) setPreviewContent(content);
    setSelectedKind(kind);
  };

  // Clicking anywhere outside the canvas and its settings lets go of the selected piece.
  useEffect(() => {
    if (!selectedKind) return;
    // Deselects once a click outside finishes, so the layout doesn't shift under the pointer mid-click.
    let startedOutside = false;
    const isOutside = (target: EventTarget | null) => !rootRef.current?.contains(target as Node);
    const onPointerDown = (pointerEvent: PointerEvent) => { startedOutside = isOutside(pointerEvent.target); };
    const onClick = (mouseEvent: MouseEvent) => {
      if (startedOutside && isOutside(mouseEvent.target)) setSelectedKind(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [selectedKind]);

  const updateElement = (kind: StageElementKind, update: (element: StageElement) => StageElement) => {
    onChange((current) => ({
      ...current,
      elements: current.elements.map((element) => (element.kind === kind ? update(element) : element)),
    }));
  };

  const toggleElement = (kind: StageElementKind) => {
    const shown = screen.elements.some((element) => element.kind === kind);
    onChange((current) => ({
      ...current,
      elements: shown
        ? current.elements.filter((element) => element.kind !== kind)
        : [...current.elements, overlay ? overlayElement(kind) : defaultElement(kind)],
    }));
    if (shown) setSelectedKind(null);
    else selectPiece(kind);
  };

  const startDrag = (pointerEvent: React.PointerEvent, element: StageElement, mode: Drag["mode"], corner: Corner = "bottomRight") => {
    if (pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();
    setSelectedKind(element.kind);
    canvasRef.current?.focus();
    dragRef.current = { kind: element.kind, mode, corner, startX: pointerEvent.clientX, startY: pointerEvent.clientY, origin: element };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  const continueDrag = (pointerEvent: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const deltaX = ((pointerEvent.clientX - drag.startX) / rect.width) * 100;
    const deltaY = ((pointerEvent.clientY - drag.startY) / rect.height) * 100;
    const moved = drag.mode === "move" ? moveElement(drag.origin, deltaX, deltaY) : resizeElement(drag.origin, deltaX, deltaY, drag.corner);
    updateElement(drag.kind, () => moved);
  };

  const endDrag = () => { dragRef.current = null; };

  // Arrow keys nudge the selected piece (Shift for bigger steps); Delete hides it.
  const onCanvasKeyDown = (keyEvent: React.KeyboardEvent) => {
    // Keeps the slide shortcuts (arrows, Space, Backspace, B) from changing the live slide while designing; undo/redo still pass.
    const isUndoRedo = (keyEvent.ctrlKey || keyEvent.metaKey) && /^[zy]$/i.test(keyEvent.key);
    const passesThrough = keyEvent.key === "Tab" || isUndoRedo || (keyEvent.key === "Escape" && !selected);
    if (!passesThrough) keyEvent.stopPropagation();
    if (isUndoRedo) return;
    if (!selected) return;
    const step = keyEvent.shiftKey ? 5 : 0.5;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    if (deltas[keyEvent.key]) {
      keyEvent.preventDefault();
      updateElement(selected.kind, (element) => moveElement(element, ...deltas[keyEvent.key]));
    } else if (keyEvent.key === "Delete" || keyEvent.key === "Backspace") {
      keyEvent.preventDefault();
      toggleElement(selected.kind);
    } else if (keyEvent.key === "Escape") {
      setSelectedKind(null);
    }
  };

  return (
    <div ref={rootRef} className="flex flex-col gap-3 min-h-0">
      {overlay && (
        <div role="tablist" aria-label="What is on screen" className="flex border-b border-border">
          {(["song", "bible", "sermon"] as const).map((content) => (
            <button
              key={content}
              role="tab"
              aria-selected={previewContent === content}
              onClick={() => {
                setPreviewContent(content);
                if (selectedKind && !onCanvasFor(selectedKind, content)) setSelectedKind(null);
              }}
              className={cx(
                "h-9 px-4 -mb-px border-0 border-b-2 bg-transparent text-[13px] cursor-pointer",
                previewContent === content ? "border-accent text-text font-semibold" : "border-transparent text-muted hover:text-text"
              )}
            >
              {PREVIEW_LABELS[content]}
            </button>
          ))}
          <span className="flex-1" />
          <span className="self-center text-[11.5px] text-faint">{TAB_HINTS[previewContent]}</span>
        </div>
      )}
      <div className="flex gap-4 min-h-0 max-lg:flex-col">
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          {showingSermon ? sermonCanvas : (
            <div
              ref={canvasRef}
              data-stage-canvas
              tabIndex={0}
              role="application"
              aria-label={"Layout of " + screen.name + ". Drag pieces to move them; arrow keys nudge the selected piece."}
              onKeyDown={onCanvasKeyDown}
              onPointerDown={() => setSelectedKind(null)}
              className="relative w-full aspect-video overflow-hidden outline-none ring-1 ring-border2 focus-visible:ring-2 focus-visible:ring-accent select-none"
              style={{ background: overlay ? TRANSPARENT_BACKGROUND : screen.background, containerType: "size" }}
            >
              {/* Faint 10% grid to help line pieces up. */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none opacity-[.07]"
                style={{
                  backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
                  backgroundSize: "10% 10%",
                }}
              />
              {screen.elements.filter((element) => onCanvas(element.kind)).map((element) => {
                const isSelected = element.kind === selectedKind;
                return (
                  <div
                    key={element.kind}
                    data-element={element.kind}
                    onPointerDown={(pointerEvent) => startDrag(pointerEvent, element, "move")}
                    onPointerMove={continueDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    title={labelOf(element.kind)}
                    className={cx(
                      "absolute cursor-move touch-none",
                      isSelected ? "outline-2 outline-accent z-10" : "outline-1 outline-dashed outline-white/25 hover:outline-white/60"
                    )}
                    style={{ left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%" }}
                  >
                    <StageElementView
                      element={element}
                      state={stageState}
                      clock={clock}
                      overlay={overlay}
                      {...(element.kind === "timer" ? { timerText, timerTone } : {})}
                    />
                    {isSelected && (
                      <>
                        <span className="absolute left-3 -top-5 px-1.5 bg-accent text-white text-[10.5px] leading-5 whitespace-nowrap pointer-events-none">
                          {labelOf(element.kind)}
                        </span>
                        <CornerHandles
                          label={labelOf(element.kind)}
                          onStart={(pointerEvent, corner) => startDrag(pointerEvent, element, "resize", corner)}
                          onMove={continueDrag}
                          onEnd={endDrag}
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="text-[11.5px] text-faint">
            {showingSermon
              ? "Drag the slide to move it and a corner to resize it; it snaps to the edges and the middle."
              : "Drag a piece to move it and a corner to resize it. Arrow keys nudge it, Delete hides it. Faded text is a sample."}
          </div>
        </div>

        <div className="w-60 flex-none flex flex-col gap-4 max-lg:w-full">
          {showingSermon ? sermonSettings : <>
            <section className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className={cx(PANEL_LABEL_CLASS, "flex-1")}>{overlay ? PREVIEW_LABELS[previewContent] + " pieces" : "Pieces"}</div>
                {layoutPicker}
              </div>
              {pieceGroups.map((group) => (
                <div key={group.label} className="flex flex-col gap-1">
                  {group.label && <div className="text-[11px] text-faint px-2 pt-1">{group.label}</div>}
                  {group.kinds.map((kind) => {
                    const shown = screen.elements.some((element) => element.kind === kind);
                    return (
                      <div
                        key={kind}
                        className={cx(
                          "flex items-center gap-2 h-8 px-2 rounded-2 border text-[12.5px]",
                          kind === selectedKind ? "border-accent bg-accent-soft" : "border-transparent"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={shown}
                          onChange={() => toggleElement(kind)}
                          aria-label={"Show " + labelOf(kind)}
                          className="accent-accent w-4 h-4 flex-none cursor-pointer"
                        />
                        <button
                          onClick={() => shown && selectPiece(kind)}
                          disabled={!shown}
                          className="flex-1 min-w-0 text-left truncate border-none bg-transparent p-0 text-text cursor-pointer disabled:text-faint disabled:cursor-default"
                        >
                          {labelOf(kind)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </section>

            {selected ? (
              <section className="flex flex-col gap-3">
                <div className={PANEL_LABEL_CLASS}>{labelOf(selected.kind)}</div>
                <label className="flex flex-col gap-1 text-[12px] text-muted">
                  <span className="flex justify-between">Text size <span className="font-mono">{selected.fontSize}</span></span>
                  <input
                    type="range"
                    min={2}
                    max={20}
                    step={0.5}
                    value={selected.fontSize}
                    onChange={(changeEvent) => updateElement(selected.kind, (element) => ({ ...element, fontSize: Number(changeEvent.target.value) }))}
                    className="accent-accent"
                  />
                </label>
                <div className="flex flex-col gap-1 text-[12px] text-muted">
                  Align
                  <div className="flex gap-1 p-0.75 rounded-2.25 border border-border bg-panel2">
                    {ALIGN_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => updateElement(selected.kind, (element) => ({ ...element, align: option.value }))}
                        aria-pressed={selected.align === option.value}
                        className={cx(
                          "flex-1 h-7 rounded-1.75 border-none text-[12px] cursor-pointer",
                          selected.align === option.value ? "bg-accent-soft text-accent font-semibold" : "bg-transparent text-muted hover:text-text"
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between text-[12px] text-muted">
                  Color
                  <input
                    type="color"
                    value={selected.color}
                    onChange={(changeEvent) => updateElement(selected.kind, (element) => ({ ...element, color: changeEvent.target.value }))}
                    className="w-10 h-7 rounded-1.5 border border-border bg-panel2 p-0.5 cursor-pointer"
                  />
                </label>
                {overlay && <BarSettings element={selected} onChange={(update) => updateElement(selected.kind, update)} />}
                {!overlay && (selected.kind === "currentLyrics" || selected.kind === "nextLyrics") && (
                  <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!selected.chords}
                      onChange={() => updateElement(selected.kind, (element) => ({ ...element, chords: !element.chords }))}
                      className="accent-accent w-4 h-4"
                    />
                    Show chords
                  </label>
                )}
              </section>
            ) : (
              <div className="text-[12px] text-faint leading-normal">Click a piece on the screen to change its size, alignment and color.</div>
            )}
          </>}
        </div>
      </div>
      {!showingSermon && wordsSettings}
    </div>
  );
}
