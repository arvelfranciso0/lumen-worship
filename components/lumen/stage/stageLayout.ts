// Stage screen layouts: which pieces show and where, as percentages of a 16:9 canvas.

export type StageElementKind =
  | "currentLyrics" | "nextLyrics" | "section" | "nextSection" | "songInfo" | "nextSong" | "clock" | "timer" | "message" | "notes"
  | "verse" | "reference" | "sermonText" | "sermonTitle";

export type StageAlign = "left" | "center" | "right";

export type StageElement = {
  kind: StageElementKind;
  x: number;
  y: number;
  w: number;
  h: number;
  // Largest text size, in percent of the canvas height; long text shrinks to fit its box.
  fontSize: number;
  align: StageAlign;
  color: string;
  // Lyrics only: draws chords above the words.
  chords?: boolean;
  // Overlays only: a coloured bar behind the words.
  box?: OverlayBox | null;
  // Sermon text only: each word keeps its color from the slide instead of `color`.
  slideColors?: boolean;
};

export type OverlayBox = { color: string; opacity: number };

export type OverlayFont = "sans" | "serif" | "condensed" | "rounded";

// How a livestream overlay's words look on video.
export type OverlaySettings = {
  font: OverlayFont;
  shadow: boolean;
  outline: boolean;
  fadeMs: number;
};

export type StageScreen = {
  // A livestream overlay for OBS, or (unset) a stage screen for the team.
  kind?: "stage" | "overlay";
  overlay?: OverlaySettings;
  id: string;
  key: string;
  name: string;
  background: string;
  elements: StageElement[];
  // Shows plain black on every copy of this screen until turned off.
  blanked?: boolean;
  // Where this screen shows: a display id, null for a window, unset when not chosen yet.
  displayId?: number | null;
  // Opens with Present and closes with Stop; on unless turned off.
  withPresent?: boolean;
};

export const MAX_STAGE_SCREENS = 8;

export const isOverlay = (screen: StageScreen) => screen.kind === "overlay";

// Font stacks for overlays; keep in step with OVERLAY_FONTS in electron/stage/stage.js.
export const OVERLAY_FONTS: { id: OverlayFont; label: string; stack: string }[] = [
  { id: "sans", label: "Sans", stack: 'system-ui, "Segoe UI", Roboto, Arial, sans-serif' },
  { id: "serif", label: "Serif", stack: 'Georgia, "Times New Roman", serif' },
  { id: "condensed", label: "Condensed", stack: '"Bahnschrift SemiCondensed", "Arial Narrow", "Roboto Condensed", sans-serif' },
  { id: "rounded", label: "Rounded", stack: '"Arial Rounded MT Bold", "Nunito", "Segoe UI", sans-serif' },
];

// Grey squares that stand for a transparent picture, behind a livestream overlay.
export const TRANSPARENT_BACKGROUND = "repeating-conic-gradient(#3a3a41 0% 25%, #2b2b31 0% 50%) 0 0 / 16px 16px";

export const DEFAULT_OVERLAY_SETTINGS: OverlaySettings = { font: "sans", shadow: true, outline: false, fadeMs: 300 };

// Pieces a livestream overlay can show, nothing meant only for the team: each kind of content has its own, Section shows for all.
export type OverlayContent = "song" | "bible" | "sermon";
export const OVERLAY_PIECE_GROUPS: { content: OverlayContent | null; label: string; kinds: StageElementKind[] }[] = [
  { content: "song", label: "Songs", kinds: ["currentLyrics", "songInfo"] },
  { content: "bible", label: "Bible", kinds: ["verse", "reference"] },
  { content: "sermon", label: "Sermons", kinds: ["sermonText", "sermonTitle"] },
  { content: null, label: "All", kinds: ["section"] },
];
export const OVERLAY_ELEMENT_KINDS: StageElementKind[] = OVERLAY_PIECE_GROUPS.flatMap((group) => group.kinds);
// Pieces only overlays have.
export const OVERLAY_ONLY_KINDS: StageElementKind[] = ["verse", "reference", "sermonText", "sermonTitle"];

// Whether a piece shows for songs, the Bible, sermons, or (null) all of them.
export function overlayContentOf(kind: StageElementKind): OverlayContent | null {
  return OVERLAY_PIECE_GROUPS.find((group) => group.kinds.includes(kind))?.content ?? null;
}

// Overlay labels for pieces whose stage name means something else on a stream.
const OVERLAY_LABELS: Partial<Record<StageElementKind, string>> = {
  currentLyrics: "Lyrics", songInfo: "Song title",
};
export const MIN_ELEMENT_SIZE = 4;

type ElementDefaults = Omit<StageElement, "kind">;

