import type { LyricFontId, LyricStyle, SongStyle } from "../data";
import { MOTION_DESIGNS, MOTION_TINTS, motionLookId, motionPartsOf, type MotionTint } from "../media/motionBackgrounds.ts";

// A song design built around a moving background: the background in its color, and the lyrics' font and style.
export type SongTemplate = {
  id: string;
  name: string;
  label: string;
  designId: string;
  tintId: string;
  font: LyricFontId;
  scale: number;
  bold: boolean;
  italic: boolean;
  // Lyrics take the background's lightest tone instead of white.
  tinted: boolean;
  // An outline around the letters, in the background's darkest tone.
  outline: number;
};

type Flags = { bold?: boolean; italic?: boolean; tinted?: boolean; outline?: number; scale?: number };

export const SONG_TEMPLATE_LABELS = ["Worship", "Praise", "Hymns", "Prayer", "Youth", "Kids", "Christmas", "Communion"] as const;

// A short line shown on each label's tiles, in the template's font.
export const SONG_TEMPLATE_SAMPLES: Record<string, string> = {
  Worship: "Holy is the Lord", Praise: "Sing for joy", Hymns: "Holy, holy, holy", Prayer: "Be still and know",
  Youth: "Alive in You", Kids: "God is so good", Christmas: "Glory to God", Communion: "Remember Me",
};

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function group(label: string, rows: [string, string, string, LyricFontId, Flags?][]): SongTemplate[] {
  return rows.map(([name, designId, tintId, font, flags = {}]) => ({
    id: slug(label) + "-" + slug(name), name, label, designId, tintId, font,
    scale: flags.scale ?? 1, bold: !!flags.bold, italic: !!flags.italic, tinted: !!flags.tinted, outline: flags.outline ?? 0,
  }));
}

