"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { cx } from "../cx";
import { NumberField } from "../ui/NumberField";

// A labelled group of ribbon commands, divided from the next by a line.
export function RibbonGroup({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className="flex-none flex flex-col px-2 border-r border-border last:border-r-0">
      <div className={cx("flex-1 min-h-0 flex items-center gap-1", className)}>{children}</div>
      <div className="h-4 flex items-end justify-center text-[10.5px] text-faint whitespace-nowrap select-none">{label}</div>
    </div>
  );
}

// A column of small commands inside a group.
export function RibbonStack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex flex-col justify-center gap-0.5", className)}>{children}</div>;
}

type RibbonButtonProps = {
  icon?: ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  large?: boolean;
  // Shows the label only as a tooltip, for icon-only commands like Bold.
  iconOnly?: boolean;
  title?: string;
  className?: string;
  // Keeps the text selection in a box being edited when the button is pressed.
  keepFocus?: boolean;
};

export const ribbonButtonClass = (large: boolean, active: boolean, iconOnly = false) => cx(
  "flex-none border-none cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default",
  large
    ? "h-full min-w-13 max-w-20 px-1.5 flex flex-col items-center justify-center gap-1 text-[11px] leading-tight text-center"
    : iconOnly
      ? "h-6.5 w-6.5 flex items-center justify-center text-[12.5px]"
      : "h-6.5 px-1.5 flex items-center gap-1.5 text-[11.5px] whitespace-nowrap",
  active ? "bg-accent-soft text-accent" : "bg-transparent text-text not-disabled:hover:bg-raise"
);

export function RibbonButton({ icon, label, onClick, disabled, active = false, large = false, iconOnly = false, title, className, keepFocus }: RibbonButtonProps) {
  return (
    <button
      onClick={onClick}
      onMouseDown={keepFocus ? (mouseEvent) => mouseEvent.preventDefault() : undefined}
      disabled={disabled}
      aria-pressed={active || undefined}
      aria-label={iconOnly ? label : undefined}
      title={title ?? (iconOnly ? label : undefined)}
      className={cx(ribbonButtonClass(large, active, iconOnly), className)}
    >
      {icon && <span className={cx("flex-none flex items-center justify-center", large ? "w-7 h-7" : "w-4 h-4")}>{icon}</span>}
      {!iconOnly && <span className={large ? "line-clamp-2" : undefined}>{label}</span>}
    </button>
  );
}

// A menu panel placed on the page below its anchor, so the scrolling ribbon never clips it; Esc or a click outside closes it.
function FloatingMenu({ anchorRef, className, close, keepFocus = false, children }: {
  anchorRef: RefObject<HTMLDivElement | null>;
  className?: string;
  close: () => void;
  // Leaves the focus, and so the text selection, where it was, except in the menu's own fields.
  keepFocus?: boolean;
  children: ReactNode;
}) {
  const [position, setPosition] = useState<CSSProperties>({});
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panelWidth = panelRef.current?.offsetWidth ?? 240;
    if (!anchor) return;
    setPosition({ top: anchor.bottom + 4, left: Math.max(8, Math.min(anchor.left, window.innerWidth - panelWidth - 8)) });
  }, [anchorRef]);

  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [close]);

  return (
    <>
      <div onClick={close} onMouseDown={keepFocus ? (mouseEvent) => mouseEvent.preventDefault() : undefined} className="fixed inset-0 z-140" />
      <div
        ref={panelRef}
        role="menu"
        style={position}
        onMouseDown={keepFocus ? (mouseEvent) => {
          if (!(mouseEvent.target as Element).closest("input, select, textarea")) mouseEvent.preventDefault();
        } : undefined}
        className={cx("fixed z-150 border border-border2 bg-panel shadow-app p-1.5 flex flex-col gap-0.5", className)}
      >
        {children}
      </div>
    </>
  );
}

