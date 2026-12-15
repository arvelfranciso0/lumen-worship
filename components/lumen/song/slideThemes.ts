import type { LyricFontId, Section, ShapeEffect, SlideTextBox, SongStyle } from "../data";
import { designFromPlain } from "../sermons/slideDesign.ts";
import { hasShape, isLineShape } from "../sermons/slideShapes.ts";
import { colorSchemeById, isLightColor, isSchemeColor, recolorSections, schemeOfSections, type ColorScheme } from "../sermons/themeColors.ts";
import { SYSTEM_SONG_STYLE } from "./songStyle.ts";
import { motionPartsOf } from "../media/motionBackgrounds.ts";

// A ready-made design: font, text style and background together, like a PowerPoint theme.
export type SlideTheme = { id: string; name: string; style: SongStyle };

// The color scheme that goes with each background, for themes and their variants.
const LOOK_SCHEMES: Record<string, string> = {
  aurora: "lumen", midnight: "office", charcoal: "grayscale", ink: "grayscale", stone: "orange", navy: "blue", maroon: "rose",
  sunrise: "redViolet", ocean: "ocean", ember: "red", meadow: "green", twilight: "violet", rose: "rose", glacier: "blueGreen",
  gold: "gold", violet: "lumen", dawn: "paper",
};

export function schemeOfLook(lookId: string | undefined): ColorScheme {
  return colorSchemeById(lookId ? LOOK_SCHEMES[lookId] ?? motionPartsOf(lookId)?.tint.scheme : undefined);
}

// Each theme's four variants, by background: its own first, then three that suit its font and style.
const THEME_VARIANTS: Record<string, string[]> = {
  lumen: ["aurora", "navy", "maroon", "meadow"],
  classic: ["midnight", "navy", "stone", "maroon"],
  bold: ["ember", "sunrise", "gold", "rose"],
  elegant: ["twilight", "violet", "rose", "ocean"],
  warm: ["dawn", "stone", "gold", "ember"],
  clean: ["ocean", "glacier", "meadow", "navy"],
  sunrise: ["sunrise", "rose", "ember", "violet"],
  meadow: ["meadow", "glacier", "ocean", "gold"],
  rose: ["rose", "maroon", "violet", "sunrise"],
  ink: ["ink", "charcoal", "midnight", "navy"],
  gold: ["gold", "dawn", "ember", "stone"],
  violet: ["violet", "twilight", "aurora", "rose"],
};

export function themeVariants(theme: SlideTheme): SongStyle[] {
  return (THEME_VARIANTS[theme.id] ?? [theme.style.lookId]).map((lookId) => ({ ...theme.style, lookId }));
}

// A heading font and a body font, like PowerPoint's theme fonts.
export type FontPair = { id: string; name: string; heading: LyricFontId; body: LyricFontId };

export const FONT_PAIRS: FontPair[] = [
  { id: "lumen", name: "Lumen", heading: "sans", body: "sans" },
  { id: "classic", name: "Classic", heading: "serif", body: "sans" },
  { id: "elegant", name: "Elegant", heading: "playfair", body: "inter" },
  { id: "traditional", name: "Traditional", heading: "merriweather", body: "sans" },
  { id: "bold", name: "Bold", heading: "bebas", body: "poppins" },
  { id: "modern", name: "Modern", heading: "poppins", body: "inter" },
  { id: "clean", name: "Clean", heading: "inter", body: "inter" },
  { id: "georgia", name: "Georgia", heading: "georgia", body: "verdana" },
  { id: "times", name: "Times", heading: "times", body: "arial" },
  { id: "garamond", name: "Garamond", heading: "garamond", body: "trebuchet" },
  { id: "palatino", name: "Palatino", heading: "palatino", body: "tahoma" },
  { id: "impact", name: "Impact", heading: "impact", body: "arial" },
];

// Big text (titles and headings) takes the heading font; the rest takes the body font.
const HEADING_MIN_SIZE = 6.5;
const isHeadingBox = (box: SlideTextBox) => !box.table && box.fontSize >= HEADING_MIN_SIZE;
const holdsText = (box: SlideTextBox) => !box.image && (!!box.text.trim() || !!box.placeholder || !!box.table);
const isThemeable = (section: Section, isPage: (lookId: string) => boolean) => !(section.lookId && isPage(section.lookId));

// Gives every slide's text the pair's fonts; imported pages keep theirs.
export function refontSections(sections: Section[], pair: FontPair, isPage: (lookId: string) => boolean): Section[] {
  return sections.map((section) => (!isThemeable(section, isPage) || !section.textBoxes ? section : {
    ...section,
    textBoxes: section.textBoxes.map((box) => (holdsText(box) ? { ...box, font: isHeadingBox(box) ? pair.heading : pair.body } : box)),
  }));
}

