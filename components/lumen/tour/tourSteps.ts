import type { TourMode } from "../data";

// What the tour needs to know about the app to decide which steps apply.
export type TourContext = {
  hasBibleTranslations: boolean;
  // Whether at least two translations are downloaded, for gating the Compare steps.
  hasMultipleBibleTranslations: boolean;
};

// Where a step's target element lives; the tour opens the surface to step onto it and closes it to step off.
export type TourSurface = "page" | "bibleTranslations" | "songEditor";

// A single step in a tour sequence.
export type TourStep = {
  target: string;
  title: string;
  body: string;
  // Surface the tour opens when it steps onto this step; defaults to "page".
  surface?: TourSurface;
  // Omits this step from the sequence when it returns false.
  when?: (context: TourContext) => boolean;
};

const hasTranslations = (context: TourContext) => context.hasBibleTranslations;
const needsTranslation = (context: TourContext) => !context.hasBibleTranslations;
const hasMultipleTranslations = (context: TourContext) => context.hasMultipleBibleTranslations;

export function stepSurface(step: TourStep): TourSurface {
  return step.surface ?? "page";
}

// Tour step sequences per mode; `target` matches a data-tour attribute in the tree.
const ALL_STEPS: Record<TourMode, TourStep[]> = {
  songs: [
    { target: "search", title: "Find a song fast", body: "Search by title, artist, tag, or lyrics — or Ctrl+K for search across everything (songs, Bible books, lineups)." },
    { target: "upload", title: "Add your own songs", body: "Songs are added from their lyrics — no special file format needed. Next opens the editor." },
    {
      target: "song-editor-fields",
      surface: "songEditor",
      title: "Describe the song",
      body: "Title is the only one that's required. Key and BPM show on the operator screen while the song is live; tags feed the library filters.",
    },
    {
      target: "song-editor-lyrics",
      surface: "songEditor",
      title: "Paste the lyrics",
      body: "A section name on its own line — “Verse 1”, “Chorus” — starts a new section, and a blank line starts a new slide. Pasting a whole song usually needs no cleanup.",
    },
    {
      target: "song-editor-save",
      surface: "songEditor",
      title: "Add it to the library",
      body: "Saves the song and its slides. Everything here stays editable afterwards, so a rough first pass is fine.",
    },
    { target: "present", title: "Go live", body: "Present (or F5) sends the current slide to the audience — a second monitor if one's connected, otherwise fullscreen." },
  ],
  // Two paths depending on whether a translation is already imported when the tour starts.
  bible: [
    // --- Empty library: get a translation in. ---
    {
      target: "bible-import",
      title: "Import a translation",
      body: "This app doesn't bundle any Bible text — every translation is a file you download once and import. Next opens the translations panel.",
      when: needsTranslation,
    },
    // Inside the panel: where translations come from, then how to import one.
    {
      target: "bible-panel-downloads",
      surface: "bibleTranslations",
      title: "Where translations come from",
      body: "Get more translations opens the Lumen downloads page in your browser, listing every version available.",
      when: needsTranslation,
    },
    {
      target: "bible-panel-import",
      surface: "bibleTranslations",
      title: "Adding one to the app",
      body: "Import translation reads a translation file you've downloaded and adds it to your library, ready to present from.",
      when: needsTranslation,
    },
    // --- Translation already installed: presenting from it. ---
    {
      target: "bible-version",
      title: "Pick a translation",
      body: "Every version you've imported shows here, grouped by language. Switching keeps your place — the same passage, in the new wording.",
      when: hasTranslations,
    },
    {
      target: "bible-nav",
      title: "Pick a book, chapter, and verse",
      body: "Books on the left; pick a chapter, then a verse number — ← goes back to chapters. Each verse is its own slide, and the arrow keys step through on their own. Typing a reference in the search box — “John 3:16” — jumps straight there.",
      when: hasTranslations,
    },
    // --- Comparing translations: only offered once there are two to compare. ---
    {
      target: "bible-compare-versions",
      title: "Compare two translations",
      body: "The first dropdown shows your current version; the second — Compare with… — picks the translation to set beside it. Once both are chosen, that verse's text renders in both wordings, side by side.",
      when: hasMultipleTranslations,
    },
    { target: "present", title: "Send it live", body: "Present (or F5) puts the current verse on the audience display — a second monitor if one's connected, otherwise fullscreen." },
  ],
  lineups: [
    {
      target: "lineup-new",
      title: "Build a lineup",
      body: "New lineup starts one named after the coming Sunday and opens the builder: your songs, sermons and Bible readings on the left, the running order on the right. Click to add, drag to place, and add headings like “Worship” or “Word”. Press Save when you're done.",
    },
    { target: "present", title: "Go live", body: "Activate a lineup, pick a song, and hit Present (or F5) to send it to the audience display." },
  ],
};

// Returns the steps that apply for this mode given the current context.
export function tourStepsFor(mode: TourMode, context: TourContext): TourStep[] {
  return ALL_STEPS[mode].filter((step) => !step.when || step.when(context));
}
