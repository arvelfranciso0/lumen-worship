import type {
  HighlightRange, Lineup, LineupEntry, LineupItem, LyricFontId, Section, Sermon, SlideFit, SlideShape, SlideTextBox, SlideTransition, Song, SongStyle, TableBorders, TableOptions, CellMerge, CellStyle, VideoPlayback,
} from "../data";
import type { BackgroundFraming } from "../presentation/backgroundFraming";
import type { ChordMark } from "../song/chords";
import { LINEUP_HEADING_MAX_LENGTH, lineupHeadingSongId, lineupItemSongId } from "../song/lineupItems.ts";
import { isSermonSongId } from "../sermons/sermons.ts";
import { isTextAnimation } from "../sermons/slideDesign.ts";
import { cleanAnimations } from "../sermons/slideAnimation.ts";
import { SHAPES } from "../sermons/slideShapes.ts";
import { cleanParagraphs, cleanRuns } from "../sermons/richText.ts";
import { cleanSongStyle } from "../song/songStyle.ts";
import { cleanUserTemplate, TEMPLATE_NAME_MAX_LENGTH, type UserSongTemplate } from "../song/userTemplates.ts";
import type { UserSermonTemplate } from "../sermons/userSermonTemplates.ts";
import { TRANSITION_TYPES } from "../hooks/useSlideTransition.ts";

// A .lumen file: 8-byte marker, 4-byte manifest length, JSON manifest, then each background's bytes in manifest order.
export const LINEUP_FILE_EXTENSION = ".lumen";
export const SERMON_FILE_EXTENSION = ".lumensermon";
// Song and sermon templates share one file type.
export const TEMPLATE_FILE_EXTENSION = ".lumentemplate";
const FILE_MARKER = "LUMENLUP";
const FILE_VERSION = 1;
const HEADER_BYTES = FILE_MARKER.length + 4;

const DAMAGED_MESSAGE = "This file is damaged. Copy or download it again.";
const INCOMPLETE_MESSAGE = "This file is incomplete. Copy or download it again.";

// Background id per slide, keyed by lineup id then entry id.
export type LineupLooks = Record<string, Record<string, (string | null)[]>>;

export type LineupFileBackground = {
  id: string;
  name: string;
  mediaType: "image" | "video";
  mimeType: string;
  framing?: BackgroundFraming;
  // How much it is darkened behind the words, 0 to 1.
  dim?: number;
  forSlide?: boolean;
  data: Blob;
};

export type LineupFileContents = {
  lineups: Lineup[];
  songs: Song[];
  sermons: Sermon[];
  looks: LineupLooks;
  backgrounds: LineupFileBackground[];
  // Saved song designs; only template files carry them.
  songTemplates?: UserSongTemplate[];
  // Saved sermon slides; only template files carry them.
  sermonTemplates?: UserSermonTemplate[];
};

export function encodeLineupFile(contents: LineupFileContents): Blob {
  const manifest = new TextEncoder().encode(JSON.stringify({
    version: FILE_VERSION,
    lineups: contents.lineups,
    songs: contents.songs,
    sermons: contents.sermons,
    looks: contents.looks,
    ...(contents.songTemplates?.length ? { songTemplates: contents.songTemplates } : {}),
    ...(contents.sermonTemplates?.length ? { sermonTemplates: contents.sermonTemplates } : {}),
    backgrounds: contents.backgrounds.map(({ data, ...background }) => ({ ...background, size: data.size })),
  }));
  const manifestLength = new ArrayBuffer(4);
  new DataView(manifestLength).setUint32(0, manifest.byteLength, true);
  return new Blob(
    [FILE_MARKER, manifestLength, manifest, ...contents.backgrounds.map((background) => background.data)],
    { type: "application/octet-stream" }
  );
}

type FileKind = "lineup" | "sermon" | "template" | "sermonTemplate";

const KIND_NAMES: Record<FileKind, string> = { lineup: "lineup", sermon: "sermon", template: "song template", sermonTemplate: "sermon template" };

// Where a file of each kind is imported, for a file brought to the wrong place.
const IMPORT_PLACES: Record<FileKind, string> = {
  lineup: "This is a lineup file. Import it from the Lineups tab.",
  sermon: "This is a sermon file. Import it from the Sermons tab.",
  template: "This is a song template file. Import it from a song's Templates tab.",
  sermonTemplate: "This is a sermon template file. Import it from Sermons → File → New.",
};

