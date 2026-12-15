"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { coverSize, DEFAULT_FRAMING, hasManualPosition, isDefaultFraming, useMediaAspect, type BackgroundFraming } from "../presentation/backgroundFraming";
import type { UseLumen } from "../useLumen";
import { AudiencePreview, liveLookOf } from "./ScreenPreviews";

const NUDGE_STEP = 1;
const NUDGE_STEP_LARGE = 5;
const KEY_ZOOM_FACTOR = 1.05;

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
const CORNERS: { corner: Corner; signX: -1 | 1; signY: -1 | 1; className: string }[] = [
  { corner: "top-left", signX: -1, signY: -1, className: "-left-1.5 -top-1.5 cursor-nwse-resize" },
  { corner: "top-right", signX: 1, signY: -1, className: "-right-1.5 -top-1.5 cursor-nesw-resize" },
  { corner: "bottom-left", signX: -1, signY: 1, className: "-left-1.5 -bottom-1.5 cursor-nesw-resize" },
  { corner: "bottom-right", signX: 1, signY: 1, className: "-right-1.5 -bottom-1.5 cursor-nwse-resize" },
];

type Drag =
  | { kind: "move"; clientX: number; clientY: number; framing: BackgroundFraming }
  | { kind: "resize"; anchorX: number; anchorY: number; signX: number; signY: number; startX: number; startY: number; zoom: number };

function useElementSize() {
  const elementRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { elementRef, size };
}

