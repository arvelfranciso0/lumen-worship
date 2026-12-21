import type { BuilderReturn } from "./lineups/builderReturn";
import type { SermonEdits } from "./sermons/sermonEdits";
import {
  DEFAULT_LAYOUT_SIZES, DEFAULT_LAYOUT_VISIBILITY, DEFAULT_LYRIC_FONT, DEFAULT_LYRIC_STYLE, DEFAULT_TRANSLATION,
  type CustomBackground, type DownloadedBibleTranslation, type HighlightRange,
  type LayoutSizes, type LayoutVisibility, type Lineup, type LineupEntry, type LiveHighlightSelection, type LyricFontId,
  type LyricStyle, type Section, type Sermon, type SlideAnimation, type SongStyle, type SlideTextBox, type SlideTransition, type Song, type TourMode, type VideoPlayback, type TourSeenFlags,
} from "./data";
import type { LineupFileContents } from "./lineups/lineupFile";
import type { LineupDraft } from "./lineups/lineupEdits";
import type { SlideGrouping } from "./song/slideGrouping";
import type { ChordMark } from "./song/chords";
import type { StageScreen } from "./stage/stageLayout";
import { DEFAULT_TIMER_MS, idleTimer, type StageTimer } from "./stage/stageTimer";
import type { AudienceLayers } from "./electron-bridges/electronDisplay";
import type { BackgroundFraming } from "./presentation/backgroundFraming";
import type { SlideTextLayout } from "./presentation/stage";
import { DEFAULT_BIBLE_DESIGN, type BibleDesign } from "./bible/bibleDesign";
import type { UserSongTemplate } from "./song/userTemplates";
import type { UserSermonTemplate } from "./sermons/userSermonTemplates";
import { DEFAULT_REMOTE_PERMISSIONS, type RemotePermission } from "./electron-bridges/electronRemote";

export type Mode = "songs" | "bible" | "lineups";

// Sidebar tabs: every mode, plus the sermon library (whose sermons go live in "songs" mode).
export type SidebarTab = Mode | "sermons";

// An item opened in a sidebar tab to look at; it goes on screen only when one of its slides is clicked.
// slideIndex marks the slide it was opened at (a search hit or a typed verse), where Go live starts.
export type ViewTarget =
  | { kind: "song"; songId: string; lineupId?: string; entryId?: string; slideIndex?: number }
  | { kind: "bible"; book: string; chapter: number; slideIndex?: number };

export type SermonRibbonTab = "file" | "templates" | "home" | "insert" | "design" | "transitions" | "animations" | "slideShow" | "playback" | "tableDesign" | "tableLayout";

export type ConfirmDialogState = {
  title: string;
  body?: string;
  danger?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
  // Focuses Cancel, for a dialog that opens on its own and could catch a stray key.
  focusCancel?: boolean;
  onConfirm: () => void;
};

// The lineup entry that background edits on the current song apply to.
export type LineupScope = { lineupId: string; entryId: string };

const TOUR_SEEN_DEFAULT: TourSeenFlags = { songs: false, bible: false, lineups: false };

// The song editor's tabs: Lyrics and Chords, plus the slide editor's own tabs.
export type SongEditorTab = "templates" | "lyrics" | "home" | "insert" | "design" | "transitions" | "animations" | "playback" | "chords";

// The key LumenState.reveal uses for one slide of one song.
export const revealKeyOf = (songId: string, slideIndex: number) => songId + "|" + slideIndex;

