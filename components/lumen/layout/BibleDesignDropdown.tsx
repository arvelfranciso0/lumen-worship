"use client";

import { ColorInput } from "../ui/ColorInput";
import type { ReactNode } from "react";
import { cx } from "../cx";
import { LYRIC_FONT_GROUPS, LYRIC_FONTS, type LyricStyle } from "../data";
import {
  BIBLE_LINE_HEIGHT_RANGE, BIBLE_REFERENCE_SCALE_RANGE, BIBLE_SCALE_RANGE, DEFAULT_BIBLE_DESIGN, isDefaultBibleDesign,
  type BibleDesign, type BibleReferencePlace,
} from "../bible/bibleDesign";
import { ColorSwatch, STANDARD_COLORS } from "../sermonWorkspace/ribbon/FontGroup";
import { CASE_CHANGES } from "../sermons/richText";
import { HorizontalAlignButtons } from "../sermonWorkspace/ribbon/TextAlignment";
import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import type { UseLumen } from "../useLumen";
import { RibbonButton, RibbonNumber } from "../workspace/RibbonParts";

// Outline widths offered, in pixels on a 1920-wide screen (see lyricOutlineStyle).
const OUTLINES: { label: string; width: number }[] = [
  { label: "None", width: 0 },
  { label: "Thin", width: 2 },
  { label: "Thick", width: 5 },
];

const REFERENCE_PLACES: { id: BibleReferencePlace; label: string }[] = [
  { id: "bottom", label: "Bottom" },
  { id: "top", label: "Top" },
  { id: "off", label: "Hidden" },
];

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 px-3.5 py-3 border-b border-border">
      <h3 className="m-0 text-[10.5px] font-semibold tracking-[.08em] uppercase text-faint">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 min-h-6.5">
      <span className="w-16 flex-none text-[11.5px] text-muted">{label}</span>
      <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">{children}</div>
    </div>
  );
}

