"use client";

import { SlideImagesContext, slideImageUrls } from "./presentation/slideImages";
import dynamic from "next/dynamic";
import { useEffect, useMemo, type CSSProperties } from "react";
import { Header } from "./layout/Header";
import { MainPanel } from "./layout/MainPanel";
import { MobileTabBar } from "./layout/MobileTabBar";
import { PreviewPanel } from "./presentation/PreviewPanel";
import { ResizeHandle } from "./layout/ResizeHandle";
import { Sidebar, SidebarTabs } from "./layout/Sidebar";
import { BackgroundsPanel } from "./modals/BackgroundsPanel";
import { getElectronDisplay } from "./electron-bridges/electronDisplay";
import { getElectronRemote } from "./electron-bridges/electronRemote";
import { useLumen, type LumenProps } from "./useLumen";
import { useViewportBreakpoint } from "./hooks/useViewportBreakpoint";
import { useInterfaceZoom } from "./hooks/useInterfaceZoom";
import { useCloseGuard } from "./hooks/useCloseGuard";
import { BuilderReturnBar } from "./lineups/BuilderReturnBar";
import { tripIsOver } from "./lineups/builderReturn";

// Lazily loads each modal/overlay so its code splits into its own chunk.
const SettingsModal = dynamic(() => import("./modals/SettingsModal").then((mod) => mod.SettingsModal), { ssr: false });
const SongEditorModal = dynamic(() => import("./modals/SongEditorModal").then((mod) => mod.SongEditorModal), { ssr: false });
const SongWorkspace = dynamic(() => import("./songWorkspace/SongWorkspace").then((mod) => mod.SongWorkspace), { ssr: false });
const SermonWorkspace = dynamic(() => import("./sermonWorkspace/SermonWorkspace").then((mod) => mod.SermonWorkspace), { ssr: false });
const LineupBuilder = dynamic(() => import("./lineups/LineupBuilder").then((mod) => mod.LineupBuilder), { ssr: false });
const PresentationOverlay = dynamic(() => import("./presentation/PresentationOverlay").then((mod) => mod.PresentationOverlay), { ssr: false });
const TourOverlay = dynamic(() => import("./tour/TourOverlay").then((mod) => mod.TourOverlay), { ssr: false });
const LineupItemDialog = dynamic(() => import("./modals/LineupItemDialog").then((mod) => mod.LineupItemDialog), { ssr: false });
const LineupExportDialog = dynamic(() => import("./modals/LineupExportDialog").then((mod) => mod.LineupExportDialog), { ssr: false });
const LineupImportDialog = dynamic(() => import("./modals/LineupImportDialog").then((mod) => mod.LineupImportDialog), { ssr: false });
const ConfirmDialog = dynamic(() => import("./modals/ConfirmDialog").then((mod) => mod.ConfirmDialog), { ssr: false });
const HotkeysModal = dynamic(() => import("./modals/HotkeysModal").then((mod) => mod.HotkeysModal), { ssr: false });
const BibleTranslationsPanel = dynamic(() => import("./bible/BibleTranslationsPanel").then((mod) => mod.BibleTranslationsPanel), { ssr: false });
const GlobalSearchModal = dynamic(() => import("./modals/GlobalSearchModal").then((mod) => mod.GlobalSearchModal), { ssr: false });

