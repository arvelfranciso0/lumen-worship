"use client";

import { useCallback, useState } from "react";
import { getRepository } from "@/lib/repository";
import { normalizeBibleLanguage, parseBibleXml } from "../../../electron/bibleXml.js";
import { BIBLE_DOWNLOADS_URL, type BibleTranslation } from "../data";
import { getElectronShell } from "../electron-bridges/electronShell";
import type { LumenState } from "../lumenState";
import { PAST_START_INDEX } from "../song/navigation";
import type { PatchFn } from "./useUndoRedoHistory";

// Largest translation file accepted; whole Bibles are a few megabytes.
const MAX_BIBLE_FILE_BYTES = 64 * 1024 * 1024;

const isWholeNumber = (value: unknown) => typeof value === "number" && Number.isInteger(value);

// True when parsed data has the meta, books, chapters and verses a translation needs.
function isBibleTranslation(parsed: unknown): parsed is BibleTranslation {
  const translation = parsed as BibleTranslation | null;
  if (!translation || typeof translation !== "object" || !translation.meta || typeof translation.meta !== "object") return false;
  if (typeof translation.meta.code !== "string" || !translation.meta.code.trim() || typeof translation.meta.name !== "string" || !translation.meta.name.trim()) return false;
  if (!Array.isArray(translation.books) || translation.books.length === 0) return false;
  return translation.books.every((book) => !!book && isWholeNumber(book.number) && typeof book.name === "string"
    && Array.isArray(book.chapters) && book.chapters.every((chapter) => !!chapter && isWholeNumber(chapter.number)
      && Array.isArray(chapter.verses) && chapter.verses.every((verse) => !!verse && isWholeNumber(verse.number) && typeof verse.text === "string")));
}

export type BibleCacheActions = {
  cacheTranslation: (code: string, data: BibleTranslation, activeCodeForEviction: string) => void;
  clearLoadFailed: (code: string) => void;
  evictTranslation: (code: string) => void;
  refreshBibleCache: () => void;
};

// Imports/removes downloaded Bible translation files, keeping the in-memory cache in sync.
export function useBibleImport(patch: PatchFn<LumenState>, activeTranslationCode: string, bibleCacheActions: BibleCacheActions) {
  const { cacheTranslation, clearLoadFailed, evictTranslation, refreshBibleCache } = bibleCacheActions;
  const [bibleImportError, setBibleImportError] = useState<string | null>(null);

  // Imports a Bible translation file (JSON or XML, detected by content) downloaded from BIBLE_DOWNLOADS_URL.
  const importBibleTranslation = useCallback(async (file: File) => {
    setBibleImportError(null);
    if (file.size > MAX_BIBLE_FILE_BYTES) {
      setBibleImportError(file.name + " is too large to be a Bible translation file.");
      return;
    }
    const text = await file.text();
    let parsed: unknown;
    // XML is told apart by its first character, so it's parsed once and never tried as JSON.
    if (text.trimStart().startsWith("<")) {
      // Falls back to file.name for files with no code/id of their own.
      parsed = parseBibleXml(text, file.name);
    } else {
      try { parsed = JSON.parse(text); } catch { parsed = null; }
    }
    if (!isBibleTranslation(parsed)) {
      setBibleImportError(file.name + " doesn't look like a Bible translation file.");
      return;
    }
    const { code, name } = parsed.meta;
    // Re-normalizes language here since the JSON import path doesn't go through parseBibleXml.
    const language = normalizeBibleLanguage(parsed.meta.language, name);
    const license = parsed.meta.license || "";
    const link = parsed.meta.link ?? null;
    // Stored as the parsed JSON, so loading it later never parses XML again.
    const data = new TextEncoder().encode(JSON.stringify(parsed)).buffer as ArrayBuffer;
    getRepository().addBibleTranslation({ code, language, name, license, link, data, format: "json" });
    patch((previousState) => {
      // The first import lands on a real translation; later imports leave the live position alone.
      const isFirstImport = previousState.downloadedTranslations.length === 0;
      const firstBook = parsed.books[0];
      return {
        downloadedTranslations: [
          { code, language, name, license, link, downloadedAt: Date.now(), sizeBytes: data.byteLength },
          ...previousState.downloadedTranslations.filter((entry) => entry.code !== code),
        ],
        // Starts at the file's own first book, not a hardcoded Genesis.
        ...(isFirstImport && firstBook
          ? {
            trans: code,
            book: firstBook.name,
            chapter: firstBook.chapters[0]?.number ?? 1,
            // A song on screen keeps its slide; only a Bible position restarts.
            ...(previousState.mode === "bible" ? { idx: 0 } : {}),
          }
          : {}),
      };
    });
    cacheTranslation(code, parsed, activeTranslationCode);
    clearLoadFailed(code);
  }, [patch, activeTranslationCode, cacheTranslation, clearLoadFailed]);

  const removeBibleTranslation = useCallback((code: string) => {
    getRepository().deleteBibleTranslation(code);
    patch((previousState) => {
      const remaining = previousState.downloadedTranslations.filter((entry) => entry.code !== code);
      if (previousState.trans !== code) return { downloadedTranslations: remaining };
      // The version in use moves to another one; with none left, a verse on screen gives way to the song, not yet showing.
      if (remaining.length > 0) return { downloadedTranslations: remaining, trans: remaining[0].code };
      return { downloadedTranslations: remaining, ...(previousState.mode === "bible" ? { mode: "songs" as const, idx: PAST_START_INDEX } : {}) };
    });
    evictTranslation(code);
    refreshBibleCache();
  }, [patch, evictTranslation, refreshBibleCache]);

  const openBibleDownloadsPage = useCallback(() => {
    const electronShell = getElectronShell();
    if (electronShell) electronShell.openExternal(BIBLE_DOWNLOADS_URL);
    else window.open(BIBLE_DOWNLOADS_URL, "_blank", "noopener,noreferrer");
  }, []);

  return { bibleImportError, importBibleTranslation, removeBibleTranslation, openBibleDownloadsPage };
}
