"use client";

import { useContext, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "../cx";
import { SlideImagesContext, SlideSoundContext, SlideVideoContext } from "./slideImages";
import { BackgroundVideo } from "./LookBackground";
import { LYRIC_FONTS, startsAutomatically, type SlideTextBox } from "../data";
import { isLineShape, POINT_IN_SLIDE_PERCENT, SHAPE_BLUE, shapeInfo } from "../sermons/slideShapes";
import { cellFormatBox, cellRectAt, isCoveredCell, tableCellLook, trackShares } from "../sermons/slideTables";
import type { MediaSchedule } from "../sermons/slideAnimation";
import { segmentsOf } from "../sermons/richText";
import { boxCharStyle, fontClassOfStyle, runCss } from "./richTextCss";

// Lengths below are in em of a 1cqh font, so they follow the slide's height wherever the box is drawn.
const SLIDE_EM: CSSProperties = { fontSize: "1cqh" };

function outlineEm(box: SlideTextBox): number {
  return box.outlineColor ? (box.outlineWidth ?? 1) * POINT_IN_SLIDE_PERCENT : 0;
}

function effectFilter(box: SlideTextBox, unit = "em"): string | undefined {
  if (box.effect === "shadow") return "drop-shadow(0.35" + unit + " 0.55" + unit + " 0.6" + unit + " rgba(0,0,0,.55))";
  if (box.effect === "glow") {
    const glow = "color-mix(in srgb, " + (box.fill ?? box.outlineColor ?? SHAPE_BLUE) + " 75%, transparent)";
    return "drop-shadow(0 0 0.5" + unit + " " + glow + ") drop-shadow(0 0 0.9" + unit + " " + glow + ")";
  }
  if (box.effect === "soft") return "blur(0.35" + unit + ")";
  return undefined;
}

export function flipTransform(box: SlideTextBox): string | undefined {
  return box.flipH || box.flipV ? "scale(" + (box.flipH ? -1 : 1) + "," + (box.flipV ? -1 : 1) + ")" : undefined;
}

function dashArray(box: SlideTextBox, width: number): string | undefined {
  if (box.outlineDash === "dash") return width * 4 + "em " + width * 3 + "em";
  if (box.outlineDash === "dot") return "0.001em " + width * 2 + "em";
  return undefined;
}

// The shape behind a box's text, stretched to the box; a plain box with a fill or outline draws as a rectangle.
export function SlideShapeLayer({ box }: { box: SlideTextBox }) {
  const width = outlineEm(box);
  const style: CSSProperties = { ...SLIDE_EM, transform: flipTransform(box), filter: effectFilter(box) };
  if (isLineShape(box.shape)) return <LineLayer box={box} width={width} style={style} />;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
      style={style}
    >
      <path
        d={shapeInfo(box.shape ?? "rect").path}
        fill={box.fill ?? "none"}
        stroke={box.outlineColor ?? "none"}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap={box.outlineDash === "dot" ? "round" : "butt"}
        style={{ strokeWidth: width + "em", strokeDasharray: dashArray(box, width) }}
      />
    </svg>
  );
}

// A line from the box's top-left corner to its bottom-right, drawn with CSS so its arrowhead keeps its shape.
function LineLayer({ box, width, style }: { box: SlideTextBox; width: number; style: CSSProperties }) {
  const color = box.outlineColor ?? box.color;
  const thickness = Math.max(width, 0.05);
  const dash = dashArray(box, thickness);
  const [dashOn, dashGap] = dash ? dash.split(" ") : [];
  const background = dash && box.outlineDash === "dash"
    ? "repeating-linear-gradient(90deg, " + color + " 0 " + dashOn + ", transparent 0 calc(" + dashOn + " + " + dashGap + "))"
    : dash
      ? "radial-gradient(circle closest-side, " + color + " 98%, transparent) 0 0 / " + thickness * 2 + "em 100% repeat-x"
      : color;
  const head = thickness * 3.5 + 0.8;
  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ ...style, containerType: "size" }}>
      <div
        className="absolute left-0 top-0"
        style={{
          width: "hypot(100cqw, 100cqh)", height: thickness + "em", background,
          transformOrigin: "0 50%", transform: "translateY(-50%) rotate(atan2(100cqh, 100cqw))",
        }}
      >
        {box.shape === "arrowLine" && (
          <div
            className="absolute right-0 top-1/2"
            style={{ width: head + "em", height: head + "em", transform: "translate(15%, -50%)", background: color, clipPath: "polygon(0 0, 100% 50%, 0 100%)" }}
          />
        )}
      </div>
    </div>
  );
}

// Where text sits in its box or cell, as a flex column's justify-content.
export const VERTICAL_ALIGNMENT = { top: "flex-start", middle: "center", bottom: "flex-end" };