// A row of buttons where one is chosen.
function Choices<Choice extends string | number>({ value, choices, onPick, disabled }: {
  value: Choice;
  choices: { id: Choice; label: string }[];
  onPick: (choice: Choice) => void;
  disabled?: boolean;
}) {
  return (
    <div className={cx("flex border border-border", disabled && "opacity-40")} role="radiogroup">
      {choices.map((choice) => (
        <button
          key={String(choice.id)}
          role="radio"
          aria-checked={value === choice.id}
          disabled={disabled}
          onClick={() => onPick(choice.id)}
          className={cx(
            "h-6.5 px-2.5 border-0 border-r border-solid border-border last:border-r-0 text-[11.5px] cursor-pointer disabled:cursor-default",
            value === choice.id ? "bg-accent-soft text-accent font-semibold" : "bg-panel text-text not-disabled:hover:bg-raise"
          )}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-[12px] text-text cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={(changeEvent) => onChange(changeEvent.target.checked)} className="accent-accent" />
      {children}
    </label>
  );
}

// A color picker button showing the chosen color.
function CustomColor({ color, label, onPick }: { color: string; label: string; onPick: (color: string) => void }) {
  return (
    <label title={label} className="relative w-5 h-5 border border-border2 cursor-pointer overflow-hidden flex items-center justify-center text-[11px] text-muted hover:outline-2 hover:outline-accent">
      +
      <ColorInput
        value={color}
        aria-label={label}
        onChange={(color) => onPick(color)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </label>
  );
}

// The Bible toolbar's "Text ▾": font, size, color, alignment, reference and verse numbers for every verse.
export function BibleDesignDropdown({ lumen }: { lumen: UseLumen }) {
  const { state, patch, slides } = lumen;
  const design = state.bibleDesign;
  const style = design.lyricStyle;
  const change = (update: Partial<BibleDesign>) => patch((previousState) => ({ bibleDesign: { ...previousState.bibleDesign, ...update } }));
  const changeStyle = (update: Partial<LyricStyle>) =>
    patch((previousState) => ({ bibleDesign: { ...previousState.bibleDesign, lyricStyle: { ...previousState.bibleDesign.lyricStyle, ...update } } }));
  const setColor = (color: string | undefined) => patch((previousState) => {
    const lyricStyle = { ...previousState.bibleDesign.lyricStyle };
    delete lyricStyle.color;
    return { bibleDesign: { ...previousState.bibleDesign, lyricStyle: color ? { ...lyricStyle, color } : lyricStyle } };
  });
  const outlineWidth = style.outlineWidth ?? 0;
  const referenceShown = design.reference !== "off";
  const sampleCaption = slides.find((slide) => slide.caption)?.caption;

  return (
    <ToolbarDropdown label="Text" title="Font, size, color and reference of every verse" panelClassName="w-[360px] p-0 gap-0">
      {() => (
        <div className="flex flex-col max-h-[min(640px,calc(100vh-140px))] overflow-y-auto">
          <PanelSection title="Verse text">
            <Row label="Font">
              <select
                value={design.font}
                aria-label="Font"
                onChange={(changeEvent) => change({ font: changeEvent.target.value as BibleDesign["font"] })}
                className="flex-1 min-w-0 h-6.5 px-1 border border-border bg-panel text-[12px] text-text"
              >
                {LYRIC_FONT_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {LYRIC_FONTS.filter((font) => font.group === group).map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </Row>
            <Row label="Size">
              <RibbonNumber
                label=""
                value={design.scale * 100}
                onChange={(percent) => change({ scale: percent / 100 })}
                min={BIBLE_SCALE_RANGE.min * 100}
                max={BIBLE_SCALE_RANGE.max * 100}
                step={5}
                suffix="%"
                title="The largest size; longer verses shrink to fit the screen"
              />
              <span className="ml-auto flex items-center gap-0.5">
                <RibbonButton iconOnly label="Bold" icon={<span className="font-bold text-[13px]">B</span>} active={style.bold} onClick={() => changeStyle({ bold: !style.bold })} />
                <RibbonButton iconOnly label="Italic" icon={<span className="italic font-serif text-[14px]">I</span>} active={style.italic} onClick={() => changeStyle({ italic: !style.italic })} />
              </span>
            </Row>
            <Row label="Case">
              <select
                value={design.textCase}
                aria-label="Change case"
                onChange={(changeEvent) => change({ textCase: changeEvent.target.value as BibleDesign["textCase"] })}
                className="flex-1 min-w-0 h-6.5 px-1 border border-border bg-panel text-[12px] text-text"
              >
                <option value="none">As written</option>
                {CASE_CHANGES.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
              </select>
            </Row>
            <Row label="Color">
              <button
                onClick={() => setColor(undefined)}
                title="Automatic: white, or dark on a light background"
                aria-pressed={!style.color}
                className={cx(
                  "h-6 px-2 border text-[11px] cursor-pointer",
                  !style.color ? "border-accent bg-accent-soft text-accent" : "border-border bg-panel text-text hover:bg-raise"
                )}
              >
                Auto
              </button>
              {["#ffffff", "#000000", ...STANDARD_COLORS].map((color) => (
                <span key={color} className={cx("flex", style.color === color && "outline-2 outline-accent")}>
                  <ColorSwatch color={color} label={color} onPick={() => setColor(color)} />
                </span>
              ))}
              <CustomColor color={style.color ?? "#ffffff"} label="More colors" onPick={setColor} />
            </Row>
            <Row label="Outline">
              <Choices
                value={OUTLINES.find((outline) => outline.width === outlineWidth)?.width ?? -1}
                choices={OUTLINES.map((outline) => ({ id: outline.width, label: outline.label }))}
                onPick={(width) => changeStyle({ outlineWidth: width, ...(width > 0 && !style.outlineColor ? { outlineColor: "#000000" } : {}) })}
              />
              {outlineWidth > 0 && (
                <label
                  title="Outline color"
                  className="relative w-6 h-6 border border-border2 cursor-pointer"
                  style={{ background: style.outlineColor ?? "#000000" }}
                >
                  <ColorInput
                    value={style.outlineColor ?? "#000000"}
                    aria-label="Outline color"
                    onChange={(color) => changeStyle({ outlineColor: color })}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              )}
            </Row>
            <Row label="Align">
              <HorizontalAlignButtons align={design.align} onAlign={(align) => change({ align })} shortcuts={false} />
            </Row>
            <Row label="Spacing">
              <RibbonNumber
                label=""
                value={design.lineHeight}
                onChange={(lineHeight) => change({ lineHeight })}
                min={BIBLE_LINE_HEIGHT_RANGE.min}
                max={BIBLE_LINE_HEIGHT_RANGE.max}
                step={0.05}
                title="Line spacing"
              />
            </Row>
          </PanelSection>

          <PanelSection title="Reference">
            <Row label="Show">
              <Choices value={design.reference} choices={REFERENCE_PLACES} onPick={(reference) => change({ reference })} />
            </Row>
            <Row label="Size">
              <RibbonNumber
                label=""
                value={design.referenceScale * 100}
                onChange={(percent) => change({ referenceScale: percent / 100 })}
                min={BIBLE_REFERENCE_SCALE_RANGE.min * 100}
                max={BIBLE_REFERENCE_SCALE_RANGE.max * 100}
                step={10}
                suffix="%"
                disabled={!referenceShown}
              />
            </Row>
            <Row label="Book">
              <Choices
                value={design.bookNames}
                choices={[{ id: "short", label: "Short" }, { id: "full", label: "Full name" }]}
                onPick={(bookNames) => change({ bookNames })}
                disabled={!referenceShown}
              />
            </Row>
            <div className={cx("pl-18", !referenceShown && "opacity-40 pointer-events-none")}>
              <Check checked={design.showTranslation} onChange={(showTranslation) => change({ showTranslation })}>Show the translation</Check>
            </div>
            {referenceShown && sampleCaption && (
              <div className="pl-18 text-[11.5px] text-faint">
                Shows as <span className="text-text">{sampleCaption}</span>
              </div>
            )}
          </PanelSection>

          <PanelSection title="Verse numbers">
            <Check checked={design.verseNumbers} onChange={(verseNumbers) => change({ verseNumbers })}>
              Show the verse number before its text
            </Check>
          </PanelSection>

          <div className="flex items-center gap-2 px-3.5 py-2.5">
            <span className="text-[11px] text-faint">Long verses shrink to fit the screen.</span>
            <button
              onClick={() => patch({ bibleDesign: DEFAULT_BIBLE_DESIGN })}
              disabled={isDefaultBibleDesign(design)}
              className="ml-auto h-6.5 px-2.5 border border-border bg-panel text-[11.5px] text-text cursor-pointer hover:bg-raise disabled:opacity-40 disabled:cursor-default"
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </ToolbarDropdown>
  );
}
