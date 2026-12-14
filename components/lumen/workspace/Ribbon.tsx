"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";

export type RibbonTab<TabId extends string> = {
  id: TabId;
  label: string;
  // A tab that appears only for the current selection, like Playback for a video slide.
  contextual?: boolean;
  // The File tab, which opens a full page (the backstage) instead of commands.
  backstage?: boolean;
  // A tab with no commands, whose page fills the space below the tab row.
  noCommands?: boolean;
};

// The PowerPoint-style ribbon: a row of tabs joined to the commands of the open one.
export function Ribbon<TabId extends string>({ label, tabs, activeTab, onSelect, actions, children }: {
  label: string;
  tabs: RibbonTab<TabId>[];
  activeTab: TabId;
  onSelect: (tabId: TabId) => void;
  // Buttons at the end of the tab row, such as Save.
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex-none bg-panel">
      <div className="flex items-end gap-2 px-3 pt-1.5 border-b border-border">
        <div role="tablist" aria-label={label} className="flex-1 min-w-0 flex items-end gap-0.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                // Keeps the caret in the text being typed while tabs are switched.
                onMouseDown={(mouseEvent) => mouseEvent.preventDefault()}
                onClick={() => onSelect(tab.id)}
                className={cx(
                  "relative flex-none h-7.5 px-3.5 -mb-px rounded-t-2 border border-b-0 text-[12.5px] cursor-pointer transition-colors",
                  active
                    ? "bg-panel2 border-border font-semibold z-1 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-panel2"
                    : "bg-transparent border-transparent hover:bg-raise",
                  active
                    ? (tab.contextual ? "text-warn" : "text-accent")
                    : tab.contextual ? "text-warn/80 hover:text-warn" : tab.backstage ? "text-accent font-semibold hover:bg-accent/10" : "text-muted hover:text-text"
                )}
              >
                {active && <span className={cx("absolute inset-x-2 top-0 h-0.5 rounded-b-full", tab.contextual ? "bg-warn" : "bg-accent")} />}
                {tab.label}
              </button>
            );
          })}
        </div>
        {actions && <div className="flex-none self-center flex items-center gap-2 pb-1.5">{actions}</div>}
      </div>
      {!tabs.find((tab) => tab.id === activeTab)?.noCommands && (
        <div
          role="tabpanel"
          aria-label={tabs.find((tab) => tab.id === activeTab)?.label}
          className="h-[88px] flex items-stretch bg-panel2 border-b border-border px-1 py-1.5 overflow-x-auto overflow-y-hidden"
        >
          {children}
        </div>
      )}
    </div>
  );
}
