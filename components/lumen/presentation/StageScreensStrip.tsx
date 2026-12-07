"use client";

import { cx } from "../cx";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { StagePreview } from "../screens/ScreenPreviews";
import { stageStatus } from "../screens/screenStatus";
import type { StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";

// Collapsible thumbnails of every stage screen, with status and a quick Blank toggle.
export function StageScreensStrip({ lumen }: { lumen: UseLumen }) {
  const { state, patch, stageState, stageWindows, remoteStatus, outputStatus } = lumen;
  if (!getElectronDisplay() || state.stageScreens.length === 0) return null;

  const openScreen = (screen: StageScreen) =>
    patch({ screensTabOpen: true, phonesTabOpen: false, mediaTabOpen: false, screensView: screen.id });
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
        <span className="text-[10.5px] font-semibold tracking-[.06em] uppercase">Stage screens</span>
      </button>
      {state.stageStripOpen && (
        <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(120px,1fr))]">
          {state.stageScreens.map((screen) => {
            const status = stageStatus(screen.id, stageWindows, remoteStatus.stageScreens, outputStatus.displays, screen.blanked);
            const blankTitle = screen.blanked ? "Show this screen's content again" : "Show plain black on this screen without closing it";
            return (
              <div key={screen.id} className="flex flex-col gap-1.25 min-w-0">
                <button
                  onClick={() => openScreen(screen)}
                  title={"Open " + screen.name + " in Screens"}
                  aria-label={"Open " + screen.name + " in Screens"}
                  className="block w-full p-0 border border-border rounded-2 bg-transparent overflow-hidden cursor-pointer hover:border-border2"
                >
                  <StagePreview screen={screen} stageState={stageState} />
                </button>
                <div className="flex items-center gap-1.5 min-w-0" title={status.text}>
                  <span className={cx("w-1.5 h-1.5 rounded-full flex-none", status.live ? (screen.blanked ? "bg-warn" : "bg-ok") : "bg-border2")} />
                  <span className="text-[11px] text-text truncate flex-1 min-w-0">{screen.name}</span>
                  <button
                    onClick={() => toggleBlank(screen)}
                    aria-pressed={!!screen.blanked}
                    title={blankTitle}
                    aria-label={blankTitle}
                    className={cx(
                      "flex-none h-5 px-1.5 rounded-1.5 border bg-transparent text-[10px] cursor-pointer transition-colors",
                      screen.blanked ? "border-warn text-warn" : "border-border text-muted hover:text-text"
                    )}
                  >
                    {screen.blanked ? "Blanked" : "Blank"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