const EMPTY_MESSAGES: Record<FileKind, string> = {
  lineup: "This file has no lineups in it.",
  sermon: "This file has no sermon in it.",
  template: "This file has no song templates in it.",
  sermonTemplate: "This file has no sermon templates in it.",
};

// Reads and cleans a lineup, sermon (one sermon, no lineups) or template file; throws an Error with a message fit to show the user.
export async function decodeLineupFile(file: Blob, kind: FileKind = "lineup"): Promise<LineupFileContents> {
  const header = await file.slice(0, HEADER_BYTES).arrayBuffer();
  const marker = new TextDecoder().decode(header.slice(0, FILE_MARKER.length));
  if (header.byteLength < HEADER_BYTES || marker !== FILE_MARKER) throw new Error("This isn't a Lumen " + KIND_NAMES[kind] + " file.");
  const manifestEnd = HEADER_BYTES + new DataView(header).getUint32(FILE_MARKER.length, true);
  if (manifestEnd > file.size) throw new Error(INCOMPLETE_MESSAGE);

  const manifestText = await file.slice(HEADER_BYTES, manifestEnd).text();
  let manifest: Record<string, unknown>;
  try {
    manifest = asRecord(JSON.parse(manifestText));
  } catch {
    throw new Error(DAMAGED_MESSAGE);
  }
  if (typeof manifest.version !== "number") throw new Error(DAMAGED_MESSAGE);
  if (manifest.version > FILE_VERSION) {
    throw new Error("This file was made with a newer version of Lumen. Update Lumen on this computer first.");
  }

  const backgrounds: LineupFileBackground[] = [];
  let offset = manifestEnd;
  for (const rawBackground of asArray(manifest.backgrounds)) {
    const record = asRecord(rawBackground);
    const size = asNumber(record.size, -1);
    if (size < 0) throw new Error(DAMAGED_MESSAGE);
    if (offset + size > file.size) throw new Error(INCOMPLETE_MESSAGE);
    const background = cleanBackground(record, file.slice(offset, offset + size));
    if (background) backgrounds.push(background);
    offset += size;
  }

  const lineups = asArray(manifest.lineups).flatMap(cleanLineup);
  // Files from before sermons existed have none.
  const sermons = asArray(manifest.sermons).flatMap(cleanSermon);
  const songTemplates = asArray(manifest.songTemplates).flatMap((value) => cleanUserTemplate(value) ?? []);
  const sermonTemplates = asArray(manifest.sermonTemplates).flatMap((value) => cleanSermonTemplate(value) ?? []);
  const found: Record<FileKind, boolean> = {
    lineup: lineups.length > 0, sermon: sermons.length > 0, template: songTemplates.length > 0, sermonTemplate: sermonTemplates.length > 0,
  };
  if (!found[kind]) {
    const otherKind = (Object.keys(found) as FileKind[]).find((candidate) => found[candidate]);
    throw new Error(otherKind ? IMPORT_PLACES[otherKind] : EMPTY_MESSAGES[kind]);
  }
  return {
    ...(songTemplates.length > 0 ? { songTemplates } : {}),
    ...(sermonTemplates.length > 0 ? { sermonTemplates } : {}),
    lineups,
    songs: asArray(manifest.songs).flatMap(cleanSong),
    sermons,
    looks: cleanLooks(asRecord(manifest.looks), lineups),
    backgrounds,
  };
}

// ---- Cleaning: rebuilds every value field by field, so a bad file can't save data the app would crash on ----

