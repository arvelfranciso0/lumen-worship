"use client";

import { useRef, useState } from "react";
import { cx } from "../cx";
import { isCustomBackground, type Sermon } from "../data";
import { sermonSubtitle } from "../sermons/sermons";
import { AnimationPane } from "./AnimationPane";
import { NotesBar } from "./NotesBar";
import { SermonInfoDialog } from "./SermonInfoDialog";
import { useSermonImportFlow } from "./SermonImportFlow";
import { SermonLibrary, useNewSermon } from "./SermonLibrary";
import { SermonRibbon } from "./SermonRibbon";
import { SlideCanvas } from "./SlideCanvas";
import { SlideThumbnails } from "./SlideThumbnails";
import { slideLookOf, useSermonDisplay } from "./SlidePicture";
import { MENU_ITEM_CLASS } from "../workspace/RibbonParts";
import { useSermonEditor, type SermonEditor } from "./useSermonEditor";
import { useSlideImport } from "./useSlideImport";
import { useSermonShortcuts } from "./useSermonShortcuts";
import { useTextFieldMenu } from "./useTextFieldMenu";
import type { UseLumen } from "../useLumen";
import { SlideRailHeader } from "../workspace/SlideRail";

// The Sermons tab: PowerPoint-style slide editing for the open sermon, or the sermon library when none is open.
export function SermonWorkspace({ lumen }: { lumen: UseLumen }) {
  const { openSermonId, sermons } = lumen.state;
  const sermon = openSermonId ? sermons.find((candidate) => candidate.id === openSermonId) : undefined;
  if (!sermon) return <SermonLibrary lumen={lumen} />;
  // Remounts per sermon so the editor starts from that sermon's saved slides.
  return <SermonDocument key={sermon.id} lumen={lumen} sermon={sermon} />;
}

// "Sermon ▾" at the top of the slide list: details, other sermons, export, import, and delete.
function SermonMenu({ lumen, editor, onEditInfo }: { lumen: UseLumen; editor: SermonEditor; onEditInfo: () => void }) {
  const { patch, exportSermon, deleteSermon, askConfirm } = lumen;
  const [open, setOpen] = useState(false);
  const [exportError, setExportError] = useState("");
  const newSermon = useNewSermon(lumen);
  const importFlow = useSermonImportFlow(lumen);
  const { info } = editor;
  const subtitle = sermonSubtitle(info);
  const run = (action: () => void) => () => { setOpen(false); action(); };

  const exportNow = async () => {
    editor.flush();
    setExportError("");
    try {
      await exportSermon(editor.documentId);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "This sermon couldn't be exported.");
    }
  };

  const confirmDelete = () => askConfirm({
    title: "Delete sermon?",
    body: (info.title || "Untitled sermon") + " will be removed from the library and from every lineup, along with any slides imported into it.",
    danger: true, confirmLabel: "Delete",
    onConfirm: () => { editor.discard(); deleteSermon(editor.documentId); },
  });

  return (
    <SlideRailHeader
      title={info.title || "Untitled sermon"}
      subtitle={subtitle || editor.slides.length + (editor.slides.length === 1 ? " slide" : " slides")}
      open={open}
      onToggle={() => setOpen(!open)}
      hint="Sermon details, export, import and more"
    >
      {exportError && (
        <div role="alert" className="mt-1.5 px-1 text-[11px] text-danger">
          {exportError} <button onClick={() => setExportError("")} className="border-none bg-transparent text-muted cursor-pointer">✕</button>
        </div>
      )}
      {open && (
        <>
          <div className="fixed inset-0 z-140" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute left-2 top-[calc(100%-4px)] z-150 w-60 rounded-xl border border-border2 bg-panel shadow-app p-1.5 flex flex-col gap-0.5">
            <button role="menuitem" onClick={run(onEditInfo)} className={MENU_ITEM_CLASS}>Sermon info…</button>
            <button role="menuitem" onClick={run(() => { editor.flush(); patch({ openSermonId: null }); })} className={MENU_ITEM_CLASS}>All sermons</button>
            <button role="menuitem" onClick={run(newSermon.start)} className={MENU_ITEM_CLASS}>New sermon…</button>
            <div className="h-px bg-border my-1" />
            <button role="menuitem" onClick={run(exportNow)} className={MENU_ITEM_CLASS}>Export sermon…</button>
            <button role="menuitem" onClick={run(importFlow.pick)} className={MENU_ITEM_CLASS}>Import sermon…</button>
            <div className="h-px bg-border my-1" />
            <button role="menuitem" onClick={run(confirmDelete)} className={cx(MENU_ITEM_CLASS, "text-danger")}>Delete sermon</button>
          </div>
        </>
      )}
      {newSermon.element}
      {importFlow.element}
    </SlideRailHeader>
  );
}

function SermonDocument({ lumen, sermon }: { lumen: UseLumen; sermon: Sermon }) {
  const display = useSermonDisplay(lumen);
  const editor = useSermonEditor(lumen, sermon, display);
  const slideImport = useSlideImport(lumen, editor);
  const [paneOpen, setPaneOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const look = slideLookOf(lumen, editor.display, editor.section);
  const hasVideo = !!editor.section?.lookId && isCustomBackground(look) && look.mediaType === "video";
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldMenu = useTextFieldMenu();
  useSermonShortcuts(lumen, editor, slideImport, rootRef);

  return (
    <div
      ref={rootRef}
      className="flex-1 flex flex-col min-w-0 min-h-0"
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === "Escape" && editor.painterSourceId) { keyEvent.stopPropagation(); editor.setPainterSourceId(null); }
      }}
      onContextMenu={fieldMenu.onContextMenu}
    >
      <SermonRibbon
        lumen={lumen}
        editor={editor}
        slideImport={slideImport}
        hasVideo={hasVideo}
        paneOpen={paneOpen}
        onTogglePane={() => setPaneOpen(!paneOpen)}
      />
      <div className="flex-1 flex min-h-0">
        <SlideThumbnails
          lumen={lumen}
          editor={editor}
          header={<SermonMenu lumen={lumen} editor={editor} onEditInfo={() => setInfoOpen(true)} />}
          onDropFiles={(files, atIndex) => slideImport.importDesignedSlides(files, atIndex)}
        />
        <div
          className="flex-1 flex flex-col min-w-0 min-h-0 bg-bg"
          onDragOver={(dragEvent) => { if (dragEvent.dataTransfer.types.includes("Files")) dragEvent.preventDefault(); }}
          onDrop={(dropEvent) => {
            const files = [...dropEvent.dataTransfer.files];
            if (files.length === 0) return;
            dropEvent.preventDefault();
            slideImport.importDesignedSlides(files);
          }}
        >
          <SlideCanvas lumen={lumen} editor={editor} showStepBadges={lumen.state.sermonRibbonTab === "animations" || paneOpen} />
          <NotesBar editor={editor} />
        </div>
        {paneOpen && <AnimationPane editor={editor} onClose={() => setPaneOpen(false)} />}
      </div>
      {fieldMenu.element}
      {infoOpen && (
        <SermonInfoDialog
          creating={false}
          initial={editor.info}
          onCancel={() => setInfoOpen(false)}
          onDone={(details) => { editor.updateInfo(details); setInfoOpen(false); }}
        />
      )}
    </div>
  );
}
