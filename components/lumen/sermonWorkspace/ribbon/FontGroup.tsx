"use client";

import { useState } from "react";
import { cx } from "../../cx";
import { LYRIC_FONTS, type LyricFontId } from "../../data";
import { CASE_CHANGES, FONT_SIZE_POINTS, pointsOf, sizeOfPoints, SPACING_CHOICES } from "../../sermons/richText";
import { SHAPE_COLORS } from "../../sermons/slideShapes";
import { MAX_FONT_SIZE, MIN_FONT_SIZE, stepSelectionSize } from "../slideCommands";
import type { SermonEditor } from "../useSermonEditor";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGroup, RibbonMenu, RibbonStack } from "../../workspace/RibbonParts";
import {
  ChangeCaseIcon, CharacterSpacingIcon, ClearFormattingIcon, GrowFontIcon, ShrinkFontIcon,
} from "../../workspace/ribbonIcons";

const STANDARD_COLORS = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];
const THEME_COLORS = ["#ffffff", "#000000", ...SHAPE_COLORS.filter((choice) => choice.color !== "#000000").map((choice) => choice.color)];

// Puts the focus back in the text being typed in, after a ribbon field took it.
export function refocusEditedText(editor: SermonEditor) {
  const cell = editor.textSelection?.cell;
  if (!editor.textSelection) return;
  const selector = cell ? '[data-table-cell="' + cell.row + "," + cell.column + '"]' : "[data-box-editor]";
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
}

// The size box, in points like PowerPoint: a typed size applies on Enter or on leaving the box; the ▾ list applies at once.
function FontSizeBox({ size, disabled, title, onSize }: { size: number | undefined; disabled: boolean; title?: string; onSize: (points: number) => void }) {
  const shown = size === undefined ? "" : String(pointsOf(size));
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (text: string) => {
    setDraft(null);
    const points = Number(text.trim());
    if (text.trim() && Number.isFinite(points) && points > 0) onSize(points);
  };
  return (
    <div
      title={title ?? "Font size, in points"}
      className={cx("h-6.5 flex items-center rounded-1.25 border border-border bg-panel focus-within:border-accent", disabled && "opacity-40")}
    >
      <input
        type="text"
        inputMode="decimal"
        aria-label="Font size"
        disabled={disabled}
        value={draft ?? shown}
        onChange={(changeEvent) => setDraft(changeEvent.target.value.replace(/[^0-9.]/g, ""))}
        onKeyDown={(keyEvent) => {
          if (keyEvent.key === "Enter") commit(keyEvent.currentTarget.value);
          if (keyEvent.key === "Escape") setDraft(null);
        }}
        onBlur={(focusEvent) => { if (draft !== null) commit(focusEvent.currentTarget.value); }}
        className="w-10 h-full pl-1.5 pr-0.5 border-none bg-transparent text-[12px] text-text text-right outline-none"
      />
      <RibbonMenu iconOnly keepFocus label="Font sizes" disabled={disabled} panelClassName="w-20 max-h-72 overflow-y-auto">
        {(close) => FONT_SIZE_POINTS
          .filter((points) => points >= pointsOf(MIN_FONT_SIZE) && points <= pointsOf(MAX_FONT_SIZE))
          .map((points) => (
            <button
              key={points}
              role="menuitemradio"
              aria-checked={shown === String(points)}
              onClick={() => { onSize(points); close(); }}
              className={cx(MENU_ITEM_CLASS, "justify-end py-1", shown === String(points) && "text-accent")}
            >
              {points}
            </button>
          ))}
      </RibbonMenu>
    </div>
  );
}

function ColorSwatch({ color, label, onPick }: { color: string; label: string; onPick: () => void }) {
  return (
    <button
      role="menuitem"
      title={label}
      aria-label={label}
      onClick={onPick}
      className="w-5 h-5 rounded-0.75 border border-border2 cursor-pointer hover:outline-2 hover:outline-accent"
      style={{ background: color }}
    />
  );
}

