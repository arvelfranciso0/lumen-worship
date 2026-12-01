"use client";

import { InteractiveButton } from "../../ui/Interactive";
import { NewLineupIcon } from "../../ui/icons";
import { LineupStatusButtons } from "./LineupStatusButtons";
import type { UseLumen } from "../../useLumen";

// Lineup list view: create, delete, or open a lineup's detail.
export function LineupList({ lumen }: { lumen: UseLumen }) {
  const { state, patch, deleteLineup, askConfirm } = lumen;

  return (
    <div className="flex-1 overflow-y-auto p-[10px_10px_20px]">
      <div className="flex items-center justify-between p-[8px_6px_6px]">
        <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">
          Lineups
        </div>
        <InteractiveButton
          data-tour="lineup-new"
          onClick={() => patch({ lineupModalOpen: true, editingLineupId: null })}
          title="New lineup"
          aria-label="New lineup"
          className="w-7 h-7 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-accent transition-colors hover:text-text"
        >
          <NewLineupIcon className="w-4.5 h-4.5" />
        </InteractiveButton>
      </div>

      {state.lineups.length === 0 ? (
        <div className="flex flex-col items-center gap-2 text-center p-[40px_18px] text-muted">
          <div className="text-[13px] font-semibold text-text">No lineups yet</div>
          <div className="text-[12px] leading-normal">Create one to group songs for a service or event.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {state.lineups.map((lineup) => (
            <div
              key={lineup.id}
              onClick={() => patch({ viewingLineupId: lineup.id })}
              className="flex items-center gap-2.5 p-[11px_12px] rounded-xl cursor-pointer border border-border bg-panel2"
            >
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-semibold tracking-[-0.01em] truncate">
                  {lineup.name}
                </div>
                <div className="text-[12px] text-muted mt-0.5">
                  {lineup.entries.length === 1 ? "1 song" : lineup.entries.length + " songs"}
                </div>
              </div>
              <LineupStatusButtons
                onDelete={() => askConfirm({ title: "Delete lineup?", body: lineup.name, danger: true, onConfirm: () => deleteLineup(lineup.id) })}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
