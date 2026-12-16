"use client";

import { cx } from "../cx";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { AudiencePreview, LivestreamPreview, StagePreview } from "../screens/ScreenPreviews";
import { audienceDisplayName, audienceStatus, overlayStatus, stageStatus, type ScreenStatus } from "../screens/screenStatus";
import { isOverlay, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";
import { toggleBlack } from "./screenClears";

type ScreenTileProps = {
  name: string;
  status: ScreenStatus;
  blanked: boolean;
  // A livestream source hides from the stream instead of going black.
  overlay?: boolean;
  onOpen: () => void;
  onToggleBlank: () => void;
  children: React.ReactNode;
};

// A showing screen's thumbnail, status dot, name and Blank toggle.
function ScreenTile({ name, status, blanked, overlay = false, onOpen, onToggleBlank, children }: ScreenTileProps) {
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
        {children}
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

// One line for a screen that isn't showing: status dot, name, why, and its Blank toggle.
function OfflineScreenRow({ name, status, blanked, overlay = false, onOpen, onToggleBlank }: Omit<ScreenTileProps, "children">) {
  return (
    <div className="flex items-center gap-1.5 min-w-0 h-6">
      <span className="w-1.5 h-1.5 rounded-full flex-none bg-border2" />
      <button
        onClick={onOpen}
        title={"Open " + name + " in Screens"}
        className="flex-1 min-w-0 flex items-baseline gap-1.5 border-none bg-transparent p-0 text-left cursor-pointer group"
      >
        <span className="flex-none max-w-[55%] truncate text-[11px] text-text group-hover:underline">{name}</span>
        <span className="min-w-0 truncate text-[10.5px] text-faint">{status.text}</span>
      </button>
      <button
        onClick={onToggleBlank}
        aria-pressed={blanked}
        title={overlay ? (blanked ? "Show it on the stream again" : "Take it off the stream") : (blanked ? "Show this screen's content again" : "Show plain black on this screen when it opens")}
        className={cx(
          "flex-none h-5 px-1.5 border bg-transparent text-[10px] cursor-pointer transition-colors",
          blanked ? "border-warn text-warn" : "border-border text-muted hover:text-text"
        )}
      >
        {overlay ? (blanked ? "Hidden" : "Hide") : blanked ? "Blanked" : "Blank"}
      </button>
    </div>
  );
}

// Collapsible list of the main output and every stage screen: a live thumbnail for each one showing, one line for the rest.
export function StageScreensStrip({ lumen }: { lumen: UseLumen }) {
  const { state, patch, stageState, stageWindows, remoteStatus, outputStatus } = lumen;
  if (!getElectronDisplay() || state.stageScreens.length === 0) return null;

  const openScreen = (screensView: string) =>
    patch({ screensTabOpen: true, phonesTabOpen: false, mediaTabOpen: false, screensView });
  const toggleBlank = (screen: StageScreen) => patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screen.id ? { ...entry, blanked: !entry.blanked } : entry)),
  }));

  const screens: (Omit<ScreenTileProps, "children"> & { key: string; picture: React.ReactNode })[] = [
    {
      key: "audience",
      name: audienceDisplayName(state.audienceName),
      status: audienceStatus(outputStatus, state.outputEnabled, state.outputDisplayIds),
      blanked: state.black,
      onOpen: () => openScreen("audience"),
      onToggleBlank: () => patch(toggleBlack),
      picture: <AudiencePreview lumen={lumen} />,
    },
    ...state.stageScreens.map((screen) => ({
      key: screen.id,
      name: screen.name,
      status: isOverlay(screen)
        ? overlayStatus(screen.id, remoteStatus.stageScreens, screen.blanked)
        : stageStatus(screen.id, stageWindows, remoteStatus.stageScreens, outputStatus.displays, screen.blanked),
      blanked: !!screen.blanked,
      overlay: isOverlay(screen),
      onOpen: () => openScreen(screen.id),
      onToggleBlank: () => toggleBlank(screen),
      picture: isOverlay(screen) ? <LivestreamPreview lumen={lumen} screen={screen} /> : <StagePreview screen={screen} stageState={stageState} />,
    })),
  ];
  const showing = screens.filter((screen) => screen.status.live);
  const offline = screens.filter((screen) => !screen.status.live);

  return (
    <div className="flex-none pt-2.5 border-t border-border">
      <button
        onClick={() => patch((previousState) => ({ stageStripOpen: !previousState.stageStripOpen }))}
        aria-expanded={state.stageStripOpen}
        className="flex items-center gap-1.25 w-full bg-transparent border-none p-0 mb-1.75 cursor-pointer text-faint hover:text-text"
      >
        <span className={cx("inline-block text-[13px] transition-transform duration-150", state.stageStripOpen && "rotate-90")}>▸</span>
        <span className="text-[10.5px] font-semibold tracking-[.06em] uppercase">Screens</span>
        <span className="ml-auto text-[10.5px] font-normal normal-case tracking-normal">
          {showing.length} of {screens.length} showing
        </span>
      </button>
      {state.stageStripOpen && (
        <div className="flex flex-col gap-2">
          {showing.length > 0 && (
            <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(120px,1fr))]">
              {showing.map(({ key, picture, ...tile }) => <ScreenTile key={key} {...tile}>{picture}</ScreenTile>)}
            </div>
          )}
          {offline.length > 0 && (
            <div className="flex flex-col">
              {offline.map(({ key, name, status, blanked, overlay, onOpen, onToggleBlank }) => (
                <OfflineScreenRow key={key} name={name} status={status} blanked={blanked} overlay={overlay} onOpen={onOpen} onToggleBlank={onToggleBlank} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
