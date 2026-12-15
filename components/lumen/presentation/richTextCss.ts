import type { CSSProperties } from "react";
import { LYRIC_FONTS, type CharStyle, type ParagraphFormat, type SlideTextBox } from "../data.ts";
import { isNumbering, POINTS_PER_SIZE } from "../sermons/richText.ts";

export { boxCharStyle, withCharStyle } from "../sermons/richText.ts";

// How far each list level indents, as a share of the slide's height.
const LEVEL_INDENT = 4.5;
export const SOFT_TEXT_SHADOW = "0 0.03em 0.15em rgba(0,0,0,.45)";
const STRONG_TEXT_SHADOW = "0.06em 0.06em 0.1em rgba(0,0,0,.75)";

// Shows a paragraph's bullet or number from its data-marker attribute, hanging to the left of the text.
export const MARKER_CLASS =
  "before:content-[attr(data-marker)] before:inline-block before:indent-0 before:w-(--marker-width) before:text-[color:var(--marker-color)]";

export const fontClassOfStyle = (style: CharStyle) => (style.font ? LYRIC_FONTS.find((font) => font.id === style.font)?.className : undefined);

const decorationOf = (style: CharStyle) => [style.underline && "underline", style.strike && "line-through"].filter(Boolean).join(" ") || "none";

// CSS for the box's own text container: everything but the lines underneath, which runs may restyle.
export function boxTextCss(style: CharStyle, shadowless: boolean): CSSProperties {
  return {
    fontSize: style.fontSize + "cqh", color: style.color,
    fontWeight: style.bold ? 700 : 400, fontStyle: style.italic ? "italic" : "normal",
    letterSpacing: style.spacing ? style.spacing / POINTS_PER_SIZE + "cqh" : undefined,
    textShadow: shadowless ? "none" : style.shadow ? STRONG_TEXT_SHADOW : SOFT_TEXT_SHADOW,
  };
}

// CSS for a run of text over its box: only what the run changes, plus the underline and strike-through, which can't be
// turned off for part of a parent's text. dropColor leaves the color to a dimmed line.
export function runCss(own: CharStyle, base: CharStyle, shadowless: boolean, dropColor = false): CSSProperties {
  const shown = { ...base, ...own };
  const css: CSSProperties = { textDecorationLine: decorationOf(shown) };
  if (own.bold !== undefined) css.fontWeight = own.bold ? 700 : 400;
  if (own.italic !== undefined) css.fontStyle = own.italic ? "italic" : "normal";
  if (own.color && !dropColor) css.color = own.color;
  if (own.fontSize) css.fontSize = own.fontSize + "cqh";
  if (own.spacing !== undefined) css.letterSpacing = own.spacing / POINTS_PER_SIZE + "cqh";
  if (own.shadow !== undefined) css.textShadow = own.shadow ? STRONG_TEXT_SHADOW : shadowless ? "none" : SOFT_TEXT_SHADOW;
  return css;
}

// CSS for one paragraph: its alignment, line spacing, list indent and the hanging room its marker takes.
export function paragraphCss(format: ParagraphFormat, box: Pick<SlideTextBox, "align">, markerColor?: string): CSSProperties {
  const level = format.level ?? 0;
  const hang = format.bullet ? (isNumbering(format.bullet) ? 1.6 : 1.1) : 0;
  const css: CSSProperties = { textAlign: format.align ?? box.align };
  if (format.lineSpacing) css.lineHeight = 1.15 * format.lineSpacing;
  if (level > 0 || hang) {
    css.paddingLeft = "calc(" + level * LEVEL_INDENT + "cqh + " + hang + "em)";
    css.textIndent = -hang + "em";
  }
  if (hang) {
    (css as Record<string, string>)["--marker-width"] = hang + "em";
    if (markerColor) (css as Record<string, string>)["--marker-color"] = markerColor;
  }
  return css;
}

// CSS for how the box sets its text: in columns, or turned or stacked.
export function textFlowCss(box: Pick<SlideTextBox, "columns" | "textDirection">): CSSProperties {
  const css: CSSProperties = {};
  if (box.columns && box.columns > 1) Object.assign(css, { columnCount: box.columns, columnGap: "0.6em", columnFill: "auto", height: "100%" });
  if (box.textDirection === "rotate90") Object.assign(css, { writingMode: "vertical-rl", height: "100%" });
  else if (box.textDirection === "rotate270") Object.assign(css, { writingMode: "vertical-rl", transform: "rotate(180deg)", height: "100%" });
  else if (box.textDirection === "stacked") Object.assign(css, { writingMode: "vertical-rl", textOrientation: "upright", height: "100%" });
  return css;
}
