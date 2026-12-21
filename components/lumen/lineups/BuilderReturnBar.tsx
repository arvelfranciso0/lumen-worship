"use client";

import { editedTitleOf, editsOf, hasUnsavedEdits } from "../sermons/sermonEdits";
import { leaveSongEditor } from "../songWorkspace/songEditorLeave";
import type { UseLumen } from "../useLumen";
import { backToBuilderPatch, type BuilderReturn } from "./builderReturn";

// Above the song or sermon editor while it was opened from the lineup builder: the way back, and whether the new one is in the lineup.
export function BuilderReturnBar({ lumen, trip }: { lumen: UseLumen; trip: BuilderReturn }) {
  const { state, patch, findSong } = lumen;
  const draft = state.lineupDraft?.lineup.id === trip.lineupId ? state.lineupDraft.lineup : null;
  const lineup = draft ?? state.lineups.find((candidate) => candidate.id === trip.lineupId);
  if (!lineup) return null;
  const madeId = lineup.entries.find((entry) => entry.id === trip.entryId)?.songId;
  const sermon = trip.kind === "sermon" ? state.sermons.find((candidate) => candidate.id === madeId) : undefined;
  const madeTitle = sermon ? editedTitleOf(state.sermonEdits, sermon) : madeId ? findSong(madeId)?.title : undefined;
  const unsavedSermon = !!sermon && hasUnsavedEdits(editsOf(state.sermonEdits, sermon));
  const back = () => leaveSongEditor(lumen, () => patch(backToBuilderPatch(trip)));

  return (
    <div className="flex-none flex items-center gap-3 p-[8px_14px] border-b border-border bg-accent-soft">
      <button
        onClick={back}
        title="Back to the lineup builder"
        className="flex-none max-w-[50%] h-7.5 px-3 border border-accent bg-panel text-[12.5px] font-semibold text-text cursor-pointer truncate hover:bg-accent hover:text-white"
      >
        ← Back to “{lineup.name}”
      </button>
      <div role="status" className="flex-1 min-w-0 truncate text-[12px] text-muted">
        {madeTitle !== undefined
          ? <>“{madeTitle || "Untitled sermon"}” is in the lineup.{unsavedSermon && <span className="text-warn"> Save the sermon to show your latest slides.</span>}</>
          : trip.kind === "song" ? "Once you save it, the song goes into this lineup." : "Pick a template, and the new sermon goes into this lineup."}
      </div>
    </div>
  );
}
