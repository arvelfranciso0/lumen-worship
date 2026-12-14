import type { ShapeEffect, SlideShape, SlideTextBox } from "../data";
import { newTextBox } from "./slideDesign.ts";

export type ShapeInfo = { id: SlideShape; name: string; path: string; group: ShapeGroup };
export type ShapeGroup = "Lines" | "Rectangles" | "Basic Shapes" | "Block Arrows" | "Stars";

export const SHAPE_GROUPS: ShapeGroup[] = ["Lines", "Rectangles", "Basic Shapes", "Block Arrows", "Stars"];

// Every shape drawn in a 100 × 100 square that stretches to its box.
export const SHAPES: ShapeInfo[] = [
  { id: "line", name: "Line", group: "Lines", path: "M0 0L100 100" },
  { id: "arrowLine", name: "Line Arrow", group: "Lines", path: "M0 0L100 100" },
  { id: "rect", name: "Rectangle", group: "Rectangles", path: "M0 0H100V100H0Z" },
  { id: "roundRect", name: "Rounded Rectangle", group: "Rectangles", path: "M15 0H85Q100 0 100 15V85Q100 100 85 100H15Q0 100 0 85V15Q0 0 15 0Z" },
  { id: "ellipse", name: "Oval", group: "Basic Shapes", path: "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z" },
  { id: "triangle", name: "Triangle", group: "Basic Shapes", path: "M50 0L100 100H0Z" },
  { id: "rightTriangle", name: "Right Triangle", group: "Basic Shapes", path: "M0 0L100 100H0Z" },
  { id: "diamond", name: "Diamond", group: "Basic Shapes", path: "M50 0L100 50L50 100L0 50Z" },
  { id: "parallelogram", name: "Parallelogram", group: "Basic Shapes", path: "M25 0H100L75 100H0Z" },
  { id: "trapezoid", name: "Trapezoid", group: "Basic Shapes", path: "M25 0H75L100 100H0Z" },
  { id: "pentagon", name: "Pentagon", group: "Basic Shapes", path: "M50 0L100 38L81 100H19L0 38Z" },
  { id: "hexagon", name: "Hexagon", group: "Basic Shapes", path: "M25 0H75L100 50L75 100H25L0 50Z" },
  { id: "octagon", name: "Octagon", group: "Basic Shapes", path: "M29 0H71L100 29V71L71 100H29L0 71V29Z" },
  { id: "heart", name: "Heart", group: "Basic Shapes", path: "M50 22C44 6 33 0 23 0C9 0 0 12 0 27C0 55 30 76 50 100C70 76 100 55 100 27C100 12 91 0 77 0C67 0 56 6 50 22Z" },
  { id: "arrowRight", name: "Right Arrow", group: "Block Arrows", path: "M0 25H60V0L100 50L60 100V75H0Z" },
  { id: "arrowLeft", name: "Left Arrow", group: "Block Arrows", path: "M100 25H40V0L0 50L40 100V75H100Z" },
  { id: "arrowUp", name: "Up Arrow", group: "Block Arrows", path: "M25 100V40H0L50 0L100 40H75V100Z" },
  { id: "arrowDown", name: "Down Arrow", group: "Block Arrows", path: "M25 0V60H0L50 100L100 60H75V0Z" },
  { id: "chevron", name: "Chevron", group: "Block Arrows", path: "M0 0H70L100 50L70 100H0L30 50Z" },
  { id: "star", name: "5-Point Star", group: "Stars", path: "M50 0L61.8 33.8L97.6 34.5L69 56.2L79.4 90.5L50 70L20.6 90.5L31 56.2L2.4 34.5L38.2 33.8Z" },
];

// The shapes shown in the ribbon's own gallery, before its More menu.
export const GALLERY_SHAPES: SlideShape[] = [
  "line", "arrowLine", "rect", "roundRect", "ellipse", "triangle", "rightTriangle", "diamond",
  "arrowRight", "arrowDown", "pentagon", "hexagon", "chevron", "heart", "star", "parallelogram",
];

export const shapeInfo = (shape: SlideShape) => SHAPES.find((candidate) => candidate.id === shape) ?? SHAPES[2];
export const isLineShape = (shape: SlideShape | undefined) => shape === "line" || shape === "arrowLine";

export const SHAPE_BLUE = "#4472c4";

// The theme colors offered by Shape Fill, Shape Outline and Quick Styles, like PowerPoint's Office palette.
export const SHAPE_COLORS: { name: string; color: string; dark: string }[] = [
  { name: "Blue", color: "#4472c4", dark: "#2f528f" },
  { name: "Orange", color: "#ed7d31", dark: "#ae5a21" },
  { name: "Gray", color: "#a5a5a5", dark: "#787878" },
  { name: "Gold", color: "#ffc000", dark: "#bc8c00" },
  { name: "Light Blue", color: "#5b9bd5", dark: "#41719c" },
  { name: "Green", color: "#70ad47", dark: "#507e32" },
  { name: "Black", color: "#000000", dark: "#000000" },
];

export const STANDARD_COLORS = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0", "#ffffff", "#000000"];

export type QuickStyle = { id: string; label: string; apply: (box: SlideTextBox) => SlideTextBox };

