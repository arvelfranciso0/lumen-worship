"use client";

import type { HTMLAttributes, ReactNode, Ref } from "react";
import { cx } from "../cx";

// The column of slide thumbnails on the left of an editor, with a header above the list.
export function SlideRail({ header, listRef, children, footer, className, ...listProps }: HTMLAttributes<HTMLDivElement> & {
  header: ReactNode;
  listRef?: Ref<HTMLDivElement>;
  children: ReactNode;
  // Shown after the list, such as a right-click menu.
  footer?: ReactNode;
}) {
  return (
    <div className="w-52 flex-none flex flex-col min-h-0 border-r border-border bg-panel">
      {header}
      <div ref={listRef} {...listProps} className={cx("flex-1 min-h-0 overflow-y-auto p-[8px_10px_16px_4px] outline-none flex flex-col gap-2", className)}>
        {children}
      </div>
      {footer}
    </div>
  );
}

// One slide in the rail: its number, an optional marker under it, and the framed picture.
export function SlideRailItem({ number, current, selected, marker, overlay, children, className, ...itemProps }: HTMLAttributes<HTMLDivElement> & {
  number: number;
  current: boolean;
  selected: boolean;
  marker?: ReactNode;
  // Drawn over the picture, such as a Live badge.
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div {...itemProps} className={cx("flex items-start gap-1.5 cursor-pointer", className)}>
      <div className="w-5 flex-none flex flex-col items-end gap-0.5 pt-0.5">
        <span className={cx("text-[11px] font-mono", current ? "text-text font-semibold" : "text-faint")}>{number}</span>
        {marker}
      </div>
      <div
        className={cx(
          "relative flex-1 min-w-0 rounded-1.5 overflow-hidden border-2",
          current ? "border-accent" : selected ? "border-accent/55" : "border-transparent hover:border-border2",
        )}
      >
        {children}
        {overlay}
      </div>
    </div>
  );
}

// The rail's header: what's open and a short line about it, optionally opening a menu.
export function SlideRailHeader({ title, subtitle, open, onToggle, hint, children }: {
  title: string;
  subtitle: string;
  open?: boolean;
  // Without it the header is plain text with no menu.
  onToggle?: () => void;
  hint?: string;
  // The menu and any messages under the header.
  children?: ReactNode;
}) {
  const text = (
    <span className="flex-1 min-w-0">
      <span className="block text-[12.5px] font-semibold truncate">{title}</span>
      <span className="block text-[10.5px] text-faint truncate">{subtitle}</span>
    </span>
  );
  return (
    <div className="relative flex-none p-2 border-b border-border">
      {onToggle ? (
        <button
          onClick={onToggle}
          aria-expanded={open}
          aria-haspopup="menu"
          title={hint}
          className={cx("w-full flex items-center gap-1.5 p-[5px_8px] rounded-2 border cursor-pointer text-left", open ? "border-border2 bg-raise" : "border-transparent bg-transparent hover:bg-raise")}
        >
          {text}
          <span className={cx("text-[8px] text-muted transition-transform", open && "rotate-180")}>▼</span>
        </button>
      ) : (
        <div title={hint} className="flex items-center gap-1.5 p-[5px_8px] border border-transparent">{text}</div>
      )}
      {children}
    </div>
  );
}