export const STAGE_ELEMENT_CATALOG: { kind: StageElementKind; label: string; sample: string; defaults: ElementDefaults }[] = [
  {
    kind: "currentLyrics", label: "Current lyrics", sample: "Amazing grace how sweet the sound",
    defaults: { x: 3, y: 12, w: 94, h: 48, fontSize: 9, align: "left", color: "#ffffff", chords: true },
  },
  {
    kind: "nextLyrics", label: "Next lyrics", sample: "That saved a wretch like me",
    defaults: { x: 3, y: 62, w: 94, h: 16, fontSize: 6, align: "left", color: "#8b8b95", chords: false },
  },
  { kind: "section", label: "Section", sample: "Verse 1", defaults: { x: 3, y: 3, w: 30, h: 7, fontSize: 5, align: "left", color: "#facc15" } },
  { kind: "nextSection", label: "Next section", sample: "Next: Chorus", defaults: { x: 35, y: 3, w: 30, h: 7, fontSize: 4.5, align: "left", color: "#8b8b95" } },
  { kind: "songInfo", label: "Song title & key", sample: "Amazing Grace · G", defaults: { x: 3, y: 90, w: 46, h: 7, fontSize: 4, align: "left", color: "#cfcfd6" } },
  { kind: "nextSong", label: "Next song", sample: "Up next: Goodness of God", defaults: { x: 51, y: 90, w: 46, h: 7, fontSize: 4, align: "right", color: "#8b8b95" } },
  { kind: "clock", label: "Clock", sample: "10:42", defaults: { x: 75, y: 3, w: 22, h: 8, fontSize: 6, align: "right", color: "#ffffff" } },
  { kind: "timer", label: "Countdown", sample: "5:00", defaults: { x: 75, y: 12, w: 22, h: 10, fontSize: 8, align: "right", color: "#ffffff" } },
  { kind: "message", label: "Message to the team", sample: "Repeat the chorus", defaults: { x: 51, y: 79, w: 46, h: 10, fontSize: 5, align: "center", color: "#f87171" } },
  { kind: "notes", label: "Slide notes", sample: "Drums build here", defaults: { x: 3, y: 80, w: 46, h: 8, fontSize: 3.5, align: "left", color: "#60a5fa" } },
  {
    kind: "verse", label: "Bible verse", sample: "For God so loved the world, that he gave his only begotten Son",
    defaults: { x: 8, y: 76, w: 84, h: 18, fontSize: 5, align: "center", color: "#ffffff" },
  },
  { kind: "reference", label: "Bible reference", sample: "John 3:16", defaults: { x: 8, y: 70, w: 40, h: 5.5, fontSize: 3.2, align: "left", color: "#ffffff" } },
  {
    kind: "sermonText", label: "Sermon text", sample: "Grace changes everything",
    defaults: { x: 8, y: 76, w: 84, h: 18, fontSize: 5, align: "center", color: "#ffffff", slideColors: true },
  },
  { kind: "sermonTitle", label: "Sermon title", sample: "Sunday sermon", defaults: { x: 8, y: 70, w: 40, h: 5.5, fontSize: 3.2, align: "left", color: "#ffffff" } },
];

export function elementLabel(kind: StageElementKind, overlay = false): string {
  return (overlay && OVERLAY_LABELS[kind]) || (STAGE_ELEMENT_CATALOG.find((entry) => entry.kind === kind)?.label ?? kind);
}

export function defaultElement(kind: StageElementKind): StageElement {
  const entry = STAGE_ELEMENT_CATALOG.find((candidate) => candidate.kind === kind);
  if (!entry) throw new Error("Unknown stage element: " + kind);
  return { kind, ...entry.defaults };
}

export const STAGE_PRESETS: { id: string; label: string; description: string; elements: () => StageElement[] }[] = [
  {
    id: "band", label: "Worship team", description: "Lyrics with chords, next lines, sections, clock",
    elements: () => ["section", "nextSection", "clock", "currentLyrics", "nextLyrics", "songInfo", "nextSong", "message"].map(
      (kind) => defaultElement(kind as StageElementKind)
    ),
  },
  {
    id: "confidence", label: "Confidence", description: "Big lyrics and what comes next, no chords",
    elements: () => [
      { ...defaultElement("currentLyrics"), y: 6, h: 58, fontSize: 11, align: "center", chords: false },
      { ...defaultElement("nextLyrics"), y: 68, h: 20, align: "center" },
      { ...defaultElement("clock"), y: 90, h: 8, fontSize: 5 },
      { ...defaultElement("message"), x: 3, y: 89, w: 70 },
    ],
  },
  {
    id: "lyrics", label: "Lyrics only", description: "Just the current lyrics, as large as possible",
    elements: () => [{ ...defaultElement("currentLyrics"), x: 3, y: 4, w: 94, h: 92, fontSize: 12, align: "center", chords: false }],
  },
];

const OVERLAY_BAR: OverlayBox = { color: "#000000", opacity: 0.6 };

// A piece placed for an overlay: no chords, white words.
export function overlayElement(kind: StageElementKind, place: Partial<StageElement> = {}): StageElement {
  return { ...defaultElement(kind), color: "#ffffff", chords: false, ...place };
}

