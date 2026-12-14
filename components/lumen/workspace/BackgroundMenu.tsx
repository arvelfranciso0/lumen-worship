"use client";

import { isCustomBackground, type LookOption, type Section } from "../data";
import { ApplyToAllIcon, ApplyToRemainingIcon, SectionsIcon } from "../ui/icons";
import { BackgroundTile } from "./BackgroundTile";
import { MENU_ITEM_CLASS } from "./RibbonParts";

// Apply to All, to the current slide's group (all its Chorus slides, say) and to Remaining, kept in place under the background grid.
export type BackgroundApplyActions = {
  applyToAll: () => void;
  // The group's name and slide count; left out where slides have no groups.
  group?: { label: string; count: number; apply: () => void };
  applyToRemaining: () => void;
  // The current slide is the last one, so there is nothing after it.
  noneRemaining: boolean;
};

function ApplyToGroupButton({ group, close }: { group: NonNullable<BackgroundApplyActions["group"]>; close: () => void }) {
  return (
    <button
      role="menuitem"
      className={MENU_ITEM_CLASS}
      disabled={group.count < 2}
      onClick={() => { close(); group.apply(); }}
      title={group.count < 2 ? "No other " + group.label + " slides" : "Give all " + group.count + " " + group.label + " slides this slide's background"}
    >
      <SectionsIcon className="w-4 h-4 flex-none" />
      <span className="flex-1 min-w-0 truncate text-left">Apply to All {group.label} Slides</span>
      <span className="text-[11px] text-faint">{group.count}</span>
    </button>
  );
}

// Every background in a fixed-height grid that scrolls; a pick leaves the menu open so it can then be applied.
export function BackgroundMenu({ looks, activeId, defaultLook, onPick, actions, close }: {
  looks: LookOption[];
  activeId: string | undefined;
  defaultLook: LookOption;
  onPick: (lookId: string | undefined) => void;
  actions?: BackgroundApplyActions;
  close: () => void;
}) {
  return (
    <>
      <div className="h-[min(320px,50vh)] overflow-y-auto p-2.5">
        <div className="grid grid-cols-4 gap-1.5">
          <BackgroundTile lookOption={null} active={!activeId} onPick={() => onPick(undefined)} size="large" defaultLook={defaultLook} />
          {looks.map((lookOption) => (
            <BackgroundTile
              key={lookOption.id}
              lookOption={lookOption}
              active={activeId === lookOption.id}
              onPick={() => onPick(lookOption.id)}
              size="large"
              defaultLook={defaultLook}
            />
          ))}
        </div>
      </div>
      {actions && (
        <div className="flex-none border-t border-border p-1.5 flex flex-col gap-0.5">
          <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => { close(); actions.applyToAll(); }} title="Give every slide this slide's background">
            <ApplyToAllIcon className="w-4 h-4 flex-none" /> Apply to All Slides
          </button>
          {actions.group && <ApplyToGroupButton group={actions.group} close={close} />}
          <button
            role="menuitem"
            className={MENU_ITEM_CLASS}
            disabled={actions.noneRemaining}
            onClick={() => { close(); actions.applyToRemaining(); }}
            title="Give this slide's background to every slide after it"
          >
            <ApplyToRemainingIcon className="w-4 h-4 flex-none" /> Apply to Remaining Slides
          </button>
        </div>
      )}
    </>
  );
}

// Whether giving these slides lookId would remove pages imported from Canva or PowerPoint.
export function replacesImportedPages(sections: Section[], lookId: string | undefined, allLooks: LookOption[]): boolean {
  return sections.some((section) => {
    const page = section.lookId && section.lookId !== lookId ? allLooks.find((lookOption) => lookOption.id === section.lookId) : undefined;
    return !!page && isCustomBackground(page) && !!page.forSlide;
  });
}

export const REPLACE_PAGES_BODY =
  "Some slides show pages imported from Canva or PowerPoint. Applying this background to them removes those pages.";