export type LumenState = {
  query: string;
  chip: string;
  sort: string;
  songId: string;
  idx: number;
  favs: Record<string, boolean>;
  // No longer read: songs without a design of their own show black, or white in the light theme.
  look: string;
  // Background behind Bible verses; null is the default (black, or white in the light theme).
  bibleLookId: string | null;
  // Font, size, color, alignment, reference and verse numbers of every Bible verse.
  bibleDesign: BibleDesign;
  scale: number;
  presenting: boolean;
  blank: boolean;
  black: boolean;
  // Live clears, not persisted: the words stay on a black screen, or the logo replaces the slide.
  clearBackground: boolean;
  logo: boolean;
  // The background the Logo button shows; null until one is picked. Persisted.
  logoLookId: string | null;
  // Song designs saved as templates (My templates). Persisted.
  userSongTemplates: UserSongTemplate[];
  // Sermons' slides saved as templates (My templates on File → New). Persisted.
  userSermonTemplates: UserSermonTemplate[];
  // When Present last started the show, for the live column's elapsed time; not persisted.
  presentStartedAt: number | null;
  // How far Next has revealed the live designed slide, keyed by song id and slide index. Not persisted.
  reveal: { key: string; step: number };
  settingsOpen: boolean;
  font: LyricFontId;
  theme: "dark" | "light" | null;
  mode: Mode;
  book: string;
  chapter: number;
  trans: string;
  setEntries: LineupEntry[];
  // Which set entry the live song was reached through, so repeated songs navigate in order. Not persisted.
  liveEntryId: string | null;
  // The lineup the live song was picked from; scopes its backgrounds regardless of which tab is browsed.
  liveLineupId: string | null;
  // Where the running lineup stopped for a sermon that isn't being shown from it, so End Sermon can carry on there. Not persisted.
  pausedService: ServicePlace | null;
  setName: string;
  activeLineupId: string | null;
  songOverrides: Record<string, Section[]>;
  lyricsEditorOpen: boolean;
  customSongs: Song[];
  uploadOpen: boolean;
  lineups: Lineup[];
  sermons: Sermon[];
  // The lineup open in the lineup builder, which takes over the sidebar and slides on the Lineups tab; not persisted.
  lineupBuilderId: string | null;
  // The builder's unsaved edits to that lineup, written only on Save; memory only.
  lineupDraft: LineupDraft | null;
  // Set while making a song or sermon for the lineup in the builder; memory only.
  builderReturn: BuilderReturn | null;
  // Which lineup's detail view (Sidebar's LineupDetail) is currently open; not persisted.
  viewingLineupId: string | null;
  layoutSizes: LayoutSizes;
  layoutVisibility: LayoutVisibility;
  customBackgrounds: CustomBackground[];
  downloadedTranslations: DownloadedBibleTranslation[];
  lyricStyle: LyricStyle;
  // Whether the second-monitor audience output window should be open right now. Not persisted.
  outputEnabled: boolean;
  // Monitors the audience output shows on, all with the same slide; null until chosen (picks a second monitor). Persisted.
  outputDisplayIds: number[] | null;
  // Which parts of the slide the audience output shows.
  audienceLayers: AudienceLayers;
  // The operator's name for the audience screen; blank shows "Main output".
  audienceName: string;
  // Whether the desktop build checks GitHub Releases for updates on launch; no-op in the browser build.
  autoUpdateEnabled: boolean;
  // Whether this install receives beta releases; opt-in, persisted.
  betaUpdatesEnabled: boolean;
  // Permissions pre-ticked when making a new phone remote QR code; persisted.
  remotePermissions: RemotePermission[];
  // Whether the first-launch welcome guide has already been shown/dismissed. Superseded by tourSeen.
  hasSeenOnboarding: boolean;

  // ---- Redesign additions (persisted) ----
  performanceMode: boolean;
  // Shows each slide's chords on the operator's slide cards.
  showChords: boolean;
  // Operator-window zoom factor from Settings "Interface size"; desktop app only.
  uiScale: number;
  operatorNotes: string;
  tourSeen: TourSeenFlags;
  deletedLookIds: string[];
  // Size and position of each background on the screen, keyed by look id.
  backgroundFraming: Record<string, BackgroundFraming>;
  // How much each background is darkened behind the words, by look id.
  backgroundDim: Record<string, number>;
  songMetaOverrides: Record<string, Partial<Song>>;
  // Per-lineup slide background overrides keyed by lineup id then entry id, kept separate from songOverrides.
  lineupSongLooks: Record<string, Record<string, (string | null)[]>>;

  // ---- Redesign additions (ephemeral — never persisted) ----
  confirmDialog: ConfirmDialogState | null;
  bibleTranslationsPanelOpen: boolean;
  // In-panel UI state for the Backgrounds/Transitions panels.
  backgroundCategory: string;
  operatorNotesOpen: boolean;
  // Whether the stage screen thumbnails under the live output are expanded.
  stageStripOpen: boolean;
  // Text selected on the Live output box, read by the Highlight controls.
  liveSelection: LiveHighlightSelection | null;
  highlightColor: string;
  hotkeysOpen: boolean;
  globalSearchOpen: boolean;
  globalSearchQuery: string;
  songEditorOpen: boolean;
  songEditorMode: "create" | "edit";
  // Which tab the song workspace shows.
  songEditorTab: SongEditorTab;
  // What the Media tab shows: backgrounds, or the user's own templates.
  mediaView: "backgrounds" | "templates";
  // The design a new song starts with, when started from a template in the Media tab; not saved.
  newSongStyle: SongStyle | null;
  // Session-only key transpose for the operator view; not persisted or sent to the output.
  transposeSemitones: number;
  // Open scripture editor for a lineup item; entryId is null when adding a new one.
  lineupItemDialog: { lineupId: string; entryId: string | null } | null;
  // The lineup ticked when the export dialog opens; null while it's closed.
  lineupExportId: string | null;
  // The picked lineup file waiting in the import dialog, or why it can't be read.
  lineupImport: { fileName: string; contents: LineupFileContents } | { fileName: string; error: string } | null;
  // Which sidebar tab is being browsed; separate from `mode`, which is what's loaded/live.
  sidebarTab: SidebarTab;
  // What each sidebar tab is previewing in the slides grid; a tab without one shows what's live. Not saved.
  views: Partial<Record<SidebarTab, ViewTarget>>;
  // Search box of the Sermons tab.
  sermonQuery: string;
  // The sermon open in the Sermons tab's slide editor; null shows the sermon library there.
  openSermonId: string | null;
  // Each sermon's edits waiting for Save, by sermon id; kept in memory only.
  sermonEdits: Record<string, SermonEdits>;
  // The slide selected in that editor.
  sermonSlideIndex: number;
  // The editor's ribbon tab.
  sermonRibbonTab: SermonRibbonTab;
  // Whether the sidebar shows the Media (backgrounds) tab instead of the current mode's content.
  mediaTabOpen: boolean;
  // How the slides grid groups slides: by section, by section type, or not at all.
  slideGrouping: SlideGrouping;
  // Sidebar drawer open state; tablet/mobile only.
  sidebarDrawerOpen: boolean;
  // Mobile single-pane view switcher, driven by MobileTabBar.tsx.
  mobileView: "library" | "slides" | "live";
  // Phones tab: replaces the sidebar body and main area with phone remote controls; Electron only.
  phonesTabOpen: boolean;
  // What the Phones tab shows: one phone's pairing id, or null for a new QR code.
  phonesView: string | null;
  // Screens tab: replaces the sidebar body and main area with screen controls.
  screensTabOpen: boolean;
  // What the Screens tab shows: every screen, the audience output, or one stage screen's id.
  screensView: "overview" | "audience" | string;
  // Stage screen layouts, saved with prefs.
  stageScreens: StageScreen[];
  // Message to the team shown on stage screens; not saved.
  stageMessage: string;
  // Countdown shown on stage screens; not saved.
  stageTimer: StageTimer;
  // Header Inbox dropdown for songs sent from phones.
  inboxOpen: boolean;
  tourStep: number;
  tourMode: TourMode | null;
  compareMode: { verseIndex: number; translationB: string } | null;
  // A background's position while it's being dragged; saved to backgroundFraming on release. Not saved.
  backgroundFramingDraft: { lookId: string; framing: BackgroundFraming } | null;
};

