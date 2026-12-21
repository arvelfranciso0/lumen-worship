"use client";

import { useRef, useState } from "react";
import { SERMON_FILE_EXTENSION, LINEUP_FILE_EXTENSION, type LineupFileContents } from "../lineups/lineupFile";
import { sermonFileStatus, type SermonImportMode } from "../sermons/sermonTransfer";
import { sermonSubtitle } from "../sermons/sermons";
import type { UseLumen } from "../useLumen";

type Pending = { fileName: string; contents: LineupFileContents } | { fileName: string; error: string };

const BUTTON_CLASS = "h-8.5 px-3.5 text-[12.5px] cursor-pointer";

// Picks a sermon file, asks what to do when this computer already has a different copy, then opens the sermon.
export function useSermonImportFlow(lumen: UseLumen) {
  const { readSermonFile, importSermon, addMadeToLineup, patch, state } = lumen;
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (sermonId: string) => {
    addMadeToLineup("sermon", sermonId);
    patch({ openSermonId: sermonId, sermonSlideIndex: 0, sermonRibbonTab: "home" });
  };

  const finish = async (fileName: string, contents: LineupFileContents, mode: SermonImportMode) => {
    setBusy(true);
    try {
      open(await importSermon(contents, mode));
      setPending(null);
    } catch (error) {
      setPending({ fileName, error: error instanceof Error ? error.message : "This sermon couldn't be imported." });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File) => {
    try {
      const contents = await readSermonFile(file);
      const status = sermonFileStatus(contents, state.sermons);
      if (status.kind === "same") { open(status.sermonId); return; }
      if (status.kind === "new") { await finish(file.name, contents, "replace"); return; }
      setPending({ fileName: file.name, contents });
    } catch (error) {
      setPending({ fileName: file.name, error: error instanceof Error ? error.message : "This file couldn't be read." });
    }
  };

  const existing = pending && "contents" in pending ? state.sermons.find((sermon) => sermon.id === pending.contents.sermons[0].id) : undefined;
  const showDialog = !!pending && ("error" in pending || (!!existing && !busy));

  const element = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={SERMON_FILE_EXTENSION + "," + LINEUP_FILE_EXTENSION}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(changeEvent) => {
          const file = changeEvent.target.files?.[0];
          changeEvent.target.value = "";
          if (file) onFile(file);
        }}
      />
      {showDialog && pending && (
        <div className="fixed inset-0 z-160 bg-[rgba(6,6,8,.6)] backdrop-blur-[4px] flex items-center justify-center p-6" onKeyDown={(keyEvent) => {
          keyEvent.stopPropagation();
          if (keyEvent.key === "Escape" && !busy) setPending(null);
        }}>
          <div role="dialog" aria-modal="true" aria-label="Import sermon" className="w-full max-w-[440px] border border-border2 bg-panel shadow-app p-5 flex flex-col gap-3 animate-[fadeUp_.18s_ease_both]">
            <div className="text-[15px] font-semibold">Import sermon</div>
            {"error" in pending ? (
              <>
                <div className="text-[12.5px] text-muted"><span className="text-text">{pending.fileName}</span> couldn&apos;t be imported.</div>
                <div role="alert" className="text-[12.5px] text-danger">{pending.error}</div>
                <div className="flex justify-end">
                  <button autoFocus onClick={() => setPending(null)} className={BUTTON_CLASS + " border border-border bg-panel2 text-text hover:bg-raise"}>Close</button>
                </div>
              </>
            ) : (
              <>
                <div className="text-[12.5px] text-muted leading-normal">
                  This computer already has a different copy of <span className="text-text font-semibold">{existing?.title || "this sermon"}</span>
                  {existing && sermonSubtitle(existing) ? " (" + sermonSubtitle(existing) + ")" : ""}. Replace it with the one in the file, or keep both?
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setPending(null)} className={BUTTON_CLASS + " border border-border bg-panel text-muted hover:text-text"}>Cancel</button>
                  <button autoFocus onClick={() => finish(pending.fileName, pending.contents, "copy")} className={BUTTON_CLASS + " border border-border bg-panel2 text-text hover:bg-raise"}>Keep both</button>
                  <button onClick={() => finish(pending.fileName, pending.contents, "replace")} className={BUTTON_CLASS + " border-none bg-accent text-white font-semibold"}>Replace</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );

  return { pick: () => inputRef.current?.click(), element, busy };
}
