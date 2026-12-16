import type { CSSProperties } from "react";
import type { ChordMark } from "./song/chords";
import type { BackgroundFraming } from "./presentation/backgroundFraming";
import type { TransitionType } from "./hooks/useSlideTransition";

// Global lyric style applied to every line on screen, set once in Settings.
export type LyricStyle = {
  bold: boolean;
  italic: boolean;
  color?: string;
  // outlineWidth of 0 (or undefined) means no outline.
  outlineColor?: string;
  outlineWidth?: number;
};

export const DEFAULT_LYRIC_STYLE: LyricStyle = {
  bold: false, italic: false, outlineWidth: 0,
};

// Converts a lyric style's weight, slant and color into CSS; the outline is added by lyricOutlineStyle.
export function lyricStyleCss(style: LyricStyle): CSSProperties {
  return {
    fontWeight: style.bold ? 700 : undefined,
    fontStyle: style.italic ? "italic" : undefined,
    color: style.color || undefined,
  };
}

// A highlighted range within one line, set by selecting text and picking a color.
export type HighlightRange = { start: number; end: number; color: string };

// A text selection made on the Live output box, as line-index + character-offset pairs.
export type LiveHighlightSelection = {
  startLineIndex: number; startOffset: number; endLineIndex: number; endOffset: number;
};

// Bible verse highlights, keyed by translation + reference.
export type BibleHighlights = Record<string, HighlightRange[]>;

export * from "./highlightUtils";
export * from "./bookNames";

export type LyricFontId =
  | "sans" | "serif" | "inter" | "poppins" | "playfair" | "merriweather" | "bebas"
  | "arial" | "helvetica" | "times" | "georgia" | "courier" | "verdana"
  | "tahoma" | "trebuchet" | "garamond" | "palatino" | "comicsans" | "impact";

export type LyricFontOption = {
  id: LyricFontId;
  name: string;
  className: string;
  group: "Theme fonts" | "System fonts";
};

export const LYRIC_FONTS: LyricFontOption[] = [
  { id: "sans", name: "Instrument Sans", className: "font-sans", group: "Theme fonts" },
  { id: "serif", name: "Instrument Serif", className: "font-serif", group: "Theme fonts" },
  { id: "inter", name: "Inter", className: "font-inter", group: "Theme fonts" },
  { id: "poppins", name: "Poppins", className: "font-poppins", group: "Theme fonts" },
  { id: "playfair", name: "Playfair Display", className: "font-playfair", group: "Theme fonts" },
  { id: "merriweather", name: "Merriweather", className: "font-merriweather", group: "Theme fonts" },
  { id: "bebas", name: "Bebas Neue", className: "font-bebas", group: "Theme fonts" },
  // Standard OS-installed fonts, rendered using whatever the presenting machine has.
  { id: "arial", name: "Arial", className: "font-arial", group: "System fonts" },
  { id: "helvetica", name: "Helvetica", className: "font-helvetica", group: "System fonts" },
  { id: "times", name: "Times New Roman", className: "font-times", group: "System fonts" },
  { id: "georgia", name: "Georgia", className: "font-georgia", group: "System fonts" },
  { id: "courier", name: "Courier New", className: "font-courier", group: "System fonts" },
  { id: "verdana", name: "Verdana", className: "font-verdana", group: "System fonts" },
  { id: "tahoma", name: "Tahoma", className: "font-tahoma", group: "System fonts" },
  { id: "trebuchet", name: "Trebuchet MS", className: "font-trebuchet", group: "System fonts" },
  { id: "garamond", name: "Garamond", className: "font-garamond", group: "System fonts" },
  { id: "palatino", name: "Palatino Linotype", className: "font-palatino", group: "System fonts" },
  { id: "comicsans", name: "Comic Sans MS", className: "font-comicsans", group: "System fonts" },
  { id: "impact", name: "Impact", className: "font-impact", group: "System fonts" },
];

export const LYRIC_FONT_GROUPS: LyricFontOption["group"][] = ["Theme fonts", "System fonts"];

export const DEFAULT_LYRIC_FONT: LyricFontId = "sans";

export function fontClassOf(fontId: LyricFontId): string {
  return (LYRIC_FONTS.find((font) => font.id === fontId) ?? LYRIC_FONTS[0]).className;
}