// One entry of one lineup.
export type ServicePlace = { lineupId: string; entryId: string };

export type Slide = {
  label: string; lines: string[]; lineHighlights?: HighlightRange[][]; slideNumber: number; caption: string;
  // Song mode only: per-slide background override and operator note, carried from Section.
  lookId?: string; note?: string; lineChords?: ChordMark[][]; videoPlayback?: VideoPlayback; textBoxes?: SlideTextBox[];
  animations?: SlideAnimation[]; transition?: SlideTransition; backgroundDim?: number;
  // Bible Compare only: both translations' wording of a verse, with the shared superscript verse number.
  compare?: { verseNumber: string };
  // Bible only: how the verse and its reference are laid out.
  textLayout?: SlideTextLayout;
};

// Slide shown while blanked: no lines, label, or caption.
export const BLANK_SLIDE: Slide = { label: "", lines: [], slideNumber: 0, caption: "" };

export const UNDO_STACK_CAP = 50;

// State keys tracked for undo/redo — content edits only, not navigation/UI state or uploaded files.
export const HISTORY_TRACKED_KEYS: (keyof LumenState)[] = [
  "songOverrides", "songMetaOverrides", "setEntries", "setName", "lyricStyle",
  "favs", "lineups", "lineupSongLooks",
  "customSongs", "sermons", "font", "scale",
  "backgroundFraming", "backgroundDim", "bibleDesign",
];

