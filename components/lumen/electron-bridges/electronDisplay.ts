import type { Ink } from "../presentation/InkLayer";
import type { SlideMedia } from "../presentation/slideImages";
import type { VideoCommand, VideoStatus } from "../presentation/audienceVideos";
import type { SlideTextLayout } from "../presentation/stage";
import type { TransitionType } from "../hooks/useSlideTransition";
import type { HighlightRange, LookOption, LyricStyle, SlideAnimation, SlideTextBox, VideoPlayback } from "../data";

export type DisplayInfo = {
  id: number;
  label: string;
  width: number;
  height: number;
  x: number;
  y: number;
  isPrimary: boolean;
};

export type OutputStatus = {
  active: boolean;
  // Monitors the audience output is showing on right now.
  displayIds: number[];
  // The first of those monitors, used for the preview's shape.
  display: DisplayInfo | null;
  displays: DisplayInfo[];
};

// Parts of the slide the audience output shows; all on by default.
export type AudienceLayers = { text: boolean; background: boolean; caption: boolean };

// State the operator window pushes to the audience output window on every change.
export type OutputState = {
  lines: string[];
  lineHighlights?: HighlightRange[][];
  look: LookOption;
  black: boolean;
  hidden: boolean;
  lyricStyle: LyricStyle;
  fontClassName: string;
  scale: number;
  fit: number;
  caption: string;
  // Changes once per live-slide change; used to key the content wrapper for transitions.
  slideKey: string;
  transitionType: TransitionType;
  transitionDurationMs: number;
  performanceMode: boolean;
  // Set when Bible Compare is active: both translations' wording of the current verse.
  compare?: { verseNumber: string; lines: string[]; caption: string };
  layers?: AudienceLayers;
  // Set on sermon slides whose video should play once or with sound.
  videoPlayback?: VideoPlayback;
  // A designed slide's placed text, shown instead of `lines`.
  textBoxes?: SlideTextBox[];
  animations?: SlideAnimation[];
  // How far Next has revealed the text boxes; unset shows them all.
  revealStep?: number;
  // Where the pictures and videos placed on the slide are, by media id.
  imageUrls?: Record<string, SlideMedia>;
  // Alignment, spacing, caption place and verse number of the centered lines (Bible verses).
  textLayout?: SlideTextLayout;
};

export type PresentationKeyPress = { key: string; code: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean };

export type ElectronDisplayBridge = {
  list: () => Promise<DisplayInfo[]>;
  getStatus: () => Promise<OutputStatus>;
  onStatusChanged: (callback: (status: OutputStatus) => void) => () => void;
  // Shows the audience output full screen on each of these monitors and closes it everywhere else; title names it in Alt+Tab.
  openOutput: (displayIds: number[], title?: string) => Promise<{ ok: boolean; reason?: string }>;
  // Keys pressed on a full-screen output or stage window, sent back to this window.
  onPresentationKey?: (callback: (keyPress: PresentationKeyPress) => void) => () => void;
  closeOutput: () => Promise<{ ok: boolean }>;
  sendState: (payload: OutputState) => void;
  // Live video controls: the operator sends commands, the first audience window reports back.
  sendVideoCommand?: (command: VideoCommand) => void;
  onVideoStatus?: (callback: (status: VideoStatus) => void) => () => void;
  onVideoCommand?: (callback: (command: VideoCommand) => void) => () => void;
  sendVideoStatus?: (status: VideoStatus) => void;
  onState: (callback: (payload: OutputState) => void) => () => void;
  // Output window only: a phone's pen drawing for the slide on screen.
  onInk?: (callback: (ink: Ink) => void) => () => void;
  notifyReady: () => void;
  setOperatorFullScreen: (fullScreen: boolean) => Promise<void>;
};

declare global {
  interface Window {
    electronDisplay?: ElectronDisplayBridge;
  }
}

export function getElectronDisplay(): ElectronDisplayBridge | null {
  return typeof window !== "undefined" ? window.electronDisplay ?? null : null;
}
