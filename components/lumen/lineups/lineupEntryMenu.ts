import type { LineupEntry } from "../data";
import type { MenuEntry } from "../sermonWorkspace/ContextMenu";
import { isLineupHeading } from "../song/lineupItems.ts";

type Command = { label: string; run: () => void; disabled?: boolean };

// What a lineup list can do with the rows its right-click menu is for.
export type LineupMenuActions = {
  // Commands for one row only: putting it on screen, and changing it.
  goLive?: Command;
  edit?: Command;
  duplicate: () => void;
  // Not given when the rows can't move that way.
  moveUp?: () => void;
  moveDown?: () => void;
  addHeadingAbove: () => void;
  remove: () => void;
  // Whether the list has the Alt+arrow and Delete keys, shown beside their commands.
  hasKeys?: boolean;
};

// The right-click menu of lineup rows, for one row or all the picked ones.
export function lineupEntryMenu(entries: LineupEntry[], actions: LineupMenuActions): MenuEntry[] {
  const single = entries.length === 1;
  const onlyHeadings = entries.every(isLineupHeading);
  const key = (shortcut: string) => (actions.hasKeys ? shortcut : undefined);
  const commandEntry = (command: Command): MenuEntry => ({ label: command.label, onSelect: command.run, disabled: command.disabled });
  const nothing = () => {};
  const groups: MenuEntry[][] = [
    single && actions.goLive ? [commandEntry(actions.goLive)] : [],
    [
      ...(single && actions.edit ? [commandEntry(actions.edit)] : []),
      ...(single && onlyHeadings ? [] : [{ label: single ? "Duplicate" : "Duplicate " + entries.length + " items", onSelect: actions.duplicate }]),
    ],
    [
      { label: "Move up", onSelect: actions.moveUp ?? nothing, disabled: !actions.moveUp, shortcut: key("Alt+↑") },
      { label: "Move down", onSelect: actions.moveDown ?? nothing, disabled: !actions.moveDown, shortcut: key("Alt+↓") },
      ...(single && onlyHeadings ? [] : [{ label: "Add heading above", onSelect: actions.addHeadingAbove }]),
    ],
    [{
      label: !single ? "Remove " + entries.length + " items" : onlyHeadings ? "Remove heading" : "Remove from lineup",
      onSelect: actions.remove, danger: true, shortcut: key("Delete"),
    }],
  ];
  return groups.filter((group) => group.length > 0).flatMap((group, groupIndex) => (groupIndex === 0 ? group : ["separator" as const, ...group]));
}