// The pair every slide's text uses, or null when the fonts are mixed.
export function fontPairIdOf(sections: Section[], isPage: (lookId: string) => boolean, songFont?: LyricFontId): string | null {
  const boxes = sections.filter((section) => isThemeable(section, isPage)).flatMap((section) => section.textBoxes ?? []).filter(holdsText);
  return FONT_PAIRS.find((pair) => (songFont === undefined || songFont === pair.heading)
    && (boxes.length > 0 || songFont !== undefined)
    && boxes.every((box) => (box.font ?? "sans") === (isHeadingBox(box) ? pair.heading : pair.body)))?.id ?? null;
}

// Text that would be hard to read on the new background turns dark on a light one and white on a dark one.
function readableOn(box: SlideTextBox, light: boolean): SlideTextBox {
  if ((box.fill && !box.table) || box.image || isLightColor(box.color) !== light) return box;
  return { ...box, color: light ? "#1a1a1a" : "#ffffff" };
}

// Gives every slide the background (undefined is the default one), keeping its text readable; a song keeps its
// background in its design, so its slides drop their own.
export function backgroundSections(sections: Section[], lookId: string | undefined, light: boolean, options: { isPage: (lookId: string) => boolean; forSong?: boolean }): Section[] {
  return sections.map((section) => {
    if (!isThemeable(section, options.isPage)) return section;
    const next: Section = { ...section };
    if (lookId && !options.forSong) next.lookId = lookId;
    else delete next.lookId;
    if (next.lookId !== section.lookId) delete next.videoPlayback;
    if (section.textBoxes) next.textBoxes = section.textBoxes.map((box) => readableOn(box, light));
    return next;
  });
}

// Gives every shape the effect, or none.
export function effectSections(sections: Section[], effect: ShapeEffect | null, isPage: (lookId: string) => boolean): Section[] {
  return sections.map((section) => (!isThemeable(section, isPage) || !section.textBoxes ? section : {
    ...section,
    textBoxes: section.textBoxes.map((box) => {
      if (!hasShape(box) || isLineShape(box.shape)) return box;
      const next = { ...box, effect: effect ?? undefined };
      if (!effect) delete next.effect;
      return next;
    }),
  }));
}

// The effect every shape has, "none" when none has one, or null when they differ or there are no shapes.
export function effectOf(sections: Section[]): ShapeEffect | "none" | null {
  const effects = new Set(sections.flatMap((section) => section.textBoxes ?? []).filter((box) => hasShape(box) && !isLineShape(box.shape)).map((box) => box.effect ?? "none"));
  return effects.size === 1 ? [...effects][0] : null;
}

const PLAIN = { bold: false, italic: false, outlineWidth: 0 };

export const SLIDE_THEMES: SlideTheme[] = [
  { id: "lumen", name: "Lumen", style: SYSTEM_SONG_STYLE },
  { id: "classic", name: "Classic", style: { font: "serif", lyricStyle: PLAIN, scale: 1.1, lookId: "midnight" } },
  { id: "bold", name: "Bold", style: { font: "bebas", lyricStyle: { ...PLAIN, outlineWidth: 2, outlineColor: "#000000" }, scale: 1.2, lookId: "ember" } },
  { id: "elegant", name: "Elegant", style: { font: "playfair", lyricStyle: { ...PLAIN, italic: true }, scale: 1, lookId: "twilight" } },
  { id: "warm", name: "Warm", style: { font: "merriweather", lyricStyle: { ...PLAIN, color: "#fdf0d5" }, scale: 0.9, lookId: "dawn" } },
  { id: "clean", name: "Clean", style: { font: "inter", lyricStyle: { ...PLAIN, bold: true }, scale: 1, lookId: "ocean" } },
  { id: "sunrise", name: "Sunrise", style: { font: "poppins", lyricStyle: { ...PLAIN, bold: true, outlineWidth: 1.5, outlineColor: "#3b0a1a" }, scale: 1, lookId: "sunrise" } },
  { id: "meadow", name: "Meadow", style: { font: "sans", lyricStyle: { ...PLAIN, bold: true }, scale: 1, lookId: "meadow" } },
  { id: "rose", name: "Rose", style: { font: "playfair", lyricStyle: PLAIN, scale: 1.05, lookId: "rose" } },
  { id: "ink", name: "Ink", style: { font: "inter", lyricStyle: { ...PLAIN, color: "#e2e8f0" }, scale: 1, lookId: "ink" } },
  { id: "gold", name: "Gold", style: { font: "merriweather", lyricStyle: { ...PLAIN, bold: true, outlineWidth: 1.5, outlineColor: "#3a1d04" }, scale: 1, lookId: "gold" } },
  { id: "violet", name: "Violet", style: { font: "poppins", lyricStyle: PLAIN, scale: 1, lookId: "violet" } },
];

