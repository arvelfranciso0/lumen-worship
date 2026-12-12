"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { cx } from "../cx";
import { LYRIC_FONT_GROUPS, LYRIC_FONTS, MAX_BACKGROUND_DIM } from "../data";
import { InteractiveButton } from "../ui/Interactive";
import { useDebouncedColor } from "../hooks/useDebouncedColor";
import type { UseLumen } from "../useLumen";
import { TransitionDropdown } from "../presentation/TransitionDropdown";
import { SectionsIcon } from "../ui/icons";
import { SongDetailsDropdown, SongToolbarActions } from "./SongDetailsControls";
import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import { SLIDE_GROUPINGS } from "../song/slideGrouping";
import { isLineupItemSongId } from "../song/lineupItems";
import {
  clampOutlineWidth, DEFAULT_OUTLINE_COLOR, LYRIC_SCALE_STEP_PCT, OUTLINE_WIDTH_DEFAULT,
  OUTLINE_WIDTH_MIN, OUTLINE_WIDTH_STEP, scaleFromPercent,
} from "./mainPanelStyleControls";

const GROUP_CLASS = "flex-none flex items-center gap-2";

// Separator between toolbar groups; on a single row it grows to spread the groups across the toolbar.
function ToolbarDivider({ grow }: { grow: boolean }) {
  return (
    <div className={cx("min-w-1 flex justify-center", grow ? "flex-[1_1_0] max-w-16" : "flex-none")} aria-hidden="true">
      <div className="w-px h-5.5 bg-border" />
    </div>
  );
}

// Whether the toolbar's items have wrapped onto more than one row.
function useWrapsToRows(containerRef: RefObject<HTMLDivElement | null>) {
  const [wraps, setWraps] = useState(false);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      const tops = Array.from(container.children, (child) => (child as HTMLElement).offsetTop);
      setWraps(Math.max(...tops) - Math.min(...tops) > 12);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);
  return wraps;
}

