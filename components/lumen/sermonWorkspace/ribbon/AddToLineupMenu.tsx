"use client";

import { useState } from "react";
import type { UseLumen } from "../../useLumen";
import { MENU_ITEM_CLASS, RibbonMenu } from "../../workspace/RibbonParts";
import { AddToLineupIcon } from "../../workspace/ribbonIcons";

// Adds the open sermon to the end of a lineup, or starts a new lineup with it.
export function AddToLineupMenu({ lumen, sermonId }: { lumen: UseLumen; sermonId: string }) {
  const { state, addSongToLineup, createLineup } = lumen;
  const sermon = state.sermons.find((candidate) => candidate.id === sermonId);
  // What was just done, shown in the menu until it closes.
  const [done, setDone] = useState<string | null>(null);
  if (!sermon) return null;
  const title = sermon.title.trim() || "Untitled sermon";

  return (
    <RibbonMenu
      large
      icon={<AddToLineupIcon />}
      label="Add to Lineup"
      title="Add this sermon to a lineup for the service"
      panelClassName="w-72 p-1.5"
    >
      {() => (
        <div className="flex flex-col" onMouseLeave={() => setDone(null)}>
          {done && <div role="status" className="px-2.5 py-1.5 text-[12px] text-accent">{done}</div>}
          {state.lineups.length > 0 && <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">Lineups</div>}
          <div className="flex flex-col max-h-72 overflow-y-auto">
            {state.lineups.map((lineup) => {
              const times = lineup.entries.filter((entry) => entry.songId === sermon.id).length;
              const itemCount = lineup.entries.filter((entry) => typeof entry.heading !== "string").length;
              return (
                <button
                  key={lineup.id}
                  className={MENU_ITEM_CLASS}
                  onClick={() => {
                    addSongToLineup(lineup.id, sermon.id);
                    setDone("Added to " + (lineup.name || "the lineup"));
                  }}
                  title={times > 0 ? "Already in this lineup; adds it again at the end" : "Adds it at the end of this lineup"}
                >
                  <span className="flex-1 min-w-0 truncate">{lineup.name || "Untitled lineup"}</span>
                  <span className="flex-none text-[11px] text-faint">
                    {times > 0 ? "✓ In lineup" : itemCount + (itemCount === 1 ? " item" : " items")}
                  </span>
                </button>
              );
            })}
          </div>
          {state.lineups.length > 0 && <div className="my-1 h-px bg-border" />}
          <button
            className={MENU_ITEM_CLASS}
            onClick={() => {
              createLineup(title, [sermon.id]);
              setDone("New lineup “" + title + "” made");
            }}
          >
            <span className="text-accent text-[16px] leading-none">+</span>
            <span className="flex-1">New Lineup with This Sermon</span>
          </button>
        </div>
      )}
    </RibbonMenu>
  );
}
