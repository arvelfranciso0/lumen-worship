"use client";

// A phone's pen drawing on one slide; points run 0–10000 across the screen, width is in thousandths of its height.
export type Ink = { slideKey: string; strokes: { color: string; width: number; points: number[] }[] };

const INK_SCALE = 10000;

function pointsOf(points: number[]): string {
  const pairs: string[] = [];
  for (let pointIndex = 0; pointIndex + 1 < points.length; pointIndex += 2) pairs.push(points[pointIndex] + "," + points[pointIndex + 1]);
  // A single tap draws a dot.
  if (pairs.length === 1) pairs.push(pairs[0]);
  return pairs.join(" ");
}

// Draws the strokes over the whole screen.
export function InkLayer({ ink, screenHeight }: { ink: Ink; screenHeight: number }) {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none z-20" viewBox={"0 0 " + INK_SCALE + " " + INK_SCALE} preserveAspectRatio="none" aria-hidden="true">
      {ink.strokes.map((stroke, strokeIndex) => (
        <polyline
          key={strokeIndex}
          points={pointsOf(stroke.points)}
          fill="none"
          stroke={stroke.color}
          strokeWidth={(stroke.width / 1000) * screenHeight}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
