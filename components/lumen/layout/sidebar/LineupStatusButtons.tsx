"use client";

import { InteractiveButton } from "../../ui/Interactive";
import { TrashIcon, UploadIcon } from "../../ui/icons";

// Export and delete icons for one lineup.
export function LineupStatusButtons({ onExport, onDelete }: { onExport: () => void; onDelete: () => void }) {
  return (
    <div className="flex-none flex items-center gap-1">
      <InteractiveButton
        onClick={(clickEvent) => { clickEvent.stopPropagation(); onExport(); }}
        title="Export lineup"
        aria-label="Export lineup"
        className="w-7 h-7 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted hover:text-text"
      >
        <UploadIcon className="w-4.5 h-4.5" />
      </InteractiveButton>
      <InteractiveButton
        onClick={(clickEvent) => { clickEvent.stopPropagation(); onDelete(); }}
        title="Delete lineup"
        aria-label="Delete lineup"
        className="w-7 h-7 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted hover:text-danger"
      >
        <TrashIcon className="w-4.5 h-4.5" />
      </InteractiveButton>
    </div>
  );
}
