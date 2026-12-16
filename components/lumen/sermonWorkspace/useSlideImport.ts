"use client";

import { useState } from "react";
import { SLIDE_ASPECT } from "../presentation/stage";
import { pageLabelOf, readImportedPages } from "../sermons/slideImport";
import type { Section } from "../data";
import type { SermonEditor } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

export type SlideImport = ReturnType<typeof useSlideImport>;

// Brings pictures, videos and designed pages into the sermon being edited.
export function useSlideImport(lumen: UseLumen, editor: SermonEditor) {
  const { addSlideDesign, bibleBooks, state } = lumen;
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
    editor.addPicture(page.lookId, ratio / SLIDE_ASPECT);
  };

  // Places a video on the selected slide as an object to move and resize; it plays once, with sound, until Playback changes it.
  const insertVideo = async (files: File[]) => {
    const videos = files.filter((file) => file.type.startsWith("video/"));
    if (videos.length === 0 || progress) return;
    setMessage("");
    for (const file of videos) {
      const ratio = await videoRatioOf(file);
      const stored = await storePages([file]);
      const page = stored?.sections[0];
      if (!stored || !page?.lookId) { if (stored) reportFailures(stored.failed, stored.total); return; }
      editor.addPicture(page.lookId, ratio / SLIDE_ASPECT, { loop: false, sound: true });
    }
  };

  // Files dropped on the slide itself: videos are placed on it, anything else becomes new slides.
  const dropOnSlide = (files: File[]) => {
    if (files.length > 0 && files.every((file) => file.type.startsWith("video/"))) insertVideo(files);
    else importDesignedSlides(files);
  };

  const hasBible = state.downloadedTranslations.length > 0 && bibleBooks.length > 0;

  return { progress, message, clearMessage: () => setMessage(""), importDesignedSlides, insertPicture, insertVideo, dropOnSlide, hasBible };
}

// A video's width over its height, or 16:9 when the browser can't read it.
function videoRatioOf(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (ratio: number) => {
      URL.revokeObjectURL(url);
      resolve(ratio);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(video.videoWidth > 0 && video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 16 / 9);
    video.onerror = () => finish(16 / 9);
    video.src = url;
  });
}