// A table filling its box, styled by its look and options, each cell with its own text format; cell draws each
// cell's content (its text when left out) and selected marks the cells picked in the editor.
export function SlideTableView({ box, cell, selected }: {
  box: SlideTextBox;
  cell?: (rowIndex: number, columnIndex: number) => ReactNode;
  selected?: (rowIndex: number, columnIndex: number) => boolean;
}) {
  const table = box.table ?? [];
  const columns = table[0]?.length ?? 0;
  const track = (shares: number[]) => shares.map((share) => "minmax(0, " + share + "fr)").join(" ");
  const width = (box.outlineWidth ?? 1) * POINT_IN_SLIDE_PERCENT;
  const borderColor = box.outlineColor ?? "#ffffff";
  const borderStyle = box.outlineDash === "dash" ? "dashed" : box.outlineDash === "dot" ? "dotted" : "solid";
  const border = (weight: number) => (weight > 0 ? weight * width + "cqh " + borderStyle + " " + borderColor : undefined);
  return (
    <div
      className="absolute inset-0 grid"
      style={{
        gridTemplateColumns: track(trackShares(box.columnWidths, columns)),
        gridTemplateRows: track(trackShares(box.rowHeights, table.length)),
        filter: effectFilter(box, "cqh"),
      }}
    >
      {table.flatMap((row, rowIndex) => row.map((text, columnIndex) => {
        if (isCoveredCell(box, rowIndex, columnIndex)) return [];
        const look = tableCellLook(box, rowIndex, columnIndex);
        const block = cellRectAt(box, rowIndex, columnIndex);
        const far = tableCellLook(box, block.bottom, block.right);
        const own = box.cellStyles?.[rowIndex]?.[columnIndex];
        const fontClassName = own?.font ? LYRIC_FONTS.find((font) => font.id === own.font)?.className : undefined;
        const base = boxCharStyle(cellFormatBox(box, rowIndex, columnIndex));
        return (
          <div
            key={rowIndex + "-" + columnIndex}
            data-cell={rowIndex + "," + columnIndex}
            className="min-w-0 min-h-0 flex flex-col overflow-hidden"
            style={{
              gridRow: block.top + 1 + " / " + (block.bottom + 2), gridColumn: block.left + 1 + " / " + (block.right + 2),
              background: look.background, color: look.color, justifyContent: VERTICAL_ALIGNMENT[own?.verticalAlign ?? box.verticalAlign ?? "middle"],
              borderTop: border(look.top), borderRight: border(far.right), borderBottom: border(far.bottom), borderLeft: border(look.left),
              padding: "0.15em 0.4em",
              boxShadow: selected?.(rowIndex, columnIndex) ? "inset 0 0 0 100vmax rgba(124, 92, 255, .38)" : undefined,
            }}
          >
            <div
              className={cx("whitespace-pre-wrap wrap-break-word", fontClassName)}
              style={{
                fontWeight: look.bold ? 700 : 400, textAlign: own?.align,
                fontStyle: own?.italic === undefined ? undefined : own.italic ? "italic" : "normal",
                fontSize: own?.fontSize ? own.fontSize + "cqh" : undefined,
                letterSpacing: base.spacing ? base.spacing / 5.4 + "cqh" : undefined,
                textShadow: base.shadow ? "0.06em 0.06em 0.1em rgba(0,0,0,.75)" : undefined,
              }}
            >
              {cell ? cell(rowIndex, columnIndex) : <CellText text={text} runs={box.cellRuns?.[rowIndex]?.[columnIndex]} base={base} />}
            </div>
          </div>
        );
      }))}
    </div>
  );
}

// A cell's words in their runs' formatting.
function CellText({ text, runs, base }: { text: string; runs: SlideTextBox["runs"]; base: ReturnType<typeof boxCharStyle> }) {
  if (!text) return <>{"\u200b"}</>;
  if (!runs || runs.length === 0) return <span style={runCss({}, base, true)}>{text}</span>;
  return (
    <>
      {segmentsOf(runs, 0, text.length).map((segment) => (
        <span key={segment.start} className={fontClassOfStyle(segment.style)} style={runCss(segment.style, base, true)}>
          {text.slice(segment.start, segment.end)}
        </span>
      ))}
    </>
  );
}

// A picture or video placed on the slide, stretched to its box, with the box's outline, effect and flips.
// schedule holds a video back until its box's entrance and stops it when the box leaves.
export function SlideImageView({ box, schedule }: { box: SlideTextBox; schedule?: MediaSchedule }) {
  const urls = useContext(SlideImagesContext);
  const playsVideo = useContext(SlideVideoContext);
  const soundAllowed = useContext(SlideSoundContext);
  const media = box.image ? urls[box.image] : undefined;
  const isVideo = !!box.videoPlayback || !!media?.video;
  const src = media && (!media.video || playsVideo) ? media.url : media?.poster;
  // The address that failed to load, so a picture whose file is gone shows the placeholder too.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const width = (box.outlineWidth ?? 1) * POINT_IN_SLIDE_PERCENT;
  const borderStyle = box.outlineDash === "dash" ? "dashed" : box.outlineDash === "dot" ? "dotted" : "solid";
  return (
    <div className="absolute inset-0" style={{ filter: effectFilter(box, "cqh") }}>
      {media?.video && playsVideo ? (
        <BackgroundVideo
          src={media.url}
          loop={box.videoPlayback?.loop ?? false}
          muted={!soundAllowed || !(box.videoPlayback?.sound ?? true)}
          audienceId={box.id}
          schedule={schedule}
          waitForPlay={!startsAutomatically(box.videoPlayback, true)}
          className="absolute inset-0 w-full h-full object-fill"
          style={{ transform: flipTransform(box) }}
        />
      ) : src && src !== failedSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} onError={() => setFailedSrc(src)} className="absolute inset-0 w-full h-full object-fill select-none" style={{ transform: flipTransform(box) }} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-500/30 text-[2.2cqh] text-white/70">
          {isVideo ? (media ? "Video" : "Video missing") : "Picture missing"}
        </div>
      )}
      {isVideo && !playsVideo && (
        <div className="absolute left-[3%] bottom-[4%] flex items-center justify-center rounded-full bg-black/60 text-white pointer-events-none" style={{ width: "6cqh", height: "6cqh", fontSize: "3cqh" }}>▶</div>
      )}
      {box.outlineColor && <div className="absolute inset-0 pointer-events-none" style={{ border: width + "cqh " + borderStyle + " " + box.outlineColor }} />}
    </div>
  );
}

// Room between a shape's edge and its text; text boxes without a shape keep none.
export function shapeTextPadding(box: SlideTextBox): CSSProperties {
  return box.shape && !isLineShape(box.shape) ? { padding: "0.15em 0.35em" } : {};
}
