"use client";

import { useEffect, useMemo, useState } from "react";
import { BibleComparePanel } from "../../bible/BibleComparePanel";
import { cx } from "../../cx";
import { ResizeHandle } from "../ResizeHandle";
import { InteractiveButton } from "../../ui/Interactive";
import { formatVerseLabel } from "../../song/navigation";
import { previewPatch } from "../../song/liveView";
import type { UseLumen } from "../../useLumen";

type BibleToolTabId = "compare";

// Tabs for the Bible tools area; add new tools here.
const BIBLE_TOOL_TABS: { id: BibleToolTabId; label: string }[] = [
  { id: "compare", label: "Compare" },
];

type BibleBrowserProps = {
  lumen: UseLumen;
  hasBibleTranslations: boolean;
  visibleBibleBooks: UseLumen["bibleBooks"];
};

// Book/chapter/verse picker, translation switcher, and translation compare view.
export function BibleBrowser({ lumen, hasBibleTranslations, visibleBibleBooks }: BibleBrowserProps) {
  const { state, patch, idx, bibleBooks, browsedBible, goLive, shortTransLabel, adjustLayoutSize } = lumen;

  const bibleIsLive = state.mode === "bible";
  const resetLiveVerse = bibleIsLive ? { idx: 0 } : {};
  // Picking a book or chapter previews it; picking a verse puts it on screen.
  const browsedBook = bibleBooks.find((book) => book.name === browsedBible.book);
  const browsedVerses = browsedBook?.chapters.find((chapter) => chapter.number === browsedBible.chapter)?.verses ?? [];
  // Only a chapter being presented counts as on screen.
  const browsedIsLive = lumen.isPresenting && bibleIsLive && state.book === browsedBible.book && state.chapter === browsedBible.chapter;
  const selectedVerse = lumen.view?.kind === "bible" ? lumen.view.slideIndex : browsedBible.slideIndex;
  const preview = (book: string, chapter: number, slideIndex?: number) => patch((previousState) => previewPatch(previousState, "bible", { kind: "bible", book, chapter, slideIndex }));
  // A verse of the chapter on screen is shown at once; in a preview it's only marked, ready for Go live.
  const pickVerse = (verseIndex: number) => {
    if (browsedIsLive) goLive({ kind: "bible", book: browsedBible.book, chapter: browsedBible.chapter }, verseIndex);
    else preview(browsedBible.book, browsedBible.chapter, verseIndex);
  };

  // Languages derived from imported Bible translations.
  const bibleLanguages = useMemo(
    () => Array.from(new Set(state.downloadedTranslations.map((entry) => entry.language))),
    [state.downloadedTranslations]
  );
  const [transLang, setTransLang] = useState<string | null>(null);
  useEffect(() => {
    if (bibleLanguages.length && (!transLang || !bibleLanguages.includes(transLang))) {
      setTransLang(bibleLanguages[0]);
    }
  }, [bibleLanguages, transLang]);
  // Switches to the first translation of the selected language.
  const selectLanguage = (language: string) => {
    setTransLang(language);
    const current = state.downloadedTranslations.find((entry) => entry.code === state.trans);
    if (current?.language === language) return;
    const firstOfLanguage = state.downloadedTranslations.find((entry) => entry.language === language);
    if (firstOfLanguage) patch({ trans: firstOfLanguage.code, ...resetLiveVerse });
  };

  // Whether the chapter grid is showing the chosen chapter's verse numbers.
  const [pickingVerse, setPickingVerse] = useState(false);
  const [activeToolTab, setActiveToolTab] = useState<BibleToolTabId>("compare");

  if (!hasBibleTranslations) {
    return (
      <div className="flex-1 flex items-center justify-center p-[24px_18px]">
        <div className="flex flex-col items-center gap-2 text-center text-muted">
          <span className="text-[22px] text-faint">📖</span>
          <div className="text-[13px] font-semibold text-text">No Bible translations imported</div>
          <div className="text-[12px] leading-normal max-w-55">
            Import a translation to start browsing and presenting Scripture.
          </div>
          <InteractiveButton
            data-tour="bible-import"
            onClick={() => patch({ bibleTranslationsPanelOpen: true })}
            className="mt-1 h-7.5 px-3 rounded-2 border border-border bg-panel2 text-[12px] text-muted cursor-pointer hover:text-text hover:bg-raise"
          >
            Import translation
          </InteractiveButton>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        data-tour="bible-nav"
        className="flex-none flex"
        style={{ height: state.layoutSizes.bibleNavHeight }}
      >
        <div className="w-29.5 flex-none border-r border-border overflow-y-auto p-1.5">
          {visibleBibleBooks.length === 0 ? (
            <div className="text-[11px] text-faint p-[6px_8px] leading-normal">No books match “{state.query.trim()}”</div>
          ) : (
            visibleBibleBooks.map((book) => (
              <button
                key={book.number}
                onClick={() => { preview(book.name, 1); setPickingVerse(false); }}
                className={cx(
                  "block w-full text-left p-[6px_8px] rounded-[7px] border-none cursor-pointer text-[12px]",
                  book.name === browsedBible.book ? "bg-accent-soft text-text font-semibold" : "bg-transparent text-muted font-normal"
                )}
              >
                {book.name}
              </button>
            ))
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          <div className="flex items-center justify-between gap-2 p-[2px_2px_7px]">
            <div className="text-[10px] font-semibold tracking-[.06em] uppercase text-faint truncate">
              {pickingVerse ? "Chapter " + browsedBible.chapter + " · Verse" : "Chapter"}
            </div>
            {pickingVerse && (
              <button
                onClick={() => setPickingVerse(false)}
                title="Back to chapters"
                aria-label="Back to chapters"
                className="flex-none w-5 h-5 -my-1 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-muted text-[14px] leading-none transition-colors hover:text-text"
              >
                ←
              </button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1.25">
            {pickingVerse
              ? browsedVerses.map((verse, verseIndex) => (
                <button
                  key={verseIndex}
                  onClick={() => pickVerse(verseIndex)}
                  title={browsedIsLive ? "Show this verse" : "Mark this verse in the preview"}
                  className={cx(
                    "h-6.5 rounded-1.75 cursor-pointer text-[11px] font-mono border",
                    browsedIsLive && verseIndex === idx ? "border-accent bg-accent-soft text-text"
                      : !browsedIsLive && verseIndex === selectedVerse ? "border-accent border-dashed bg-panel2 text-text"
                      : "border-border bg-panel2 text-muted"
                  )}
                >
                  {formatVerseLabel(verse)}
                </button>
              ))
              : (browsedBook?.chapters.length ? browsedBook.chapters.map((chapter) => chapter.number) : [1]).map((chapterNumber) => (
                <button
                  key={chapterNumber}
                  onClick={() => { preview(browsedBible.book, chapterNumber); setPickingVerse(true); }}
                  className={cx(
                    "h-6.5 rounded-1.75 cursor-pointer text-[11px] font-mono border",
                    chapterNumber === browsedBible.chapter ? "border-accent bg-accent-soft text-text" : "border-border bg-panel2 text-muted"
                  )}
                >
                  {chapterNumber}
                </button>
              ))}
          </div>
        </div>
      </div>
      <ResizeHandle
        axis="vertical"
        onResizeDelta={(deltaPixels) => adjustLayoutSize("bibleNavHeight", deltaPixels)}
      />

      {/* Language, then version-within-language, filter rows. */}
      <div className="flex-none flex flex-col gap-2 p-[10px_14px] border-b border-border">
        <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">Language</div>
        <div className="flex flex-wrap gap-1.5">
          {bibleLanguages.map((language) => (
            <button
              key={language}
              onClick={() => selectLanguage(language)}
              className={cx(
                "h-6.5 px-2.5 rounded-full border text-[11.5px] cursor-pointer",
                transLang === language ? "border-accent bg-accent-soft text-accent" : "border-border bg-panel2 text-muted hover:text-text"
              )}
            >
              {language}
            </button>
          ))}
        </div>
        <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint mt-1">Version</div>
        <div data-tour="bible-version" className="flex flex-wrap gap-1.5">
          {state.downloadedTranslations
            .filter((entry) => entry.language === transLang)
            .map((entry) => (
              <button
                key={entry.code}
                onClick={() => patch({ trans: entry.code })}
                title={entry.name}
                className={cx(
                  "h-6 px-2.25 rounded-1.5 border font-mono text-[10.5px] cursor-pointer",
                  state.trans === entry.code ? "border-accent bg-accent-soft text-accent" : "border-border bg-panel2 text-muted hover:text-text"
                )}
              >
                {shortTransLabel(entry.code)}
              </button>
            ))}
        </div>
        <InteractiveButton
          data-tour="bible-import"
          onClick={() => patch({ bibleTranslationsPanelOpen: true })}
          className="self-start border-none bg-transparent p-0 text-[12px] text-accent cursor-pointer hover:text-text"
        >
          Get more translations →
        </InteractiveButton>
      </div>

      <div className="flex-none flex items-center gap-1 px-2 pt-2 border-b border-border overflow-x-auto">
        {BIBLE_TOOL_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveToolTab(tab.id)}
            className={cx(
              "flex-none h-6 px-2.5 rounded-full border text-[11px] cursor-pointer mb-2",
              activeToolTab === tab.id ? "border-accent bg-accent-soft text-text font-semibold" : "border-border bg-panel2 text-muted"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-[12px_14px_20px]">
        {activeToolTab === "compare" && <BibleComparePanel lumen={lumen} />}
      </div>
    </>
  );
}
