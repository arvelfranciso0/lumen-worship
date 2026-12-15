import type { SlideTextBox } from "../data";
import { boxCharStyle, boxTextCss } from "../presentation/richTextCss";

// A box's text format as CSS, without a shadow, for placeholders and tables.
export function boxTextStyle(box: SlideTextBox): React.CSSProperties {
  return { ...boxTextCss(boxCharStyle(box), true), textAlign: box.align };
}

// Pointer movement turned into the box's own directions, so a turned box resizes along its sides.
export function alongBox(deltaX: number, deltaY: number, degrees: number) {
  const turn = (degrees * Math.PI) / 180;
  return { x: deltaX * Math.cos(turn) + deltaY * Math.sin(turn), y: -deltaX * Math.sin(turn) + deltaY * Math.cos(turn) };
}
