"use client";

import { InteractiveButton } from "../../ui/Interactive";
import { TrashIcon } from "../../ui/icons";

// Delete icon for one lineup.
export function LineupStatusButtons({ onDelete }: { onDelete: () => void }) {
  return (
    <InteractiveButton
      onClick={(clickEvent) => { clickEvent.stopPropagation(); onDelete(); }}
      title="Delete lineup"
      aria-label="Delete lineup"
      className="w-7 h-7 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted hover:text-danger"
    >
      <TrashIcon className="w-4.5 h-4.5" />
    </InteractiveButton>
  );
}