export const INITIAL_STATE: LumenState = {
  query: "", chip: "All", sort: "Recent", songId: "s3", idx: 2,
  favs: { s1: true, s3: true, s6: true },
  look: "aurora", bibleLookId: null, bibleDesign: DEFAULT_BIBLE_DESIGN, scale: 1, presenting: false, blank: false, black: false,
  clearBackground: false, logo: false, logoLookId: null, userSongTemplates: [], userSermonTemplates: [], presentStartedAt: null, reveal: { key: "", step: 0 },
  settingsOpen: false, font: DEFAULT_LYRIC_FONT, theme: null,
  mode: "songs", book: "Genesis", chapter: 1, trans: DEFAULT_TRANSLATION,
  setEntries: ["s1", "s3", "s4", "s6"].map((songId) => ({ id: "entry-" + songId, songId })), liveEntryId: null, liveLineupId: null, pausedService: null,
  setName: "Set 1", activeLineupId: null,
  songOverrides: {}, lyricsEditorOpen: false,
  customSongs: [], uploadOpen: false,
  lineups: [], sermons: [], lineupBuilderId: null, lineupDraft: null, builderReturn: null, viewingLineupId: null,
  layoutSizes: DEFAULT_LAYOUT_SIZES, layoutVisibility: DEFAULT_LAYOUT_VISIBILITY,
  customBackgrounds: [],
  downloadedTranslations: [],
  lyricStyle: DEFAULT_LYRIC_STYLE,
  outputEnabled: false, outputDisplayIds: null, audienceLayers: { text: true, background: true, caption: true }, audienceName: "",
  autoUpdateEnabled: false, betaUpdatesEnabled: false, remotePermissions: DEFAULT_REMOTE_PERMISSIONS,
  hasSeenOnboarding: false,

  performanceMode: false, showChords: false, uiScale: 1,
  operatorNotes: "",
  tourSeen: TOUR_SEEN_DEFAULT, deletedLookIds: [], backgroundFraming: {}, backgroundDim: {},
  songMetaOverrides: {},
  lineupSongLooks: {},

  confirmDialog: null,
  hotkeysOpen: false, globalSearchOpen: false, globalSearchQuery: "",
  bibleTranslationsPanelOpen: false,
  backgroundCategory: "All",
  operatorNotesOpen: false, stageStripOpen: true, liveSelection: null, highlightColor: "#fde047",
  songEditorOpen: false, songEditorMode: "create", songEditorTab: "lyrics", newSongStyle: null, mediaView: "backgrounds",
  transposeSemitones: 0, lineupItemDialog: null, lineupExportId: null, lineupImport: null, sidebarTab: "songs", views: {}, sermonQuery: "", openSermonId: null, sermonEdits: {}, sermonSlideIndex: 0, sermonRibbonTab: "home", mediaTabOpen: false, slideGrouping: "section",
  sidebarDrawerOpen: false, mobileView: "slides", phonesTabOpen: false, phonesView: null, inboxOpen: false, screensTabOpen: false, screensView: "overview", stageScreens: [], stageMessage: "", stageTimer: idleTimer(DEFAULT_TIMER_MS),
  tourStep: 0, tourMode: null, compareMode: null, backgroundFramingDraft: null,
};

// Migrates the legacy hasSeenOnboarding flag into per-mode tourSeen, once.
export function resolveTourSeenOnHydrate(hasSeenOnboarding: boolean): TourSeenFlags {
  return hasSeenOnboarding ? { songs: true, bible: true, lineups: true } : TOUR_SEEN_DEFAULT;
}