// Four looks per theme color: outlined, solid, light fill with a strong outline, and solid with a shadow.
export const QUICK_STYLES: QuickStyle[] = SHAPE_COLORS.flatMap(({ name, color, dark }) => [
  {
    id: color + "-outline", label: "Colored Outline - " + name,
    apply: (box) => ({ ...box, fill: undefined, outlineColor: color, outlineWidth: 1.5, outlineDash: undefined, effect: undefined }),
  },
  {
    id: color + "-fill", label: "Colored Fill - " + name,
    apply: (box) => ({ ...box, fill: color, outlineColor: dark, outlineWidth: 1, outlineDash: undefined, effect: undefined, color: textOn(color) }),
  },
  {
    id: color + "-light", label: "Light Fill - " + name,
    apply: (box) => ({ ...box, fill: mix(color, 0.25), outlineColor: color, outlineWidth: 1.5, outlineDash: undefined, effect: undefined, color: "#1a1a1a" }),
  },
  {
    id: color + "-intense", label: "Intense Effect - " + name,
    apply: (box) => ({ ...box, fill: color, outlineColor: undefined, outlineWidth: undefined, outlineDash: undefined, effect: "shadow", color: textOn(color) }),
  },
]);

// Black text on light fills, white on dark ones.
export function textOn(fill: string): string {
  const red = parseInt(fill.slice(1, 3), 16);
  const green = parseInt(fill.slice(3, 5), 16);
  const blue = parseInt(fill.slice(5, 7), 16);
  return 0.299 * red + 0.587 * green + 0.114 * blue > 170 ? "#1a1a1a" : "#ffffff";
}

// The color blended toward white, keeping `amount` of it.
function mix(color: string, amount: number): string {
  const channel = (start: number) => {
    const value = parseInt(color.slice(start, start + 2), 16);
    return Math.round(255 - (255 - value) * amount).toString(16).padStart(2, "0");
  };
  return "#" + channel(1) + channel(3) + channel(5);
}

export const OUTLINE_WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];
export const OUTLINE_DASHES: { id: NonNullable<SlideTextBox["outlineDash"]>; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "dash", label: "Dash" },
  { id: "dot", label: "Round Dot" },
];
export const SHAPE_EFFECTS: { id: ShapeEffect | null; label: string }[] = [
  { id: null, label: "No Effect" },
  { id: "shadow", label: "Shadow" },
  { id: "glow", label: "Glow" },
  { id: "soft", label: "Soft Edges" },
];

// A slide is 7.5 inches (540 points) tall, so a point is this share of its height, in percent.
export const POINT_IN_SLIDE_PERCENT = 100 / 540;

// A new shape in the middle of the slide; lines take the text color, other shapes PowerPoint's blue with white text.
export function newShapeBox(shape: SlideShape, textColor: string): SlideTextBox {
  if (isLineShape(shape)) {
    return newTextBox({ text: "", shape, x: 35, y: 35, w: 30, h: 30, fontSize: 5, color: textColor, outlineColor: textColor, outlineWidth: 2.25 });
  }
  const square = shape !== "rect" && shape !== "roundRect" && shape !== "parallelogram" && shape !== "trapezoid" && !shape.startsWith("arrow");
  const width = square ? 18 : 28;
  const height = square ? 32 : 24;
  return newTextBox({
    text: "", shape, x: 50 - width / 2, y: 50 - height / 2, w: width, h: height, fontSize: 5,
    color: "#ffffff", fill: SHAPE_BLUE, outlineColor: "#2f528f", outlineWidth: 1,
  });
}

// A table of empty cells with a header row, in the middle of the slide.
export function newTableBox(rows: number, columns: number, textColor: string): SlideTextBox {
  const table = Array.from({ length: rows }, () => Array.from({ length: columns }, () => ""));
  const height = Math.min(80, rows * 9);
  return newTextBox({
    text: "", table, x: 8, y: Math.max(5, 50 - height / 2), w: 84, h: height, fontSize: 3.6, align: "left",
    color: textColor, fill: SHAPE_BLUE, outlineColor: "#ffffff",
  });
}

// A table's cells as text, one row a line, for stage screens, search and phones; cells have no fill-in blanks.
export function tableText(table: string[][]): string {
  return table.map((row) => row.map((cell) => cell.replace(/\[\[|\]\]/g, "").replace(/\n/g, " ").trim()).filter(Boolean).join(" | ")).filter(Boolean).join("\n");
}

// Whether the box draws something behind its text: a shape, or a plain box with a fill or outline.
export function hasShape(box: SlideTextBox): boolean {
  return !box.table && !box.image && (!!box.shape || !!box.fill || !!box.outlineColor);
}

export type BoxAlignment = "left" | "center" | "right" | "top" | "middle" | "bottom";

// Lines boxes up on one edge or middle: of the slide for one box, of the selection's outline for several.
export function alignBoxes(boxes: SlideTextBox[], boxIds: string[], alignment: BoxAlignment): SlideTextBox[] {
  const moving = boxes.filter((box) => boxIds.includes(box.id));
  if (moving.length === 0) return boxes;
  const area = moving.length === 1 ? { left: 0, top: 0, right: 100, bottom: 100 } : {
    left: Math.min(...moving.map((box) => box.x)),
    top: Math.min(...moving.map((box) => box.y)),
    right: Math.max(...moving.map((box) => box.x + box.w)),
    bottom: Math.max(...moving.map((box) => box.y + box.h)),
  };
  const round = (value: number) => Math.round(value * 10) / 10;
  return boxes.map((box) => {
    if (!boxIds.includes(box.id)) return box;
    if (alignment === "left") return { ...box, x: round(area.left) };
    if (alignment === "center") return { ...box, x: round((area.left + area.right - box.w) / 2) };
    if (alignment === "right") return { ...box, x: round(area.right - box.w) };
    if (alignment === "top") return { ...box, y: round(area.top) };
    if (alignment === "middle") return { ...box, y: round((area.top + area.bottom - box.h) / 2) };
    return { ...box, y: round(area.bottom - box.h) };
  });
}
