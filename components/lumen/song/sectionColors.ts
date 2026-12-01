// Song-section types, matched on the label's leading word (so "Verse 1" and "Verse 2" are one type).
const SECTION_TYPES: { name: string; words: string[]; color: string }[] = [
  { name: "Pre-Chorus", words: ["pre-chorus", "prechorus"], color: "#2dd4bf" },
  { name: "Verse", words: ["verse", "verso"], color: "#60a5fa" },
  { name: "Chorus", words: ["chorus", "coro", "refrain"], color: "#f59e0b" },
  { name: "Bridge", words: ["bridge", "puente"], color: "#f472b6" },
  { name: "Intro", words: ["intro"], color: "#a3e635" },
  { name: "Outro", words: ["outro", "ending"], color: "#fb7185" },
  { name: "Tag", words: ["tag"], color: "#c084fc" },
  { name: "Interlude", words: ["interlude", "instrumental"], color: "#94a3b8" },
];

function findSectionType(label: string) {
  const leadingWord = label.trim().toLowerCase().split(/\s+/)[0] ?? "";
  return SECTION_TYPES.find((entry) => entry.words.includes(leadingWord));
}

export function sectionColor(label: string): string | null {
  return findSectionType(label)?.color ?? null;
}

// The section's type name ("Verse 2" → "Verse"); unrecognized labels are returned unchanged.
export function sectionTypeName(label: string): string {
  return findSectionType(label)?.name ?? label;
}
