"use client";

import { useState } from "react";
import { pageLabelOf, readImportedPages } from "../sermons/slideImport";
import type { Section } from "../data";
import type { SermonEditor } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

export type SlideImport = ReturnType<typeof useSlideImport>;

// Brings pictures, videos and designed pages into the sermon being edited.
export function useSlideImport(lumen: UseLumen, editor: SermonEditor) {
  const { addSlideDesign, bibleBooks, outputAspectRatio, state } = lumen;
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

  // Places a picture on the selected slide as an object to move and resize, as PowerPoint's Insert Picture does.
  const insertPicture = async (files: File[]) => {
    const file = files[0];
    if (!file || progress) return;
    setMessage("");
    let ratio = 16 / 9;
    try {
      const bitmap = await createImageBitmap(file);
      ratio = bitmap.width / Math.max(1, bitmap.height);
      bitmap.close();
    } catch {
      // Keeps the default shape when the browser can't measure the picture.
    }
    const stored = await storePages([file]);
    const page = stored?.sections[0];
    if (!stored || !page?.lookId) { if (stored) reportFailures(stored.failed, stored.total); return; }
    editor.addPicture(page.lookId, ratio / outputAspectRatio);
  };

  const hasBible = state.downloadedTranslations.length > 0 && bibleBooks.length > 0;

  return { progress, message, clearMessage: () => setMessage(""), importDesignedSlides, setSlidePicture, insertPicture, hasBible };
}