// The live preview with a box around the background: drag inside to move it, drag a corner to resize it.
export function FramingPreview({ lumen }: { lumen: UseLumen }) {
  const liveLook = liveLookOf(lumen);
  // With Auto position on, the box starts from the default fill; any move switches it to manual.
  const framing = isDefaultFraming(liveLook.framing) ? DEFAULT_FRAMING : liveLook.framing!;
  const aspect = useMediaAspect(liveLook);
  const { elementRef, size } = useElementSize();
  const drag = useRef<Drag | null>(null);
  const draftFraming = useRef<BackgroundFraming | null>(null);
  const [dragging, setDragging] = useState(false);
  const save = (next: BackgroundFraming) => lumen.setBackgroundFraming(liveLook.id, { ...next, auto: false });
  // Updates every screen while dragging; saved once on release so a drag is one undo step.
  const preview = (next: BackgroundFraming) => {
    draftFraming.current = { ...next, auto: false };
    lumen.previewBackgroundFraming(liveLook.id, draftFraming.current);
  };

  const base = coverSize(size.width, size.height, aspect);
  const boxWidth = base.width * framing.zoom;
  const boxHeight = base.height * framing.zoom;
  const centerX = size.width / 2 + (framing.x / 100) * size.width;
  const centerY = size.height / 2 + (framing.y / 100) * size.height;
  const box = {
    left: centerX - boxWidth / 2, top: centerY - boxHeight / 2, right: centerX + boxWidth / 2, bottom: centerY + boxHeight / 2,
  };
  // The part of the background inside the screen; the box is drawn only there so it never covers the page.
  const visible = {
    left: Math.max(0, box.left), top: Math.max(0, box.top),
    right: Math.min(size.width, box.right), bottom: Math.min(size.height, box.bottom),
  };
  const hasVisiblePart = visible.right > visible.left && visible.bottom > visible.top;

  // Pointer position relative to the preview's top-left corner.
  const localPoint = (clientX: number, clientY: number) => {
    const bounds = elementRef.current!.getBoundingClientRect();
    return { x: clientX - bounds.left, y: clientY - bounds.top };
  };

  const startDrag = (pointerEvent: React.PointerEvent, next: Drag) => {
    pointerEvent.stopPropagation();
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
    drag.current = next;
    setDragging(true);
  };

  const handlePointerMove = (pointerEvent: React.PointerEvent) => {
    const current = drag.current;
    if (!current || !size.width || !size.height) return;
    if (current.kind === "move") {
      preview({
        ...current.framing,
        x: current.framing.x + ((pointerEvent.clientX - current.clientX) / size.width) * 100,
        y: current.framing.y + ((pointerEvent.clientY - current.clientY) / size.height) * 100,
      });
      return;
    }
    // Resizes from the dragged corner while the background's opposite corner stays put.
    const point = localPoint(pointerEvent.clientX, pointerEvent.clientY);
    const ratio = Math.max(
      ((point.x - current.anchorX) * current.signX) / ((current.startX - current.anchorX) * current.signX),
      ((point.y - current.anchorY) * current.signY) / ((current.startY - current.anchorY) * current.signY),
    );
    const zoom = current.zoom * Math.max(0.01, ratio);
    const nextCenterX = current.anchorX + current.signX * (base.width * zoom) / 2;
    const nextCenterY = current.anchorY + current.signY * (base.height * zoom) / 2;
    preview({
      zoom,
      x: ((nextCenterX - size.width / 2) / size.width) * 100,
      y: ((nextCenterY - size.height / 2) / size.height) * 100,
    });
  };

  const endDrag = () => {
    if (draftFraming.current) save(draftFraming.current);
    draftFraming.current = null;
    drag.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={elementRef}
      className="relative"
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <AudiencePreview lumen={lumen} showIdle />
      <div
        tabIndex={0}
        role="application"
        aria-label={"Background " + liveLook.name + ". Drag to move, drag a corner to resize. Arrow keys move, plus and minus resize, double-click resets."}
        title="Drag to move · drag a corner to resize · double-click to reset"
        className={cx("absolute inset-0 z-20 rounded-2 touch-none outline-none select-none", dragging ? "cursor-grabbing" : "cursor-grab")}
        onPointerDown={(pointerEvent) => startDrag(pointerEvent, {
          kind: "move", clientX: pointerEvent.clientX, clientY: pointerEvent.clientY, framing,
        })}
        onDoubleClick={() => lumen.setBackgroundFraming(liveLook.id, DEFAULT_FRAMING)}
        onKeyDown={(keyEvent) => {
          const step = keyEvent.shiftKey ? NUDGE_STEP_LARGE : NUDGE_STEP;
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
          };
          const move = moves[keyEvent.key];
          if (move) save({ ...framing, x: framing.x + move[0], y: framing.y + move[1] });
          else if (keyEvent.key === "+" || keyEvent.key === "=") save({ ...framing, zoom: framing.zoom * KEY_ZOOM_FACTOR });
          else if (keyEvent.key === "-") save({ ...framing, zoom: framing.zoom / KEY_ZOOM_FACTOR });
          else return;
          // Keeps arrow keys from also changing the slide.
          keyEvent.preventDefault();
          keyEvent.stopPropagation();
        }}
      />
      {size.width > 0 && hasVisiblePart && (
        <div
          className="absolute z-30 pointer-events-none border-[1.5px] border-accent"
          style={{
            left: visible.left, top: visible.top, width: visible.right - visible.left, height: visible.bottom - visible.top,
            // Dashed sides mean the background carries on past that edge of the screen.
            borderLeftStyle: box.left < 0 ? "dashed" : "solid",
            borderTopStyle: box.top < 0 ? "dashed" : "solid",
            borderRightStyle: box.right > size.width ? "dashed" : "solid",
            borderBottomStyle: box.bottom > size.height ? "dashed" : "solid",
          }}
        >
          {CORNERS.map(({ corner, signX, signY, className }) => (
            <span
              key={corner}
              aria-hidden
              onPointerDown={(pointerEvent) => startDrag(pointerEvent, {
                kind: "resize",
                anchorX: signX > 0 ? box.left : box.right,
                anchorY: signY > 0 ? box.top : box.bottom,
                signX,
                signY,
                startX: signX > 0 ? visible.right : visible.left,
                startY: signY > 0 ? visible.bottom : visible.top,
                zoom: framing.zoom,
              })}
              className={cx("absolute w-3 h-3 rounded-full bg-white border-2 border-accent pointer-events-auto touch-none z-10", className)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Tick to let Lumen fill the screen and centre the live background; untick to bring back its saved position.
export function AutoPositionCheckbox({ lumen }: { lumen: UseLumen }) {
  const liveLook = liveLookOf(lumen);
  const saved = lumen.state.backgroundFraming[liveLook.id];
  const auto = isDefaultFraming(liveLook.framing);
  const canRestore = hasManualPosition(saved);
  return (
    <label
      title={auto
        ? (canRestore ? "Untick to bring back the position you set" : "Drag the preview to set your own position")
        : "Fill the screen and centre this background"}
      className="ml-auto flex items-center gap-2 text-[12.5px] text-muted cursor-pointer select-none hover:text-text"
    >
      <input
        type="checkbox"
        checked={auto}
        disabled={auto && !canRestore}
        onChange={() => {
          if (saved) lumen.setBackgroundFraming(liveLook.id, { ...saved, auto: !auto });
        }}
        className="w-4 h-4 accent-accent cursor-pointer disabled:cursor-default"
      />
      Auto position
    </label>
  );
}
