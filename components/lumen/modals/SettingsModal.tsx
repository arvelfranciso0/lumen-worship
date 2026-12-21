"use client";

import { useState } from "react";
import { LAYOUT_PANELS, UI_SCALE_OPTIONS } from "../data";
import { getElectronZoom } from "../electron-bridges/electronZoom";
import { cx } from "../cx";
import { InteractiveButton } from "../ui/Interactive";
import { AppearanceIcon, LayoutIcon, PerformanceIcon, SettingsIcon, UpdateIcon } from "../ui/icons";
import { useBackdropClose } from "../hooks/useBackdropClose";
import type { UseLumen } from "../useLumen";

type SettingsSectionId = "general" | "appearance" | "layout" | "performance" | "updates";

const SETTINGS_SECTIONS: { id: SettingsSectionId; label: string; title: string; Icon: (props: { className?: string }) => React.ReactNode }[] = [
  { id: "general", label: "General", title: "General", Icon: SettingsIcon },
  { id: "appearance", label: "Appearance", title: "Appearance", Icon: AppearanceIcon },
  { id: "layout", label: "Layout", title: "Layout panels", Icon: LayoutIcon },
  { id: "performance", label: "Performance", title: "Performance", Icon: PerformanceIcon },
  { id: "updates", label: "Updates", title: "Updates", Icon: UpdateIcon },
];

const ROW_BUTTON_CLASS =
  "h-8.5 px-3.5 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text";

function Toggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      onClick={onToggle}
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={cx("w-11 h-6.5 flex-none border-none cursor-pointer p-0.75 flex", on ? "justify-end bg-accent" : "justify-start bg-border2")}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]" />
    </button>
  );
}

// One setting: name and description on the left, its control on the right.
function SettingRow({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 p-[14px_16px] max-sm:flex-col max-sm:items-start">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium">{title}</div>
        <div className="text-[12px] text-muted mt-0.5 leading-normal">{description}</div>
      </div>
      <div className="flex-none">{children}</div>
    </div>
  );
}

function SettingCard({ children }: { children: React.ReactNode }) {
  return <div className="border border-border bg-panel2 divide-y divide-border">{children}</div>;
}

