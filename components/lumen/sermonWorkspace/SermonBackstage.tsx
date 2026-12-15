"use client";

import { editedTitleOf, editsOf, hasUnsavedEdits } from "../sermons/sermonEdits";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "../cx";
import type { Sermon } from "../data";
import { SERMON_FILE_EXTENSION } from "../lineups/lineupFile";
import { modifiedLabel, recentSermons, sermonSubtitle } from "../sermons/sermons";
import {
  BackArrowIcon, BackstageHomeIcon, CloseFileIcon, ExportFileIcon, ImportFileIcon, InfoIcon, NewFileIcon, OpenFolderIcon,
} from "../workspace/ribbonIcons";
import { useSermonImportFlow } from "./SermonImportFlow";
import { ContextMenu, type MenuPosition } from "./ContextMenu";
import { SermonGrid, SermonMoreButton, TemplateGallery, sermonMenuOnRightClick, useNewSermon } from "./SermonLibrary";
import { SlidePicture, useSermonDisplay } from "./SlidePicture";
import type { SermonEditor } from "./useSermonEditor";
import { LiveBadge } from "../ui/LiveBadge";
import type { UseLumen } from "../useLumen";

type BackstagePage = "home" | "new" | "open" | "info" | "export";

const RECENT_COUNT = 8;

// The open sermon, when the File tab is shown over its editor.
export type BackstageDocument = { sermon: Sermon; editor: SermonEditor; onBack: () => void };

// The open sermon's name: Enter or leaving the field saves it; Esc first puts back an unsaved change, then leaves File.
function SermonNameField({ editor }: { editor: SermonEditor }) {
  const saved = editor.info.title;
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    if (trimmed && trimmed !== saved) editor.updateInfo({ title: trimmed });
    setDraft(null);
  };
  const onKeyDown = (keyEvent: KeyboardEvent<HTMLInputElement>) => {
    if (keyEvent.key === "Enter") commit();
    if (keyEvent.key === "Escape" && draft !== null && draft !== saved) { keyEvent.stopPropagation(); setDraft(null); }
  };
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] text-muted">Name</span>
      <input
        value={draft ?? saved}
        onChange={(changeEvent) => setDraft(changeEvent.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        aria-label="Sermon name"
        className="h-10 px-3 rounded-2 border border-border bg-panel2 text-text text-[16px] font-semibold outline-none hover:border-border2 focus:border-accent"
      />
    </label>
  );
}

// Asks for a sermon's new name; an empty or unchanged name renames nothing.
function RenameSermonDialog({ name, onRename, onCancel }: { name: string; onRename: (title: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(name);
  const submit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== name) onRename(trimmed); else onCancel();
  };
  return (
    <div
      className="fixed inset-0 z-160 bg-[rgba(6,6,8,.6)] backdrop-blur-[4px] flex items-center justify-center p-6"
      onPointerDown={(pointerEvent) => { if (pointerEvent.target === pointerEvent.currentTarget) onCancel(); }}
      onKeyDown={(keyEvent) => { keyEvent.stopPropagation(); if (keyEvent.key === "Escape") onCancel(); }}
    >
      <form
        role="dialog"
        aria-label="Rename sermon"
        onSubmit={(submitEvent) => { submitEvent.preventDefault(); submit(); }}
        className="w-full max-w-[400px] rounded-4 border border-border2 bg-panel shadow-app p-5 flex flex-col gap-3 animate-[fadeUp_.18s_ease_both]"
      >
        <div className="text-[15px] font-semibold tracking-[-0.02em]">Rename sermon</div>
        <input
          autoFocus
          value={draft}
          onFocus={(focusEvent) => focusEvent.currentTarget.select()}
          onChange={(changeEvent) => setDraft(changeEvent.target.value)}
          aria-label="Sermon name"
          className="h-9 px-2.5 rounded-2 border border-border bg-panel2 text-text text-[13px] outline-none focus:border-accent"
        />
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text">
            Cancel
          </button>
          <button type="submit" className="h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">
            Rename
          </button>
        </div>
      </form>
    </div>
  );
}

function greetingAt(time: number): string {
  const hour = new Date(time).getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function RailButton({ icon, label, active, onClick, disabled }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? "page" : undefined}
      className={cx(
        "w-full flex items-center gap-3 h-10 px-3 rounded-2 border-none text-left text-[13px] cursor-pointer disabled:opacity-50 disabled:cursor-default",
        active ? "bg-accent/15 text-accent font-semibold" : "bg-transparent text-text hover:bg-raise"
      )}
    >
      <span className="w-4.5 h-4.5 flex-none">{icon}</span>
      {label}
    </button>
  );
}

