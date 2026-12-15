import type { Section } from "../data";
import {
  chordsFromChordLine, hasChords, isChordOnlyLine, lineWithInlineChords, parseInlineChords, type ChordMark,
} from "./chords.ts";

export type ParsedSong = {
  title: string;
  artist: string;
  key: string;
  bpm: string;
  cat: string;
  tags: string[];
  ccli?: string;
  sections: Section[];
};

const SECTION_LABEL_WORDS = [
  "Verse", "Chorus", "Pre-Chorus", "Bridge", "Intro", "Outro", "Tag", "Interlude", "Refrain", "Ending",
];
// Other spellings and Spanish section words, accepted when typing but saved as the English label.
const SECTION_LABEL_ALIASES: Record<string, string> = {
  "pre chorus": "Pre-Chorus", prechorus: "Pre-Chorus", verso: "Verse", coro: "Chorus", puente: "Bridge",
};
const SECTION_LABEL_PATTERN = new RegExp(
  "^(" + [...SECTION_LABEL_WORDS, ...Object.keys(SECTION_LABEL_ALIASES)].map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s*(\\d+)?$",
  "i"
);

// The section a line names, like "Chorus", "[Verse 2]", "(Bridge)" or "Pre-Chorus:"; null for any other line.
export function sectionLabelOf(line: string): string | null {
  const unwrapped = line.trim().replace(/^[[({]\s*(.*?)\s*[\])}]$/, "$1").replace(/\s*:$/, "");
  const match = unwrapped.match(SECTION_LABEL_PATTERN);
  return match ? normalizeSectionLabel(match[1], match[2]) : null;
}

function normalizeSectionLabel(word: string, number?: string): string {
  const canonical = SECTION_LABEL_ALIASES[word.toLowerCase()]
    || SECTION_LABEL_WORDS.find((candidate) => candidate.toLowerCase() === word.toLowerCase())
    || word;
  return number ? canonical + " " + number : canonical;
}

// A recognized label starts a new section; a blank line starts a new slide within it.
// Chords may be written inline ("[G]Amazing") or on their own line above the lyric.
export function parseLyricsBlock(rawText: string): Section[] {
  const rawLines = rawText.replace(/\r\n/g, "\n").split("\n");
  const sections: Section[] = [];
  let label: string | null = null;
  let autoVerseCount = 0;
  let current: string[] = [];
  let currentChords: ChordMark[][] = [];

  const flush = () => {
    if (current.length === 0) return;
    const sectionLabel = label === null ? "Verse " + (autoVerseCount += 1) : label;
    sections.push(hasChords(currentChords)
      ? { label: sectionLabel, lines: current, lineChords: currentChords }
      : { label: sectionLabel, lines: current });
    current = [];
    currentChords = [];
  };

  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex += 1) {
    const rawLine = rawLines[lineIndex].trimEnd();
    const line = rawLine.trim();
    const sectionLabel = sectionLabelOf(line);
    if (sectionLabel) {
      flush();
      label = sectionLabel;
      continue;
    }
    if (line === "") {
      flush();
      continue;
    }
    if (isChordOnlyLine(line)) {
      const nextRaw = (rawLines[lineIndex + 1] ?? "").trimEnd();
      const nextLine = nextRaw.trim();
      const lyricFollows = nextLine !== "" && !sectionLabelOf(nextLine) && !isChordOnlyLine(nextLine)
        && parseInlineChords(nextLine).chords.length === 0;
      if (lyricFollows) {
        const indent = nextRaw.length - nextRaw.trimStart().length;
        current.push(nextLine);
        currentChords.push(chordsFromChordLine(rawLine, indent));
        lineIndex += 1;
        continue;
      }
      const leading = rawLine.length - rawLine.trimStart().length;
      current.push("");
      currentChords.push(chordsFromChordLine(rawLine, leading));
      continue;
    }
    const inline = parseInlineChords(line);
    current.push(inline.text);
    currentChords.push(inline.chords);
  }
  flush();

  return sections.length ? sections : [{ label: "Verse 1", lines: [""] }];
}

export const MAX_SLIDE_LINES = 12;

// Says which slides have too many lines to fit on screen; "" when every slide fits.
export function longSlideNotice(sections: Section[]): string {
  const long = sections.filter((section) => section.lines.length > MAX_SLIDE_LINES);
  if (long.length === 0) return "";
  const which = long.length === 1
    ? long[0].label + " has " + long[0].lines.length + " lines on one slide"
    : long.length + " slides have more than " + MAX_SLIDE_LINES + " lines";
  return which + ", too many to fit on the screen. Leave a blank line where each new slide should start.";
}

// Reverse of parseLyricsBlock, for pre-filling the textarea from an existing Song's sections.
export function sectionsToText(sections: Section[]): string {
  const blocks: string[] = [];
  let index = 0;
  while (index < sections.length) {
    const label = sections[index].label;
    const slides: string[] = [];
    while (index < sections.length && sections[index].label === label) {
      const section = sections[index];
      slides.push(section.lines.map((line, lineIndex) => lineWithInlineChords(line, section.lineChords?.[lineIndex])).join("\n"));
      index += 1;
    }
    blocks.push(label + "\n" + slides.join("\n\n"));
  }
  return blocks.join("\n\n");
}

export type SongMetadataHeader = {
  title: string;
  artist: string;
  key: string;
  bpm: string;
  cat: string;
  tags: string[];
  ccli: string;
  body: string;
};

// Extracts leading "Key: value" lines and returns the rest as raw body text.
export function extractMetadataHeader(raw: string): SongMetadataHeader {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const meta: Record<string, string> = {};
  let bodyStart = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "") { bodyStart += 1; continue; }
    const match = line.match(/^([A-Za-z ]+):\s*(.*)$/);
    if (!match) break;
    meta[match[1].trim().toLowerCase()] = match[2].trim();
    bodyStart += 1;
  }
  return {
    title: meta.title || "",
    artist: meta.artist || "",
    key: meta.key || "",
    bpm: meta.bpm || "",
    cat: meta.category || meta.cat || "",
    tags: meta.tags ? meta.tags.split(",").map((tag) => tag.trim()).filter(Boolean) : [],
    ccli: meta.ccli || "",
    body: lines.slice(bodyStart).join("\n"),
  };
}
