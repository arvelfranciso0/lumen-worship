import type { CellStyle, Look, Section, SlideTextBox, TextRun } from "../data";

// A theme's colors, like PowerPoint's: a second dark and light color for backgrounds, and six accents for shapes and tables.
export type ColorScheme = { id: string; name: string; dark2: string; light2: string; accents: string[]; shades?: string[] };

export type ShapeColor = { name: string; color: string; dark: string };

const ACCENT_NAMES = ["Accent 1", "Accent 2", "Accent 3", "Accent 4", "Accent 5", "Accent 6"];

export const COLOR_SCHEMES: ColorScheme[] = [
  {
    id: "office", name: "Office", dark2: "#44546a", light2: "#e7e6e6",
    accents: ["#4472c4", "#ed7d31", "#a5a5a5", "#ffc000", "#5b9bd5", "#70ad47"],
    shades: ["#2f528f", "#ae5a21", "#787878", "#bc8c00", "#41719c", "#507e32"],
  },
  { id: "lumen", name: "Lumen", dark2: "#1e1b4b", light2: "#ede9fe", accents: ["#8b5cf6", "#3b82f6", "#ec4899", "#f59e0b", "#10b981", "#64748b"] },
  { id: "grayscale", name: "Grayscale", dark2: "#262626", light2: "#f2f2f2", accents: ["#7f7f7f", "#595959", "#a5a5a5", "#3f3f3f", "#bfbfbf", "#262626"] },
  { id: "blueWarm", name: "Blue Warm", dark2: "#242852", light2: "#acccea", accents: ["#4a66ac", "#629dd1", "#297fd5", "#7f8fa9", "#5aa2ae", "#9d90a0"] },
  { id: "blue", name: "Blue", dark2: "#17406d", light2: "#dbeff9", accents: ["#0f6fc6", "#009dd9", "#0bd0d9", "#10cf9b", "#7cca62", "#a5c249"] },
  { id: "blueGreen", name: "Blue Green", dark2: "#373545", light2: "#cee2e8", accents: ["#3494ba", "#58b6c0", "#75bda7", "#7a8c8e", "#84acb6", "#2683c6"] },
  { id: "ocean", name: "Ocean", dark2: "#0c2a3d", light2: "#e0f2fe", accents: ["#0ea5e9", "#06b6d4", "#14b8a6", "#3b82f6", "#6366f1", "#64748b"] },
  { id: "green", name: "Green", dark2: "#455f51", light2: "#e3ded1", accents: ["#549e39", "#8ab833", "#c0cf3a", "#029676", "#4ab5c4", "#0989b1"] },
  { id: "yellow", name: "Yellow", dark2: "#4e3b30", light2: "#fbeec9", accents: ["#ffca08", "#f8931d", "#ce8d3e", "#ec7016", "#e64823", "#9c6a6a"] },
  { id: "gold", name: "Gold", dark2: "#3a2a0a", light2: "#fdf3d7", accents: ["#f59e0b", "#d97706", "#b45309", "#fbbf24", "#a16207", "#78716c"] },
  { id: "orange", name: "Orange", dark2: "#637052", light2: "#ccddea", accents: ["#e48312", "#bd582c", "#865640", "#9b8357", "#c2bc80", "#94a088"] },
  { id: "red", name: "Red", dark2: "#323232", light2: "#e5c243", accents: ["#a5300f", "#d55816", "#e19825", "#b19c7d", "#7f5f52", "#b27d49"] },
  { id: "rose", name: "Rose", dark2: "#4c0519", light2: "#ffe4e6", accents: ["#fb7185", "#f43f5e", "#e11d48", "#fda4af", "#be123c", "#9f1239"] },
  { id: "redViolet", name: "Red Violet", dark2: "#454551", light2: "#d8d9dc", accents: ["#e32d91", "#c830cc", "#4ea6dc", "#4775e7", "#8971e1", "#d54773"] },
  { id: "violet", name: "Violet", dark2: "#373545", light2: "#dcd8dc", accents: ["#ad84c6", "#8784c7", "#5d739a", "#6997af", "#84acb6", "#6f8183"] },
  { id: "paper", name: "Paper", dark2: "#444d26", light2: "#fefac9", accents: ["#a5b592", "#f3a447", "#e7bc29", "#d092a7", "#9c85c0", "#809ec2"] },
];

export const DEFAULT_SCHEME_ID = "office";

export function colorSchemeById(schemeId: string | null | undefined): ColorScheme {
  return COLOR_SCHEMES.find((scheme) => scheme.id === schemeId) ?? COLOR_SCHEMES[0];
}

