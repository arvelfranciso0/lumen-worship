"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { isCustomBackground, type LookOption } from "../data";

// How a background sits on the screen: zoom over its cover size, and its centre's offset in percent of the screen.
// auto shows the default fill while keeping the manual position for when auto is turned off.
export type BackgroundFraming = { zoom: number; x: number; y: number; auto?: boolean };

export const DEFAULT_FRAMING: BackgroundFraming = { zoom: 1, x: 0, y: 0 };
export const FRAMING_ZOOM_MIN = 0.1;
export const FRAMING_ZOOM_MAX = 5;
const FRAMING_OFFSET_LIMIT = 150;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function clampFraming(framing: BackgroundFraming): BackgroundFraming {
  return {
    ...(framing.auto ? { auto: true } : {}),
    zoom: Math.round(clamp(framing.zoom, FRAMING_ZOOM_MIN, FRAMING_ZOOM_MAX) * 1000) / 1000,
    x: Math.round(clamp(framing.x, -FRAMING_OFFSET_LIMIT, FRAMING_OFFSET_LIMIT) * 10) / 10,
    y: Math.round(clamp(framing.y, -FRAMING_OFFSET_LIMIT, FRAMING_OFFSET_LIMIT) * 10) / 10,
  };
}

export function hasManualPosition(framing: BackgroundFraming | undefined) {
  return !!framing && (framing.zoom !== 1 || framing.x !== 0 || framing.y !== 0);
}

// True when the background shows at the default fill, either by default or with Auto position on.
export function isDefaultFraming(framing: BackgroundFraming | undefined) {
  return !framing || !!framing.auto || !hasManualPosition(framing);
}

// Width over height of a picture or video, cached by URL once read.
const aspectByUrl = new Map<string, number>();

function readAspect(url: string, mediaType: "image" | "video"): Promise<number> {
  return new Promise((resolve, reject) => {
    if (mediaType === "image") {
      const image = new Image();
      image.onload = () => (image.naturalHeight ? resolve(image.naturalWidth / image.naturalHeight) : reject());
      image.onerror = () => reject();
      image.src = url;
      return;
    }
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => (video.videoHeight ? resolve(video.videoWidth / video.videoHeight) : reject());
    video.onerror = () => reject();
    video.src = url;
  });
}

// The look's own shape, or null for gradients and while it's still loading.
export function useMediaAspect(look: LookOption): number | null {
  const url = isCustomBackground(look) ? look.url : null;
  const mediaType = isCustomBackground(look) ? look.mediaType : "image";
  const [loaded, setLoaded] = useState<{ url: string; aspect: number } | null>(null);

  useEffect(() => {
    if (!url || aspectByUrl.has(url)) return;
    let cancelled = false;
    readAspect(url, mediaType).then((aspect) => {
      aspectByUrl.set(url, aspect);
      if (!cancelled) setLoaded({ url, aspect });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [url, mediaType]);

  if (!url) return null;
  return aspectByUrl.get(url) ?? (loaded?.url === url ? loaded.aspect : null);
}

// The background's size before zoom: just big enough to cover the screen, in pixels.
export function coverSize(screenWidth: number, screenHeight: number, aspect: number | null) {
  if (!aspect) return { width: screenWidth, height: screenHeight };
  return { width: Math.max(screenWidth, screenHeight * aspect), height: Math.max(screenHeight, screenWidth / aspect) };
}

// Size and placement of a framed background inside a size container, in container units.
export function framedMediaStyle(framing: BackgroundFraming, aspect: number | null): CSSProperties {
  return {
    position: "absolute",
    left: "50%",
    top: "50%",
    maxWidth: "none",
    width: aspect ? "max(100cqw, " + aspect * 100 + "cqh)" : "100cqw",
    height: aspect ? "max(100cqh, " + 100 / aspect + "cqw)" : "100cqh",
    transform: "translate(calc(-50% + " + framing.x + "cqw), calc(-50% + " + framing.y + "cqh)) scale(" + framing.zoom + ")",
  };
}
