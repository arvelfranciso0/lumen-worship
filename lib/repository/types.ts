import type { AudienceLayers } from "@/components/lumen/electron-bridges/electronDisplay";
import type { TransitionType } from "@/components/lumen/hooks/useSlideTransition";
import type { StageScreen } from "@/components/lumen/stage/stageLayout";
import type { BackgroundFraming } from "@/components/lumen/presentation/backgroundFraming";
import type { BibleDesign } from "@/components/lumen/bible/bibleDesign";
import type { UserSongTemplate } from "@/components/lumen/song/userTemplates";
import type { UserSermonTemplate } from "@/components/lumen/sermons/userSermonTemplates";
import type { RemotePermission } from "@/components/lumen/electron-bridges/electronRemote";
import type { BibleHighlights, BibleTranslation, CustomBackground, DownloadedBibleTranslation, Lineup, LineupEntry, LayoutSizes, LayoutVisibility, LyricFontId, LyricStyle, Section, Sermon, Song, TourSeenFlags } from "@/components/lumen/data";

export type PersistedPrefs = Partial<{
  favs: Record<string, boolean>;
  look: string;
  // Background behind Bible verses; null is the default (black, or white in the light theme).
  bibleLookId: string | null;
  logoLookId: string | null;
  // Song designs saved as templates; cleaned on load.
  userSongTemplates: UserSongTemplate[];
  // Sermon slides saved as templates; cleaned on load.
  userSermonTemplates: UserSermonTemplate[];
  // Font, size, color, alignment, reference and verse numbers of every Bible verse; cleaned on load.
  bibleDesign: BibleDesign;
  scale: number;
  theme: "dark" | "light" | null;
  font: LyricFontId;
  setEntries: LineupEntry[];
  // Superseded by setEntries; migrated by loadAll(), never written.
  setIds: string[];
  setName: string;
  layoutSizes: LayoutSizes;
  layoutVisibility: LayoutVisibility;
  lyricStyle: LyricStyle;
  bibleHighlights: BibleHighlights;
  // outputEnabled is not persisted; it's session-only runtime state in useLumen's LumenState.
  // Superseded by outputDisplayIds; read once on load to migrate, never written.
  outputDisplayId: number | "auto" | "window" | "none";
  outputDisplayIds: number[] | null;
  audienceLayers: AudienceLayers;
  audienceName: string;
  autoUpdateEnabled: boolean;
  betaUpdatesEnabled: boolean;
  remotePermissions: RemotePermission[];
  // Set once saved permissions have been given the Draw permission.
  remotePermissionsVersion: number;
  // Superseded by tourSeen; no longer written or read.
  hasSeenOnboarding: boolean;
  performanceMode: boolean;
  showChords: boolean;
  stageScreens: StageScreen[];
  uiScale: number;
  // The old app-wide transition; no longer read or written, every slide without its own uses Fade.
  transitionType: TransitionType;
  transitionSpeedPct: number;
  transitionDurationMs: number;
  operatorNotes: string;
  tourSeen: TourSeenFlags;
  deletedLookIds: string[];
  backgroundFraming: Record<string, BackgroundFraming>;
  backgroundDim: Record<string, number>;
  // Per-lineup slide background overrides, keyed by lineup id then entry id.
  lineupSongLooks: Record<string, Record<string, (string | null)[]>>;
}>;

export type PersistedData = {
  customSongs: Song[];
  lineups: Lineup[];
  sermons: Sermon[];
  customBackgrounds: CustomBackground[];
  downloadedBibleTranslations: DownloadedBibleTranslation[];
  songOverrides: Record<string, Section[]>;
  // Metadata edits (tags, CCLI, etc.), applied as a shallow patch over the base Song, keyed by song id.
  songMetaOverrides: Record<string, Partial<Song>>;
  prefs: PersistedPrefs;
};

// Raw upload payload for a new background.
export type NewBackgroundInput = {
  id: string;
  name: string;
  mediaType: "image" | "video";
  mimeType: string;
  data: ArrayBuffer;
  forSlide?: boolean;
};

// Raw payload for a manually-imported Bible translation.
export type NewBibleTranslationInput = {
  code: string;
  language: string;
  name: string;
  license: string;
  link: string | null;
  data: ArrayBuffer;
  format: "json" | "xml";
};

export interface AppRepository {
  loadAll(): Promise<PersistedData>;
  upsertSong(song: Song): Promise<void>;
  deleteSong(id: string): Promise<void>;
  upsertLineup(lineup: Lineup): Promise<void>;
  deleteLineup(id: string): Promise<void>;
  upsertSermon(sermon: Sermon): Promise<void>;
  deleteSermon(id: string): Promise<void>;
  setSongOverride(songId: string, sections: Section[]): Promise<void>;
  deleteSongOverride(songId: string): Promise<void>;
  setPrefs(patch: PersistedPrefs): Promise<void>;
  addBackground(input: NewBackgroundInput): Promise<void>;
  deleteBackground(id: string): Promise<void>;
  addBibleTranslation(input: NewBibleTranslationInput): Promise<void>;
  deleteBibleTranslation(code: string): Promise<void>;
  // Lazily reads and parses one translation's full verse data.
  getBibleTranslationData(code: string): Promise<BibleTranslation | null>;
  setSongMetaOverride(songId: string, patch: Partial<Song>): Promise<void>;
  deleteSongMetaOverride(songId: string): Promise<void>;
}
