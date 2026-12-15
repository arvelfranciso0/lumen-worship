"use client";

import { cx } from "../../cx";
import type { SlideTextBox, TextAlign } from "../../data";
import { RibbonButton, RibbonStack } from "../../workspace/RibbonParts";

type VerticalAlign = NonNullable<SlideTextBox["verticalAlign"]>;

const HORIZONTAL: { value: TextAlign; label: string; shortcut: string; lines: [number, number][] }[] = [
  { value: "left", label: "Align Left", shortcut: "Ctrl+L", lines: [[3, 18], [3, 13], [3, 16]] },
  { value: "center", label: "Center", shortcut: "Ctrl+E", lines: [[3, 21], [6, 18], [4.5, 19.5]] },
  { value: "right", label: "Align Right", shortcut: "Ctrl+R", lines: [[6, 21], [11, 21], [8, 21]] },
  { value: "justify", label: "Justify", shortcut: "Ctrl+J", lines: [[3, 21], [3, 21], [3, 14]] },
];

// Each drawing is the edge the text sits against and the arrows pushing it there.
export const VERTICAL: { value: VerticalAlign; label: string; path: string }[] = [
  { value: "top", label: "Align Top", path: "M4 4h16M12 20V9M8 13l4-4 4 4" },
  { value: "middle", label: "Align Middle", path: "M4 12h16M12 3v5M9.5 5.5 12 8l2.5-2.5M12 21v-5M9.5 18.5 12 16l2.5 2.5" },
  { value: "bottom", label: "Align Bottom", path: "M4 20h16M12 4v11M8 11l4 4 4-4" },
];

function AlignIcon({ lines }: { lines: [number, number][] }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
      {lines.map(([start, end], lineIndex) => <line key={lineIndex} x1={start} x2={end} y1={6 + lineIndex * 6} y2={6 + lineIndex * 6} />)}
    </svg>
  );
}

export function VerticalAlignIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

// Left, center, right and justified; align is what shows as on, and null turns the buttons off.
export function HorizontalAlignButtons({ align, onAlign, hint, where = "", shortcuts = true }: {
  align: TextAlign | null;
  onAlign: (align: TextAlign) => void;
  hint?: string;
  where?: string;
  // Names the editors' keyboard shortcuts in the tooltips.
  shortcuts?: boolean;
}) {
  return (
    <div className="flex items-center gap-0.5">
      {HORIZONTAL.map((alignment) => (
        <RibbonButton
          key={alignment.value}
          iconOnly
          keepFocus
          label={alignment.label}
          title={align ? alignment.label + (shortcuts ? " (" + alignment.shortcut + ")" : "") + where : hint}
          icon={<AlignIcon lines={alignment.lines} />}
          active={align === alignment.value}
          disabled={!align}
          onClick={() => onAlign(alignment.value)}
        />
      ))}
    </div>
  );
}

// Where the text sits in its box or table cell: left, center, right or justified, and top, middle or bottom.
export function TextAlignmentButtons({ box, onChange, hint, target = "" }: {
  // The box or cell whose alignment shows; null turns the buttons off.
  box: SlideTextBox | null;
  onChange: (change: (box: SlideTextBox) => SlideTextBox) => void;
  // Why the buttons are off.
  hint?: string;
  // What they'll align, when it isn't simply the selected box.
  target?: string;
}) {
  const where = target ? ": " + target : "";
  return (
    <RibbonStack className={cx(!box && "opacity-45")}>
      <HorizontalAlignButtons align={box?.align ?? null} onAlign={(align) => onChange((current) => ({ ...current, align }))} hint={hint} where={where} />
      <div className="flex items-center gap-0.5">
        {VERTICAL.map((alignment) => (
          <RibbonButton
            key={alignment.value}
            iconOnly
            keepFocus
            label={alignment.label}
            title={box ? alignment.label + (where || ": puts the text at the " + alignment.value + " of its box") : hint}
            icon={<VerticalAlignIcon path={alignment.path} />}
            active={!!box && (box.verticalAlign ?? "middle") === alignment.value}
            disabled={!box}
            onClick={() => onChange((current) => ({ ...current, verticalAlign: alignment.value }))}
          />
        ))}
      </div>
    </RibbonStack>
  );
}