export function LumenApp(props: LumenProps) {
  const lumen = useLumen(props);
  const breakpoint = useViewportBreakpoint();
  const imageUrls = useMemo(() => slideImageUrls(lumen.allLooks), [lumen.allLooks]);
  useInterfaceZoom(lumen.state.uiScale);
  useCloseGuard(lumen);
  const isDesktop = breakpoint === "desktop";
  const isMobile = breakpoint === "mobile";
  const isTablet = breakpoint === "tablet";

  const accentVars: CSSProperties = {
    ["--accent" as string]: lumen.accent,
    ["--accent-soft" as string]: lumen.accent + "26",
  };

  // Hiding a panel collapses it to a one-click vertical strip rather than removing it.
  const sidebarShown = lumen.state.layoutVisibility.sidebar;
  const previewShown = lumen.state.layoutVisibility.preview;

  // The Sermons tab replaces the sidebar and slides with its own slide editor, except on phones.
  const { sidebarTab, mediaTabOpen, screensTabOpen, phonesTabOpen } = lumen.state;
  const showSermonWorkspace = !isMobile && sidebarTab === "sermons" && !mediaTabOpen && !screensTabOpen && !phonesTabOpen;
  // Adding or editing a song takes over the same space until it's saved or cancelled.
  const showSongWorkspace = !isMobile && lumen.state.songEditorOpen;
  // On desktop the Media tab's backgrounds fill the sidebar and slides area.
  const showMediaPanel = isDesktop && !showSongWorkspace && mediaTabOpen
    && !(screensTabOpen && getElectronDisplay()) && !(phonesTabOpen && getElectronRemote());
  // The lineup builder fills the same space on the Lineups tab while a lineup is open in it.
  const builderLineup = lumen.state.lineups.find((lineup) => lineup.id === lumen.state.lineupBuilderId);
  const showLineupBuilder = !isMobile && !showSongWorkspace && !!builderLineup && sidebarTab === "lineups"
    && !mediaTabOpen && !screensTabOpen && !phonesTabOpen;
  // Making a song or sermon for the lineup in the builder shows the way back above its editor.
  const { builderReturn } = lumen.state;
  const showReturnBar = builderReturn?.kind === "song" ? showSongWorkspace : showSermonWorkspace && !showSongWorkspace;
  const { patch } = lumen;
  const tripDropped = !showLineupBuilder && tripIsOver(lumen.state);
  useEffect(() => {
    if (tripDropped) patch({ builderReturn: null });
  }, [tripDropped, patch]);
  const showWorkspace = showSermonWorkspace || showSongWorkspace || showMediaPanel || showLineupBuilder;

  // Sidebar display mode by breakpoint: inline sibling, overlay drawer, or full body.
  const showInlineSidebar = isDesktop && sidebarShown && !showWorkspace;
  const showDrawerSidebar = isTablet && lumen.state.sidebarDrawerOpen && !showSongWorkspace;
  const showMobileSidebar = isMobile && lumen.state.mobileView === "library";
  const showMain = !isMobile || lumen.state.mobileView === "slides";
  const showPreview = !isMobile ? previewShown : lumen.state.mobileView === "live";

  // Sidebar and slides area; on desktop they sit under the wide tab bar.
  const sidebarAndSlides = (
    <>
      {showDrawerSidebar && (
        <div
          onClick={() => lumen.patch({ sidebarDrawerOpen: false })}
          className="fixed inset-x-0 top-14 short:top-12 bottom-0 z-55 bg-[rgba(6,6,8,.55)]"
        />
      )}

      {showInlineSidebar && <Sidebar lumen={lumen} breakpoint={breakpoint} />}

      {showDrawerSidebar && (
        <div className="fixed top-14 short:top-12 left-0 bottom-0 z-60 shadow-app flex">
          <Sidebar lumen={lumen} breakpoint={breakpoint} />
        </div>
      )}

      {showMobileSidebar && <Sidebar lumen={lumen} breakpoint={breakpoint} />}

      {isDesktop && !showWorkspace && (sidebarShown ? (
        <ResizeHandle
          axis="horizontal"
          onResizeDelta={(deltaPixels, handle) => lumen.adjustLayoutSize("sidebarWidth", deltaPixels, handle?.previousElementSibling?.getBoundingClientRect().width)}
        />
      ) : (
        <button
          onClick={() => lumen.toggleLayoutPanel("sidebar")}
          title="Show Library panel"
          className="w-5 flex-none bg-panel2 border-r border-border text-faint cursor-pointer [writing-mode:vertical-rl] text-[10px] font-semibold tracking-[.06em] uppercase py-2.5 hover:text-text hover:bg-raise"
        >
          Library
        </button>
      ))}

      {showMain && (
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-panel">
          {showReturnBar && builderReturn && <BuilderReturnBar lumen={lumen} trip={builderReturn} />}
          {showSongWorkspace ? <SongWorkspace lumen={lumen} />
            : showSermonWorkspace ? <SermonWorkspace lumen={lumen} />
              : showMediaPanel ? <BackgroundsPanel lumen={lumen} wide />
                : showLineupBuilder && builderLineup ? <LineupBuilder lumen={lumen} lineup={builderLineup} /> : <MainPanel lumen={lumen} />}
        </main>
      )}
    </>
  );

  return (
    <SlideImagesContext.Provider value={imageUrls}>
      <div data-theme={lumen.theme} style={accentVars} className="h-screen min-w-80 flex flex-col bg-bg text-text overflow-hidden">
        <Header lumen={lumen} breakpoint={breakpoint} />
        <div className="flex-1 flex min-h-0 relative">
          {isDesktop ? (
            // The tabs span the sidebar and slides, up to the preview panel.
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              <div className="flex-none p-[10px_14px] border-b border-border bg-panel">
                <SidebarTabs lumen={lumen} wide />
              </div>
              <div className="flex-1 flex min-h-0">{sidebarAndSlides}</div>
            </div>
          ) : sidebarAndSlides}

          {isDesktop && (previewShown ? (
            <ResizeHandle
              axis="horizontal"
              onResizeDelta={(deltaPixels, handle) => lumen.adjustLayoutSize("previewWidth", -deltaPixels, handle?.nextElementSibling?.getBoundingClientRect().width)}
            />
          ) : (
            <button
              onClick={() => lumen.toggleLayoutPanel("preview")}
              title="Show Preview panel"
              className="w-5 flex-none self-stretch bg-panel2 border-l border-border text-faint cursor-pointer [writing-mode:vertical-rl] text-[10px] font-semibold tracking-[.06em] uppercase py-2.5 hover:text-text hover:bg-raise"
            >
              Preview
            </button>
          ))}

          {showPreview && <PreviewPanel lumen={lumen} breakpoint={breakpoint} />}
        </div>
        {isMobile && <MobileTabBar lumen={lumen} />}
        {lumen.state.settingsOpen && <SettingsModal lumen={lumen} />}
        {isMobile && lumen.state.songEditorOpen && <SongEditorModal lumen={lumen} />}
        {lumen.state.presenting && <PresentationOverlay lumen={lumen} />}
        {/* Stays mounted so it can decide on its own when to auto-start. */}
        <TourOverlay lumen={lumen} />
        {lumen.state.lineupItemDialog && <LineupItemDialog lumen={lumen} />}
        {lumen.state.lineupExportId && <LineupExportDialog lumen={lumen} />}
        {lumen.state.lineupImport && <LineupImportDialog lumen={lumen} />}
        {lumen.state.confirmDialog && <ConfirmDialog lumen={lumen} />}
        {lumen.state.hotkeysOpen && <HotkeysModal lumen={lumen} />}
        {lumen.state.bibleTranslationsPanelOpen && <BibleTranslationsPanel lumen={lumen} />}
        {lumen.state.globalSearchOpen && <GlobalSearchModal lumen={lumen} />}
      </div>
    </SlideImagesContext.Provider>
  );
}
