"use client";

import { cx } from "../cx";
import type { SermonRibbonTab } from "../lumenState";
import type { UseLumen } from "../useLumen";
import { AnimationsTab } from "./ribbon/AnimationsTab";
import { DesignTab } from "./ribbon/DesignTab";
import { HomeTab } from "./ribbon/HomeTab";
import { InsertTab } from "./ribbon/InsertTab";
import { PlaybackTab, SlideShowTab } from "./ribbon/SlideShowTab";
import { TransitionsTab } from "./ribbon/TransitionsTab";
import type { SlideImport } from "./useSlideImport";
import type { SermonEditor } from "./useSermonEditor";

const RIBBON_TABS: { id: SermonRibbonTab; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "insert", label: "Insert" },
  { id: "design", label: "Design" },
  { id: "transitions", label: "Transitions" },
  { id: "animations", label: "Animations" },
  { id: "slideShow", label: "Slide Show" },
];

// The ribbon: a row of tabs joined to the commands of the open one, with Playback added while a video slide is selected.
export function SermonRibbon({ lumen, editor, slideImport, hasVideo, paneOpen, onTogglePane }: {
  lumen: UseLumen;
  editor: SermonEditor;
  slideImport: SlideImport;
  hasVideo: boolean;
  paneOpen: boolean;
  onTogglePane: () => void;
}) {
  const { state, patch } = lumen;
  const tabs = hasVideo ? [...RIBBON_TABS, { id: "playback" as const, label: "Playback" }] : RIBBON_TABS;
  const activeTab = tabs.some((tab) => tab.id === state.sermonRibbonTab) ? state.sermonRibbonTab : "home";
  const status = slideImport.progress
    ? "Importing " + slideImport.progress.done + " of " + slideImport.progress.total + "…"
    : slideImport.message;

  return (
    <div className="flex-none bg-panel">
      <div role="tablist" aria-label="Ribbon" className="flex items-end gap-0.5 px-3 pt-1.5 border-b border-border overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          const contextual = tab.id === "playback";
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              onClick={() => patch({ sermonRibbonTab: tab.id })}
              className={cx(
                "relative flex-none h-7.5 px-3.5 -mb-px rounded-t-2 border border-b-0 text-[12.5px] cursor-pointer transition-colors",
                active
                  ? "bg-panel2 border-border font-semibold z-1 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-panel2"
                  : "bg-transparent border-transparent hover:bg-raise",
                active ? (contextual ? "text-warn" : "text-accent") : contextual ? "text-warn/80 hover:text-warn" : "text-muted hover:text-text"
              )}
            >
              {active && <span className={cx("absolute inset-x-2 top-0 h-0.5 rounded-b-full", contextual ? "bg-warn" : "bg-accent")} />}
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        aria-label={tabs.find((tab) => tab.id === activeTab)?.label}
        className="h-[88px] flex items-stretch bg-panel2 border-b border-border px-1 py-1.5 overflow-x-auto overflow-y-hidden"
      >
        {activeTab === "home" && <HomeTab editor={editor} />}
        {activeTab === "insert" && <InsertTab lumen={lumen} editor={editor} slideImport={slideImport} />}
        {activeTab === "design" && <DesignTab lumen={lumen} editor={editor} />}
        {activeTab === "transitions" && <TransitionsTab lumen={lumen} editor={editor} />}
        {activeTab === "animations" && <AnimationsTab editor={editor} paneOpen={paneOpen} onTogglePane={onTogglePane} />}
        {activeTab === "slideShow" && <SlideShowTab lumen={lumen} editor={editor} />}
        {activeTab === "playback" && <PlaybackTab editor={editor} />}
        {status && (
          <div
            role={slideImport.progress ? "status" : "alert"}
            className={cx("ml-auto flex-none self-center flex items-center gap-2 max-w-72 pl-3 text-[11.5px]", slideImport.progress ? "text-muted" : "text-danger")}
          >
            <span className="line-clamp-3">{status}</span>
            {!slideImport.progress && (
              <button onClick={slideImport.clearMessage} aria-label="Dismiss" className="border-none bg-transparent cursor-pointer text-muted hover:text-text">✕</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