export const SONG_TEMPLATES: SongTemplate[] = [
  ...group("Worship", [
    ["Falling Glory", "lightfall", "gold", "bebas", { scale: 1.2 }],
    ["Embers", "embers", "gold", "playfair", { scale: 1.05 }],
    ["Curtains", "curtains", "violet", "poppins"],
    ["Holy Light", "rays", "gold", "serif"],
    ["Aurora", "aurora", "emerald", "inter", { bold: true }],
    ["Still Waters", "ripples", "sapphire", "playfair", { italic: true }],
    ["At the Cross", "cross", "crimson", "merriweather", { bold: true }],
    ["Mist", "mist", "silver", "garamond", { scale: 1.1 }],
    ["Glow", "bokeh", "rose", "poppins"],
    ["Fireflies", "fireflies", "emerald", "sans", { bold: true }],
    ["Dayspring", "sunrise", "gold", "merriweather", { tinted: true }],
    ["Flow", "flow", "teal", "inter"],
    ["Glory Rain", "rain", "gold", "georgia", { tinted: true }],
  ]),
  ...group("Praise", [
    ["Hyperlight", "tunnel", "violet", "bebas", { scale: 1.25, outline: 1 }],
    ["Stage Lights", "beams", "violet", "bebas", { scale: 1.25, outline: 1.5 }],
    ["Starfall", "starfall", "sapphire", "poppins", { bold: true }],
    ["Hive", "hexagons", "teal", "bebas", { scale: 1.2 }],
    ["Tide", "waves", "teal", "poppins", { bold: true }],
    ["Celebrate", "sparkle", "gold", "bebas", { scale: 1.25, tinted: true }],
    ["Nebula", "orbits", "violet", "inter", { bold: true }],
    ["Mosaic", "glass", "crimson", "impact", { outline: 1.5 }],
    ["Current", "flow", "violet", "poppins", { bold: true }],
    ["Rise", "embers", "crimson", "bebas", { scale: 1.2 }],
    ["Shine", "rays", "sapphire", "poppins", { bold: true }],
    ["Bright", "bokeh", "gold", "inter", { bold: true }],
    ["Joyful Noise", "grid", "rose", "bebas", { scale: 1.25, outline: 1.5 }],
  ]),
  ...group("Hymns", [
    ["Shekinah", "glory", "gold", "playfair"],
    ["Rock of Ages", "glass", "sapphire", "garamond", { scale: 1.1 }],
    ["Faithfulness", "sunrise", "gold", "merriweather"],
    ["Amazing Grace", "rays", "silver", "times", { scale: 1.05 }],
    ["Majesty", "aurora", "teal", "playfair"],
    ["Old Rugged Cross", "cross", "gold", "times", { tinted: true }],
    ["Be Thou My Vision", "mist", "sapphire", "garamond", { italic: true, scale: 1.1 }],
    ["It Is Well", "waves", "sapphire", "georgia"],
    ["Holy, Holy, Holy", "curtains", "gold", "playfair", { bold: true }],
    ["Abide", "dust", "silver", "palatino"],
    ["Doxology", "glass", "gold", "serif", { bold: true }],
    ["Crown Him", "sparkle", "gold", "merriweather", { bold: true, tinted: true }],
    ["Morning Has Broken", "clouds", "gold", "georgia"],
  ]),
  ...group("Prayer", [
    ["First Light", "horizon", "rose", "garamond", { italic: true, scale: 1.1 }],
    ["Be Still", "ripples", "teal", "garamond", { italic: true, scale: 1.1 }],
    ["Quiet Waters", "waves", "sapphire", "garamond", { scale: 1.1 }],
    ["Selah", "mist", "violet", "playfair"],
    ["Secret Place", "dust", "gold", "palatino", { tinted: true }],
    ["Night Watch", "starfall", "silver", "serif"],
    ["Candlelight", "embers", "gold", "garamond", { italic: true, scale: 1.1 }],
    ["Lament", "curtains", "sapphire", "georgia"],
    ["Breath", "aurora", "teal", "inter"],
    ["Vigil", "fireflies", "gold", "serif"],
    ["Soaking", "bokeh", "violet", "playfair"],
    ["Shelter", "clouds", "sapphire", "merriweather"],
    ["Abiding", "flow", "emerald", "garamond", { scale: 1.1 }],
  ]),
  ...group("Youth", [
    ["Light Lines", "columns", "sapphire", "bebas", { scale: 1.25 }],
    ["Neon", "grid", "violet", "bebas", { scale: 1.3, outline: 1.5 }],
    ["Pulse", "beams", "crimson", "impact", { outline: 1.5 }],
    ["Hype", "hexagons", "rose", "bebas", { scale: 1.25 }],
    ["Electric", "flow", "teal", "poppins", { bold: true, outline: 1 }],
    ["Fire", "embers", "crimson", "bebas", { scale: 1.3, tinted: true }],
    ["Galaxy", "orbits", "violet", "poppins", { bold: true }],
    ["Sky High", "clouds", "sapphire", "poppins", { bold: true, outline: 1 }],
    ["Prism", "glass", "teal", "impact"],
    ["Wave", "waves", "violet", "bebas", { scale: 1.25 }],
    ["Starlight", "starfall", "violet", "poppins"],
    ["Spark", "sparkle", "rose", "bebas", { scale: 1.25 }],
    ["Rush", "rain", "teal", "impact", { outline: 1 }],
  ]),
  ...group("Kids", [
    ["Sunny Day", "clouds", "sapphire", "comicsans", { bold: true, outline: 1.5 }],
    ["Bubbles", "bokeh", "teal", "comicsans", { bold: true }],
    ["Starry Night", "starfall", "sapphire", "comicsans", { bold: true }],
    ["Fireflies", "fireflies", "emerald", "comicsans", { bold: true }],
    ["Sparkles", "sparkle", "rose", "comicsans", { bold: true }],
    ["Northern Lights", "aurora", "violet", "comicsans", { bold: true }],
    ["Ocean", "waves", "teal", "comicsans", { bold: true }],
    ["Outer Space", "orbits", "sapphire", "comicsans", { bold: true }],
    ["Sunshine", "sunrise", "gold", "comicsans", { bold: true, outline: 1.5 }],
    ["Splash", "ripples", "teal", "comicsans", { bold: true }],
    ["Honeycomb", "hexagons", "gold", "comicsans", { bold: true }],
    ["Snow Day", "snow", "sapphire", "comicsans", { bold: true }],
  ]),
  ...group("Christmas", [
    ["Silent Night", "snow", "sapphire", "playfair", { italic: true }],
    ["Holy Night", "starfall", "sapphire", "playfair"],
    ["Star of Bethlehem", "rays", "gold", "serif", { tinted: true }],
    ["Glory to God", "sparkle", "gold", "merriweather", { bold: true }],
    ["Joy to the World", "bokeh", "crimson", "playfair", { bold: true }],
    ["Advent", "embers", "violet", "garamond", { scale: 1.1 }],
    ["Winter Glow", "snow", "crimson", "georgia"],
    ["Angels", "curtains", "gold", "playfair"],
    ["Emmanuel", "names", "gold", "serif", { bold: true }],
    ["Evergreen", "fireflies", "emerald", "merriweather"],
    ["First Noel", "sparkle", "silver", "garamond", { scale: 1.1 }],
    ["Midnight Clear", "aurora", "sapphire", "serif"],
  ]),
  ...group("Communion", [
    ["Behold the Cross", "beacon", "sapphire", "merriweather"],
    ["The Cross", "cross", "crimson", "merriweather"],
    ["Remember", "embers", "crimson", "playfair", { italic: true }],
    ["No Other Name", "names", "crimson", "playfair", { bold: true }],
    ["Living Water", "ripples", "sapphire", "serif"],
    ["Bread of Life", "dust", "gold", "merriweather", { tinted: true }],
    ["New Covenant", "glass", "crimson", "serif"],
    ["Lamb of God", "rays", "silver", "playfair"],
    ["Grace", "mist", "crimson", "georgia", { italic: true }],
    ["Redeemed", "sunrise", "crimson", "merriweather", { bold: true }],
    ["Calvary", "curtains", "crimson", "times"],
    ["Paid in Full", "rain", "crimson", "playfair"],
    ["Mercy", "bokeh", "crimson", "garamond", { scale: 1.1 }],
  ]),
];

