"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { cx } from "../cx";
import { InteractiveInput } from "../ui/Interactive";
import { parseVerseResultId, searchAll, type SearchResult } from "../search/globalSearch";
import { useBackdropClose } from "../hooks/useBackdropClose";
import { previewPatch } from "../song/liveView";
import type { ViewTarget } from "../lumenState";
import type { UseLumen } from "../useLumen";

const KIND_LABEL: Record<SearchResult["kind"], string> = {
  song: "Song", sermon: "Sermon", "bible-book": "Bible", "bible-verse": "Verse", lineup: "Lineup", background: "Background", "slide-note": "Note",
};

const RESULT_ID_PREFIX = "global-search-result-";

export function GlobalSearchModal({ lumen }: { lumen: UseLumen }) {
  const { state, patch, lineupLibrary, bibleBooks, pickableLooks } = lumen;
  const close = () => patch({ globalSearchOpen: false });
  const backdropProps = useBackdropClose(close);

  // Typing stays quick: the results catch up with the query a moment later.
  const searchedQuery = useDeferredValue(state.globalSearchQuery);
  const results = useMemo(
    () => searchAll(searchedQuery, {
      songs: lineupLibrary.songs, sermons: state.sermons, bibleBooks, lineups: state.lineups, looks: pickableLooks,
    }),
    [searchedQuery, lineupLibrary.songs, state.sermons, bibleBooks, state.lineups, pickableLooks]
  );
  // The result the arrow keys are on; a new query starts again at the first.
  const [highlight, setHighlight] = useState({ query: "", index: 0 });
  const highlightedIndex = highlight.query === state.globalSearchQuery ? Math.min(highlight.index, Math.max(results.length - 1, 0)) : 0;

  if (!state.globalSearchOpen) return null;

  const select = (result: SearchResult) => {
    // Songs and verses open as a preview in their tab; nothing on screen changes.
    const openIn = (tab: "songs" | "bible", target: ViewTarget) => patch((previousState) => ({
      ...previewPatch(previousState, tab, target),
      sidebarTab: tab, mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false, globalSearchOpen: false, globalSearchQuery: "",
    }));
    if (result.kind === "song") {
      openIn("songs", { kind: "song", songId: result.id });
    } else if (result.kind === "slide-note") {
      const [songId, sectionIndex] = result.id.split("|");
      openIn("songs", { kind: "song", songId, slideIndex: Number(sectionIndex) });
    } else if (result.kind === "sermon") {
      patch({ sidebarTab: "sermons", openSermonId: result.id, sermonSlideIndex: 0, mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false, globalSearchOpen: false, globalSearchQuery: "" });
    } else if (result.kind === "bible-verse") {
      const { book, chapter, verseIndex } = parseVerseResultId(result.id);
      openIn("bible", { kind: "bible", book, chapter, slideIndex: verseIndex });
    } else if (result.kind === "bible-book") {
      openIn("bible", { kind: "bible", book: result.id, chapter: 1 });
    } else if (result.kind === "lineup") {
      const lineup = state.lineups.find((entry) => entry.id === result.id);
      if (lineup) patch({ sidebarTab: "lineups", viewingLineupId: lineup.id, mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false, globalSearchOpen: false, globalSearchQuery: "" });
    } else if (result.kind === "background") {
      patch({ mediaTabOpen: true, mediaView: "backgrounds", screensTabOpen: false, phonesTabOpen: false, globalSearchOpen: false, globalSearchQuery: "" });
    }
  };

  // Up and Down move through the results and Enter opens the one they're on.
  const onSearchKeyDown = (keyEvent: React.KeyboardEvent) => {
    if (keyEvent.key === "Enter" && results[highlightedIndex]) {
      keyEvent.preventDefault();
      select(results[highlightedIndex]);
    } else if ((keyEvent.key === "ArrowDown" || keyEvent.key === "ArrowUp") && results.length > 0) {
      keyEvent.preventDefault();
      const step = keyEvent.key === "ArrowDown" ? 1 : -1;
      const index = (highlightedIndex + step + results.length) % results.length;
      setHighlight({ query: state.globalSearchQuery, index });
      document.getElementById(RESULT_ID_PREFIX + index)?.scrollIntoView({ block: "nearest" });
    }
  };

  return (
    <div
      {...backdropProps}
      className="fixed inset-0 z-140 bg-[rgba(6,6,8,.6)] backdrop-blur-[6px] flex items-start justify-center pt-[12vh]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onClick={(e) => e.stopPropagation()}
        className="w-130 max-w-[92vw] max-h-[60vh] flex flex-col border border-border2 bg-panel shadow-app overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="p-3 border-b border-border">
          <InteractiveInput
            autoFocus
            value={state.globalSearchQuery}
            onChange={(changeEvent) => patch({ globalSearchQuery: changeEvent.target.value })}
            onKeyDown={onSearchKeyDown}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="global-search-results"
            aria-activedescendant={results.length > 0 ? RESULT_ID_PREFIX + highlightedIndex : undefined}
            placeholder="Search songs, sermons, Bible verses, lineups, backgrounds…"
            className="w-full h-10 px-3 border border-border bg-panel2 text-text text-[14px] outline-none focus:border-accent"
          />
        </div>
        <div id="global-search-results" role="listbox" className="overflow-y-auto flex-1 p-1.5">
          {state.globalSearchQuery.trim() === "" ? (
            <div className="p-[24px_16px] text-center text-[12.5px] text-muted">Start typing to search everything.</div>
          ) : results.length === 0 ? (
            <div className="p-[24px_16px] text-center text-[12.5px] text-muted">No results for &ldquo;{state.globalSearchQuery}&rdquo;.</div>
          ) : (
            results.map((result, resultIndex) => (
              <button
                key={result.kind + "|" + result.id}
                id={RESULT_ID_PREFIX + resultIndex}
                role="option"
                aria-selected={resultIndex === highlightedIndex}
                onClick={() => select(result)}
                className={cx(
                  "flex items-center gap-2.5 w-full text-left p-[9px_10px] border-none cursor-pointer hover:bg-panel2",
                  resultIndex === highlightedIndex ? "bg-panel2" : "bg-transparent",
                )}
              >
                <span className="text-[10px] font-mono text-faint border border-border px-1.5 py-0.5 flex-none">
                  {KIND_LABEL[result.kind]}
                </span>
                <span className="flex-1 min-w-0 truncate text-[13px] text-text">{result.title}</span>
                {result.subtitle && (
                  <span className={cx("text-[11.5px] text-muted truncate flex-none", result.kind === "bible-verse" ? "max-w-72" : "max-w-30")}>
                    {result.subtitle}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
