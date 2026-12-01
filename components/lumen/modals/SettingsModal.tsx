"use client";

import { LAYOUT_PANELS, UI_SCALE_OPTIONS } from "../data";
import { getElectronZoom } from "../electron-bridges/electronZoom";
import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import { useBackdropClose } from "../hooks/useBackdropClose";
import type { UseLumen } from "../useLumen";

export function SettingsModal({ lumen }: { lumen: UseLumen }) {
  const { state, patch, theme, toggleLayoutPanel, resetLayout, updateStatus } = lumen;
  const close = () => patch({ settingsOpen: false });
  const backdropProps = useBackdropClose(close);

  if (!state.settingsOpen) return null;

  const updateStatusLabel =
    !state.autoUpdateEnabled ? "Won't check for updates automatically"
    : updateStatus.status === "downloaded" ? "Update " + updateStatus.version + " ready — restart to install"
    : updateStatus.status === "downloading" ? "Downloading update… " + Math.round(updateStatus.percent) + "%"
    : updateStatus.status === "available" && updateStatus.isBeta ? "Beta " + updateStatus.version + " available — download it from Updates"
    : updateStatus.status === "available" ? "Update " + updateStatus.version + " available"
    : updateStatus.status === "checking" ? "Checking for updates…"
    : updateStatus.status === "error" ? "Last update check failed"
    : "Up to date";

  return (
    <div
      {...backdropProps}
      className="fixed inset-0 z-120 bg-[rgba(6,6,8,.6)] backdrop-blur-[6px] flex items-center justify-center"
    >
      <div
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="w-155 max-w-[92vw] max-h-[86vh] flex flex-col rounded-[18px] border border-border2 bg-panel shadow-app overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="flex items-center justify-between p-[18px_20px_14px] border-b border-border">
          <div>
            <div className="text-[16px] font-semibold tracking-[-0.02em]">Presentation settings</div>
            <div className="text-[12.5px] text-muted mt-0.75">Applies to the audience display only.</div>
          </div>
          <InteractiveButton
            onClick={close}
            className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[15px] hover:text-text"
          >
            ✕
          </InteractiveButton>
        </div>

        <div className="p-[18px_20px] flex flex-col gap-4.5 overflow-y-auto flex-1">

          <div className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2">
            <div>
              <div className="text-[13px] font-medium">Dark mode</div>
              <div className="text-[12px] text-muted mt-0.5">Switches the operator screen between dark and light.</div>
            </div>
            <button
              onClick={() => patch({ theme: theme === "dark" ? "light" : "dark" })}
              className={cx("w-11 h-6.5 rounded-5 border-none cursor-pointer p-0.75 flex", theme === "dark" ? "justify-end bg-accent" : "justify-start bg-border2")}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
            </button>
          </div>

          {getElectronZoom() && (
            <div className="flex items-center justify-between gap-3 p-[12px_14px] border border-border rounded-xl bg-panel2">
              <div>
                <div className="text-[13px] font-medium">Interface size</div>
                <div className="text-[12px] text-muted mt-0.5">Makes buttons and text smaller or larger to fit your screen.</div>
              </div>
              <div className="flex flex-none gap-1 p-0.75 rounded-2.25 border border-border bg-panel">
                {UI_SCALE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => patch({ uiScale: option.value })}
                    className={cx(
                      "h-7 px-2.5 rounded-1.75 border-none text-[12px] cursor-pointer",
                      state.uiScale === option.value ? "bg-accent-soft text-accent font-semibold" : "bg-transparent text-muted hover:text-text"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2">
            <div>
              <div className="text-[13px] font-medium">Automatic updates</div>
              <div className="text-[12px] text-muted mt-0.5">{updateStatusLabel}</div>
            </div>
            <button
              onClick={() => patch((previousState) => ({ autoUpdateEnabled: !previousState.autoUpdateEnabled }))}
              className={cx("w-11 h-6.5 rounded-5 border-none cursor-pointer p-0.75 flex", state.autoUpdateEnabled ? "justify-end bg-accent" : "justify-start bg-border2")}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
            </button>
          </div>

          <div className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2">
            <div>
              <div className="text-[13px] font-medium">Receive beta updates</div>
              <div className="text-[12px] text-muted mt-0.5">
                Get early versions before they&apos;re released to everyone. Betas never download without asking.
              </div>
            </div>
            <button
              onClick={() => patch((previousState) => ({ betaUpdatesEnabled: !previousState.betaUpdatesEnabled }))}
              className={cx("w-11 h-6.5 rounded-5 border-none cursor-pointer p-0.75 flex", state.betaUpdatesEnabled ? "justify-end bg-accent" : "justify-start bg-border2")}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
            </button>
          </div>

          <div className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2">
            <div>
              <div className="text-[13px] font-medium">Performance Mode</div>
              <div className="text-[12px] text-muted mt-0.5">Forces slide transitions to Cut, for slower machines.</div>
            </div>
            <button
              onClick={() => patch((previousState) => ({ performanceMode: !previousState.performanceMode }))}
              className={cx("w-11 h-6.5 rounded-5 border-none cursor-pointer p-0.75 flex", state.performanceMode ? "justify-end bg-accent" : "justify-start bg-border2")}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
            </button>
          </div>

          <div className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2">
            <div>
              <div className="text-[13px] font-medium">Product tour</div>
              <div className="text-[12px] text-muted mt-0.5">Replays the walkthrough for whichever section (Songs/Bible/Lineups) you&apos;re currently in.</div>
            </div>
            <InteractiveButton
              onClick={() => patch((previousState) => ({
                tourSeen: { ...previousState.tourSeen, [previousState.sidebarTab]: false },
                tourMode: previousState.sidebarTab, tourStep: 0, settingsOpen: false,
              }))}
              className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text"
            >
              Replay
            </InteractiveButton>
          </div>

          <div className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2">
            <div>
              <div className="text-[13px] font-medium">Keyboard shortcuts</div>
              <div className="text-[12px] text-muted mt-0.5">Full reference for presenting and editing.</div>
            </div>
            <InteractiveButton
              onClick={() => patch({ hotkeysOpen: true, settingsOpen: false })}
              className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text"
            >
              View
            </InteractiveButton>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2.25">
              <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">Layout panels</div>
              <InteractiveButton
                onClick={resetLayout}
                className="text-[12px] text-muted border-none cursor-pointer px-1 py-0.5 hover:text-text"
              >
                Reset layout
              </InteractiveButton>
            </div>
            <div className="flex flex-col gap-2">
              {LAYOUT_PANELS.map((panel) => {
                const visible = state.layoutVisibility[panel.id];
                return (
                  <div
                    key={panel.id}
                    className="flex items-center justify-between p-[12px_14px] border border-border rounded-xl bg-panel2"
                  >
                    <div>
                      <div className="text-[13px] font-medium">{panel.label}</div>
                      <div className="text-[12px] text-muted mt-0.5">{panel.description}</div>
                    </div>
                    <button
                      onClick={() => toggleLayoutPanel(panel.id)}
                      className={cx("w-11 h-6.5 rounded-5 border-none cursor-pointer p-0.75 flex", visible ? "justify-end bg-accent" : "justify-start bg-border2")}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.25 p-[14px_20px] border-t border-border bg-panel2">
          <InteractiveButton
            onClick={close}
            className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text"
          >
            Cancel
          </InteractiveButton>
          <button onClick={close} className="h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}