const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/i;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function cleanVideoPlayback(value: unknown): VideoPlayback {
  const record = asRecord(value);
  return { loop: record.loop === true, sound: record.sound === true, ...(typeof record.autoStart === "boolean" ? { autoStart: record.autoStart } : {}) };
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asId(value: unknown): string | null {
  return typeof value === "string" && SAFE_ID.test(value) ? value : null;
}

// The desktop app names the saved file after the id and mimeType, so both must be plain.
function cleanBackground(record: Record<string, unknown>, data: Blob): LineupFileBackground | null {
  const id = asId(record.id);
  const mimeType = asText(record.mimeType);
  const mediaType = /^(image|video)\/[a-z0-9.+-]+$/.exec(mimeType)?.[1];
  if (!id || (mediaType !== "image" && mediaType !== "video")) return null;
  const framing = asRecord(record.framing);
  return {
    id, name: asText(record.name) || "Background", mediaType, mimeType, data,
    ...(record.forSlide === true ? { forSlide: true } : {}),
    ...(record.framing ? {
      framing: {
        zoom: asNumber(framing.zoom, 1), x: asNumber(framing.x, 0), y: asNumber(framing.y, 0),
        ...(framing.auto === true ? { auto: true } : {}),
      },
    } : {}),
    ...(asNumber(record.dim, 0) > 0 ? { dim: Math.min(1, asNumber(record.dim, 0)) } : {}),
  };
}

function cleanHighlight(value: unknown): HighlightRange[] {
  const { start, end, color } = asRecord(value);
  if (typeof start !== "number" || typeof end !== "number" || typeof color !== "string") return [];
  return [{ start, end, color }];
}

function cleanChord(value: unknown): ChordMark[] {
  const { at, chord } = asRecord(value);
  return typeof at === "number" && typeof chord === "string" ? [{ at, chord }] : [];
}

const clampPercent = (value: unknown, fallback: number) => Math.min(100, Math.max(0, asNumber(value, fallback)));

function cleanTextBox(value: unknown): SlideTextBox[] {
  const record = asRecord(value);
  const id = asId(record.id);
  if (!id) return [];
  const align = record.align === "left" || record.align === "right" || record.align === "justify" ? record.align : "center";
  const text = asText(record.text);
  const runs = cleanRuns(record.runs, text.length);
  const paragraphs = cleanParagraphs(record.paragraphs, text.split("\n").length);
  const direction = record.textDirection === "rotate90" || record.textDirection === "rotate270" || record.textDirection === "stacked" ? record.textDirection : undefined;
  // Checked by shape only; a font this version doesn't know falls back to the lyric font when shown.
  const font = /^[a-z]{1,20}$/.test(asText(record.font)) ? (asText(record.font) as LyricFontId) : undefined;
  return [{
    id, text,
    x: clampPercent(record.x, 10), y: clampPercent(record.y, 38), w: clampPercent(record.w, 80), h: clampPercent(record.h, 24),
    fontSize: Math.min(40, Math.max(1, asNumber(record.fontSize, 8))), align,
    color: /^#[0-9a-f]{6}$/i.test(asText(record.color)) ? asText(record.color) : "#ffffff",
    ...(record.bold === true ? { bold: true } : {}),
    ...(record.italic === true ? { italic: true } : {}),
    ...(record.underline === true ? { underline: true } : {}),
    ...(record.strike === true ? { strike: true } : {}),
    ...(record.shadow === true ? { shadow: true } : {}),
    ...(typeof record.spacing === "number" && Number.isFinite(record.spacing) && record.spacing !== 0 ? { spacing: Math.min(30, Math.max(-10, record.spacing)) } : {}),
    ...(runs ? { runs } : {}),
    ...(paragraphs ? { paragraphs } : {}),
    ...(record.columns === 2 || record.columns === 3 ? { columns: record.columns } : {}),
    ...(direction ? { textDirection: direction } : {}),
    ...(font ? { font } : {}),
    ...(record.verticalAlign === "top" || record.verticalAlign === "middle" || record.verticalAlign === "bottom" ? { verticalAlign: record.verticalAlign } : {}),
    ...(asText(record.placeholder) ? { placeholder: asText(record.placeholder).slice(0, 80) } : {}),
    ...(isTextAnimation(record.animation) ? { animation: record.animation } : {}),
    ...(record.appearOnNext === true ? { appearOnNext: true } : {}),
    ...cleanShape(record),
    ...(typeof record.groupId === "string" && SAFE_ID.test(record.groupId) ? { groupId: record.groupId } : {}),
  }];
}

const SHAPE_IDS = new Set(SHAPES.map((shape) => shape.id));
const asColor = (value: unknown) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined);