export type Section = {
  label: string;
  lines: string[];
  // Parallel to `lines`: lineHighlights[i] is the highlighted ranges within lines[i].
  lineHighlights?: HighlightRange[][];
  // Parallel to `lines`: chords above each line, never shown to the audience.
  lineChords?: ChordMark[][];
  // Operator-only note and optional per-slide background override for this slide.
  note?: string;
  lookId?: string;
  // Small reference line shown under the text on the audience screen (sermon verse slides).
  caption?: string;
  // How this slide's video background plays; unset plays it looped and silent like any background.
  videoPlayback?: VideoPlayback;
  // How much this slide darkens its background, 0 to MAX_BACKGROUND_DIM; unset keeps the background's own dim.
  backgroundDim?: number;
  // A designed slide's text, placed freely; when set it is shown instead of `lines`, which mirror its text.
  textBoxes?: SlideTextBox[];
  // The text boxes' animations in play order; unset reads the older per-box animation and appearOnNext.
  animations?: SlideAnimation[];
  // How this slide comes onto the screen; unset uses the transition chosen for every slide.
  transition?: SlideTransition;
  // The theme colors its shapes, tables and color pickers use (a COLOR_SCHEMES id); unset is Office.
  colorScheme?: string;
};

export type SlideTransition = { type: TransitionType; durationMs: number };

// A text box on a designed slide; position and size are percentages of the slide, fontSize of its height.
export type TextAlign = "left" | "center" | "right" | "justify";

// Character formatting; on a box it's the default for its text, on a run it overrides that for part of it.
export type CharStyle = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  shadow?: boolean;
  color?: string;
  // Share of the slide's height, like the box's own size.
  fontSize?: number;
  font?: LyricFontId;
  // Extra space between letters, in points on a slide 7.5 inches tall.
  spacing?: number;
};

// A stretch of text with its own character formatting; start and end count characters of the text, end excluded.
export type TextRun = CharStyle & { start: number; end: number };

export type BulletStyle =
  | "disc" | "circle" | "square" | "hollowSquare" | "star" | "arrow" | "check"
  | "number" | "numberParen" | "upperRoman" | "upperLetter" | "lowerLetterParen" | "lowerLetter" | "lowerRoman";

// One paragraph's format; a box's paragraphs are its lines.
export type ParagraphFormat = {
  // Unset follows the box.
  align?: TextAlign;
  bullet?: BulletStyle;
  // List level, 0 to 8; each level indents further.
  level?: number;
  // Line spacing as a multiple of single spacing.
  lineSpacing?: number;
};

export type TextDirection = "horizontal" | "rotate90" | "rotate270" | "stacked";

export type SlideTextBox = {
  id: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  align: TextAlign;
  color: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  shadow?: boolean;
  spacing?: number;
  // Unset uses the lyric font chosen in Settings.
  font?: LyricFontId;
  // Parts of the text formatted differently from the box, sorted and never overlapping.
  runs?: TextRun[];
  // Each line's paragraph format, by line; missing entries are plain.
  paragraphs?: ParagraphFormat[];
  // Text set in columns, 1 to 3; unset is one.
  columns?: number;
  textDirection?: TextDirection;
  // Hint shown in the editor while the box is empty, like "Click to add title"; never shown to the audience.
  placeholder?: string;
  // Older single entrance, read only when the slide has no `animations`.
  animation?: TextAnimation;
  // Older "wait for Next", read only when the slide has no `animations`.
  appearOnNext?: boolean;
  // A shape drawn behind the text, stretched to the box; lines run corner to corner.
  shape?: SlideShape;
  // Inside color; unset is no fill.
  fill?: string;
  // Edge color; unset is no outline.
  outlineColor?: string;
  // Edge thickness in points, on a slide 7.5 inches tall.
  outlineWidth?: number;
  outlineDash?: "solid" | "dash" | "dot";
  effect?: ShapeEffect;
  flipH?: boolean;
  flipV?: boolean;
  // A table's cells, row by row; text mirrors them for stage screens, search and phones.
  table?: string[][];
  // Degrees turned clockwise around the box's middle.
  rotation?: number;
  // Which rows and columns a table's style marks out; unset is a header row and banded rows.
  tableOptions?: TableOptions;
  tableLook?: TableLook;
  tableBorders?: TableBorders;
  // Each column's and row's share of the table; unset shares it equally.
  columnWidths?: number[];
  rowHeights?: number[];
  // Each cell's own shading, row by row; "" uses the table style.
  cellFills?: string[][];
  // Each cell's own text format, row by row; what a cell leaves out follows the table.
  cellStyles?: CellStyle[][];
  // Where the text sits in its box, or in a table's cells; unset is the middle.
  verticalAlign?: "top" | "middle" | "bottom";
  // A picture or video placed on the slide: the id of its stored media, stretched to the box.
  image?: string;
  // Set on a placed video: whether it loops and plays sound (only the audience screen plays sound).
  videoPlayback?: VideoPlayback;
  // Merged table cells: each spans rows × columns from its top-left cell, which holds the text.
  merges?: CellMerge[];
  // Each cell's runs, row by row, as runs are for a box's text.
  cellRuns?: TextRun[][][];
  // Boxes sharing a group id are selected, moved and resized together.
  groupId?: string;
};

