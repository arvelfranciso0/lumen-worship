"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { StageElementView } from "./StageElementView";
import {
  defaultElement, elementLabel, moveElement, resizeElement, STAGE_ELEMENT_CATALOG,
  type StageAlign, type StageElement, type StageElementKind, type StageScreen,
} from "./stageLayout";
import type { StageState } from "./stageSnapshot";

type Drag = { kind: StageElementKind; mode: "move" | "resize"; startX: number; startY: number; origin: StageElement };

const ALIGN_OPTIONS: { value: StageAlign; label: string }[] = [
  { value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" },
];

const PANEL_LABEL_CLASS = "text-[11px] font-semibold tracking-[.08em] uppercase text-muted";

function useClock() {
  const format = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const [clock, setClock] = useState(format);
  useEffect(() => {
    const timer = setInterval(() => setClock(format()), 10000);
    return () => clearInterval(timer);
  }, []);
  return clock;
}

// Drag-and-drop editor for one stage screen: move and resize pieces, choose what shows and how it looks.
export function StageDesigner({
  screen, stageState, onChange,
}: {
  screen: StageScreen;
  stageState: StageState;
  onChange: (update: (screen: StageScreen) => StageScreen) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [selectedKind, setSelectedKind] = useState<StageElementKind | null>(null);
  const clock = useClock();
  const selected = screen.elements.find((element) => element.kind === selectedKind) ?? null;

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
      elements: shown ? current.elements.filter((element) => element.kind !== kind) : [...current.elements, defaultElement(kind)],
    }));
    setSelectedKind(shown ? null : kind);
  };

  const startDrag = (pointerEvent: React.PointerEvent, element: StageElement, mode: Drag["mode"]) => {
    if (pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();
    setSelectedKind(element.kind);
    canvasRef.current?.focus();
    dragRef.current = { kind: element.kind, mode, startX: pointerEvent.clientX, startY: pointerEvent.clientY, origin: element };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  const continueDrag = (pointerEvent: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const deltaX = ((pointerEvent.clientX - drag.startX) / rect.width) * 100;
    const deltaY = ((pointerEvent.clientY - drag.startY) / rect.height) * 100;
    const moved = drag.mode === "move" ? moveElement(drag.origin, deltaX, deltaY) : resizeElement(drag.origin, deltaX, deltaY);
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
    <div ref={rootRef} className="flex gap-4 min-h-0 max-lg:flex-col">
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="text-[11.5px] text-faint">
          Drag a piece to move it and its corner to resize. Arrow keys nudge it, Delete hides it. Faded text is a sample.
        </div>
        <div
          ref={canvasRef}
          data-stage-canvas
          tabIndex={0}
          role="application"
          aria-label={"Layout of " + screen.name + ". Drag pieces to move them; arrow keys nudge the selected piece."}
          onKeyDown={onCanvasKeyDown}
          onPointerDown={() => setSelectedKind(null)}
          className="relative w-full aspect-video rounded-2.5 overflow-hidden outline-none ring-1 ring-border2 focus-visible:ring-2 focus-visible:ring-accent select-none"
          style={{ background: screen.background, containerType: "size" }}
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
          {screen.elements.map((element) => {
            const isSelected = element.kind === selectedKind;
            return (
              <div
                key={element.kind}
                data-element={element.kind}
                onPointerDown={(pointerEvent) => startDrag(pointerEvent, element, "move")}
                onPointerMove={continueDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                title={elementLabel(element.kind)}
                className={cx(
                  "absolute cursor-move touch-none",
                  isSelected ? "outline-2 outline-accent z-10" : "outline-1 outline-dashed outline-white/25 hover:outline-white/60"
                )}
                style={{ left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%" }}
              >
                <StageElementView element={element} state={stageState} clock={clock} />
                {isSelected && (
                  <>
                    <span className="absolute left-0 -top-5 px-1.5 rounded-t-1 bg-accent text-white text-[10.5px] leading-5 whitespace-nowrap pointer-events-none">
                      {elementLabel(element.kind)}
                    </span>
                    <span
                      data-resize-handle
                      onPointerDown={(pointerEvent) => startDrag(pointerEvent, element, "resize")}
                      onPointerMove={continueDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      aria-label={"Resize " + elementLabel(element.kind)}
                      className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-accent border-2 border-white rounded-0.75 cursor-nwse-resize touch-none"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="w-60 flex-none flex flex-col gap-4 max-lg:w-full">
        <section className="flex flex-col gap-2">
          <div className={PANEL_LABEL_CLASS}>Pieces</div>
          <div className="flex flex-col gap-1">
            {STAGE_ELEMENT_CATALOG.map((entry) => {
              const shown = screen.elements.some((element) => element.kind === entry.kind);
              return (
                <div
                  key={entry.kind}
                  className={cx(
                    "flex items-center gap-2 h-8 px-2 rounded-2 border text-[12.5px]",
                    entry.kind === selectedKind ? "border-accent bg-accent-soft" : "border-transparent"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={shown}
                    onChange={() => toggleElement(entry.kind)}
                    aria-label={"Show " + entry.label}
                    className="accent-accent w-4 h-4 flex-none cursor-pointer"
                  />
                  <button
                    onClick={() => shown && setSelectedKind(entry.kind)}
                    disabled={!shown}
                    className="flex-1 min-w-0 text-left truncate border-none bg-transparent p-0 text-text cursor-pointer disabled:text-faint disabled:cursor-default"
                  >
                    {entry.label}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {selected ? (
          <section className="flex flex-col gap-3">
            <div className={PANEL_LABEL_CLASS}>{elementLabel(selected.kind)}</div>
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
            {(selected.kind === "currentLyrics" || selected.kind === "nextLyrics") && (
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
      </div>
    </div>
  );
}
