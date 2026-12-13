"use client";

import { useRef, useState } from "react";
import { cx } from "../cx";
import { isCustomBackground, type Sermon } from "../data";
import { sermonSubtitle } from "../sermons/sermons";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { AnimationPane } from "./AnimationPane";
import { ContextMenu, menuPositionOf, type MenuEntry, type MenuPosition } from "./ContextMenu";
import { SermonInfoDialog } from "./SermonInfoDialog";
import { useSermonImportFlow } from "./SermonImportFlow";
import { SermonLibrary, useNewSermon } from "./SermonLibrary";
import { SermonRibbon } from "./SermonRibbon";
import { SlideCanvas } from "./SlideCanvas";
import { SlideThumbnails } from "./SlideThumbnails";
import { slideLookOf } from "./SlidePicture";
import { MENU_ITEM_CLASS } from "./ribbon/RibbonParts";
import { useSermonEditor, type SermonEditor } from "./useSermonEditor";
import { useSlideImport } from "./useSlideImport";
import { textEditEntries } from "./slideCommands";
import { useSermonShortcuts } from "./useSermonShortcuts";
import type { UseLumen } from "../useLumen";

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
      await exportSermon(editor.sermonId);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "This sermon couldn't be exported.");
    }
  };

  const confirmDelete = () => askConfirm({
    title: "Delete sermon?",
    body: (info.title || "Untitled sermon") + " will be removed from the library and from every lineup, along with any slides imported into it.",
    danger: true, confirmLabel: "Delete",
    onConfirm: () => { editor.discard(); deleteSermon(editor.sermonId); },
  });

  return (
    <div className="relative flex-none p-2 border-b border-border">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Sermon details, export, import and more"
        className={cx("w-full flex items-center gap-1.5 p-[5px_8px] rounded-2 border cursor-pointer text-left", open ? "border-border2 bg-raise" : "border-transparent bg-transparent hover:bg-raise")}
      >
        <span className="flex-1 min-w-0">
          <span className="block text-[12.5px] font-semibold truncate">{info.title || "Untitled sermon"}</span>
          <span className="block text-[10.5px] text-faint truncate">{subtitle || editor.slides.length + (editor.slides.length === 1 ? " slide" : " slides")}</span>
        </span>
        <span className={cx("text-[8px] text-muted transition-transform", open && "rotate-180")}>▼</span>
      </button>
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
    </div>
  );
}

// Slide name, reference line and speaker notes for the selected slide, under the canvas.
function NotesBar({ editor }: { editor: SermonEditor }) {
  const { section, slideIndex, slides } = editor;
  if (!section) return null;
  const set = (change: Partial<typeof section>) => editor.updateSection((previous) => ({ ...previous, ...change }));
  return (
    <div className="flex-none flex flex-col border-t border-border bg-panel">
      <div className="flex items-center gap-2 px-3 pt-1.5 text-[11px] text-faint">
        <span className="flex-none">Slide {slideIndex + 1} of {slides.length}</span>
        <input
          value={section.label}
          onChange={(changeEvent) => set({ label: changeEvent.target.value })}
          placeholder="Slide name (only you see this)"
          aria-label="Slide name"
          className="w-56 h-6 px-1.5 rounded-1.25 border border-transparent bg-transparent text-[11.5px] text-muted outline-none hover:border-border focus:border-accent focus:text-text"
        />
        {section.caption !== undefined && !section.textBoxes && (
          <input
            value={section.caption}
            onChange={(changeEvent) => set({ caption: changeEvent.target.value })}
            placeholder="Reference line under the text"
            aria-label="Reference line"
            className="flex-1 min-w-0 h-6 px-1.5 rounded-1.25 border border-border bg-panel2 text-[11.5px] text-text outline-none focus:border-accent"
          />
        )}
      </div>
      <textarea
        value={section.note ?? ""}
        onChange={(changeEvent) => set({ note: changeEvent.target.value })}
        placeholder="Click to add speaker notes"
        aria-label="Speaker notes"
        rows={3}
        className="w-full px-3 py-1.5 border-none bg-transparent text-[12.5px] leading-normal text-text outline-none resize-none placeholder:text-faint"
      />
    </div>
  );
}

function SermonDocument({ lumen, sermon }: { lumen: UseLumen; sermon: Sermon }) {
  const editor = useSermonEditor(lumen, sermon);
  const slideImport = useSlideImport(lumen, editor);
  const [paneOpen, setPaneOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const look = slideLookOf(lumen, editor.section);
  const hasVideo = !!editor.section?.lookId && isCustomBackground(look) && look.mediaType === "video";
  const rootRef = useRef<HTMLDivElement>(null);
  const [fieldMenu, setFieldMenu] = useState<{ entries: MenuEntry[]; position: MenuPosition } | null>(null);
  useSermonShortcuts(lumen, editor, slideImport, rootRef);

  // The desktop app has no built-in right-click menu, so text fields get Cut, Copy, Paste and Select All here.
  const openFieldMenu = (mouseEvent: React.MouseEvent) => {
    const target = mouseEvent.target as HTMLElement;
    const isTextField = (target instanceof HTMLInputElement && /^(text|search|number|)$/.test(target.type)) || target instanceof HTMLTextAreaElement;
    if (!isTextField || !getElectronDisplay() || mouseEvent.defaultPrevented) return;
    mouseEvent.preventDefault();
    setFieldMenu({ entries: textEditEntries(target), position: menuPositionOf(mouseEvent) });
  };

  return (
    <div
      ref={rootRef}
      className="flex-1 flex flex-col min-w-0 min-h-0"
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === "Escape" && editor.painterSourceId) { keyEvent.stopPropagation(); editor.setPainterSourceId(null); }
      }}
      onContextMenu={openFieldMenu}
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
      {fieldMenu && (
        <ContextMenu label="Text" position={fieldMenu.position} entries={fieldMenu.entries} onClose={() => setFieldMenu(null)} />
      )}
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
