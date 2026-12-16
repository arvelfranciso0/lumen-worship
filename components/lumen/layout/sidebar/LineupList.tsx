"use client";

import { useRef } from "react";
import { LINEUP_FILE_EXTENSION } from "../../lineups/lineupFile";
import { InteractiveButton } from "../../ui/Interactive";
import { ImportIcon, NewLineupIcon } from "../../ui/icons";
import { LineupStatusButtons } from "./LineupStatusButtons";
import type { Lineup } from "../../data";
import type { UseLumen } from "../../useLumen";
import { dateOfIso, serviceNameOf } from "../../lineups/lineupNames";

// The date of a lineup whose name isn't already that date ("Thu, Dec 24"), else nothing.
function dateNote(lineup: Lineup): string {
  if (!lineup.date || lineup.name.startsWith(serviceNameOf(lineup.date))) return "";
  return dateOfIso(lineup.date)?.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) ?? "";
}

// Lineup list view: create, import, export, delete, or open a lineup's detail.
export function LineupList({ lumen }: { lumen: UseLumen }) {
  const { state, patch, findSong, deleteLineup, askConfirm, openLineupImport, startNewLineup } = lumen;
  // Entries whose song was deleted, and headings, aren't counted.
  const shownCount = (lineup: Lineup) => lineup.entries.filter((entry) => findSong(entry.songId)).length;
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex-1 overflow-y-auto p-[10px_10px_20px]">
      <div className="flex items-center justify-between p-[8px_6px_6px]">
        <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">
          Lineups
        </div>
        <div className="flex items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            accept={LINEUP_FILE_EXTENSION}
            className="hidden"
            onChange={(changeEvent) => {
              const file = changeEvent.target.files?.[0];
              if (file) openLineupImport(file);
              // Lets the same file be picked again.
              changeEvent.target.value = "";
            }}
          />
          <InteractiveButton
            onClick={() => fileInputRef.current?.click()}
            title="Import lineups"
            aria-label="Import lineups"
            className="w-7 h-7 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-muted transition-colors hover:text-text"
          >
            <ImportIcon className="w-4.5 h-4.5" />
          </InteractiveButton>
          <InteractiveButton
            data-tour="lineup-new"
            onClick={startNewLineup}
            title="New lineup"
            aria-label="New lineup"
            className="w-7 h-7 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-accent transition-colors hover:text-text"
          >
            <NewLineupIcon className="w-4.5 h-4.5" />
          </InteractiveButton>
        </div>
      </div>

      {state.lineups.length === 0 ? (
        <div className="flex flex-col items-center gap-2 text-center p-[40px_18px] text-muted">
          <div className="text-[13px] font-semibold text-text">No lineups yet</div>
          <div className="text-[12px] leading-normal">Create one to group songs for a service or event, or import one from another computer.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {state.lineups.map((lineup) => (
            <div
              key={lineup.id}
              onClick={() => patch({ viewingLineupId: lineup.id })}
              className="flex items-center gap-2.5 p-[11px_12px] cursor-pointer border border-border bg-panel2"
            >
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-semibold tracking-[-0.01em] truncate">
                  {lineup.name}
                </div>
                <div className="text-[12px] text-muted mt-0.5">
                  {[dateNote(lineup), shownCount(lineup) === 1 ? "1 song" : shownCount(lineup) + " songs"].filter(Boolean).join(" · ")}
                </div>
              </div>
              <LineupStatusButtons
                onExport={() => patch({ lineupExportId: lineup.id })}
                onDelete={() => askConfirm({ title: "Delete lineup?", body: lineup.name, danger: true, onConfirm: () => deleteLineup(lineup.id) })}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
