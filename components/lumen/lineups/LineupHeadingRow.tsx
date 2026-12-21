"use client";

import type { HTMLAttributes, MouseEvent } from "react";
import { cx } from "../cx";
import { EditIcon } from "../ui/icons";
import { LINEUP_HEADING_MAX_LENGTH } from "../song/lineupItems";

type DragProps = Pick<HTMLAttributes<HTMLDivElement>, "onDragStart" | "onDragOver" | "onDrop" | "onDragEnd">;

// A section heading in a lineup's running order: drag to move, rename in place, ✕ to remove.
export function LineupHeadingRow({
  text, editing, selected, asOption, onSelect, onContextMenu, onEdit, onRename, onDoneEditing, onRemove, dragProps, className,
}: {
  text: string;
  // Marks the row as an option of the list it sits in, for lists that pick rows.
  asOption?: boolean;
  editing: boolean;
  selected?: boolean;
  onSelect?: (clickEvent: MouseEvent) => void;
  onContextMenu?: (mouseEvent: MouseEvent) => void;
  onEdit: () => void;
  onRename: (text: string) => void;
  onDoneEditing: () => void;
  onRemove: () => void;
  dragProps?: DragProps;
  className?: string;
}) {
  const commit = (value: string) => {
    if (value.trim() && value.trim() !== text) onRename(value);
    onDoneEditing();
  };
  return (
    <div
      {...dragProps}
      draggable={!editing}
      role={asOption ? "option" : undefined}
      aria-selected={asOption ? !!selected : undefined}
      onClick={onSelect}
      onDoubleClick={onEdit}
      onContextMenu={editing ? undefined : onContextMenu}
      className={cx(
        "group flex items-center gap-2 p-[10px_8px_5px] border-b-2 select-none cursor-pointer",
        selected ? "border-accent bg-accent-soft" : "border-border2",
        className
      )}
    >
      <span className="flex-none cursor-grab active:cursor-grabbing text-faint text-[13px] leading-none">⠿</span>
      {editing ? (
        <input
          autoFocus
          defaultValue={text}
          maxLength={LINEUP_HEADING_MAX_LENGTH}
          aria-label="Heading"
          onFocus={(focusEvent) => focusEvent.currentTarget.select()}
          onClick={(clickEvent) => clickEvent.stopPropagation()}
          onBlur={(blurEvent) => commit(blurEvent.currentTarget.value)}
          onKeyDown={(keyEvent) => {
            keyEvent.stopPropagation();
            if (keyEvent.key === "Enter") commit(keyEvent.currentTarget.value);
            if (keyEvent.key === "Escape") onDoneEditing();
          }}
          className="flex-1 min-w-0 h-6 px-1.5 border border-accent bg-panel2 text-[11.5px] font-bold tracking-[.08em] uppercase text-text outline-none"
        />
      ) : (
        <span className="flex-1 min-w-0 truncate text-[11.5px] font-bold tracking-[.08em] uppercase text-accent">{text}</span>
      )}
      {!editing && (
        <button
          onClick={(clickEvent) => { clickEvent.stopPropagation(); onEdit(); }}
          title="Rename heading"
          aria-label="Rename heading"
          className="flex-none w-5 h-5 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-faint opacity-0 group-hover:opacity-100 transition-opacity hover:text-text"
        >
          <EditIcon className="w-3.5 h-3.5" />
        </button>
      )}
      <button
        onClick={(clickEvent) => { clickEvent.stopPropagation(); onRemove(); }}
        title="Remove heading"
        aria-label="Remove heading"
        className="flex-none border-none bg-transparent cursor-pointer text-[12px] leading-none p-0.5 text-faint hover:text-danger"
      >
        ✕
      </button>
    </div>
  );
}
