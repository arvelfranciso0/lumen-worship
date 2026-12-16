"use client";

import { useMemo } from "react";
import { matchBibleBooks, parseBibleQuery, resolveBibleQueryTarget } from "../bible/bibleSearch";
import { cx } from "../cx";
import { previewPatch, sameTarget } from "../song/liveView";
import { LAYOUT_SIZE_LIMITS, SIDEBAR_VIEWPORT_SHARE } from "../data";
import type { UseLumen } from "../useLumen";
import type { Breakpoint } from "../hooks/useViewportBreakpoint";
import { BibleBrowser } from "./sidebar/BibleBrowser";
import { LineupDetail } from "./sidebar/LineupDetail";
import { LineupList } from "./sidebar/LineupList";
import { SidebarFilterBar } from "./sidebar/SidebarFilterBar";
import { SidebarTabSwitcher } from "./sidebar/SidebarTabSwitcher";
import { SongList } from "./sidebar/SongList";
import { SermonList } from "./sidebar/SermonList";
import { BackgroundsPanel } from "../modals/BackgroundsPanel";
import { ScreensSidebar } from "../screens/ScreensSidebar";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { PhonesSidebar } from "../phones/PhonesSidebar";
import { leaveSongEditor } from "../songWorkspace/songEditorLeave";

// Songs / Bible / Sermons / Lineups / Media / Screens / Phones; wide above the sidebar and slides on desktop.
export function SidebarTabs({ lumen, wide = false }: { lumen: UseLumen; wide?: boolean }) {
  const { state } = lumen;
  // While a song is being edited, a tab click closes the editor (asking first if it has unsaved changes).
  const patch: UseLumen["patch"] = (change) => {
    if (!state.songEditorOpen) { lumen.patch(change); return; }
    leaveSongEditor(lumen, () => lumen.patch((previousState) => ({
      ...(typeof change === "function" ? change(previousState) : change), songEditorOpen: false,
    })));
  };
  return (
    <SidebarTabSwitcher
      sidebarTab={state.sidebarTab}
      mediaTabOpen={state.mediaTabOpen}
      screensTabOpen={state.screensTabOpen && !!getElectronDisplay()}
      showScreensTab={!!getElectronDisplay()}
      phonesTabOpen={state.phonesTabOpen && !!getElectronRemote()}
      showPhonesTab={!!getElectronRemote()}
      patch={patch}
      wide={wide}
    />
  );
}

export function Sidebar({ lumen, breakpoint }: { lumen: UseLumen; breakpoint: Breakpoint }) {
  const { state, patch, list, passage, bibleBooks } = lumen;

  // The sidebar follows the browsed tab, not what's live.
  const bible = state.sidebarTab === "bible";
  const lineupsMode = state.sidebarTab === "lineups";
  const sermonsTab = state.sidebarTab === "sermons";
  const screensTab = state.screensTabOpen && !!getElectronDisplay();
  const phonesTab = state.phonesTabOpen && !!getElectronRemote();

  // The open lineup stays open while browsing other tabs; ← returns to the list.
  const viewingLineup = state.lineups.find((lineup) => lineup.id === state.viewingLineupId) || null;
  const hasBibleTranslations = state.downloadedTranslations.length > 0;

  // Parses the search query as a Bible reference for filtering/navigation.
  const bibleQuery = useMemo(() => parseBibleQuery(state.query), [state.query]);
  const visibleBibleBooks = useMemo(
    () => matchBibleBooks(bibleBooks, bibleQuery.bookQuery),
    [bibleBooks, bibleQuery.bookQuery]
  );
  const bibleTarget = useMemo(
    () => resolveBibleQueryTarget(bibleBooks, lumen.browsedBible.book, bibleQuery),
    [bibleBooks, lumen.browsedBible.book, bibleQuery]
  );
  const goToBibleQuery = () => {
    if (!bibleTarget) return;
    // A verse in the chapter on screen is shown at once; any other chapter opens as a preview at that verse.
    const target = { kind: "bible" as const, book: bibleTarget.book, chapter: bibleTarget.chapter };
    if (lumen.isPresenting && sameTarget(target, lumen.liveTarget)) { lumen.goLive(target, bibleTarget.verseIndex); return; }
    patch((previousState) => previewPatch(previousState, "bible", { ...target, slideIndex: bibleTarget.verseIndex }));
  };

  const tabsAbove = breakpoint === "desktop";
  const showFilterBar = !lineupsMode && !sermonsTab && !state.mediaTabOpen && !screensTab && !phonesTab;

  const resultCount = bible
    ? (bibleQuery.bookQuery && visibleBibleBooks.length !== bibleBooks.length
      ? visibleBibleBooks.length + " books"
      : passage.length + " verses")
    : list.length + " songs";

  return (
    // Sidebar width is only draggable on desktop.
    <aside
      className={cx(
        "bg-panel flex flex-col min-h-0 overflow-hidden",
        breakpoint === "mobile" ? "flex-1 w-full" : "flex-none",
        // Desktop gets its divider from the resize handle, not a border.
        breakpoint !== "desktop" && "border-r border-border"
      )}
      style={
        breakpoint === "desktop"
          ? { width: `min(${state.layoutSizes.sidebarWidth}px, max(${LAYOUT_SIZE_LIMITS.sidebarWidth.min}px, ${SIDEBAR_VIEWPORT_SHARE}))` }
          : breakpoint === "tablet" ? { width: 320, maxWidth: "85vw" } : undefined
      }
    >
      {(!tabsAbove || showFilterBar) && (
        <div className="p-[14px_14px_10px] flex flex-col gap-2.5 border-b border-border">
          {/* On desktop the tabs sit in a wide bar above the sidebar instead. */}
          {!tabsAbove && <SidebarTabs lumen={lumen} />}

          {showFilterBar && (
            <SidebarFilterBar
              lumen={lumen}
              bible={bible}
              bibleTarget={bibleTarget}
              onGoToBibleQuery={goToBibleQuery}
              hasBibleTranslations={hasBibleTranslations}
              resultCount={resultCount}
            />
          )}
        </div>
      )}

      {screensTab ? (
        <ScreensSidebar lumen={lumen} />
      ) : phonesTab ? (
        <PhonesSidebar lumen={lumen} />
      ) : state.mediaTabOpen ? (
        <BackgroundsPanel lumen={lumen} />
      ) : (
        <>
          {bible && (
            <BibleBrowser lumen={lumen} hasBibleTranslations={hasBibleTranslations} visibleBibleBooks={visibleBibleBooks} />
          )}

          {state.sidebarTab === "songs" && <SongList lumen={lumen} />}

          {sermonsTab && <SermonList lumen={lumen} canEdit={breakpoint !== "mobile"} />}

          {lineupsMode && !viewingLineup && <LineupList lumen={lumen} />}

          {lineupsMode && viewingLineup && (
            <LineupDetail lumen={lumen} lineup={viewingLineup} onBack={() => patch({ viewingLineupId: null })} canBuild={breakpoint !== "mobile"} />
          )}
        </>
      )}
    </aside>
  );
}