// Main toolbar: song details, text styling, lyric scale, transition, sections, and song actions.
export function MainPanelToolbar({ lumen }: { lumen: UseLumen }) {
  const { state, patch, applyLiveHighlight, removeLiveHighlight, bible, cur, allLooks, setBackgroundDim } = lumen;

  const [textColorDraft, onTextColorChange] = useDebouncedColor(
    state.lyricStyle.color || "#ffffff",
    (value) => patch((previousState) => ({ lyricStyle: { ...previousState.lyricStyle, color: value } }))
  );
  const [outlineColorDraft, onOutlineColorChange] = useDebouncedColor(
    state.lyricStyle.outlineColor || DEFAULT_OUTLINE_COLOR,
    (value) => patch((previousState) => ({ lyricStyle: { ...previousState.lyricStyle, outlineColor: value } }))
  );

  const outlineWidth = state.lyricStyle.outlineWidth || 0;
  const outlineOn = outlineWidth > 0;
  const setOutlineWidth = (width: number) =>
    patch((previousState) => ({ lyricStyle: { ...previousState.lyricStyle, outlineWidth: clampOutlineWidth(width) } }));

  const scalePct = Math.round(state.scale * 100);
  const setScalePct = (pct: number) => patch({ scale: scaleFromPercent(pct) });

  // The background on the current slide, which Darken changes wherever it's used.
  const darkenLook = allLooks.find((lookOption) => lookOption.id === ((!bible && cur.lookId) || state.look));
  const darkenPct = Math.round((darkenLook?.dim ?? 0) * 100);
  const setDarkenPct = (pct: number) => {
    if (darkenLook) setBackgroundDim(darkenLook.id, (Number.isFinite(pct) ? pct : 0) / 100);
  };

  const selection = state.liveSelection;
  const toolbarRef = useRef<HTMLDivElement>(null);
  const wraps = useWrapsToRows(toolbarRef);

  return (
    <div
      ref={toolbarRef}
      className="flex-none flex items-center gap-x-1.5 gap-y-2 p-[10px_12px] short:py-1.5 border-b border-border bg-panel2 flex-wrap relative z-20"
    >
      <SongDetailsDropdown lumen={lumen} />
      <ToolbarDivider grow={!wraps} />
      <select
        value={state.font}
        onChange={(changeEvent) => patch({ font: changeEvent.target.value as typeof state.font })}
        className="h-7.5 px-2 rounded-2 border border-border bg-panel text-text text-[12px] cursor-pointer outline-none"
      >
        {LYRIC_FONT_GROUPS.map((group) => (
          <optgroup key={group} label={group}>
            {LYRIC_FONTS.filter((fontOption) => fontOption.group === group).map((fontOption) => (
              <option key={fontOption.id} value={fontOption.id} className={fontOption.className}>
                {fontOption.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <ToolbarDivider grow={!wraps} />
      <div className={GROUP_CLASS}>
        <button
          title="Bold"
          onClick={() => patch((previousState) => ({ lyricStyle: { ...previousState.lyricStyle, bold: !previousState.lyricStyle.bold } }))}
          className={cx(
            "w-7.5 h-7.5 rounded-2 border text-text font-bold cursor-pointer",
            state.lyricStyle.bold ? "border-accent bg-accent-soft" : "border-border bg-panel"
          )}
        >
          B
        </button>
        <button
          title="Italic"
          onClick={() => patch((previousState) => ({ lyricStyle: { ...previousState.lyricStyle, italic: !previousState.lyricStyle.italic } }))}
          className={cx(
            "w-7.5 h-7.5 rounded-2 border text-text italic cursor-pointer",
            state.lyricStyle.italic ? "border-accent bg-accent-soft" : "border-border bg-panel"
          )}
        >
          I
        </button>
      </div>
      <ToolbarDivider grow={!wraps} />
      <div className={GROUP_CLASS}>
        <label
          title="Text color"
          className="relative flex-none w-7.5 h-7.5 rounded-2 border border-border cursor-pointer overflow-hidden"
          style={{ background: textColorDraft }}
        >
          <input
            type="color"
            value={textColorDraft}
            onChange={(changeEvent) => onTextColorChange(changeEvent.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>
        <button
          onClick={() => setOutlineWidth(outlineOn ? 0 : OUTLINE_WIDTH_DEFAULT)}
          className={cx(
            "h-7.5 px-2.5 rounded-2 border text-text text-[12px] cursor-pointer",
            outlineOn ? "border-accent bg-accent-soft" : "border-border bg-panel"
          )}
        >
          Outline
        </button>
        <label
          title="Outline color"
          className="relative flex-none w-6 h-6 rounded-1.75 border border-border cursor-pointer overflow-hidden"
          style={{ background: outlineColorDraft }}
        >
          <input
            type="color"
            value={outlineColorDraft}
            onChange={(changeEvent) => onOutlineColorChange(changeEvent.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>
        {outlineOn && (
          <>
            <button
              onClick={() => setOutlineWidth(Math.max(OUTLINE_WIDTH_MIN, outlineWidth - OUTLINE_WIDTH_STEP))}
              className="w-5.5 h-6 rounded-1.5 border border-border bg-panel2 text-text text-[12px] cursor-pointer"
            >
              −
            </button>
            <span className="font-mono text-[10.5px] text-muted w-11 h-6 rounded-1.5 border border-border bg-panel2 flex items-center justify-center">
              {outlineWidth.toFixed(1)}px
            </span>
            <button
              onClick={() => setOutlineWidth(outlineWidth + OUTLINE_WIDTH_STEP)}
              className="w-5.5 h-6 rounded-1.5 border border-border bg-panel2 text-text text-[12px] cursor-pointer"
            >
              +
            </button>
          </>
        )}
      </div>
      {/* Highlight tools only appear once words are selected on the Live output box. */}
      {selection && (
        <>
          <ToolbarDivider grow={!wraps} />
          <div className={GROUP_CLASS} role="group" aria-label="Highlight selected words">
            <span className="text-[11px] text-faint">Highlight</span>
            <label
              title="Highlight color"
              className="relative flex-none w-7.5 h-7.5 rounded-2 border border-border overflow-hidden cursor-pointer"
              style={{ background: state.highlightColor }}
            >
              <input
                type="color"
                value={state.highlightColor}
                onChange={(changeEvent) => {
                  const color = changeEvent.target.value;
                  patch({ highlightColor: color });
                  applyLiveHighlight(selection, color);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
            <InteractiveButton
              onClick={() => applyLiveHighlight(selection, state.highlightColor)}
              className="h-6.5 px-2 rounded-1.5 border border-border bg-panel text-muted text-[11px] cursor-pointer hover:text-text"
            >
              Apply
            </InteractiveButton>
            <InteractiveButton
              onClick={() => removeLiveHighlight(selection)}
              className="h-6.5 px-2 rounded-1.5 border border-border bg-panel text-muted text-[11px] cursor-pointer hover:text-text"
            >
              Clear
            </InteractiveButton>
          </div>
        </>
      )}
      <ToolbarDivider grow={!wraps} />
      {/* Kept as one unit so the size controls wrap to the next line together. */}
      <div className="flex-none flex items-center gap-2">
        <button
          onClick={() => setScalePct(scalePct - LYRIC_SCALE_STEP_PCT)}
          title="Smaller lyrics"
          className="w-6 h-6 rounded-2 border border-border bg-panel2 text-text text-[12px] cursor-pointer"
        >
          A−
        </button>
        <span className="font-mono text-[11px] text-text w-13 h-6 rounded-2 border border-border bg-panel2 flex items-center justify-center">
          {scalePct}%
        </span>
        <button
          onClick={() => setScalePct(scalePct + LYRIC_SCALE_STEP_PCT)}
          title="Larger lyrics"
          className="w-6 h-6 rounded-2 border border-border bg-panel2 text-text text-[12px] cursor-pointer"
        >
          A+
        </button>
      </div>
      {darkenLook && (
        <>
          <ToolbarDivider grow={!wraps} />
          <label
            title={"Darken the background behind the words (" + darkenLook.name + "), wherever it's used"}
            className="flex-none flex items-center gap-1.5 text-[11px] text-faint"
          >
            Darken
            <span className="flex items-center h-6 rounded-2 border border-border bg-panel2 pr-1.5 focus-within:border-accent">
              <input
                type="number"
                min={0}
                max={MAX_BACKGROUND_DIM * 100}
                step={5}
                value={darkenPct}
                onChange={(changeEvent) => setDarkenPct(changeEvent.target.valueAsNumber)}
                onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
                aria-label="Darken background, percent"
                className="w-9 h-full bg-transparent border-none outline-none text-right font-mono text-[11px] text-text [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="font-mono text-[11px] text-muted">%</span>
            </span>
          </label>
        </>
      )}
      <ToolbarDivider grow={!wraps} />
      <TransitionDropdown lumen={lumen} />
      {!bible && (
        <>
          <ToolbarDivider grow={!wraps} />
          <ToolbarDropdown label="Group" title="How slides are grouped in the slides area" panelClassName="w-60">
            {(close) => SLIDE_GROUPINGS.map((grouping) => {
              const isActive = state.slideGrouping === grouping.id;
              return (
                <button
                  key={grouping.id}
                  onClick={() => { patch({ slideGrouping: grouping.id }); close(); }}
                  className={cx(
                    "flex items-start gap-2.5 w-full p-[7px_9px] rounded-2 border-none cursor-pointer text-left",
                    isActive ? "bg-accent-soft" : "bg-transparent hover:bg-panel2"
                  )}
                >
                  <SectionsIcon className={cx("w-3.5 h-3.5 flex-none mt-0.5", isActive ? "text-accent" : "text-muted")} />
                  <span className="flex-1 min-w-0">
                    <span className={cx("block text-[12.5px]", isActive ? "text-accent font-semibold" : "text-text")}>
                      {grouping.label}
                    </span>
                    <span className="block text-[11px] text-faint mt-0.5">{grouping.description}</span>
                  </span>
                  {isActive && <span className="text-accent text-[12px]">✓</span>}
                </button>
              );
            })}
          </ToolbarDropdown>
        </>
      )}
      {!bible && !isLineupItemSongId(lumen.song.id) && (
        <>
          <ToolbarDivider grow={!wraps} />
          <SongToolbarActions lumen={lumen} />
        </>
      )}
    </div>
  );
}
