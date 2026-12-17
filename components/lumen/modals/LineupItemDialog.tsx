"use client";

import { useState } from "react";
import { InteractiveButton } from "../ui/Interactive";
import { useBackdropClose } from "../hooks/useBackdropClose";
import { buildScriptureItem } from "../song/lineupItems";
import type { UseLumen } from "../useLumen";

type DialogState = NonNullable<UseLumen["state"]["lineupItemDialog"]>;

// Add/edit dialog for scripture lineup items.
export function LineupItemDialog({ lumen }: { lumen: UseLumen }) {
  const dialog = lumen.state.lineupItemDialog;
  if (!dialog) return null;
  // Remounts the form per item so its field starts from that item's saved reference.
  return <LineupItemForm key={dialog.entryId ?? "new"} lumen={lumen} dialog={dialog} />;
}

function LineupItemForm({ lumen, dialog }: { lumen: UseLumen; dialog: DialogState }) {
  const { state, patch, bibleBooks, shortTransLabel, addLineupItem, updateLineupItem } = lumen;
  const existingItem = state.lineups
    .find((lineup) => lineup.id === dialog.lineupId)?.entries
    .find((entry) => entry.id === dialog.entryId)?.item;

  const [reference, setReference] = useState(existingItem?.type === "scripture" ? existingItem.reference : "");
  const [error, setError] = useState("");

  const close = () => patch({ lineupItemDialog: null });
  const backdropProps = useBackdropClose(close);
  const hasTranslation = state.downloadedTranslations.length > 0 && bibleBooks.length > 0;

  const save = () => {
    const result = buildScriptureItem(bibleBooks, reference, shortTransLabel(state.trans));
    if ("error" in result) { setError(result.error); return; }
    if (dialog.entryId) updateLineupItem(dialog.lineupId, dialog.entryId, result.item);
    else addLineupItem(dialog.lineupId, result.item);
    close();
  };

  return (
    <div
      {...backdropProps}
      className="fixed inset-0 z-140 bg-[rgba(6,6,8,.6)] backdrop-blur-[6px] flex items-center justify-center"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lineup item"
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="w-105 max-w-[92vw] flex flex-col border border-border2 bg-panel shadow-app overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="p-[18px_20px_14px] border-b border-border">
          <div className="text-[15px] font-semibold tracking-[-0.02em]">{dialog.entryId ? "Edit scripture" : "Add scripture"}</div>
          <div className="text-[12.5px] text-muted mt-0.75">
            Type a reference; the verses are saved with the lineup in the current translation.
          </div>
        </div>

        <div className="p-[16px_20px] flex flex-col gap-3">
          {hasTranslation ? (
            <input
              autoFocus
              value={reference}
              onChange={(changeEvent) => { setReference(changeEvent.target.value); setError(""); }}
              onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter") save(); }}
              placeholder="e.g. John 3:16-18"
              className="w-full h-9 px-2.5 border border-border bg-panel2 text-text text-[13px] outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
            />
          ) : (
            <div className="text-[12.5px] text-muted">Import a Bible translation first (Bible tab → Get more translations).</div>
          )}
          {error && <div className="text-[12px] text-danger">{error}</div>}
        </div>

        <div className="flex justify-end gap-2.25 p-[14px_20px] border-t border-border bg-panel2">
          <InteractiveButton
            onClick={close}
            className="h-9 px-3.5 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text"
          >
            Cancel
          </InteractiveButton>
          <button
            onClick={save}
            disabled={!hasTranslation}
            className="h-9 px-4 border-none bg-accent text-white text-[13px] font-semibold disabled:opacity-40 not-disabled:cursor-pointer"
          >
            {dialog.entryId ? "Save" : "Add"}
          </button>
        </div>
      </div>
    </div>
  );
}