function PageHeading({ children }: { children: ReactNode }) {
  return <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">{children}</h1>;
}

function MoreLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="self-end border-none bg-transparent p-0 text-[12.5px] font-semibold text-accent cursor-pointer hover:underline">
      {label} →
    </button>
  );
}

// The Sermons tab's File page, like PowerPoint's: start a sermon, open or import one, and, with one open, its info, export and close.
export function SermonBackstage({ lumen, sermonDocument }: { lumen: UseLumen; sermonDocument?: BackstageDocument }) {
  const { state, patch } = lumen;
  const display = useSermonDisplay(lumen);
  const newSermon = useNewSermon(lumen);
  const importFlow = useSermonImportFlow(lumen);
  const [page, setPage] = useState<BackstagePage>("home");
  const [now] = useState(() => Date.now());
  const [exportError, setExportError] = useState("");
  const [menu, setMenu] = useState<{ sermonId: string; position: MenuPosition } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const openSermonId = sermonDocument?.sermon.id;
  const requestMenu = (sermonId: string, position: MenuPosition) => setMenu({ sermonId, position });

  const openSermon = (sermonId: string) => {
    if (sermonId === openSermonId) { patch({ sermonRibbonTab: "home" }); return; }
    sermonDocument?.editor.flush();
    patch({ openSermonId: sermonId, sermonSlideIndex: 0, sermonRibbonTab: "home" });
  };

  const closeSermon = () => {
    sermonDocument?.editor.flush();
    patch({ openSermonId: null, sermonSlideIndex: 0, sermonRibbonTab: "home" });
  };

  const exportSermon = async (sermonId: string) => {
    if (sermonId === openSermonId) sermonDocument?.editor.flush();
    setExportError("");
    try {
      await lumen.exportSermon(sermonId);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "This sermon couldn't be exported.");
    }
  };

  // The open sermon is renamed through its editor so its unsaved edits keep the new name.
  const renameSermon = (sermonId: string, title: string) => {
    if (sermonId === openSermonId && sermonDocument) sermonDocument.editor.updateInfo({ title });
    else lumen.renameSermon(sermonId, title);
  };
  const renaming = renamingId
    ? (renamingId === openSermonId ? sermonDocument?.editor.info.title : state.sermons.find((sermon) => sermon.id === renamingId)?.title) ?? null
    : null;

  // Asks, then deletes the sermon; the open one's unsaved edits are dropped first so they don't bring it back.
  const confirmDelete = (sermonId: string) => {
    const isOpen = sermonId === openSermonId;
    const title = isOpen ? sermonDocument?.editor.info.title : state.sermons.find((sermon) => sermon.id === sermonId)?.title;
    lumen.askConfirm({
      title: "Delete sermon?",
      body: (title || "Untitled sermon") + " will be removed from the library and from every lineup, along with any slides imported into it.",
      danger: true, confirmLabel: "Delete",
      onConfirm: () => {
        if (isOpen) { sermonDocument?.editor.discard(); patch({ sermonRibbonTab: "home" }); }
        lumen.deleteSermon(sermonId);
      },
    });
  };

  const recent = recentSermons(state.sermons, RECENT_COUNT);

  return (
    <div
      data-sermon-backstage
      className={cx("flex min-h-0 bg-bg", sermonDocument ? "absolute inset-0 z-40" : "flex-1")}
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === "Escape" && sermonDocument && !document.querySelector("[role=dialog]")) { keyEvent.stopPropagation(); sermonDocument.onBack(); }
      }}
    >
      <nav aria-label="File" className="w-52 flex-none flex flex-col gap-0.5 p-2 bg-panel border-r border-border overflow-y-auto">
        {sermonDocument && (
          <button
            autoFocus
            onClick={sermonDocument.onBack}
            aria-label="Back to the sermon"
            title="Back to the sermon (Esc)"
            className="w-9 h-9 mb-2 flex items-center justify-center rounded-full border-none bg-transparent text-text cursor-pointer hover:bg-raise"
          >
            <span className="w-4.5 h-4.5"><BackArrowIcon /></span>
          </button>
        )}
        <RailButton icon={<BackstageHomeIcon />} label="Home" active={page === "home"} onClick={() => setPage("home")} />
        <RailButton icon={<NewFileIcon />} label="New" active={page === "new"} onClick={() => setPage("new")} />
        <RailButton icon={<OpenFolderIcon />} label="Open" active={page === "open"} onClick={() => setPage("open")} />
        <RailButton icon={<ImportFileIcon />} label={importFlow.busy ? "Importing…" : "Import"} onClick={importFlow.pick} disabled={importFlow.busy} />
        {sermonDocument && (
          <>
            <div className="h-px bg-border my-2 mx-2" />
            <RailButton icon={<InfoIcon />} label="Info" active={page === "info"} onClick={() => setPage("info")} />
            <RailButton icon={<ExportFileIcon />} label="Export" active={page === "export"} onClick={() => setPage("export")} />
            <RailButton icon={<CloseFileIcon />} label="Close" onClick={closeSermon} />
          </>
        )}
      </nav>

      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-[1100px] mx-auto p-[28px_36px] flex flex-col gap-6">
          {exportError && (
            <div role="alert" className="flex items-center gap-2 px-3 py-2 rounded-2 border border-danger/40 bg-danger/10 text-[12.5px] text-danger">
              <span className="flex-1">{exportError}</span>
              <button onClick={() => setExportError("")} aria-label="Dismiss" className="border-none bg-transparent text-muted cursor-pointer hover:text-text">✕</button>
            </div>
          )}
          {page === "home" && (
            <>
              <PageHeading>{greetingAt(now)}</PageHeading>
              <section aria-label="New" className="flex flex-col gap-3">
                <div className="text-[14px] font-semibold">New</div>
                <TemplateGallery lumen={lumen} display={display} onPick={newSermon.startFrom} oneRow />
                <MoreLink label="More templates" onClick={() => setPage("new")} />
              </section>
              <section aria-label="Recent" className="flex flex-col gap-2">
                <div className="text-[14px] font-semibold">Recent</div>
                {recent.length === 0 ? (
                  <div className="py-8 text-center text-[12.5px] text-muted">
                    Sermons you make or import show here.{" "}
                    <button onClick={importFlow.pick} className="border-none bg-transparent p-0 text-accent font-semibold cursor-pointer hover:underline">Import a sermon</button>
                  </div>
                ) : (
                  <>
                    <div role="table" aria-label="Recent sermons" className="flex flex-col">
                      <div role="row" className="grid grid-cols-[1fr_180px] gap-4 pl-3 pr-14 py-1.5 border-b border-border text-[11.5px] text-muted">
                        <span role="columnheader">Name</span>
                        <span role="columnheader">Date modified</span>
                      </div>
                      {recent.map((sermon) => {
                        const isOpen = sermon.id === openSermonId;
                        const live = lumen.isPresenting && state.mode === "songs" && state.songId === sermon.id;
                        const title = editedTitleOf(state.sermonEdits, sermon) || "Untitled sermon";
                        return (
                          <div key={sermon.id} role="row" className="group flex items-center rounded-2 hover:bg-raise" onContextMenu={sermonMenuOnRightClick(sermon.id, requestMenu)}>
                            <button
                              onClick={() => openSermon(sermon.id)}
                              title={"Open " + title}
                              className="flex-1 min-w-0 grid grid-cols-[1fr_180px] gap-4 items-center px-3 py-2 border-none bg-transparent text-left cursor-pointer"
                            >
                              <span role="cell" className="flex items-center gap-3 min-w-0">
                                <span aria-hidden="true" className="w-16 flex-none rounded-1 overflow-hidden border border-border">
                                  {sermon.sections[0] && <SlidePicture lumen={lumen} display={display} section={sermon.sections[0]} slideFit={sermon.slideFit ?? "fit"} className="w-full" />}
                                </span>
                                <span className="min-w-0">
                                  <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                                    <span className="truncate">{title}</span>
                                    {isOpen && <span className="flex-none px-1.5 rounded-1 bg-accent/15 text-accent text-[9.5px] font-bold uppercase tracking-[.06em] leading-4">Open</span>}
                                    {live && <LiveBadge />}
                                    {hasUnsavedEdits(editsOf(state.sermonEdits, sermon)) && <span className="flex-none px-1.5 rounded-1 bg-warn/20 text-warn text-[9.5px] font-bold uppercase tracking-[.06em] leading-4">Unsaved</span>}
                                  </span>
                                  <span className="block text-[11.5px] text-muted truncate">{sermonSubtitle(sermon) || (sermon.sections.length === 1 ? "1 slide" : sermon.sections.length + " slides")}</span>
                                </span>
                              </span>
                              <span role="cell" className="text-[12px] text-muted">{modifiedLabel(sermon.updatedAt, now)}</span>
                            </button>
                            <SermonMoreButton title={title} onMenu={(position) => requestMenu(sermon.id, position)} className="mr-3" />
                          </div>
                        );
                      })}
                    </div>
                    <MoreLink label="More sermons" onClick={() => setPage("open")} />
                  </>
                )}
              </section>
            </>
          )}

          {page === "new" && (
            <>
              <PageHeading>New</PageHeading>
              <TemplateGallery lumen={lumen} display={display} onPick={newSermon.startFrom} />
            </>
          )}

          {page === "open" && (
            <>
              <div className="flex items-end justify-between gap-4 flex-wrap">
                <PageHeading>Open</PageHeading>
                <button onClick={importFlow.pick} disabled={importFlow.busy} className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-text cursor-pointer hover:bg-raise disabled:opacity-50">
                  {importFlow.busy ? "Importing…" : "Import sermon…"}
                </button>
              </div>
              <SermonGrid lumen={lumen} display={display} onOpen={openSermon} onMenu={requestMenu} />
            </>
          )}

          {page === "info" && sermonDocument && (
            <>
              <PageHeading>Info</PageHeading>
              <div className="flex gap-8 flex-wrap">
                <div className="flex-1 min-w-[280px] flex flex-col gap-4">
                  <SermonNameField editor={sermonDocument.editor} />
                  <dl className="m-0 grid grid-cols-[110px_1fr] gap-x-4 gap-y-2 text-[13px]">
                    <dt className="text-muted">Slides</dt><dd className="m-0">{sermonDocument.editor.slides.length}</dd>
                    <dt className="text-muted">Modified</dt><dd className="m-0">{modifiedLabel(sermonDocument.sermon.updatedAt, now)}</dd>
                  </dl>
                  <div className="flex gap-2">
                    <button onClick={() => confirmDelete(sermonDocument.sermon.id)} className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-danger cursor-pointer hover:bg-raise">Delete sermon</button>
                  </div>
                </div>
                {sermonDocument.sermon.sections[0] && (
                  <div className="w-[320px] flex-none rounded-2 overflow-hidden border border-border self-start">
                    <SlidePicture lumen={lumen} display={display} section={sermonDocument.sermon.sections[0]} slideFit={sermonDocument.sermon.slideFit ?? "fit"} className="w-full" />
                  </div>
                )}
              </div>
            </>
          )}

          {page === "export" && sermonDocument && (
            <>
              <PageHeading>Export</PageHeading>
              <div className="max-w-[560px] rounded-3 border border-border bg-panel p-5 flex gap-4">
                <span className="w-8 h-8 flex-none text-accent"><ExportFileIcon /></span>
                <div className="flex-1 min-w-0 flex flex-col gap-3">
                  <div className="text-[14px] font-semibold">Export sermon</div>
                  <div aria-label="Sermon to export" className="flex items-center gap-3 p-2.5 rounded-2 border border-border bg-panel2">
                    <span aria-hidden="true" className="w-24 flex-none rounded-1 overflow-hidden border border-border">
                      {sermonDocument.sermon.sections[0] && <SlidePicture lumen={lumen} display={display} section={sermonDocument.sermon.sections[0]} slideFit={sermonDocument.sermon.slideFit ?? "fit"} className="w-full" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold truncate">{sermonDocument.editor.info.title || "Untitled sermon"}</span>
                      <span className="block text-[11.5px] text-muted truncate">{sermonSubtitle(sermonDocument.editor.info) || "No details"}</span>
                      <span className="block text-[11.5px] text-muted truncate">
                        {(sermonDocument.editor.slides.length === 1 ? "1 slide" : sermonDocument.editor.slides.length + " slides") + " · Modified " + modifiedLabel(sermonDocument.sermon.updatedAt, now)}
                      </span>
                    </span>
                  </div>
                  <div className="text-[12.5px] text-muted leading-normal">
                    Saves the sermon open now as a {SERMON_FILE_EXTENSION} file, with the pictures and videos its slides show, to open in Lumen on another computer.
                    To export another sermon, right-click it in Recent or Open.
                  </div>
                  <button onClick={() => exportSermon(sermonDocument.sermon.id)} className="self-start h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">Export sermon…</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {menu && (
        <ContextMenu
          position={menu.position}
          label="Sermon"
          onClose={() => setMenu(null)}
          entries={[
            { label: menu.sermonId === openSermonId ? "Back to this sermon" : "Open", onSelect: () => openSermon(menu.sermonId) },
            { label: "Rename…", onSelect: () => setRenamingId(menu.sermonId) },
            { label: "Export…", onSelect: () => exportSermon(menu.sermonId) },
            "separator",
            { label: "Delete…", danger: true, onSelect: () => confirmDelete(menu.sermonId) },
          ]}
        />
      )}
      {renamingId && renaming !== null && (
        <RenameSermonDialog
          name={renaming}
          onCancel={() => setRenamingId(null)}
          onRename={(title) => { renameSermon(renamingId, title); setRenamingId(null); }}
        />
      )}
      {importFlow.element}
    </div>
  );
}
