"use client";

import { useState } from "react";
import { buildScriptureItem } from "../song/lineupItems";
import { scriptureSlides } from "../sermons/sermons";
import { designFromPlain } from "../sermons/slideDesign";
import { pageLabelOf, readImportedPages } from "../sermons/slideImport";
import type { Section } from "../data";
import type { SermonEditor } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

export type SlideImport = ReturnType<typeof useSlideImport>;

// Brings pictures, videos, designed pages and Bible verses into the sermon being edited.
export function useSlideImport(lumen: UseLumen, editor: SermonEditor) {
  const { addSlideDesign, bibleBooks, shortTransLabel, state, theme, sermonTextColor } = lumen;
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState("");

  // Stores each page and returns a slide for it; pages that fail are counted.
  const storePages = async (files: File[]): Promise<{ sections: Section[]; failed: number; total: number } | null> => {
    let pages;
    try {
      pages = await readImportedPages(files);
    } catch (readError) {
      setMessage(readError instanceof Error ? readError.message : "These files couldn't be read.");
      return null;
    }
    setProgress({ done: 0, total: pages.length });
    const sections: Section[] = [];
    const pageIds: string[] = [];
    let failed = 0;
    for (const [pageIndex, page] of pages.entries()) {
      try {
        const lookId = await addSlideDesign(page);
        pageIds.push(lookId);
        sections.push({
          label: pageLabelOf(page.name, pageIndex + 1), lines: [""], lookId,
          ...(page.mediaType === "video" ? { videoPlayback: { loop: false, sound: true } } : {}),
        });
      } catch (storeError) {
        console.error("Failed to import " + page.name + ":", storeError);
        failed += 1;
      }
      setProgress({ done: pageIndex + 1, total: pages.length });
    }
    editor.addImportedPageIds(pageIds);
    setProgress(null);
    return { sections, failed, total: pages.length };
  };

  const reportFailures = (failed: number, total: number) => {
    if (failed > 0) setMessage(failed + " of " + total + " pages couldn't be imported. Check there's free disk space.");
  };

  // One new slide per page of a Canva/PowerPoint export (images, videos, or the zip of them).
  const importDesignedSlides = async (files: File[], atIndex?: number) => {
    if (files.length === 0 || progress) return;
    setMessage("");
    const stored = await storePages(files);
    if (!stored) return;
    editor.insertSlides(stored.sections, atIndex);
    reportFailures(stored.failed, stored.total);
  };

  // Puts one picture or video behind the selected slide, keeping its text.
  const setSlidePicture = async (files: File[]) => {
    if (files.length === 0 || progress) return;
    setMessage("");
    const stored = await storePages(files.slice(0, 1));
    const page = stored?.sections[0];
    if (!stored || !page) { if (stored) reportFailures(stored.failed, stored.total); return; }
    editor.updateSection((previous) => {
      const next: Section = { ...previous, lookId: page.lookId };
      if (page.videoPlayback) next.videoPlayback = page.videoPlayback;
      else delete next.videoPlayback;
      return next;
    });
  };

  const hasBible = state.downloadedTranslations.length > 0 && bibleBooks.length > 0;

  // One plain slide per verse, after the selected slide; returns an error to show, or "".
  const addVerses = (reference: string): string => {
    const result = buildScriptureItem(bibleBooks, reference, shortTransLabel(state.trans));
    if ("error" in result) return result.error;
    if (result.item.type !== "scripture") return "";
    // On the white light-mode background the verses become dark text boxes, since lyric-style text is white.
    const verses = scriptureSlides(result.item);
    editor.insertSlides(theme === "light" ? verses.map((verse) => ({ ...verse, textBoxes: designFromPlain(verse, sermonTextColor) })) : verses);
    return "";
  };

  return { progress, message, clearMessage: () => setMessage(""), importDesignedSlides, setSlidePicture, hasBible, addVerses };
}
