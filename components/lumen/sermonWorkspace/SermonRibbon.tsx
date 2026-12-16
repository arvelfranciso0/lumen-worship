"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";
import type { SermonRibbonTab } from "../lumenState";
import type { UseLumen } from "../useLumen";
import { Ribbon, type RibbonTab } from "../workspace/Ribbon";
import { AnimationsTab } from "./ribbon/AnimationsTab";
import { DesignTab, sermonThemeChoice } from "./ribbon/DesignTab";
import { HomeTab } from "./ribbon/HomeTab";
import { InsertTab } from "./ribbon/InsertTab";
import { PlaybackTab, SlideShowTab } from "./ribbon/SlideShowTab";
import { TableDesignTab } from "./ribbon/TableDesignTab";
import { TableLayoutTab } from "./ribbon/TableLayoutTab";
import { TransitionsTab } from "./ribbon/TransitionsTab";
import type { SaveSermonTemplate } from "./useSaveSermonTemplate";
import type { SlideImport } from "./useSlideImport";
import type { SermonEditor } from "./useSermonEditor";

const RIBBON_TABS: RibbonTab<SermonRibbonTab>[] = [
  { id: "file", label: "File", backstage: true },
  { id: "home", label: "Home" },
  { id: "insert", label: "Insert" },
  { id: "design", label: "Design" },
  { id: "transitions", label: "Transitions" },
  { id: "animations", label: "Animations" },
  { id: "slideShow", label: "Slide Show" },
];

// The ribbon: a row of tabs joined to the commands of the open one, with Table Design and Layout while a table is selected and Playback for a video slide.
export function SermonRibbon({ lumen, editor, slideImport, saveTemplate, hasVideo, paneOpen, onTogglePane, showTemplates, templateId, actions }: {
  lumen: UseLumen;
  editor: SermonEditor;
  slideImport: SlideImport;
  saveTemplate: SaveSermonTemplate;
  hasVideo: boolean;
  paneOpen: boolean;
  onTogglePane: () => void;
  // Templates, after File, while no slide has been changed.
  showTemplates: boolean;
  // The template whose slides New Slide offers.
  templateId?: string;
  // Save and Discard, at the right of the tab row.
  actions?: ReactNode;
}) {
  const { state, patch } = lumen;
  const tabs: RibbonTab<SermonRibbonTab>[] = [
    RIBBON_TABS[0],
    ...(showTemplates ? [{ id: "templates" as const, label: "Templates", noCommands: true }] : []),
    ...RIBBON_TABS.slice(1),
    ...(editor.tableBox ? [{ id: "tableDesign" as const, label: "Table Design", contextual: true }, { id: "tableLayout" as const, label: "Table Layout", contextual: true }] : []),
    ...(hasVideo ? [{ id: "playback" as const, label: "Playback", contextual: true }] : []),
  ];
  const activeTab = tabs.some((tab) => tab.id === state.sermonRibbonTab) ? state.sermonRibbonTab : "home";

  return (
    <Ribbon label="Ribbon" tabs={tabs} activeTab={activeTab} onSelect={(tabId) => patch({ sermonRibbonTab: tabId })} actions={actions}>
      {activeTab === "home" && <HomeTab lumen={lumen} editor={editor} drawing templateId={templateId} />}
      {activeTab === "insert" && <InsertTab lumen={lumen} editor={editor} slideImport={slideImport} tables templateId={templateId} />}
      {activeTab === "design" && <DesignTab lumen={lumen} editor={editor} themes={sermonThemeChoice(lumen, editor, saveTemplate.open)} />}
      {activeTab === "transitions" && <TransitionsTab editor={editor} />}
      {activeTab === "animations" && <AnimationsTab editor={editor} paneOpen={paneOpen} onTogglePane={onTogglePane} />}
      {activeTab === "slideShow" && <SlideShowTab lumen={lumen} editor={editor} />}
      {activeTab === "playback" && <PlaybackTab editor={editor} />}
      {activeTab === "tableDesign" && <TableDesignTab editor={editor} />}
      {activeTab === "tableLayout" && <TableLayoutTab editor={editor} />}
      <SlideImportStatus slideImport={slideImport} />
      {saveTemplate.notice && !slideImport.progress && !slideImport.message && (
        <div role="status" className="ml-auto flex-none self-center flex items-center gap-2 max-w-72 pl-3 text-[11.5px] text-ok">
          <span className="line-clamp-3">{saveTemplate.notice}</span>
          <button onClick={saveTemplate.clearNotice} aria-label="Dismiss" className="border-none bg-transparent cursor-pointer text-muted hover:text-text">✕</button>
        </div>
      )}
    </Ribbon>
  );
}

// Import progress, or why an import failed, at the right end of the ribbon.
export function SlideImportStatus({ slideImport }: { slideImport: SlideImport }) {
  const status = slideImport.progress
    ? "Importing " + slideImport.progress.done + " of " + slideImport.progress.total + "…"
    : slideImport.message;
  if (!status) return null;
  return (
    <div
      role={slideImport.progress ? "status" : "alert"}
      className={cx("ml-auto flex-none self-center flex items-center gap-2 max-w-72 pl-3 text-[11.5px]", slideImport.progress ? "text-muted" : "text-danger")}
    >
      <span className="line-clamp-3">{status}</span>
      {!slideImport.progress && (
        <button onClick={slideImport.clearMessage} aria-label="Dismiss" className="border-none bg-transparent cursor-pointer text-muted hover:text-text">✕</button>
      )}
    </div>
  );
}