const tintById = (tintId: string): MotionTint => MOTION_TINTS.find((tint) => tint.id === tintId) ?? MOTION_TINTS[0];

// The template's colors, its own first.
export function templateTints(template: SongTemplate): MotionTint[] {
  const design = MOTION_DESIGNS.find((candidate) => candidate.id === template.designId);
  const order = [template.tintId, ...(design?.tints ?? MOTION_TINTS.map((tint) => tint.id)).filter((tintId) => tintId !== template.tintId)];
  return order.map(tintById);
}

function lyricStyleOf(template: SongTemplate, tint: MotionTint): LyricStyle {
  const style: LyricStyle = { bold: template.bold, italic: template.italic, outlineWidth: template.outline };
  if (template.tinted) style.color = tint.light;
  if (template.outline > 0) style.outlineColor = tint.deep;
  return style;
}

// The song design a template gives in one of its colors (its own when none is given).
export function songTemplateStyle(template: SongTemplate, tintId = template.tintId): SongStyle {
  const tint = tintById(tintId);
  return { font: template.font, lyricStyle: lyricStyleOf(template, tint), scale: template.scale, lookId: motionLookId(template.designId, tint.id) };
}

// The template and color a song's design was made from, or null when it matches none.
export function songTemplateOf(style: SongStyle | null): { template: SongTemplate; tintId: string } | null {
  const parts = motionPartsOf(style?.lookId);
  if (!style || !parts) return null;
  const { bold = false, italic = false, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const template = SONG_TEMPLATES.find((candidate) => {
    const expected = lyricStyleOf(candidate, parts.tint);
    return candidate.designId === parts.design.id && candidate.font === style.font && candidate.scale === style.scale
      && candidate.bold === bold && candidate.italic === italic && candidate.outline === outlineWidth
      && (expected.color ?? "") === (color ?? "") && (candidate.outline === 0 || expected.outlineColor === outlineColor);
  });
  return template ? { template, tintId: parts.tint.id } : null;
}

export const songTemplatesIn = (label: string) => SONG_TEMPLATES.filter((template) => template.label === label);
