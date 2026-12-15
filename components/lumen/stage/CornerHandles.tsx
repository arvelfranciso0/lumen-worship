"use client";

import { cx } from "../cx";
import { CORNERS, type Corner } from "./stageLayout";

const CORNER_CLASS: Record<Corner, string> = {
  topLeft: "left-0 top-0 cursor-nwse-resize",
  topRight: "right-0 top-0 cursor-nesw-resize",
  bottomLeft: "left-0 bottom-0 cursor-nesw-resize",
  bottomRight: "right-0 bottom-0 cursor-nwse-resize",
};

const CORNER_LABELS: Record<Corner, string> = {
  topLeft: "top-left", topRight: "top-right", bottomLeft: "bottom-left", bottomRight: "bottom-right",
};

// A resize handle inside each corner of a selected box, so none is cut off at the canvas edge; dragging one keeps the opposite corner still.
export function CornerHandles({ label, onStart, onMove, onEnd }: {
  label: string;
  onStart: (pointerEvent: React.PointerEvent, corner: Corner) => void;
  onMove: (pointerEvent: React.PointerEvent) => void;
  onEnd: () => void;
}) {
  return CORNERS.map((corner) => (
    <span
      key={corner}
      data-resize-handle
      onPointerDown={(pointerEvent) => onStart(pointerEvent, corner)}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      aria-label={"Resize " + label + " from its " + CORNER_LABELS[corner] + " corner"}
      className={cx("absolute z-10 w-3.5 h-3.5 bg-accent border-2 border-white touch-none", CORNER_CLASS[corner])}
    />
  ));
}