export type CellMerge = { row: number; column: number; rows: number; columns: number };

export type CellStyle = Partial<Pick<SlideTextBox,
  "align" | "verticalAlign" | "bold" | "italic" | "underline" | "strike" | "shadow" | "spacing" | "color" | "fontSize" | "font">>;

export type TableOptions = {
  header: boolean;
  total: boolean;
  bandedRows: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
  bandedColumns: boolean;
};
export type TableLook = "light" | "medium" | "dark";
export type TableBorders = "all" | "outside" | "inside" | "horizontal" | "none";

export type SlideShape =
  | "rect" | "roundRect" | "ellipse" | "triangle" | "rightTriangle" | "diamond" | "parallelogram" | "trapezoid"
  | "pentagon" | "hexagon" | "octagon" | "star" | "heart" | "arrowRight" | "arrowLeft" | "arrowUp" | "arrowDown"
  | "chevron" | "line" | "arrowLine";

export type ShapeEffect = "shadow" | "glow" | "soft";

export type TextAnimation = "fade" | "rise" | "drop" | "zoom" | "wipe";

export type AnimationKind = "entrance" | "emphasis" | "exit" | "blank";
// On Next, together with the animation before it, or once that one finishes.
export type AnimationStart = "click" | "with" | "after";
// The whole box, every line together, each line on its own Next, or lines, words or letters one after another.
export type AnimationSequence = "object" | "allAtOnce" | "lineClick" | "lineAuto" | "word" | "letter";
// What happens once it has played: hide straight away, hide on the next Next, or dim to dimColor on the next Next.
export type AnimationAfter = "hide" | "hideNext" | "dim";
// How long a lasting emphasis keeps its change: unset until the slide ends, to the next Next, or undone as soon as it has played.
export type AnimationLasting = "untilNext" | "rewind";

// One animation on a designed slide's text box; a "blank" one fills in that box's blankIndex-th [[word]].
export type SlideAnimation = {
  id: string;
  boxId: string;
  kind: AnimationKind;
  effect: string;
  direction?: string;
  start: AnimationStart;
  durationMs: number;
  delayMs: number;
  sequence?: AnimationSequence;
  // Time between lines, words or letters when they come in one after another.
  gapMs?: number;
  // How many times it plays; "untilNext" keeps going until the next Next.
  repeat?: number | "untilNext";
  after?: AnimationAfter;
  dimColor?: string;
  // Highlight color for Color Pulse, and the new color for Font Color.
  color?: string;
  // Grow/Shrink size and Transparency in percent, Spin in degrees.
  amount?: number;
  lasting?: AnimationLasting;
  blankIndex?: number;
  // Only this highlighted part of the box's text (offsets into its text, [[ ]] included) animates.
  range?: { start: number; end: number };
};

// Play once (holding the last frame) or loop, and whether the audience screen plays its sound.
// autoStart: plays as soon as it's on screen; unset waits for Play on a video placed on a slide and starts a background at once.
export type VideoPlayback = { loop: boolean; sound: boolean; autoStart?: boolean };