// Home → Font, as in PowerPoint: font, size, grow and shrink, clear formatting, bold, italic, underline, shadow,
// strikethrough, character spacing, change case and font color. It formats the selected text, else the selected boxes.
export function FontGroup({ editor, hint }: { editor: SermonEditor; hint: string }) {
  const format = editor.charFormat;
  const off = !format;
  const where = (title: string) => (off ? hint : title);
  const pick = (change: Parameters<SermonEditor["formatCharacters"]>[0]) => editor.formatCharacters(change);
  const toggle = editor.toggleFormat;
  const setColor = (color: string | null) => pick((shown, base) => ({ ...shown, color: color ?? (base ? base.color : editor.textColor) }));

  return (
    <RibbonGroup label="Font">
      <RibbonStack className={cx(off && "opacity-45")}>
        <div className="flex items-center gap-1" title={off ? hint : undefined}>
          <select
            value={format?.font ?? ""}
            disabled={off}
            aria-label="Font"
            onChange={(changeEvent) => {
              const font = (changeEvent.target.value || undefined) as LyricFontId | undefined;
              pick((shown) => ({ ...shown, font }));
              refocusEditedText(editor);
            }}
            className="w-34 h-6.5 px-1 rounded-1.25 border border-border bg-panel text-[12px] text-text"
          >
            <option value="">Same as lyrics</option>
            {LYRIC_FONTS.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}
          </select>
          <FontSizeBox
            size={format?.fontSize}
            disabled={off}
            title={off ? hint : undefined}
            onSize={(points) => {
              const size = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(sizeOfPoints(points) * 1000) / 1000));
              pick((shown) => ({ ...shown, fontSize: size }));
              refocusEditedText(editor);
            }}
          />
          <RibbonButton iconOnly keepFocus label="Increase Font Size" title={where("Increase Font Size (Ctrl+])")} icon={<GrowFontIcon />} disabled={off} onClick={() => stepSelectionSize(editor, 1)} />
          <RibbonButton iconOnly keepFocus label="Decrease Font Size" title={where("Decrease Font Size (Ctrl+[)")} icon={<ShrinkFontIcon />} disabled={off} onClick={() => stepSelectionSize(editor, -1)} />
          <RibbonButton iconOnly keepFocus label="Clear All Formatting" title={where("Clear All Formatting (Ctrl+Space): plain text in the box's color, at the same size")} icon={<ClearFormattingIcon />} disabled={off} onClick={editor.clearFormatting} />
        </div>
        <div className="flex items-center gap-0.5" title={off ? hint : undefined}>
          <RibbonButton iconOnly keepFocus label="Bold" title={where("Bold (Ctrl+B)")} icon={<span className="font-bold text-[13px]">B</span>} active={!!format?.bold} disabled={off} onClick={() => toggle("bold")} />
          <RibbonButton iconOnly keepFocus label="Italic" title={where("Italic (Ctrl+I)")} icon={<span className="italic font-serif text-[14px]">I</span>} active={!!format?.italic} disabled={off} onClick={() => toggle("italic")} />
          <RibbonButton iconOnly keepFocus label="Underline" title={where("Underline (Ctrl+U)")} icon={<span className="underline text-[13px]">U</span>} active={!!format?.underline} disabled={off} onClick={() => toggle("underline")} />
          <RibbonButton iconOnly keepFocus label="Text Shadow" title={where("Text Shadow")} icon={<span className="font-semibold text-[13px] [text-shadow:1.5px_1.5px_0_rgba(127,127,127,.8)]">S</span>} active={!!format?.shadow} disabled={off} onClick={() => toggle("shadow")} />
          <RibbonButton iconOnly keepFocus label="Strikethrough" title={where("Strikethrough")} icon={<span className="line-through text-[11.5px]">abc</span>} active={!!format?.strike} disabled={off} onClick={() => toggle("strike")} />
          <RibbonMenu iconOnly keepFocus label="Character Spacing" title={where("Character Spacing")} icon={<CharacterSpacingIcon />} disabled={off} panelClassName="w-44">
            {(close) => SPACING_CHOICES.map((choice) => (
              <button
                key={choice.id}
                role="menuitemradio"
                aria-checked={(format?.spacing ?? 0) === choice.points}
                onClick={() => { pick((shown) => ({ ...shown, spacing: choice.points })); close(); }}
                className={cx(MENU_ITEM_CLASS, (format?.spacing ?? 0) === choice.points && "text-accent")}
              >
                <span style={{ letterSpacing: choice.points / 6 + "px" }}>{choice.label}</span>
              </button>
            ))}
          </RibbonMenu>
          <RibbonMenu iconOnly keepFocus label="Change Case" title={where("Change Case")} icon={<ChangeCaseIcon />} disabled={off} panelClassName="w-52">
            {(close) => CASE_CHANGES.map((choice) => (
              <button key={choice.id} role="menuitem" onClick={() => { editor.changeTextCase(choice.id); close(); }} className={MENU_ITEM_CLASS}>
                {choice.label}
              </button>
            ))}
          </RibbonMenu>
          <RibbonMenu
            iconOnly
            keepFocus
            label="Font Color"
            title={where("Font Color")}
            disabled={off}
            panelClassName="w-60"
            icon={(
              <span className="flex flex-col items-center leading-none">
                <span className="font-semibold text-[12.5px]">A</span>
                <span className="w-3.5 h-0.75 rounded-full" style={{ background: format?.color ?? "#888888" }} />
              </span>
            )}
          >
            {(close) => (
              <>
                <button role="menuitem" onClick={() => { setColor(null); close(); }} className={MENU_ITEM_CLASS}>
                  <span className="w-4 h-4 rounded-0.75 border border-border2" style={{ background: editor.textColor }} />
                  Automatic
                </button>
                <div className="px-2.5 pt-1 text-[11px] text-faint">Theme Colors</div>
                <div className="px-2.5 py-1 flex flex-wrap gap-1">
                  {THEME_COLORS.map((color) => <ColorSwatch key={color} color={color} label={color} onPick={() => { setColor(color); close(); }} />)}
                </div>
                <div className="px-2.5 pt-1 text-[11px] text-faint">Standard Colors</div>
                <div className="px-2.5 py-1 flex flex-wrap gap-1">
                  {STANDARD_COLORS.map((color) => <ColorSwatch key={color} color={color} label={color} onPick={() => { setColor(color); close(); }} />)}
                </div>
                <label className={cx(MENU_ITEM_CLASS, "relative")}>
                  More Colors…
                  <input
                    type="color"
                    value={format?.color ?? "#ffffff"}
                    aria-label="More colors"
                    onChange={(changeEvent) => setColor(changeEvent.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </label>
              </>
            )}
          </RibbonMenu>
        </div>
      </RibbonStack>
    </RibbonGroup>
  );
}
