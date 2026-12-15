"use client";

import { useRef } from "react";
import { moveSlideFrame, resizeSlideFrame, slideFrameOf, type SlideFrame, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";
import { SlideSourcePreview, SlideSourceSlide } from "./ScreenPreviews";

type Drag = { mode: "move" | "resize"; startX: number; startY: number; origin: SlideFrame };

// The stream's size OBS is set to, for the numbers to copy into the camera's Edit Transform.
const STREAM_WIDTH = 1920;
const STREAM_HEIGHT = 1080;

// Where a full-slide source sits on the stream: drag the slide to move it, its corner to resize it; arrows nudge it.
export function SlideFrameEditor({ lumen, screen, onChange }: { lumen: UseLumen; screen: StageScreen; onChange: (frame: SlideFrame) => void }) {
  const frame = slideFrameOf(screen.slide);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);

  const startDrag = (pointerEvent: React.PointerEvent, mode: Drag["mode"]) => {
    if (pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();
    dragRef.current = { mode, startX: pointerEvent.clientX, startY: pointerEvent.clientY, origin: frame };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  const continueDrag = (pointerEvent: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const deltaX = ((pointerEvent.clientX - drag.startX) / rect.width) * 100;
    const deltaY = ((pointerEvent.clientY - drag.startY) / rect.height) * 100;
    onChange(drag.mode === "move"
      ? moveSlideFrame(drag.origin, deltaX, deltaY)
      : resizeSlideFrame(drag.origin, Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY));
  };

  const endDrag = () => { dragRef.current = null; };

  const onKeyDown = (keyEvent: React.KeyboardEvent) => {
    const step = keyEvent.shiftKey ? 5 : 0.5;
    const deltas: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (keyEvent.key === "Tab") return;
    // Keeps the arrows from changing the live slide while placing this one.
    keyEvent.stopPropagation();
    if (!deltas[keyEvent.key]) return;
    keyEvent.preventDefault();
    onChange(moveSlideFrame(frame, ...deltas[keyEvent.key]));
  };

  const pixels = (percent: number, size: number) => Math.round((percent / 100) * size);

  return (
    <div className="flex flex-col gap-2 max-w-xl w-full">
      <div ref={canvasRef}>
        <SlideSourcePreview lumen={lumen} screen={screen}>
          {/* Guides through the middle of the stream, where the slide snaps. */}
          <div aria-hidden="true" className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/15 pointer-events-none" />
          <div aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/15 pointer-events-none" />
          <div
            tabIndex={0}
            role="group"
            aria-label="Slide on the stream: drag to move, drag the corner to resize, arrow keys to nudge"
            title="Drag to move, drag the corner to resize"
            onPointerDown={(pointerEvent) => startDrag(pointerEvent, "move")}
            onPointerMove={continueDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onKeyDown}
            className="absolute cursor-move touch-none outline-2 outline-accent focus-visible:outline-offset-2"
            style={{ left: frame.x + "%", top: frame.y + "%", width: frame.w + "%", height: frame.w + "%" }}
          >
            <div className="w-full h-full pointer-events-none">
              <SlideSourceSlide lumen={lumen} screen={screen} />
            </div>
            <span
              onPointerDown={(pointerEvent) => startDrag(pointerEvent, "resize")}
              onPointerMove={continueDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              aria-hidden="true"
              className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-accent border-2 border-white rounded-0.75 cursor-nwse-resize touch-none"
            />
          </div>
        </SlideSourcePreview>
      </div>
      <div className="text-[11.5px] text-muted">
        Drag the slide to move it and its corner to resize it; it snaps to the edges and the middle.
        At {STREAM_WIDTH} × {STREAM_HEIGHT} it sits at {pixels(frame.x, STREAM_WIDTH)}, {pixels(frame.y, STREAM_HEIGHT)},
        size {pixels(frame.w, STREAM_WIDTH)} × {pixels(frame.w, STREAM_HEIGHT)}.
      </div>
    </div>
  );
}
