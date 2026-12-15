"use client";

import { cx } from "../cx";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { AudiencePreview, LivestreamPreview, StagePreview } from "../screens/ScreenPreviews";
import { audienceDisplayName, audienceStatus, overlayStatus, stageStatus, type ScreenStatus } from "../screens/screenStatus";
import { isOverlay, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";

type ScreenTileProps = {
  name: string;
  status: ScreenStatus;
  blanked: boolean;
  // A livestream source hides from the stream instead of going black.
  overlay?: boolean;
  // The picture's shape, kept while it's offline.
  aspectRatio: string | number;
  // What the offline picture says; "Offline" unless given.
  offlineTitle?: string;
  onOpen: () => void;
  onToggleBlank: () => void;
  children: React.ReactNode;
};

// Shown in place of a screen's picture while nothing is showing that screen.
function OfflinePreview({ title, detail, aspectRatio }: { title: string; detail: string; aspectRatio: string | number }) {
  return (
    <div className="w-full flex flex-col items-center justify-center gap-0.5 px-2 bg-black text-center" style={{ aspectRatio }}>
      <span className="text-[11px] font-semibold text-white/55">{title}</span>
      <span className="max-w-full text-[10px] text-white/35 truncate">{detail}</span>
    </div>
  );
}

// One screen's thumbnail, status dot, name and Blank toggle; the thumbnail follows what's live only while the screen is showing.
function ScreenTile({ name, status, blanked, overlay = false, aspectRatio, offlineTitle = "Offline", onOpen, onToggleBlank, children }: ScreenTileProps) {
  const blankTitle = overlay
    ? (blanked ? "Show it on the stream again" : "Take it off the stream")
    : (blanked ? "Show this screen's content again" : "Show plain black on this screen without closing it");
  return (
    <div className="flex flex-col gap-1.25 min-w-0">
      <button
        onClick={onOpen}
        title={"Open " + name + " in Screens"}
        aria-label={"Open " + name + " in Screens"}
        className="block w-full p-0 border border-border bg-transparent overflow-hidden cursor-pointer hover:border-border2"
      >
        {status.live ? children : <OfflinePreview title={offlineTitle} detail={status.text} aspectRatio={aspectRatio} />}
      </button>
      <div className="flex items-center gap-1.5 min-w-0" title={status.text}>
        <span className={cx("w-1.5 h-1.5 rounded-full flex-none", status.live ? (blanked ? "bg-warn" : "bg-ok") : "bg-border2")} />
        <span className="text-[11px] text-text truncate flex-1 min-w-0">{name}</span>
        <button
          onClick={onToggleBlank}
          aria-pressed={blanked}
          title={blankTitle}
          aria-label={blankTitle}
          className={cx(
            "flex-none h-5 px-1.5 border bg-transparent text-[10px] cursor-pointer transition-colors",
            blanked ? "border-warn text-warn" : "border-border text-muted hover:text-text"
          )}
        >
          {overlay ? (blanked ? "Hidden" : "Hide") : blanked ? "Blanked" : "Blank"}
        </button>
      </div>
    </div>
  );
}

// Collapsible thumbnails of the main output and every stage screen, with status and a quick Blank toggle; offline screens show no picture.
export function StageScreensStrip({ lumen }: { lumen: UseLumen }) {
  const { state, patch, stageState, stageWindows, remoteStatus, outputStatus } = lumen;
  if (!getElectronDisplay() || state.stageScreens.length === 0) return null;

  const openScreen = (screensView: string) =>
    patch({ screensTabOpen: true, phonesTabOpen: false, mediaTabOpen: false, screensView });
  const toggleBlank = (screen: StageScreen) => patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screen.id ? { ...entry, blanked: !entry.blanked } : entry)),
  }));

  return (
    <div className="flex-none pt-2.5 border-t border-border">
      <button
        onClick={() => patch((previousState) => ({ stageStripOpen: !previousState.stageStripOpen }))}
        aria-expanded={state.stageStripOpen}
        className="flex items-center gap-1.25 w-full bg-transparent border-none p-0 mb-1.75 cursor-pointer text-faint hover:text-text"
      >
        <span className={cx("inline-block text-[13px] transition-transform duration-150", state.stageStripOpen && "rotate-90")}>▸</span>
        <span className="text-[10.5px] font-semibold tracking-[.06em] uppercase">Screens</span>
      </button>
      {state.stageStripOpen && (
        <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(120px,1fr))]">
          <ScreenTile
            name={audienceDisplayName(state.audienceName)}
            status={audienceStatus(outputStatus, state.outputEnabled, state.outputDisplayIds)}
            blanked={state.black}
            aspectRatio={lumen.outputAspectRatio}
            offlineTitle={lumen.isPresenting ? "Offline" : "Not presenting"}
            onOpen={() => openScreen("audience")}
            onToggleBlank={() => patch((previousState) => ({ black: !previousState.black, blank: false }))}
          >
            <AudiencePreview lumen={lumen} />
          </ScreenTile>
          {state.stageScreens.map((screen) => (
            <ScreenTile
              key={screen.id}
              name={screen.name}
              status={isOverlay(screen)
                ? overlayStatus(screen.id, remoteStatus.stageScreens, screen.blanked)
                : stageStatus(screen.id, stageWindows, remoteStatus.stageScreens, outputStatus.displays, screen.blanked)}
              blanked={!!screen.blanked}
              overlay={isOverlay(screen)}
              aspectRatio="16 / 9"
              onOpen={() => openScreen(screen.id)}
              onToggleBlank={() => toggleBlank(screen)}
            >
              {isOverlay(screen)
                ? <LivestreamPreview lumen={lumen} screen={screen} />
                : <StagePreview screen={screen} stageState={stageState} />}
            </ScreenTile>
          ))}
        </div>
      )}
    </div>
  );
}
