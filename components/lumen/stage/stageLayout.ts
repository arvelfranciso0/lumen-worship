// Stage screen layouts: which pieces show and where, as percentages of a 16:9 canvas.

export type StageElementKind =
  | "currentLyrics" | "nextLyrics" | "section" | "nextSection" | "songInfo" | "nextSong" | "clock" | "timer" | "message" | "notes";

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
};

export type StageScreen = {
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
];

export function elementLabel(kind: StageElementKind): string {
  return STAGE_ELEMENT_CATALOG.find((entry) => entry.kind === kind)?.label ?? kind;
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

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createStageScreen(name: string, presetId = "band"): StageScreen {
  const preset = STAGE_PRESETS.find((entry) => entry.id === presetId) ?? STAGE_PRESETS[0];
  return { id: randomHex(6), key: randomHex(16), name, background: "#000000", elements: preset.elements() };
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