// A ribbon command that opens a menu.
export function RibbonMenu({ icon, label, large = false, iconOnly = false, keepFocus = false, active = false, disabled, title, panelClassName, children, onMainClick }: {
  icon?: ReactNode;
  label: string;
  large?: boolean;
  // Shows the label only as a tooltip.
  iconOnly?: boolean;
  // Keeps the text selection in a box being edited while the menu is used.
  keepFocus?: boolean;
  // Shows the main half of a split button as switched on.
  active?: boolean;
  disabled?: boolean;
  title?: string;
  panelClassName?: string;
  children: (close: () => void) => ReactNode;
  // A split button: the top (or, when small, left) half runs this and the arrow opens the menu.
  onMainClick?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const holdFocus = keepFocus ? (mouseEvent: React.MouseEvent) => mouseEvent.preventDefault() : undefined;

  const arrow = <span className={cx("text-[8px] transition-transform", open && "rotate-180")}>▼</span>;
  return (
    <div ref={anchorRef} className={cx("flex-none", large && "h-full")}>
      {onMainClick && large ? (
        <div className={cx("h-full min-w-13 flex flex-col overflow-hidden", open && "bg-raise")}>
          <button
            onClick={onMainClick}
            disabled={disabled}
            title={title}
            aria-label={label}
            className="flex-1 min-h-0 flex items-center justify-center px-1.5 border-none bg-transparent text-text cursor-pointer hover:bg-raise disabled:opacity-40"
          >
            {icon && <span className="w-7 h-7 flex items-center justify-center">{icon}</span>}
          </button>
          <button
            onClick={() => setOpen(!open)}
            disabled={disabled}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label={label + " options"}
            className="flex-none flex items-center justify-center gap-1 px-1.5 pb-0.5 border-none bg-transparent text-[11px] text-text whitespace-nowrap cursor-pointer hover:bg-raise disabled:opacity-40"
          >
            {label} {arrow}
          </button>
        </div>
      ) : onMainClick ? (
        <div className={cx("flex items-center", open && "bg-raise")}>
          <button
            onClick={onMainClick}
            onMouseDown={holdFocus}
            disabled={disabled}
            title={title ?? label}
            aria-label={label}
            aria-pressed={active || undefined}
            className={cx(ribbonButtonClass(false, active, true), "")}
          >
            {icon && <span className="flex-none w-4 h-4 flex items-center justify-center">{icon}</span>}
          </button>
          <button
            onClick={() => setOpen(!open)}
            onMouseDown={holdFocus}
            disabled={disabled}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label={label + " options"}
            title={label + " options"}
            className="h-6.5 w-3.5 flex items-center justify-center border-none bg-transparent text-text cursor-pointer hover:bg-raise disabled:opacity-40 disabled:cursor-default"
          >
            {arrow}
          </button>
        </div>
      ) : (
        <button
          onClick={() => setOpen(!open)}
          onMouseDown={holdFocus}
          disabled={disabled}
          title={title ?? (iconOnly ? label : undefined)}
          aria-label={iconOnly ? label : undefined}
          aria-expanded={open}
          aria-haspopup="menu"
          className={cx(ribbonButtonClass(large, open), iconOnly && "px-1 gap-0.5")}
        >
          {icon && <span className={cx("flex-none flex items-center justify-center", large ? "w-7 h-7" : "w-4 h-4")}>{icon}</span>}
          <span className="flex items-center gap-1">{iconOnly ? null : label} {arrow}</span>
        </button>
      )}
      {open && <FloatingMenu anchorRef={anchorRef} className={panelClassName} close={close} keepFocus={keepFocus}>{children(close)}</FloatingMenu>}
    </div>
  );
}

export const MENU_ITEM_CLASS =
  "w-full flex items-center gap-2.5 px-2.5 py-1.75 border-none bg-transparent text-left text-[12.5px] text-text cursor-pointer hover:bg-raise disabled:opacity-40 disabled:cursor-default";

// One row of gallery tiles plus the gap below it, in pixels; tiles are 24px high.
const GALLERY_ROW_STEP = 27;
const TALL_GALLERY_ROW_STEP = 54;

// Two rows of choices that page up and down with arrow buttons, like PowerPoint's ribbon galleries.
export function RibbonGallery({ label, columns, activeIndex, tall = false, more, children }: {
  label: string;
  columns: number;
  activeIndex: number;
  // One row of 51px tiles (themes) instead of two rows of 24px tiles.
  tall?: boolean;
  // A third arrow that opens every choice in a menu, like PowerPoint's More button.
  more?: { panelClassName?: string; content: (close: () => void) => ReactNode };
  children: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const closeMore = useCallback(() => setMoreOpen(false), []);
  const rowStep = tall ? TALL_GALLERY_ROW_STEP : GALLERY_ROW_STEP;

  // Keeps the chosen tile's row in view.
  useEffect(() => {
    const list = listRef.current;
    if (!list || activeIndex < 0) return;
    const rowTop = Math.floor(activeIndex / columns) * rowStep;
    if (rowTop < list.scrollTop || rowTop + rowStep > list.scrollTop + list.clientHeight) list.scrollTop = rowTop;
  }, [activeIndex, columns, rowStep]);

  const rowsPerPage = tall ? 1 : 2;
  const scrollRows = (rows: number) => listRef.current?.scrollBy({ top: rows * rowStep, behavior: "smooth" });
  const arrowClass = "flex-1 w-4 flex items-center justify-center border-none bg-transparent text-[8px] text-muted cursor-pointer hover:bg-raise hover:text-text";

  return (
    <div ref={galleryRef} className="h-[57px] flex border border-border bg-panel overflow-hidden">
      <div ref={listRef} className="h-full overflow-y-auto overflow-x-hidden p-0.5 snap-y snap-mandatory scroll-p-0.5 [scrollbar-width:none]">
        <div className="grid gap-0.75" style={{ gridTemplateColumns: "repeat(" + columns + ", auto)" }}>{children}</div>
      </div>
      <div className="flex flex-col border-l border-border">
        <button onClick={() => scrollRows(-rowsPerPage)} aria-label={"Previous " + label.toLowerCase()} title={"Previous " + label.toLowerCase()} className={arrowClass}>▲</button>
        <button onClick={() => scrollRows(rowsPerPage)} aria-label={"Next " + label.toLowerCase()} title={"Next " + label.toLowerCase()} className={cx(arrowClass, "border-t border-border")}>▼</button>
        {more && (
          <button
            onClick={() => setMoreOpen(!moreOpen)}
            aria-label={"More " + label.toLowerCase()}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            title={"More " + label.toLowerCase()}
            className={cx(arrowClass, "border-t border-border flex-col gap-0 leading-none", moreOpen && "bg-raise text-text")}
          >
            <span className="w-2 h-px bg-current" />▼
          </button>
        )}
      </div>
      {more && moreOpen && <FloatingMenu anchorRef={galleryRef} className={more.panelClassName} close={closeMore}>{more.content(closeMore)}</FloatingMenu>}
    </div>
  );
}

// A number box with a label, for sizes, times and percentages; what's typed applies while in range and can't go past the
// maximum, a number under the minimum shows a red outline while typing, and Enter or leaving the box raises it to the minimum.
export function RibbonNumber({ label, value, onChange, min, max, step, suffix, disabled, width = "w-[72px]", title }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  disabled?: boolean;
  width?: string;
  title?: string;
}) {
  // The text being typed, kept even when it's out of range or empty, until it's committed.
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const committed = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(committed)) onChange(Math.min(max, Math.max(min, committed)));
    setDraft(null);
  };
  const typed = draft === null || draft.trim() === "" ? null : Number(draft);
  const notAllowed = typed !== null && !(Number.isFinite(typed) && typed >= min && typed <= max);
  const allowedText = "Allowed: " + min + "–" + max + (suffix ?? "");
  return (
    <label className={cx("flex items-center gap-1.5 text-[11.5px] text-muted whitespace-nowrap", disabled && "opacity-40")} title={title}>
      {label}
      <NumberField
        min={min}
        max={max}
        step={step}
        value={draft ?? Math.round(value * 100) / 100}
        disabled={disabled}
        aria-invalid={notAllowed || undefined}
        title={notAllowed ? "Not allowed. " + allowedText : undefined}
        onChange={(changeEvent) => {
          const next = changeEvent.target.valueAsNumber;
          if (Number.isFinite(next) && next > max) {
            setDraft(String(max));
            onChange(max);
            return;
          }
          setDraft(changeEvent.target.value);
          if (Number.isFinite(next) && next >= min) onChange(next);
        }}
        onBlur={commit}
        onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter") keyEvent.currentTarget.blur(); }}
        wrapperClassName={width}
        className={cx(
          "h-6.5 pl-1.5 border bg-panel text-[12px] text-text text-right",
          notAllowed ? "border-danger outline-1 outline-danger" : "outline-none border-border focus:border-accent"
        )}
      />
      {suffix}
    </label>
  );
}

