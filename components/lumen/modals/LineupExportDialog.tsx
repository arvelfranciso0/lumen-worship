"use client";

import { useState } from "react";
import { countLabel, LineupTransferDialog, TransferOption } from "./LineupTransferDialog";
import type { UseLumen } from "../useLumen";

// Picks which lineups go into the exported file, and whether their backgrounds do.
export function LineupExportDialog({ lumen }: { lumen: UseLumen }) {
  const { state, patch, collectForExport, exportLineups } = lumen;
  const [selectedIds, setSelectedIds] = useState<string[]>(state.lineupExportId ? [state.lineupExportId] : []);
  const [includeBackgrounds, setIncludeBackgrounds] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { backgrounds } = collectForExport(selectedIds);
  const videoCount = backgrounds.filter((background) => background.mediaType === "video").length;
  const imageCount = backgrounds.length - videoCount;
  const backgroundCounts = [
    ...(imageCount > 0 ? [countLabel(imageCount, "image")] : []),
    ...(videoCount > 0 ? [countLabel(videoCount, "video")] : []),
  ].join(", ");
  const backgroundsDescription = includeBackgrounds
    ? "Slides will look the same on the other computer." + (videoCount > 0 ? " Videos can make the file large." : "")
    : "Slides will use the other computer's background, unless it already has these.";

  const close = () => patch({ lineupExportId: null });

  const runExport = async () => {
    setBusy(true);
    setError("");
    try {
      await exportLineups(selectedIds, includeBackgrounds);
      close();
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "The lineup couldn't be exported.");
      setBusy(false);
    }
  };

  return (
    <LineupTransferDialog
      title="Export lineups"
      subtitle="Saves one file you can import in Lumen on another computer. Songs and lyrics are included."
      error={error}
      busy={busy}
      confirmLabel={busy ? "Exporting…" : "Export"}
      confirmDisabled={selectedIds.length === 0}
      onConfirm={runExport}
      onClose={close}
    >
      <div className="flex flex-col gap-2.5">
        {state.lineups.map((lineup) => (
          <TransferOption
            key={lineup.id}
            type="checkbox"
            checked={selectedIds.includes(lineup.id)}
            disabled={busy}
            label={lineup.name}
            onChange={(checked) => setSelectedIds((previousIds) => (
              checked ? [...previousIds, lineup.id] : previousIds.filter((lineupId) => lineupId !== lineup.id)
            ))}
          />
        ))}
      </div>
      {backgrounds.length > 0 && (
        <div className="pt-4 border-t border-border">
          <TransferOption
            type="checkbox"
            checked={includeBackgrounds}
            disabled={busy}
            label={"Include backgrounds (" + backgroundCounts + ")"}
            description={backgroundsDescription}
            onChange={setIncludeBackgrounds}
          />
        </div>
      )}
    </LineupTransferDialog>
  );
}