// True when the video starts by itself instead of waiting for Play.
export const startsAutomatically = (playback: VideoPlayback | undefined, placed: boolean) => playback?.autoStart ?? !placed;

export type Song = {
  id: string;
  title: string;
  artist: string;
  key: string;
  bpm: string;
  cat: string;
  tags: string[];
  fav: boolean;
  when: string;
  // CCLI licence number, editable on any song via songMetaOverrides.
  ccli?: string;
  // The song's own design, kept in songMetaOverrides; unset or null uses the default design.
  style?: SongStyle | null;
  sections: Section[];
};

// How a song's words look: font, text style, size, and the background for slides without their own.
export type SongStyle = {
  font: LyricFontId;
  lyricStyle: LyricStyle;
  scale: number;
  lookId: string;
};

// Non-song lineup steps; scripture stores its verse text so it shows without loading a translation.
export type LineupItem =
  | { type: "standby"; slideCount?: number; name?: string; slideNames?: string[] }
  | { type: "scripture"; reference: string; translation: string; verses: { label: string; text: string }[] };

export type LineupItemType = LineupItem["type"];

// One slot in a lineup; the same song can fill several entries. Item entries use a synthetic "item:" songId,
// and a section heading ("Worship") a "heading:" songId that has no slides, so Next passes over it.
export type LineupEntry = { id: string; songId: string; item?: LineupItem; heading?: string };

export type Lineup = {
  id: string;
  name: string;
  entries: LineupEntry[];
  // The service it's for (YYYY-MM-DD); unset for lineups made before dates were kept.
  date?: string;
};

// A saved sermon in the sermon library; each section is one slide, its note the preacher's speaker notes.
export type Sermon = {
  id: string;
  title: string;
  preacher: string;
  // ISO date (YYYY-MM-DD), or "" when not set.
  date: string;
  series: string;
  sections: Section[];
  updatedAt: number;
  // How its imported pages fill the screen when their shape differs; "fit" when not set.
  slideFit?: SlideFit;
  // The template it was made from, whose slides New Slide offers.
  templateId?: string;
  // slidesKey of its slides as the template made them; while they still match, the editor offers other templates.
  untouchedKey?: string;
};

// How an imported slide page fills a screen of another shape: whole with black bars, cropped, or stretched.
export type SlideFit = "fit" | "fill" | "stretch";
export const SLIDE_FITS: SlideFit[] = ["fit", "fill", "stretch"];

export function isSlideFit(value: unknown): value is SlideFit {
  return SLIDE_FITS.includes(value as SlideFit);
}

// Which sidebar tab a product tour belongs to; shown once, then remembered.
export type TourMode = "songs" | "bible" | "lineups";
export type TourSeenFlags = Record<TourMode, boolean>;

// "slidesStrip" is kept only so previously-persisted layoutVisibility still type-checks; no longer user-toggleable.
export type LayoutPanelId = "sidebar" | "preview" | "slidesStrip";

export type LayoutSizes = {
  sidebarWidth: number;
  previewWidth: number;
  songEditorWidth: number;
  bibleNavHeight: number;
  lineupLibraryHeight: number;
};

export type LayoutVisibility = Record<LayoutPanelId, boolean>;

export const DEFAULT_LAYOUT_SIZES: LayoutSizes = {
  sidebarWidth: 328,
  previewWidth: 440,
  songEditorWidth: 640,
  bibleNavHeight: 172,
  lineupLibraryHeight: 240,
};

export const DEFAULT_LAYOUT_VISIBILITY: LayoutVisibility = {
  sidebar: true,
  preview: true,
  slidesStrip: true,
};

export const LAYOUT_SIZE_LIMITS: Record<keyof LayoutSizes, { min: number; max: number }> = {
  sidebarWidth: { min: 310, max: 600 },
  previewWidth: { min: 300, max: 640 },
  songEditorWidth: { min: 420, max: 1100 },
  bibleNavHeight: { min: 90, max: 600 },
  lineupLibraryHeight: { min: 100, max: 800 },
};

export const UI_SCALE_OPTIONS: { value: number; label: string }[] = [
  { value: 0.8, label: "Compact" },
  { value: 0.9, label: "Small" },
  { value: 1, label: "Default" },
  { value: 1.1, label: "Large" },
];

