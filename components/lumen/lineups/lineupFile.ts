import type { HighlightRange, Lineup, LineupEntry, LineupItem, Section, Song } from "../data";
import type { BackgroundFraming } from "../presentation/backgroundFraming";
import type { ChordMark } from "../song/chords";
import { lineupItemSongId } from "../song/lineupItems.ts";

// A .lumen file: 8-byte marker, 4-byte manifest length, JSON manifest, then each background's bytes in manifest order.
export const LINEUP_FILE_EXTENSION = ".lumen";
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
  data: Blob;
};

export type LineupFileContents = {
  lineups: Lineup[];
  songs: Song[];
  looks: LineupLooks;
  backgrounds: LineupFileBackground[];
};

export function encodeLineupFile(contents: LineupFileContents): Blob {
  const manifest = new TextEncoder().encode(JSON.stringify({
    version: FILE_VERSION,
    lineups: contents.lineups,
    songs: contents.songs,
    looks: contents.looks,
    backgrounds: contents.backgrounds.map(({ data, ...background }) => ({ ...background, size: data.size })),
  }));
  const manifestLength = new ArrayBuffer(4);
  new DataView(manifestLength).setUint32(0, manifest.byteLength, true);
  return new Blob(
    [FILE_MARKER, manifestLength, manifest, ...contents.backgrounds.map((background) => background.data)],
    { type: "application/octet-stream" }
  );
}

// Reads and cleans a .lumen file; throws an Error with a message fit to show the user.
export async function decodeLineupFile(file: Blob): Promise<LineupFileContents> {
  const header = await file.slice(0, HEADER_BYTES).arrayBuffer();
  const marker = new TextDecoder().decode(header.slice(0, FILE_MARKER.length));
  if (header.byteLength < HEADER_BYTES || marker !== FILE_MARKER) throw new Error("This isn't a Lumen lineup file.");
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
  if (lineups.length === 0) throw new Error("This file has no lineups in it.");
  return {
    lineups,
    songs: asArray(manifest.songs).flatMap(cleanSong),
    looks: cleanLooks(asRecord(manifest.looks), lineups),
    backgrounds,
  };
}

// ---- Cleaning: rebuilds every value field by field, so a bad file can't save data the app would crash on ----

const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/i;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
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

function cleanSection(value: unknown): Section {
  const record = asRecord(value);
  const lines = asArray(record.lines).map(asText);
  const lineHighlights = asArray(record.lineHighlights);
  const lineChords = asArray(record.lineChords);
  const lookId = asId(record.lookId);
  return {
    label: asText(record.label),
    lines,
    ...(lineHighlights.length > 0 ? { lineHighlights: lines.map((_line, index) => asArray(lineHighlights[index]).flatMap(cleanHighlight)) } : {}),
    ...(lineChords.length > 0 ? { lineChords: lines.map((_line, index) => asArray(lineChords[index]).flatMap(cleanChord)) } : {}),
    ...(record.note ? { note: asText(record.note) } : {}),
    ...(lookId ? { lookId } : {}),
  };
}

function cleanSong(value: unknown): Song[] {
  const record = asRecord(value);
  const id = asId(record.id);
  const sections = asArray(record.sections).map(cleanSection);
  if (!id || sections.length === 0) return [];
  return [{
    id, title: asText(record.title) || "Untitled", artist: asText(record.artist), key: asText(record.key), bpm: asText(record.bpm),
    cat: asText(record.cat), tags: asArray(record.tags).map(asText).filter(Boolean), ccli: asText(record.ccli),
    fav: false, when: "Just added", sections,
  }];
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
  const songId = asId(record.songId);
  return songId ? [{ id, songId }] : [];
}

function cleanLineup(value: unknown): Lineup[] {
  const record = asRecord(value);
  const id = asId(record.id);
  return id ? [{ id, name: asText(record.name) || "Untitled lineup", entries: asArray(record.entries).flatMap(cleanEntry) }] : [];
}

function cleanLooks(rawLooks: Record<string, unknown>, lineups: Lineup[]): LineupLooks {
  return Object.fromEntries(lineups.map((lineup) => {
    const rawEntryLooks = asRecord(rawLooks[lineup.id]);
    return [lineup.id, Object.fromEntries(lineup.entries.map((entry) => [entry.id, asArray(rawEntryLooks[entry.id]).map(asId)]))];
  }));
}