// A box's shape, fill, outline, effect, flips and table cells, keeping only valid values.
function cleanShape(record: Record<string, unknown>): Partial<SlideTextBox> {
  const shape = SHAPE_IDS.has(record.shape as SlideShape) ? (record.shape as SlideShape) : undefined;
  const fill = asColor(record.fill);
  const outlineColor = asColor(record.outlineColor);
  const dash = record.outlineDash === "dash" || record.outlineDash === "dot" ? record.outlineDash : undefined;
  const effect = record.effect === "shadow" || record.effect === "glow" || record.effect === "soft" ? record.effect : undefined;
  const table = asArray(record.table).slice(0, 20).map((row) => asArray(row).slice(0, 20).map((cell) => asText(cell).slice(0, 2000)));
  return {
    ...(shape ? { shape } : {}),
    ...(fill ? { fill } : {}),
    ...(outlineColor ? { outlineColor } : {}),
    ...(outlineColor || typeof record.outlineWidth === "number" ? { outlineWidth: Math.min(20, Math.max(0.25, asNumber(record.outlineWidth, 1))) } : {}),
    ...(dash ? { outlineDash: dash } : {}),
    ...(effect ? { effect } : {}),
    ...(asId(record.image) ? { image: asId(record.image)! } : {}),
    ...(asId(record.image) && record.videoPlayback ? { videoPlayback: cleanVideoPlayback(record.videoPlayback) } : {}),
    ...(record.flipH === true ? { flipH: true } : {}),
    ...(record.flipV === true ? { flipV: true } : {}),
    ...(table.length > 0 && table[0].length > 0 ? cleanTable(record, table.map((row) => Array.from({ length: table[0].length }, (_cell, index) => row[index] ?? ""))) : {}),
    ...(typeof record.rotation === "number" && Number.isFinite(record.rotation) && record.rotation % 360 !== 0
      ? { rotation: Math.round(((record.rotation % 360) + 360) % 360) } : {}),
  };
}

const TABLE_OPTION_IDS: (keyof TableOptions)[] = ["header", "total", "bandedRows", "firstColumn", "lastColumn", "bandedColumns"];

// A table's cells with its style, sizes and shading, each kept only when it fits the table.
function cleanTable(record: Record<string, unknown>, table: string[][]): Partial<SlideTextBox> {
  const options = asRecord(record.tableOptions);
  const shares = (value: unknown, count: number) => {
    const list = asArray(value).map((share) => asNumber(share, 0));
    return list.length === count && list.every((share) => share > 0) ? list : undefined;
  };
  const columnWidths = shares(record.columnWidths, table[0].length);
  const rowHeights = shares(record.rowHeights, table.length);
  const cellFills = table.map((row, rowIndex) => row.map((_cell, columnIndex) => asColor(asArray(asArray(record.cellFills)[rowIndex])[columnIndex]) ?? ""));
  const cellStyles = table.map((row, rowIndex) => row.map((_cell, columnIndex) => cleanCellStyle(asArray(asArray(record.cellStyles)[rowIndex])[columnIndex])));
  const cellRuns = table.map((row, rowIndex) => row.map((cell, columnIndex) => cleanRuns(asArray(asArray(record.cellRuns)[rowIndex])[columnIndex], cell.length) ?? []));
  const look = record.tableLook === "light" || record.tableLook === "medium" || record.tableLook === "dark" ? record.tableLook : undefined;
  const borders = ["all", "outside", "inside", "horizontal", "none"].includes(asText(record.tableBorders)) ? (record.tableBorders as TableBorders) : undefined;
  return {
    table,
    ...(record.tableOptions ? { tableOptions: Object.fromEntries(TABLE_OPTION_IDS.map((id) => [id, options[id] === true])) as TableOptions } : {}),
    ...(look ? { tableLook: look } : {}),
    ...(borders ? { tableBorders: borders } : {}),
    ...(columnWidths ? { columnWidths } : {}),
    ...(rowHeights ? { rowHeights } : {}),
    ...(cellFills.some((row) => row.some(Boolean)) ? { cellFills } : {}),
    ...(cellStyles.some((row) => row.some((style) => Object.keys(style).length > 0)) ? { cellStyles } : {}),
    ...(cellRuns.some((row) => row.some((runs) => runs.length > 0)) ? { cellRuns } : {}),
    ...cleanMerges(record.merges, table.length, table[0].length),
  };
}

