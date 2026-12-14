import type { Section, SongStyle } from "../data";
import { designFromPlain } from "../sermons/slideDesign.ts";
import { SYSTEM_SONG_STYLE } from "./songStyle.ts";

// A ready-made design: font, text style and background together, like a PowerPoint theme.
export type SlideTheme = { id: string; name: string; style: SongStyle };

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

// The parts of a design that decide whether two designs look the same.
function designKey(style: SongStyle): string {
  const { bold, italic, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const outline = outlineWidth > 0 ? outlineWidth + (outlineColor ?? "") : "";
  return [style.font, style.scale, style.lookId, !!bold, !!italic, (color || WHITE).toLowerCase(), outline].join("|");
}

// The theme a design matches, or null when it has been changed from every theme.
export function themeIdOf(style: SongStyle): string | null {
  const key = designKey(style);
  return SLIDE_THEMES.find((theme) => designKey(theme.style) === key)?.id ?? null;
}

type SermonThemeOptions = {
  // Slides showing a page imported from Canva or PowerPoint keep it.
  isPage: (lookId: string) => boolean;
  // Text color without a theme (black or white by the app's theme).
  defaultTextColor: string;
  // A song keeps the theme's background in its design, so its slides drop their own and lyrics slides stay plain.
  forSong?: boolean;
};

const keepsItsPage = (section: Section, options: SermonThemeOptions) => !!section.lookId && options.isPage(section.lookId);

// Gives every slide the theme's background and its text the theme's font and color; null goes back to the default.
export function themedSections(sections: Section[], theme: SongStyle | null, options: SermonThemeOptions): Section[] {
  const color = theme ? theme.lyricStyle.color || WHITE : options.defaultTextColor;
  return sections.map((section) => {
    if (keepsItsPage(section, options)) return section;
    const next: Section = { ...section };
    if (theme && !options.forSong) next.lookId = theme.lookId;
    else delete next.lookId;
    if (next.lookId !== section.lookId) delete next.videoPlayback;
    const hasText = section.lines.some((line) => line.trim()) || !!section.caption?.trim();
    const boxes = section.textBoxes ?? (hasText && !options.forSong ? designFromPlain(section, color) : undefined);
    if (boxes) {
      next.textBoxes = boxes.map((box) => {
        const themed = { ...box, color: box.fill && !box.table ? box.color : color };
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
  return SLIDE_THEMES.find((theme) => themed.every((section) => section.lookId === theme.style.lookId)
    && fonts.every((font) => font === theme.style.font))?.id ?? null;
}
