import type { CSSProperties } from "react";

export const TRANSITION_TYPES = [
  "cut", "fade", "slide", "zoom", "push", "wipe", "split", "circle", "clock", "blinds", "cover", "rise", "blur", "flip", "swivel",
] as const;
export type TransitionType = (typeof TRANSITION_TYPES)[number];

const ANIMATION_NAME: Record<TransitionType, string> = {
  cut: "", fade: "lumenTransFade", slide: "lumenTransSlide", zoom: "lumenTransZoom", push: "lumenTransPush",
  wipe: "lumenTransWipe", split: "lumenTransSplit", circle: "lumenTransCircle", clock: "lumenTransClock", blinds: "lumenTransBlinds",
  cover: "lumenTransCover", rise: "lumenTransRise", blur: "lumenTransBlur", flip: "lumenTransFlip", swivel: "lumenTransSwivel",
};

// Bounds and default for the transition duration, in milliseconds.
export const MIN_TRANSITION_MS = 80;
export const MAX_TRANSITION_MS = 2000;
export const DEFAULT_TRANSITION_MS = 375;

// What a slide without a transition of its own uses.
export const DEFAULT_TRANSITION: { type: TransitionType; durationMs: number } = { type: "cut", durationMs: DEFAULT_TRANSITION_MS };

export function clampTransitionDurationMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TRANSITION_MS;
  return Math.min(MAX_TRANSITION_MS, Math.max(MIN_TRANSITION_MS, Math.round(value)));
}

// Computes the CSS for one slide's entrance animation, forcing "cut" in Performance Mode.
export function useSlideTransition(transitionType: TransitionType, transitionDurationMs: number, performanceMode: boolean): CSSProperties {
  const effectiveType = performanceMode ? "cut" : transitionType;
  const animationName = ANIMATION_NAME[effectiveType];
  if (!animationName) return {};
  return { animation: animationName + " " + clampTransitionDurationMs(transitionDurationMs) + "ms ease both" };
}