// One table cell's own text format, keeping only valid values.
function cleanCellStyle(value: unknown): CellStyle {
  const record = asRecord(value);
  const color = asColor(record.color);
  return {
    ...(record.align === "left" || record.align === "center" || record.align === "right" || record.align === "justify" ? { align: record.align } : {}),
    ...(record.verticalAlign === "top" || record.verticalAlign === "middle" || record.verticalAlign === "bottom" ? { verticalAlign: record.verticalAlign } : {}),
    ...(typeof record.bold === "boolean" ? { bold: record.bold } : {}),
    ...(typeof record.italic === "boolean" ? { italic: record.italic } : {}),
    ...(typeof record.underline === "boolean" ? { underline: record.underline } : {}),
    ...(typeof record.strike === "boolean" ? { strike: record.strike } : {}),
    ...(typeof record.shadow === "boolean" ? { shadow: record.shadow } : {}),
    ...(typeof record.spacing === "number" && Number.isFinite(record.spacing) ? { spacing: Math.min(30, Math.max(-10, record.spacing)) } : {}),
    ...(color ? { color } : {}),
    ...(typeof record.fontSize === "number" && Number.isFinite(record.fontSize) ? { fontSize: Math.min(40, Math.max(1, record.fontSize)) } : {}),
    ...(/^[a-z]{1,20}$/.test(asText(record.font)) ? { font: asText(record.font) as LyricFontId } : {}),
  };
}

// Merged cells that fit the table and don't overlap one another.
function cleanMerges(value: unknown, rows: number, columns: number): { merges?: CellMerge[] } {
  const merges: CellMerge[] = [];
  for (const entry of asArray(value)) {
    const record = asRecord(entry);
    const merge = {
      row: Math.floor(asNumber(record.row, -1)), column: Math.floor(asNumber(record.column, -1)),
      rows: Math.floor(asNumber(record.rows, 0)), columns: Math.floor(asNumber(record.columns, 0)),
    };
    const fits = merge.row >= 0 && merge.column >= 0 && merge.rows >= 1 && merge.columns >= 1 && merge.rows * merge.columns > 1
      && merge.row + merge.rows <= rows && merge.column + merge.columns <= columns;
    const clashes = merges.some((other) => merge.row < other.row + other.rows && other.row < merge.row + merge.rows
      && merge.column < other.column + other.columns && other.column < merge.column + merge.columns);
    if (fits && !clashes) merges.push(merge);
  }
  return merges.length > 0 ? { merges } : {};
}

function cleanSection(value: unknown): Section {
  const record = asRecord(value);
  const lines = asArray(record.lines).map(asText);
  const lineHighlights = asArray(record.lineHighlights);
  const lineChords = asArray(record.lineChords);
  const lookId = asId(record.lookId);
  const textBoxes = asArray(record.textBoxes).flatMap(cleanTextBox);
  return {
    label: asText(record.label),
    lines,
    ...(lineHighlights.length > 0 ? { lineHighlights: lines.map((_line, index) => asArray(lineHighlights[index]).flatMap(cleanHighlight)) } : {}),
    ...(lineChords.length > 0 ? { lineChords: lines.map((_line, index) => asArray(lineChords[index]).flatMap(cleanChord)) } : {}),
    ...(record.note ? { note: asText(record.note) } : {}),
    ...(lookId ? { lookId } : {}),
    ...(record.caption ? { caption: asText(record.caption) } : {}),
    ...(textBoxes.length > 0 ? { textBoxes } : {}),
    ...(textBoxes.length > 0 && Array.isArray(record.animations)
      ? { animations: cleanAnimations(record.animations, textBoxes.map((box) => box.id)) } : {}),
    ...(record.videoPlayback ? { videoPlayback: cleanVideoPlayback(record.videoPlayback) } : {}),
    ...(typeof record.backgroundDim === "number" && Number.isFinite(record.backgroundDim)
      ? { backgroundDim: Math.round(Math.min(1, Math.max(0, record.backgroundDim)) * 100) / 100 } : {}),
    ...cleanTransition(record.transition),
    ...(typeof record.colorScheme === "string" && /^[a-zA-Z]{1,30}$/.test(record.colorScheme) ? { colorScheme: record.colorScheme } : {}),
  };
}

function cleanTransition(value: unknown): { transition?: SlideTransition } {
  const record = asRecord(value);
  const type = record.type as SlideTransition["type"];
  if (!(TRANSITION_TYPES as readonly string[]).includes(type)) return {};
  return { transition: { type, durationMs: Math.round(Math.min(2000, Math.max(80, asNumber(record.durationMs, 375)))) } };
}