// Viewport-relative caps that keep the main panel usable on narrow windows.
export const SIDEBAR_VIEWPORT_SHARE = "38vw";
export const PREVIEW_VIEWPORT_SHARE = "30vw";

export const LAYOUT_PANELS:{ id: LayoutPanelId; label: string; description: string }[] = [
  { id: "sidebar", label: "Show Library panel", description: "Songs, Bible, and lineups browser on the left." },
  { id: "preview", label: "Show Preview panel", description: "Live output, Previous/Next up, and the transport controls." },
];

export type Look = {
  id: string;
  name: string;
  kind: string;
  swatch: string;
  css: string;
  note?: "image" | "video";
  // Saved size and position on the screen; merged in from state.backgroundFraming.
  framing?: BackgroundFraming;
  // How much it is darkened for readable text, 0 to MAX_BACKGROUND_DIM; merged in from state.backgroundDim.
  dim?: number;
  // A light background, so text without its own color is dark on it.
  light?: boolean;
  // A moving background's still frame, shown in thumbnails and editors.
  still?: string;
};

export const MAX_BACKGROUND_DIM = 1;

// An uploaded image/video background, layered alongside the builtin gradient Looks.
export type CustomBackground = {
  id: string;
  name: string;
  mediaType: "image" | "video";
  url: string;
  // A captured preview frame (data URL), generated client-side; not persisted.
  posterUrl?: string;
  // Saved size and position on the screen; merged in from state.backgroundFraming.
  framing?: BackgroundFraming;
  // How much it is darkened for readable text, 0 to MAX_BACKGROUND_DIM; merged in from state.backgroundDim.
  dim?: number;
  // An imported slide design (e.g. a Canva page), kept out of the Media library.
  forSlide?: boolean;
  // How an imported slide design fills the screen; merged in from the sermon that shows it.
  slideFit?: SlideFit;
};

// Which translation a Bible-compare request can actually be honoured against, or null.
export function resolveCompareTranslation(
  requestedCode: string | null | undefined,
  primaryCode: string,
  downloadedCodes: string[]
): string | null {
  if (!requestedCode) return null;
  // Comparing a translation with itself is not a comparison.
  if (requestedCode === primaryCode) return null;
  // Both sides have to still be imported.
  if (!downloadedCodes.includes(requestedCode)) return null;
  if (!downloadedCodes.includes(primaryCode)) return null;
  return requestedCode;
}

export type LookOption = Look | CustomBackground;

export function isCustomBackground(option: LookOption): option is CustomBackground {
  return "mediaType" in option;
}

export * from "./sampleSongs";
export * from "./sampleLooks";

export type BibleMeta = {
  code: string;
  language: string;
  name: string;
  license: string;
  link: string | null;
  path: string;
};

// endNumber marks a verse bridge, where consecutive verses are merged into one block.
export type BibleVerse = { number: number; text: string; endNumber?: number };
export type BibleChapter = { number: number; verses: BibleVerse[] };
export type BibleBook = { number: number; name: string; testament: "Old" | "New"; chapters: BibleChapter[] };
export type BibleTranslation = { meta: BibleMeta; books: BibleBook[] };

// A translation the user has manually imported; verse data is fetched lazily via getBibleTranslationData().
export type DownloadedBibleTranslation = {
  code: string;
  language: string;
  name: string;
  license: string;
  link: string | null;
  downloadedAt: number;
  sizeBytes: number;
};

export const DEFAULT_TRANSLATION = "EnglishKJ";

export const LOADING_PASSAGE = ["Loading translation…"];
export const MISSING_PASSAGE = ["This chapter isn't available in this translation."];
// A single blank line (not a message) shown for a translation that hasn't been downloaded.
export const NOT_DOWNLOADED_PASSAGE = [""];

// Where the public Bible-translation download page is hosted.
export const BIBLE_DOWNLOADS_URL = "https://lumen-worship.netlify.app/";

export const CHIPS = ["All", "Favorites", "Hymn", "Contemporary", "Español"];
export const SORTS = ["Recent", "A–Z", "Key"];

// Filter chips for the Backgrounds panel, matching Look.kind.
export const LOOK_CATEGORIES = ["Solid", "Gradient", "Motion", "Image", "Video"] as const;