export function SettingsModal({ lumen }: { lumen: UseLumen }) {
  const { state, patch, theme, toggleLayoutPanel, resetLayout, updateStatus } = lumen;
  const [sectionId, setSectionId] = useState<SettingsSectionId>("general");
  const close = () => patch({ settingsOpen: false });
  const backdropProps = useBackdropClose(close);

  if (!state.settingsOpen) return null;

  const section = SETTINGS_SECTIONS.find((entry) => entry.id === sectionId) ?? SETTINGS_SECTIONS[0];

  const updateStatusLabel =
    !state.autoUpdateEnabled ? "Won't check for updates automatically"
    : updateStatus.status === "downloaded" ? "Update " + updateStatus.version + " ready. It installs when you close or restart Lumen"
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
        role="dialog"
        aria-label="Settings"
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="w-210 max-w-[94vw] h-[min(620px,88vh)] flex flex-col border border-border2 bg-panel shadow-app overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="flex-none flex items-center justify-between p-[16px_20px] border-b border-border">
          <div className="text-[16px] font-semibold tracking-[-0.02em]">Settings</div>
          <InteractiveButton
            onClick={close}
            aria-label="Close settings"
            className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[15px] hover:text-text"
          >
            ✕
          </InteractiveButton>
        </div>

        <div className="flex-1 min-h-0 flex max-sm:flex-col">
          <nav
            aria-label="Settings sections"
            className="flex-none w-52 p-3 border-r border-border flex flex-col gap-0.5 overflow-y-auto max-sm:w-full max-sm:flex-row max-sm:border-r-0 max-sm:border-b max-sm:overflow-x-auto"
          >
            {SETTINGS_SECTIONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setSectionId(id)}
                aria-current={id === sectionId ? "page" : undefined}
                className={cx(
                  "flex items-center gap-2.5 h-9 px-3 border-none cursor-pointer text-[13px] text-left whitespace-nowrap transition-colors max-sm:flex-none",
                  id === sectionId ? "bg-accent text-white font-semibold" : "bg-transparent text-muted hover:text-text hover:bg-panel2"
                )}
              >
                <Icon className="w-4 h-4 flex-none" />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex-1 min-w-0 overflow-y-auto p-[18px_20px]">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[11px] font-semibold tracking-[.08em] uppercase text-faint">{section.title}</div>
              {sectionId === "layout" && (
                <InteractiveButton
                  onClick={resetLayout}
                  className="text-[12px] text-muted border-none cursor-pointer px-1 py-0.5 hover:text-text"
                >
                  Reset layout
                </InteractiveButton>
              )}
            </div>

            {sectionId === "general" && (
              <SettingCard>
                <SettingRow
                  title="Product tour"
                  description="Replays the walkthrough for whichever section (Songs/Bible/Lineups) you're currently in."
                >
                  <InteractiveButton
                    onClick={() => patch((previousState) => {
                      // The Sermons tab has no tour of its own, so it replays the Songs one.
                      const tourMode = previousState.sidebarTab === "sermons" ? "songs" : previousState.sidebarTab;
                      return {
                        tourSeen: { ...previousState.tourSeen, [tourMode]: false },
                        tourMode, sidebarTab: tourMode, tourStep: 0, settingsOpen: false,
                      };
                    })}
                    className={ROW_BUTTON_CLASS}
                  >
                    Replay
                  </InteractiveButton>
                </SettingRow>
                <SettingRow title="Keyboard shortcuts" description="Full reference for presenting and editing.">
                  <InteractiveButton onClick={() => patch({ hotkeysOpen: true, settingsOpen: false })} className={ROW_BUTTON_CLASS}>
                    View
                  </InteractiveButton>
                </SettingRow>
              </SettingCard>
            )}

            {sectionId === "appearance" && (
              <SettingCard>
                <SettingRow title="Dark mode" description="Switches the operator screen between dark and light.">
                  <Toggle on={theme === "dark"} onToggle={() => patch({ theme: theme === "dark" ? "light" : "dark" })} label="Dark mode" />
                </SettingRow>
                {getElectronZoom() && (
                  <SettingRow title="Interface size" description="Makes buttons and text smaller or larger to fit your screen.">
                    <div className="flex gap-1 p-0.75 border border-border bg-panel">
                      {UI_SCALE_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          onClick={() => patch({ uiScale: option.value })}
                          className={cx(
                            "h-7 px-2.5 border-none text-[12px] cursor-pointer",
                            state.uiScale === option.value ? "bg-accent-soft text-accent font-semibold" : "bg-transparent text-muted hover:text-text"
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </SettingRow>
                )}
              </SettingCard>
            )}

            {sectionId === "layout" && (
              <SettingCard>
                {LAYOUT_PANELS.map((panel) => (
                  <SettingRow key={panel.id} title={panel.label} description={panel.description}>
                    <Toggle on={state.layoutVisibility[panel.id]} onToggle={() => toggleLayoutPanel(panel.id)} label={panel.label} />
                  </SettingRow>
                ))}
              </SettingCard>
            )}

            {sectionId === "performance" && (
              <SettingCard>
                <SettingRow title="Performance mode" description="Holds moving and looping backgrounds still and cuts between slides. Turn it on if the screen lags, such as on a slower computer or when sharing to a TV over Wi-Fi.">
                  <Toggle
                    on={state.performanceMode}
                    onToggle={() => patch((previousState) => ({ performanceMode: !previousState.performanceMode }))}
                    label="Performance mode"
                  />
                </SettingRow>
              </SettingCard>
            )}

            {sectionId === "updates" && (
              <SettingCard>
                <SettingRow title="Automatic updates" description={updateStatusLabel}>
                  <Toggle
                    on={state.autoUpdateEnabled}
                    onToggle={() => patch((previousState) => ({ autoUpdateEnabled: !previousState.autoUpdateEnabled }))}
                    label="Automatic updates"
                  />
                </SettingRow>
                <SettingRow
                  title="Receive beta updates"
                  description="Get early versions before they're released to everyone. Betas never download without asking."
                >
                  <Toggle
                    on={state.betaUpdatesEnabled}
                    onToggle={() => patch((previousState) => ({ betaUpdatesEnabled: !previousState.betaUpdatesEnabled }))}
                    label="Receive beta updates"
                  />
                </SettingRow>
              </SettingCard>
            )}
          </div>
        </div>

        <div className="flex-none flex justify-end p-[12px_20px] border-t border-border">
          <button onClick={close} className="h-9 px-5 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer hover:brightness-110">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
