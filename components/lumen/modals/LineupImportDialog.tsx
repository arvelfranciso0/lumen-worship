"use client";

import { useState } from "react";
import type { LineupFileContents } from "../lineups/lineupFile";
import { summarizeLineupImport } from "../lineups/lineupTransfer";
import { countLabel, LineupTransferDialog, TransferOption } from "./LineupTransferDialog";
import type { UseLumen } from "../useLumen";

// Shows what a picked lineup file adds, and asks about anything already on this computer.
export function LineupImportDialog({ lumen }: { lumen: UseLumen }) {
  const lineupImport = lumen.state.lineupImport;
  if (!lineupImport) return null;
  if ("error" in lineupImport) {
    return (
      <LineupTransferDialog
        title="Can't import this file"
        subtitle={lineupImport.fileName}
        error={lineupImport.error}
        onClose={() => lumen.patch({ lineupImport: null })}
      />
    );
  }
  return <LineupImportForm lumen={lumen} fileName={lineupImport.fileName} contents={lineupImport.contents} />;
}

function LineupImportForm({ lumen, fileName, contents }: { lumen: UseLumen; fileName: string; contents: LineupFileContents }) {
  const { patch, lineupLibrary, importLineups } = lumen;
  const [updateSongs, setUpdateSongs] = useState(true);
  const [replaceLineups, setReplaceLineups] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { newSongs, changedSongs, newSermons, changedSermons, existingLineups, newBackgrounds } = summarizeLineupImport(contents, lineupLibrary);
  const changedItems = [...changedSongs, ...changedSermons];
  const changedNoun = changedSermons.length === 0 ? "songs" : changedSongs.length === 0 ? "sermons" : "songs and sermons";
  const additions = [
    ...(newSongs.length > 0 ? [countLabel(newSongs.length, "new song")] : []),
    ...(newSermons.length > 0 ? [countLabel(newSermons.length, "new sermon")] : []),
    ...(newBackgrounds.length > 0 ? [countLabel(newBackgrounds.length, "new background")] : []),
  ];

  const runImport = async () => {
    setBusy(true);
    setError("");
    try {
      await importLineups(contents, { updateSongs, replaceLineups });
    } catch (importError) {
      console.error("Lineup import failed:", importError);
      setError("The import didn't finish. Check that this computer has free space and the file is still available, then try again.");
      setBusy(false);
    }
  };

  return (
    <LineupTransferDialog
      title="Import lineups"
      subtitle={fileName}
      error={error}
      busy={busy}
      confirmLabel={busy ? "Importing…" : "Import"}
      onConfirm={runImport}
      onClose={() => patch({ lineupImport: null })}
    >
      <div>
        {contents.lineups.map((lineup) => (
          <div key={lineup.id} className="text-[13.5px] font-semibold text-text wrap-anywhere">{lineup.name}</div>
        ))}
        <div className="text-[12.5px] text-muted mt-1">
          {additions.length > 0
            ? "Adds " + [additions.slice(0, -1).join(", "), additions[additions.length - 1]].filter(Boolean).join(" and ") + "."
            : "Nothing new to add."}
        </div>
      </div>

      {existingLineups.length > 0 && (
        <fieldset disabled={busy} className="flex flex-col gap-2.5 pt-4 border-t border-border">
          <div className="text-[12.5px] text-muted wrap-anywhere">
            Already on this computer: {existingLineups.map((lineup) => lineup.name).join(", ")}
          </div>
          <TransferOption
            type="radio" name="existing-lineups" checked={replaceLineups}
            label="Replace with the imported version" onChange={() => setReplaceLineups(true)}
          />
          <TransferOption type="radio" name="existing-lineups" checked={!replaceLineups} label="Keep both" onChange={() => setReplaceLineups(false)} />
        </fieldset>
      )}

      {changedItems.length > 0 && (
        <fieldset disabled={busy} className="flex flex-col gap-2.5 pt-4 border-t border-border">
          <div className="text-[12.5px] text-muted wrap-anywhere">
            Different on this computer: {changedItems.map((changedItem) => changedItem.title).join(", ")}
          </div>
          <TransferOption
            type="radio" name="changed-songs" checked={updateSongs} label={"Use the imported " + changedNoun}
            description="Also changes them in this computer's other lineups." onChange={() => setUpdateSongs(true)}
          />
          <TransferOption
            type="radio" name="changed-songs" checked={!updateSongs}
            label={"Keep this computer's " + changedNoun} onChange={() => setUpdateSongs(false)}
          />
        </fieldset>
      )}
    </LineupTransferDialog>
  );
}
