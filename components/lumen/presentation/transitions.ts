import type { TransitionType } from "../hooks/useSlideTransition";

// Every transition with its label and the looping lumenPreview* animation (app/globals.css) its picker tile plays.
export const TRANSITIONS: { id: TransitionType; label: string; animation: string }[] = [
  { id: "cut", label: "Cut", animation: "lumenPreviewCut" },
  { id: "fade", label: "Fade", animation: "lumenPreviewFade" },
  { id: "slide", label: "Slide", animation: "lumenPreviewSlide" },
  { id: "zoom", label: "Zoom", animation: "lumenPreviewZoom" },
  { id: "push", label: "Push", animation: "lumenPreviewPush" },
  { id: "wipe", label: "Wipe", animation: "lumenPreviewWipe" },
  { id: "split", label: "Split", animation: "lumenPreviewSplit" },
  { id: "circle", label: "Circle", animation: "lumenPreviewCircle" },
  { id: "clock", label: "Clock", animation: "lumenPreviewClock" },
  { id: "blinds", label: "Blinds", animation: "lumenPreviewBlinds" },
  { id: "cover", label: "Cover", animation: "lumenPreviewCover" },
  { id: "rise", label: "Rise", animation: "lumenPreviewRise" },
  { id: "blur", label: "Blur", animation: "lumenPreviewBlur" },
  { id: "flip", label: "Flip", animation: "lumenPreviewFlip" },
  { id: "swivel", label: "Swivel", animation: "lumenPreviewSwivel" },
];