// The sermon pieces placed like the song pieces of a layout.
function sermonPieces(textPlace: Partial<StageElement>, titlePlace: Partial<StageElement>): StageElement[] {
  return [overlayElement("sermonText", textPlace), overlayElement("sermonTitle", titlePlace)];
}

const TITLE_BAR: OverlayBox = { color: "#000000", opacity: 0.75 };

// Song and Bible pieces may share a place: only one of them shows at a time.
export const OVERLAY_PRESETS: { id: string; label: string; description: string; elements: () => StageElement[] }[] = [
  {
    id: "lowerThird", label: "Lower third", description: "Words in a bar along the bottom, the title or reference above",
    elements: () => [
      overlayElement("currentLyrics", { x: 8, y: 76, w: 84, h: 18, fontSize: 5.5, align: "center", box: OVERLAY_BAR }),
      overlayElement("songInfo", { x: 8, y: 70, w: 40, h: 5.5, fontSize: 3.2, align: "left", box: TITLE_BAR }),
      overlayElement("verse", { x: 8, y: 76, w: 84, h: 18, fontSize: 5, align: "center", box: OVERLAY_BAR }),
      overlayElement("reference", { x: 8, y: 70, w: 40, h: 5.5, fontSize: 3.2, align: "left", box: TITLE_BAR }),
      ...sermonPieces(
        { x: 8, y: 76, w: 84, h: 18, fontSize: 5, align: "center", box: OVERLAY_BAR },
        { x: 8, y: 70, w: 40, h: 5.5, fontSize: 3.2, align: "left", box: TITLE_BAR },
      ),
    ],
  },
  {
    id: "fullLyrics", label: "Full-screen words", description: "Large centred words with a shadow, no bar",
    elements: () => [
      overlayElement("currentLyrics", { x: 6, y: 10, w: 88, h: 80, fontSize: 9, align: "center" }),
      overlayElement("verse", { x: 6, y: 10, w: 88, h: 70, fontSize: 7, align: "center" }),
      overlayElement("reference", { x: 6, y: 82, w: 88, h: 8, fontSize: 4, align: "center" }),
      ...sermonPieces({ x: 6, y: 10, w: 88, h: 70, fontSize: 7, align: "center" }, { x: 6, y: 82, w: 88, h: 8, fontSize: 4, align: "center" }),
    ],
  },
];

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createStageScreen(name: string, presetId = "band"): StageScreen {
  const preset = STAGE_PRESETS.find((entry) => entry.id === presetId) ?? STAGE_PRESETS[0];
  return { id: randomHex(6), key: randomHex(16), name, background: "#000000", elements: preset.elements() };
}

export function createOverlayScreen(name: string, presetId = "lowerThird"): StageScreen {
  const preset = OVERLAY_PRESETS.find((entry) => entry.id === presetId) ?? OVERLAY_PRESETS[0];
  return {
    kind: "overlay", overlay: { ...DEFAULT_OVERLAY_SETTINGS }, id: randomHex(6), key: randomHex(16), name, background: "#000000",
    elements: preset.elements(), withPresent: false,
  };
}

// The text shadow for an overlay's words: an outline from eight shadows, then a soft drop shadow; mirrored in stage.js.
export function overlayTextShadow(settings: OverlaySettings): string {
  const shadows: string[] = [];
  if (settings.outline) {
    for (const [offsetX, offsetY] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      shadows.push(offsetX * 0.045 + "em " + offsetY * 0.045 + "em 0 #000");
    }
  }
  if (settings.shadow) shadows.push("0 0.06em 0.28em rgba(0, 0, 0, 0.85)");
  return shadows.join(", ") || "none";
}

export function boxBackground(box: OverlayBox): string {
  const value = parseInt(box.color.slice(1), 16);
  return "rgba(" + (value >> 16) + ", " + ((value >> 8) & 255) + ", " + (value & 255) + ", " + box.opacity + ")";
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const round1 = (value: number) => Math.round(value * 10) / 10;

// Any box placed as percentages of a canvas: stage screen pieces and slide text boxes.
type PlacedBox = { x: number; y: number; w: number; h: number };

// Moves a box by a delta, keeping it fully on the canvas.
export function moveElement<TBox extends PlacedBox>(element: TBox, deltaX: number, deltaY: number): TBox {
  return {
    ...element,
    x: round1(clamp(element.x + deltaX, 0, 100 - element.w)),
    y: round1(clamp(element.y + deltaY, 0, 100 - element.h)),
  };
}

// Resizes a box from its bottom-right corner, keeping a minimum size and staying on the canvas.
export function resizeElement<TBox extends PlacedBox>(element: TBox, deltaW: number, deltaH: number): TBox {
  return {
    ...element,
    w: round1(clamp(element.w + deltaW, MIN_ELEMENT_SIZE, 100 - element.x)),
    h: round1(clamp(element.h + deltaH, MIN_ELEMENT_SIZE, 100 - element.y)),
  };
}
