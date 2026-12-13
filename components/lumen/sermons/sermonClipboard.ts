"use client";

import { useSyncExternalStore } from "react";
import type { Section, SlideAnimation, SlideTextBox } from "../data";
import { lookIdsOf } from "./slideMedia";

// What Cut or Copy last took in the Sermons tab: text boxes with their animations, or whole slides.
export type SermonClip =
  | { id: string; kind: "boxes"; boxes: SlideTextBox[]; animations: SlideAnimation[]; text: string }
  | { id: string; kind: "slides"; sections: Section[]; text: string };
// The look Copy Formatting takes from a box.
export type BoxFormat = Pick<SlideTextBox, "fontSize" | "align" | "color" | "bold" | "italic" | "font">;

type ClipboardStore = { clip: SermonClip | null; format: BoxFormat | null };

// Marks Lumen's own copies on the system clipboard, so pasting can tell them from text copied elsewhere.
export const CLIP_MIME = "application/x-lumen-sermon-clip";

let store: ClipboardStore = { clip: null, format: null };
let clipCounter = 0;
const listeners = new Set<() => void>();

function update(change: Partial<ClipboardStore>) {
  store = { ...store, ...change };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const readStore = () => store;

export function plainTextOf(text: string): string {
  return text.replace(/\[\[|\]\]/g, "");
}

export function clipBoxes(boxes: SlideTextBox[], animations: SlideAnimation[]): SermonClip {
  const text = boxes.map((box) => plainTextOf(box.text).trim()).filter(Boolean).join("\n");
  const clip: SermonClip = { id: "clip-" + (clipCounter += 1), kind: "boxes", boxes, animations, text };
  update({ clip });
  return clip;
}

export function clipSlides(sections: Section[]): SermonClip {
  const text = sections.map((section) => plainTextOf(section.lines.join("\n")).trim()).filter(Boolean).join("\n\n");
  const clip: SermonClip = { id: "clip-" + (clipCounter += 1), kind: "slides", sections, text };
  update({ clip });
  return clip;
}

export function copyBoxFormat(box: SlideTextBox) {
  update({ format: { fontSize: box.fontSize, align: box.align, color: box.color, bold: box.bold, italic: box.italic, font: box.font } });
}

export function sermonClipboard(): ClipboardStore {
  return store;
}

// Imported pages a cut or copied slide shows, kept until something else is copied so pasting it still works.
export function clipboardPageIds(): string[] {
  return store.clip?.kind === "slides" ? lookIdsOf(store.clip.sections) : [];
}

export function useSermonClipboard(): ClipboardStore {
  return useSyncExternalStore(subscribe, readStore, readStore);
}