const channels = (color: string) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
const hex = (values: number[]) => "#" + values.map((value) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0")).join("");

// The color darkened by a quarter, for outlines on a filled shape.
export function shade(color: string): string {
  return hex(channels(color).map((value) => value * 0.75));
}

// The color blended toward white, keeping `amount` of it.
export function tint(color: string, amount: number): string {
  return hex(channels(color).map((value) => 255 - (255 - value) * amount));
}

export function isLightColor(color: string): boolean {
  const [red, green, blue] = channels(color);
  return 0.299 * red + 0.587 * green + 0.114 * blue > 170;
}

// The scheme's accents with their outline shades, for Shape Fill, Quick Styles and Table Styles.
export function shapeColorsOf(scheme: ColorScheme): ShapeColor[] {
  return scheme.accents.map((color, accentIndex) => ({
    name: ACCENT_NAMES[accentIndex], color, dark: scheme.shades?.[accentIndex] ?? shade(color),
  }));
}

// The theme colors row of a color picker, as PowerPoint orders it: white, black, light 2, dark 2, then the accents.
export function themeColorRow(scheme: ColorScheme): string[] {
  return ["#ffffff", "#000000", scheme.light2, scheme.dark2, ...scheme.accents];
}

// Every color the scheme puts on a slide, by role, so another scheme can take each one's place.
function tonesOf(scheme: ColorScheme): string[] {
  const shapeColors = shapeColorsOf(scheme);
  return [
    scheme.dark2, scheme.light2,
    ...shapeColors.map((shapeColor) => shapeColor.color),
    ...shapeColors.map((shapeColor) => shapeColor.dark),
    ...shapeColors.map((shapeColor) => tint(shapeColor.color, 0.25)),
  ].map((color) => color.toLowerCase());
}

// Whether a color is one the scheme puts on slides, so a theme change recolors it rather than replacing it.
export function isSchemeColor(scheme: ColorScheme, color: string | undefined): boolean {
  return !!color && tonesOf(scheme).includes(color.toLowerCase());
}

// Swaps one scheme's colors for another's wherever a box uses them: text, runs, fills, outlines and table cells.
export function recolorBox(box: SlideTextBox, from: ColorScheme, to: ColorScheme): SlideTextBox {
  const fromTones = tonesOf(from);
  const toTones = tonesOf(to);
  const swap = <TValue extends string | undefined>(color: TValue): TValue => {
    if (!color) return color;
    const toneIndex = fromTones.indexOf(color.toLowerCase());
    return (toneIndex === -1 ? color : toTones[toneIndex]) as TValue;
  };
  const swapRuns = (runs: TextRun[] | undefined) => runs?.map((run) => (run.color ? { ...run, color: swap(run.color) } : run));
  const next: SlideTextBox = { ...box, color: swap(box.color), fill: swap(box.fill), outlineColor: swap(box.outlineColor) };
  if (box.fill === undefined) delete next.fill;
  if (box.outlineColor === undefined) delete next.outlineColor;
  if (box.runs) next.runs = swapRuns(box.runs);
  if (box.cellFills) next.cellFills = box.cellFills.map((row) => row.map((fill) => swap(fill)));
  if (box.cellStyles) next.cellStyles = box.cellStyles.map((row) => row.map((style): CellStyle => (style.color ? { ...style, color: swap(style.color) } : style)));
  if (box.cellRuns) next.cellRuns = box.cellRuns.map((row) => row.map((runs) => swapRuns(runs) ?? []));
  return next;
}

// Gives every slide the scheme, recoloring what used its old scheme's colors; slides showing an imported page keep theirs.
export function recolorSections(sections: Section[], scheme: ColorScheme, isPage: (lookId: string) => boolean): Section[] {
  const shared = schemeOfSections(sections);
  return sections.map((section) => {
    if (section.lookId && isPage(section.lookId)) return section;
    const from = section.colorScheme ? colorSchemeById(section.colorScheme) : shared;
    const next: Section = { ...section, colorScheme: scheme.id };
    if (section.textBoxes) next.textBoxes = section.textBoxes.map((box) => recolorBox(box, from, scheme));
    if (section.lookId && isBackgroundStyleId(section.lookId)) next.lookId = restyledBackgroundId(section.lookId, scheme);
    return next;
  });
}

// The scheme most slides use, for showing and picking theme colors.
export function schemeOfSections(sections: Section[], preferred?: Section | null): ColorScheme {
  return colorSchemeById(preferred?.colorScheme ?? sections.find((section) => section.colorScheme)?.colorScheme);
}

// ---- Background Styles: twelve backgrounds made from each scheme's light and dark colors ----

const STYLE_PREFIX = "style-";

export function isBackgroundStyleId(lookId: string): boolean {
  return lookId.startsWith(STYLE_PREFIX);
}

// The same background style in another scheme.
function restyledBackgroundId(lookId: string, scheme: ColorScheme): string {
  const styleNumber = lookId.slice(lookId.lastIndexOf("-") + 1);
  return STYLE_PREFIX + scheme.id + "-" + styleNumber;
}

// Light 1, light 2, dark 2 and dark 1, each solid, as a gradient, and lit from the middle.
export function backgroundStylesOf(scheme: ColorScheme): Look[] {
  const bases = ["#ffffff", scheme.light2, scheme.dark2, "#000000"];
  const looks: Look[] = [];
  bases.forEach((base, baseIndex) => {
    const light = baseIndex < 2;
    const deeper = light ? shade(base) : tint(base, 0.6);
    const styles = [
      { kind: "Solid", css: base },
      { kind: "Gradient", css: "linear-gradient(160deg, " + base + " 0%, " + (light ? tint(deeper, 0.5) : deeper) + " 100%)" },
      { kind: "Gradient", css: "radial-gradient(120% 90% at 50% 40%, " + (light ? base : deeper) + " 0%, " + (light ? tint(deeper, 0.6) : base) + " 100%)" },
    ];
    styles.forEach((style, styleIndex) => {
      const styleNumber = styleIndex * 4 + baseIndex + 1;
      looks.push({
        id: STYLE_PREFIX + scheme.id + "-" + styleNumber, name: scheme.name + " Style " + styleNumber,
        kind: style.kind, swatch: style.css, css: style.css, ...(light ? { light: true } : {}),
      });
    });
  });
  return looks.sort((first, second) => Number(first.id.split("-").pop()) - Number(second.id.split("-").pop()));
}

export const BACKGROUND_STYLE_LOOKS: Look[] = COLOR_SCHEMES.flatMap(backgroundStylesOf);