function withSongStyle(value: unknown): { style?: SongStyle } {
  const style = cleanSongStyle(value);
  return style ? { style } : {};
}

function cleanSong(value: unknown): Song[] {
  const record = asRecord(value);
  const id = asId(record.id);
  const sections = asArray(record.sections).map(cleanSection);
  if (!id || sections.length === 0) return [];
  return [{
    id, title: asText(record.title) || "Untitled", artist: asText(record.artist), key: asText(record.key), bpm: asText(record.bpm),
    cat: asText(record.cat), tags: asArray(record.tags).map(asText).filter(Boolean), ccli: asText(record.ccli),
    fav: false, when: "Just added", sections, ...withSongStyle(record.style),
  }];
}

const SLIDE_FITS: SlideFit[] = ["fit", "fill", "stretch"];

function cleanSermon(value: unknown): Sermon[] {
  const record = asRecord(value);
  const id = asId(record.id);
  const sections = asArray(record.sections).map(cleanSection);
  if (!id || !isSermonSongId(id) || sections.length === 0) return [];
  const date = asText(record.date);
  return [{
    id, title: asText(record.title) || "Untitled sermon", preacher: asText(record.preacher),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "", series: asText(record.series), sections, updatedAt: Date.now(),
    ...(SLIDE_FITS.includes(record.slideFit as SlideFit) ? { slideFit: record.slideFit as SlideFit } : {}),
    ...(asText(record.templateId) ? { templateId: asText(record.templateId) } : {}),
  }];
}

// One saved sermon template's name, slides and slide size; null when it isn't one.
export function cleanSermonTemplate(value: unknown): UserSermonTemplate | null {
  const record = asRecord(value);
  const id = asId(record.id);
  const sections = asArray(record.sections).map(cleanSection);
  if (!id || sections.length === 0) return null;
  return {
    id, name: asText(record.name).trim().slice(0, TEMPLATE_NAME_MAX_LENGTH) || "My template", sections,
    ...(SLIDE_FITS.includes(record.slideFit as SlideFit) ? { slideFit: record.slideFit as SlideFit } : {}),
  };
}

function cleanItem(value: unknown): LineupItem {
  const record = asRecord(value);
  if (record.type === "scripture") {
    return {
      type: "scripture", reference: asText(record.reference), translation: asText(record.translation),
      verses: asArray(record.verses).map(asRecord).map((verse) => ({ label: asText(verse.label), text: asText(verse.text) })),
    };
  }
  const slideNames = asArray(record.slideNames).map(asText);
  return {
    type: "standby", slideCount: Math.min(500, Math.max(1, Math.floor(asNumber(record.slideCount, 1)))),
    ...(record.name ? { name: asText(record.name) } : {}),
    ...(slideNames.some(Boolean) ? { slideNames } : {}),
  };
}

function cleanEntry(value: unknown): LineupEntry[] {
  const record = asRecord(value);
  const id = asId(record.id);
  if (!id) return [];
  if (record.item) return [{ id, songId: lineupItemSongId(id), item: cleanItem(record.item) }];
  if (typeof record.heading === "string") {
    return [{ id, songId: lineupHeadingSongId(id), heading: asText(record.heading).slice(0, LINEUP_HEADING_MAX_LENGTH) || "Section" }];
  }
  const songId = asId(record.songId);
  return songId ? [{ id, songId }] : [];
}

function cleanLineup(value: unknown): Lineup[] {
  const record = asRecord(value);
  const id = asId(record.id);
  const date = asText(record.date);
  return id ? [{
    id, name: asText(record.name) || "Untitled lineup", entries: asArray(record.entries).flatMap(cleanEntry),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(date) ? { date } : {}),
  }] : [];
}

function cleanLooks(rawLooks: Record<string, unknown>, lineups: Lineup[]): LineupLooks {
  return Object.fromEntries(lineups.map((lineup) => {
    const rawEntryLooks = asRecord(rawLooks[lineup.id]);
    return [lineup.id, Object.fromEntries(lineup.entries.map((entry) => [entry.id, asArray(rawEntryLooks[entry.id]).map(asId)]))];
  }));
}
