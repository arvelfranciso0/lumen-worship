// Smart guides for moving a text box, as in PowerPoint: snapping to the slide's middle and edges and to other boxes.

export type GuideRect = { x: number; y: number; w: number; h: number };
// A dashed line: a vertical one sits at x = at and runs from y = from to y = to; a horizontal one the other way round.
export type GuideLine = { axis: "vertical" | "horizontal"; at: number; from: number; to: number };
// An arrow showing an equal gap to the slide's edges: a horizontal one runs from x = from to x = to at y = at.
export type GapArrow = { axis: "horizontal" | "vertical"; from: number; to: number; at: number };
export type SnapResult = { x: number; y: number; lines: GuideLine[]; gaps: GapArrow[] };

// How close (in percent of the slide) an edge or middle must come before it snaps.
export const SNAP_DISTANCE = 1;
const ON_LINE = 0.05;

type Target = { at: number; other: GuideRect | null };

const round2 = (value: number) => Math.round(value * 100) / 100;

function targetsAlong(others: GuideRect[], start: "x" | "y", size: "w" | "h"): Target[] {
  const slide = [0, 50, 100].map((at) => ({ at, other: null }));
  const fromOthers = others.flatMap((other) => [other[start], other[start] + other[size] / 2, other[start] + other[size]]
    .map((at) => ({ at, other })));
  return [...slide, ...fromOthers];
}

// The start of the box after snapping its nearest edge or middle onto the closest target within reach.
function snapStart(start: number, size: number, targets: Target[]): number {
  let shift: number | null = null;
  for (const target of targets) {
    for (const edge of [start, start + size / 2, start + size]) {
      const difference = target.at - edge;
      if (Math.abs(difference) <= SNAP_DISTANCE && (shift === null || Math.abs(difference) < Math.abs(shift))) shift = difference;
    }
  }
  return round2(Math.min(100 - size, Math.max(0, start + (shift ?? 0))));
}

function touches(start: number, size: number, at: number): boolean {
  return [start, start + size / 2, start + size].some((edge) => Math.abs(edge - at) < ON_LINE);
}

// Where a dragged box lands, with the guides to draw; snap false (Alt held) only shows the lines it happens to meet.
export function snapBox(box: GuideRect, others: GuideRect[], snap = true): SnapResult {
  const xTargets = targetsAlong(others, "x", "w");
  const yTargets = targetsAlong(others, "y", "h");
  const x = snap ? snapStart(box.x, box.w, xTargets) : box.x;
  const y = snap ? snapStart(box.y, box.h, yTargets) : box.y;
  const lines: GuideLine[] = [];
  const addLine = (line: GuideLine) => {
    if (!lines.some((existing) => existing.axis === line.axis && Math.abs(existing.at - line.at) < ON_LINE)) lines.push(line);
  };
  for (const target of xTargets) {
    if (!touches(x, box.w, target.at) || target.at === 0 || target.at === 100) continue;
    const other = target.other;
    addLine({
      axis: "vertical", at: target.at,
      from: other ? Math.min(other.y, y) : 0, to: other ? Math.max(other.y + other.h, y + box.h) : 100,
    });
  }
  for (const target of yTargets) {
    if (!touches(y, box.h, target.at) || target.at === 0 || target.at === 100) continue;
    const other = target.other;
    addLine({
      axis: "horizontal", at: target.at,
      from: other ? Math.min(other.x, x) : 0, to: other ? Math.max(other.x + other.w, x + box.w) : 100,
    });
  }
  const gaps: GapArrow[] = [];
  if (Math.abs(x + box.w / 2 - 50) < ON_LINE && x > 0) {
    gaps.push({ axis: "horizontal", from: 0, to: x, at: y + box.h / 2 }, { axis: "horizontal", from: x + box.w, to: 100, at: y + box.h / 2 });
  }
  if (Math.abs(y + box.h / 2 - 50) < ON_LINE && y > 0) {
    gaps.push({ axis: "vertical", from: 0, to: y, at: x + box.w / 2 }, { axis: "vertical", from: y + box.h, to: 100, at: x + box.w / 2 });
  }
  return { x, y, lines, gaps };
}