const WHITE = "#ffffff";

// The parts of a design that decide whether two designs look the same; the background is left out with withoutLook.
function designKey(style: SongStyle, withoutLook = false): string {
  const { bold, italic, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const outline = outlineWidth > 0 ? outlineWidth + (outlineColor ?? "") : "";
  return [style.font, style.scale, withoutLook ? "" : style.lookId, !!bold, !!italic, (color || WHITE).toLowerCase(), outline].join("|");
}

// The theme a design matches, on its own background or one of its variants', or null when it has been changed from every theme.
export function themeIdOf(style: SongStyle): string | null {
  const key = designKey(style);
  const exact = SLIDE_THEMES.find((theme) => designKey(theme.style) === key);
  if (exact) return exact.id;
  const looseKey = designKey(style, true);
  return SLIDE_THEMES.find((theme) => designKey(theme.style, true) === looseKey && (THEME_VARIANTS[theme.id] ?? []).includes(style.lookId))?.id ?? null;
}

type SermonThemeOptions = {
  // Slides showing a page imported from Canva or PowerPoint keep it.
  isPage: (lookId: string) => boolean;
  // Text color without a theme (black or white by the app's theme).
  defaultTextColor: string;
  // A song keeps the theme's background in its design, so its slides drop their own and lyrics slides stay plain.
  forSong?: boolean;
  // The theme's colors, given to every slide's shapes and tables.
  colors?: ColorScheme;
};

const keepsItsPage = (section: Section, options: SermonThemeOptions) => !!section.lookId && options.isPage(section.lookId);

// Gives every slide the theme's background and its text the theme's font and color; null goes back to the default.
export function themedSections(sections: Section[], theme: SongStyle | null, options: SermonThemeOptions): Section[] {
  const result = themedOnly(sections, theme, options);
  return options.colors ? recolorSections(result, options.colors, options.isPage) : result;
}

function themedOnly(sections: Section[], theme: SongStyle | null, options: SermonThemeOptions): Section[] {
  const color = theme ? theme.lyricStyle.color || WHITE : options.defaultTextColor;
  const shared = schemeOfSections(sections);
  return sections.map((section) => {
    const scheme = section.colorScheme ? colorSchemeById(section.colorScheme) : shared;
    if (keepsItsPage(section, options)) return section;
    const next: Section = { ...section };
    if (theme && !options.forSong) next.lookId = theme.lookId;
    else delete next.lookId;
    if (next.lookId !== section.lookId) delete next.videoPlayback;
    const hasText = section.lines.some((line) => line.trim()) || !!section.caption?.trim();
    const boxes = section.textBoxes ?? (hasText && !options.forSong ? designFromPlain(section, color) : undefined);
    if (boxes) {
      next.textBoxes = boxes.map((box) => {
        // Text in an accent color keeps it, so the theme's colors can take its place.
        const keepsColor = (box.fill && !box.table) || isSchemeColor(scheme, box.color);
        const themed = { ...box, color: keepsColor ? box.color : color };
        if (theme) themed.font = theme.font;
        else delete themed.font;
        return themed;
      });
    }
    return next;
  });
}

// "default" when no slide has a theme, a theme's id when every slide has that theme, otherwise null.
export function sermonThemeIdOf(sections: Section[], options: Pick<SermonThemeOptions, "isPage">): string | null {
  const themed = sections.filter((section) => !(section.lookId && options.isPage(section.lookId)));
  if (themed.length === 0) return null;
  const fonts = themed.flatMap((section) => (section.textBoxes ?? []).map((box) => box.font));
  if (themed.every((section) => !section.lookId) && fonts.every((font) => !font)) return "default";
  const sameFont = (theme: SlideTheme) => fonts.every((font) => font === theme.style.font);
  const exact = SLIDE_THEMES.find((theme) => sameFont(theme) && themed.every((section) => section.lookId === theme.style.lookId));
  if (exact) return exact.id;
  return SLIDE_THEMES.find((theme) => sameFont(theme)
    && themed.every((section) => !!section.lookId && (THEME_VARIANTS[theme.id] ?? []).includes(section.lookId)))?.id ?? null;
}
