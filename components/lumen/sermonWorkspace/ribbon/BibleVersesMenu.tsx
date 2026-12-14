"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "../../cx";
import {
  referenceWithBook, resolveVersePick, scriptureItemOfVerses, verseClipboardText, verseLabelOf, type VersePick,
} from "../../bible/versePicker";
import type { SlideImport } from "../useSlideImport";
import type { UseLumen } from "../../useLumen";
import { RibbonMenu } from "../../workspace/RibbonParts";
import { BibleIcon } from "../../workspace/ribbonIcons";

// Other books offered when the typed name matches more than one.
const MAX_OTHER_BOOKS = 6;

const LINK_CLASS = "border-none bg-transparent p-0 text-[11px] text-accent cursor-pointer hover:underline disabled:opacity-40 disabled:cursor-default disabled:no-underline";
const OPTION_CLASS = "border-none bg-transparent rounded-1.5 text-left text-[12.5px] text-text cursor-pointer hover:bg-raise";

// The verses ticked by hand for one typed reference; anchor is where a Shift-click range starts.
type Choice = { key: string; indexes: number[]; anchor: number | null };

// Insert → Bible Verses: search for a reference, tick verses in the list of matches, then copy them to paste on a slide.
export function BibleVersesMenu({ lumen, slideImport }: { lumen: UseLumen; slideImport: SlideImport }) {
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [choice, setChoice] = useState<Choice | null>(null);
  const [copiedKey, setCopiedKey] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const translation = lumen.shortTransLabel(lumen.state.trans);
  const pick = useMemo(() => resolveVersePick(lumen.bibleBooks, reference), [lumen.bibleBooks, reference]);
  // Ticks made by hand last until the reference or the Bible version changes.
  const pickKey = lumen.state.trans + "|" + reference.trim().toLowerCase();
  const ownChoice = choice?.key === pickKey ? choice : null;
  const chosen = pick.kind === "verses" ? ownChoice?.indexes ?? pick.typedIndexes : [];
  const passage = pick.kind === "verses" ? scriptureItemOfVerses(pick.book.name, pick.chapter, chosen, translation) : null;
  const selectionKey = pickKey + "|" + chosen.join(",");
  const firstTypedIndex = pick.kind === "verses" && pick.namesVerses ? pick.typedIndexes[0] ?? null : null;

  // Brings the verse named in the reference into view.
  useEffect(() => {
    if (firstTypedIndex === null) return;
    listRef.current?.querySelector('[data-verse-index="' + firstTypedIndex + '"]')?.scrollIntoView({ block: "nearest" });
  }, [pickKey, firstTypedIndex]);

  const changeReference = (text: string) => {
    setReference(text);
    setError("");
    inputRef.current?.focus();
  };

  // Ticks or unticks one verse; with Shift, every verse from the last one clicked.
  const toggleVerse = (verseIndex: number, extend: boolean) => {
    const turnOn = !chosen.includes(verseIndex);
    const anchor = extend ? ownChoice?.anchor ?? verseIndex : verseIndex;
    const span = Array.from({ length: Math.abs(verseIndex - anchor) + 1 }, (_unused, offset) => Math.min(anchor, verseIndex) + offset);
    const indexes = turnOn ? [...new Set([...chosen, ...span])] : chosen.filter((index) => !span.includes(index));
    setChoice({ key: pickKey, indexes, anchor: verseIndex });
    setError("");
  };

  const chooseAll = (versesPick: Extract<VersePick, { kind: "verses" }>, all: boolean) => {
    setChoice({ key: pickKey, indexes: all ? versesPick.chapter.verses.map((_verse, verseIndex) => verseIndex) : [], anchor: null });
  };

  const copy = () => {
    if (!passage) return;
    navigator.clipboard.writeText(verseClipboardText(passage)).then(
      () => { setCopiedKey(selectionKey); setError(""); },
      () => setError("Couldn't copy the verses. Try again."),
    );
  };

  return (
    <RibbonMenu large icon={<BibleIcon />} label="Bible Verses" panelClassName="w-[26rem] max-w-[calc(100vw-16px)] p-3 gap-2">
      {() => {
        // Enter copies the ticked verses, or completes a book or chapter that has only one match.
        const confirm = () => {
          if (passage) copy();
          else if (pick.kind === "books" && pick.books[0]) changeReference(referenceWithBook(reference, pick.books[0].name));
          else if (pick.kind === "chapters" && pick.book.chapters.length === 1) changeReference(pick.book.name + " " + pick.book.chapters[0].number);
        };
        if (!slideImport.hasBible) {
          return <div className="text-[12px] text-muted p-1">Import a Bible translation first (Bible tab → Get more translations).</div>;
        }
        return (
          <>
            <div className="text-[12.5px] font-semibold text-text">Bible verses</div>
            <div className="flex">
              <input
                ref={inputRef}
                type="search"
                autoFocus
                value={reference}
                onChange={(changeEvent) => { setReference(changeEvent.target.value); setError(""); }}
                onKeyDown={(keyEvent) => { keyEvent.stopPropagation(); if (keyEvent.key === "Enter") confirm(); }}
                placeholder={"Search, e.g. John 3:16-18 (" + translation + ")"}
                aria-label="Search Bible verses"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-2 border border-border bg-panel2 text-[12.5px] text-text outline-none focus:border-accent"
              />
            </div>
            <div className={error ? "text-[12px] text-danger" : "text-[11.5px] text-faint"} role={error ? "alert" : undefined}>
              {error || (pick.kind === "verses"
                ? "Tick the verses you want and press Copy, then paste them (Ctrl+V) on the slide you want."
                : "Type a book, then a chapter and verses.")}
            </div>

            {pick.kind !== "empty" && (
              <div
                onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
                className="flex flex-col gap-1.5 pt-2 border-t border-border"
                aria-label="Matching verses"
              >
                {pick.kind === "problem" && <div className="text-[12px] text-muted px-1 py-1.5">{pick.message}</div>}

                {pick.kind === "books" && (pick.books.length === 0 ? (
                  <div className="text-[12px] text-muted px-1 py-1.5">No book matches “{pick.bookQuery}”.</div>
                ) : (
                  <div className="flex flex-col max-h-64 overflow-y-auto">
                    {pick.books.map((book) => (
                      <button key={book.name} onClick={() => changeReference(referenceWithBook(reference, book.name))} className={cx(OPTION_CLASS, "px-2 py-1.5")}>
                        {book.name}
                      </button>
                    ))}
                  </div>
                ))}

                {pick.kind === "chapters" && (
                  <>
                    <div className="text-[11.5px] text-muted px-1">{pick.book.name}: pick a chapter</div>
                    <div className="flex flex-wrap gap-1 max-h-48 overflow-y-auto">
                      {pick.book.chapters.map((chapter) => (
                        <button
                          key={chapter.number}
                          onClick={() => changeReference(pick.book.name + " " + chapter.number)}
                          aria-label={pick.book.name + " " + chapter.number}
                          className={cx(OPTION_CLASS, "w-9 h-7 text-center tabular-nums bg-panel2")}
                        >
                          {chapter.number}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {pick.kind === "verses" && (
                  <>
                    <div className="flex items-center gap-2 px-1">
                      <div className="flex-1 min-w-0">
                        <div className="text-[12.5px] font-semibold text-text truncate">
                          {pick.book.name} {pick.chapter.number} <span className="font-normal text-faint">{translation}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-muted">
                          <span aria-live="polite">{chosen.length} of {pick.chapter.verses.length} ticked</span>
                          <button onClick={() => chooseAll(pick, true)} disabled={chosen.length === pick.chapter.verses.length} className={LINK_CLASS}>All</button>
                          <button onClick={() => chooseAll(pick, false)} disabled={chosen.length === 0} className={LINK_CLASS}>None</button>
                        </div>
                      </div>
                      <button
                        onClick={copy}
                        disabled={!passage}
                        title="Copy the ticked verses, then paste them (Ctrl+V) on a slide"
                        className="flex-none h-7 px-3 rounded-2 border-none bg-accent text-white text-[12px] font-semibold disabled:opacity-40 not-disabled:cursor-pointer"
                      >
                        {copiedKey === selectionKey && passage ? "Copied ✓" : "Copy"}
                      </button>
                    </div>
                    {pick.missingChapter !== null && (
                      <div className="text-[11.5px] text-muted px-1">
                        {pick.book.name} has no chapter {pick.missingChapter}. Showing chapter {pick.chapter.number}.
                      </div>
                    )}
                    {pick.otherBooks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] text-muted">
                        <span>Also matches:</span>
                        {pick.otherBooks.slice(0, MAX_OTHER_BOOKS).map((book) => (
                          <button key={book.name} onClick={() => changeReference(referenceWithBook(reference, book.name))} className={LINK_CLASS}>{book.name}</button>
                        ))}
                      </div>
                    )}
                    <div ref={listRef} key={pick.book.name + "|" + pick.chapter.number} className="flex flex-col max-h-64 overflow-y-auto">
                      {pick.chapter.verses.map((verse, verseIndex) => (
                        <label
                          key={verseIndex}
                          data-verse-index={verseIndex}
                          className={cx("flex items-start gap-2.5 px-2 py-1.5 rounded-1.5 cursor-pointer select-none hover:bg-raise", chosen.includes(verseIndex) && "bg-panel2")}
                        >
                          <span className="flex-none min-w-6 pt-px text-right text-[11px] font-semibold text-accent tabular-nums">{verseLabelOf(verse)}</span>
                          <span className={cx("flex-1 min-w-0 text-[12px] leading-snug break-words", verse.text.trim() ? "text-text" : "text-faint")}>
                            {verse.text.trim() || "(no text)"}
                          </span>
                          <input
                            type="checkbox"
                            checked={chosen.includes(verseIndex)}
                            onChange={(changeEvent) => toggleVerse(verseIndex, (changeEvent.nativeEvent as MouseEvent).shiftKey === true)}
                            aria-label={pick.book.name + " " + pick.chapter.number + ":" + verseLabelOf(verse)}
                            className="flex-none mt-0.5 w-4 h-4 accent-accent cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        );
      }}
    </RibbonMenu>
  );
}
