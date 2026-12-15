// Bridge for the phone remote server running in the Electron main process.

import type { VideoCommand } from "../presentation/audienceVideos";

export type RemotePermission = "slides" | "screen" | "songs" | "sermons" | "lineups" | "bible" | "bibleVersion" | "addSongs" | "notes" | "draw";

export const REMOTE_PERMISSION_OPTIONS: { id: RemotePermission; label: string; hint: string }[] = [
  { id: "slides", label: "Slides", hint: "Next / Previous" },
  { id: "screen", label: "Blank / Black", hint: "Hide the screen" },
  { id: "songs", label: "Songs", hint: "Play any song" },
  { id: "sermons", label: "Sermons", hint: "The sermon on screen" },
  { id: "lineups", label: "Lineups", hint: "Play lineup songs" },
  { id: "bible", label: "Bible", hint: "Show verses" },
  { id: "bibleVersion", label: "Bible version", hint: "Change translation" },
  { id: "addSongs", label: "Add songs", hint: "Send songs to your Inbox" },
  { id: "notes", label: "Speaker notes", hint: "See sermon notes" },
  { id: "draw", label: "Draw", hint: "Pen on the screen" },
];

export const ALL_REMOTE_PERMISSIONS: RemotePermission[] = REMOTE_PERMISSION_OPTIONS.map((option) => option.id);

// New phones get everything but speaker notes.
export const DEFAULT_REMOTE_PERMISSIONS: RemotePermission[] = ALL_REMOTE_PERMISSIONS.filter((permission) => permission !== "notes");

// Adds Draw to a saved choice that had every permission there was before Draw existed.
export function withNewRemotePermissions(saved: RemotePermission[]): RemotePermission[] {
  const before = ALL_REMOTE_PERMISSIONS.filter((permission) => permission !== "notes" && permission !== "draw");
  const hadAll = before.every((permission) => saved.includes(permission));
  return hadAll && !saved.includes("draw") ? [...saved, "draw"] : saved;
}

// Every phone gets Next/Previous and Blank/Black; they aren't checkboxes.
export const ALWAYS_ON_REMOTE_PERMISSIONS: RemotePermission[] = ["slides", "screen"];

// The permissions the operator chooses between in the Phone remote window.
export const OPTIONAL_REMOTE_PERMISSION_OPTIONS = REMOTE_PERMISSION_OPTIONS.filter(
  (option) => !ALWAYS_ON_REMOTE_PERMISSIONS.includes(option.id)
);

export type RemotePairing = {
  id: string;
  label: string;
  permissions: RemotePermission[];
  url: string | null;
  qrDataUrl: string | null;
  // A phone has scanned this code and holds its session.
  claimed: boolean;
  // The operator has locked this phone's controls without logging it out.
  paused: boolean;
  // That phone currently has the remote page open.
  connected: boolean;
  deviceName: string | null;
};

// A song a phone sent, waiting in the operator's Inbox.
export type RemoteSongSubmission = {
  id: string;
  title: string;
  artist: string;
  lyrics: string;
  fromLabel: string;
  deviceName: string | null;
  submittedAt: number;
};

// Who controls the screen among the phones, what's queued in Up next, and any pending take-over request.
export type RemoteControlStatus = {
  owner: { kind: "phone"; pairingId: string; label: string } | null;
  upNext: { id: string; description: string; fromLabel: string; queuedAt: number }[];
  request: { pairingId: string; label: string } | null;
  idleReleaseMinutes: number;
};

export type RemoteControlAction = "answer" | "take" | "dismiss";

export type RemoteStatus = {
  running: boolean;
  port: number | null;
  address: string | null;
  addresses: { address: string; adapterName: string }[];
  pairings: RemotePairing[];
  inbox: RemoteSongSubmission[];
  control: RemoteControlStatus;
  stageScreens: StageScreenStatus[];
};

// How to open one stage screen, and how many browsers have it open now.
export type StageScreenStatus = { id: string; url: string | null; qrDataUrl: string | null; connected: number };

export const REMOTE_STATUS_OFF: RemoteStatus = { running: false, port: null, address: null, addresses: [], pairings: [], inbox: [],
  control: { owner: null, upNext: [], request: null, idleReleaseMinutes: 5 }, stageScreens: [],
};

export type RemoteCommand =
  | { command: "next" | "previous" | "toggleBlank" | "toggleBlack" | "clearScreen" | "showScreen"; args: Record<string, never> }
  | { command: "goToSlide"; args: { index: number } }
  | { command: "video"; args: VideoCommand }
  // slideIndex: the slide to start on, picked in the phone's preview.
  | { command: "playSong"; args: { songId: string; slideIndex?: number } }
  | { command: "playSermon"; args: { sermonId: string; slideIndex?: number } }
  | { command: "playLineupEntry"; args: { lineupId: string; entryId: string; slideIndex?: number } }
  // translation: the Bible version the book name belongs to; switching to it shows the verse in that version.
  | { command: "playVerse"; args: { book: string; chapter: number; verseIndex: number; translation?: string } }
  | { command: "setTranslation"; args: { code: string } };

export type RemoteQuery =
  | { requestId: number; kind: "songs" | "sermons" | "lineups" | "bibleTranslations"; params: Record<string, never> }
  // translation: browse another installed Bible version without changing the screen.
  | { requestId: number; kind: "bibleBooks"; params: { translation?: string } }
  | { requestId: number; kind: "bibleChapter"; params: { book: string; chapter: number; translation?: string } }
  | { requestId: number; kind: "songSlides"; params: { songId: string } }
  | { requestId: number; kind: "lineupEntrySlides"; params: { lineupId: string; entryId: string } };

export type ElectronRemoteBridge = {
  getStatus: () => Promise<RemoteStatus>;
  onStatusChanged: (callback: (status: RemoteStatus) => void) => () => void;
  start: () => Promise<RemoteStatus>;
  stop: () => Promise<RemoteStatus>;
  createPairing: (options: { label: string; permissions: RemotePermission[] }) => Promise<RemotePairing>;
  updatePairing: (pairingId: string, changes: { label?: string; permissions?: RemotePermission[] }) => Promise<RemoteStatus>;
  setPaused: (pairingId: string, paused: boolean) => Promise<RemoteStatus>;
  resolveSubmission: (submissionId: string, accepted: boolean) => Promise<RemoteStatus>;
  control: (action: RemoteControlAction, itemId?: string, allow?: boolean) => Promise<RemoteStatus>;
  disconnectPairing: (pairingId: string) => Promise<RemoteStatus>;
  deletePairing: (pairingId: string) => Promise<RemoteStatus>;
  setAddress: (address: string) => Promise<RemoteStatus>;
  sendState: (payload: unknown) => void;
  onCommand: (callback: (command: RemoteCommand) => void) => () => void;
  onQuery: (callback: (query: RemoteQuery) => void) => () => void;
  sendQueryResult: (requestId: number, result: unknown) => void;
};

declare global {
  interface Window {
    electronRemote?: ElectronRemoteBridge;
  }
}

export function getElectronRemote(): ElectronRemoteBridge | null {
  return typeof window !== "undefined" ? window.electronRemote ?? null : null;
}
