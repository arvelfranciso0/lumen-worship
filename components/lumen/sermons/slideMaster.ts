import type { LyricFontId, Section, SlideTextBox } from "../data";
import { SLIDE_LAYOUTS, createTextBoxId, type SlideLayoutId } from "./slideDesign.ts";

type TextLook = { color: string; font?: LyricFontId };

// What new slides take from the sermon, like PowerPoint's slide master: background, colors and the title and body text.
export type SlideMaster = { lookId?: string; colorScheme?: string; title: TextLook; body: TextLook };

const HEADING_MIN_SIZE = 6.5;

const isPlainText = (box: SlideTextBox) => !box.table && !box.image && !box.shape && !box.fill;

// The value with the most weight; ties go to the one seen first.
function heaviest<Value>(weights: Map<Value, number>): Value | undefined {
  let best: Value | undefined;
  let bestWeight = 0;
  for (const [value, weight] of weights) {
    if (weight > bestWeight) { best = value; bestWeight = weight; }
  }
  return best;
}

function addWeight<Value>(weights: Map<Value, number>, value: Value, weight: number) {
  weights.set(value, (weights.get(value) ?? 0) + weight);
}

// The design most of the sermon's slides share, its text weighted by box size; imported pages and slides' own pictures aren't its background.
export function masterOf(sections: Section[], textColor: string, isPage: (lookId: string) => boolean = () => false): SlideMaster {
  const backgrounds = new Map<string, number>();
  const schemes = new Map<string, number>();
  const titles = new Map<string, number>();
  const bodies = new Map<string, number>();
  for (const section of sections) {
    if (section.lookId && isPage(section.lookId)) continue;
    addWeight(backgrounds, section.lookId ?? "", 1);
    addWeight(schemes, section.colorScheme ?? "", 1);
    for (const box of section.textBoxes ?? []) {
      if (!isPlainText(box)) continue;
      const key = JSON.stringify([box.color ?? textColor, box.font ?? ""]);
      addWeight(box.fontSize >= HEADING_MIN_SIZE ? titles : bodies, key, box.w * box.h);
    }
  }
  const lookOf = (key: string | undefined): TextLook | undefined => {
    if (!key) return undefined;
    const [color, font] = JSON.parse(key) as [string, string];
    return font ? { color, font: font as LyricFontId } : { color };
  };
  const title = lookOf(heaviest(titles));
  const body = lookOf(heaviest(bodies));
  const lookId = heaviest(backgrounds);
  const colorScheme = heaviest(schemes);
  return {
    ...(lookId ? { lookId } : {}),
    ...(colorScheme ? { colorScheme } : {}),
    title: title ?? body ?? { color: textColor },
    body: body ?? (title ? { color: title.color } : { color: textColor }),
  };
}

// A new slide in the given layout, dressed in the master's background, colors and text.
export function slideFromMaster(layoutId: SlideLayoutId, label: string, master: SlideMaster): Section {
  const layout = SLIDE_LAYOUTS.find((candidate) => candidate.id === layoutId) ?? SLIDE_LAYOUTS[1];
  return {
    label, lines: [""],
    ...(master.lookId ? { lookId: master.lookId } : {}),
    ...(master.colorScheme ? { colorScheme: master.colorScheme } : {}),
    textBoxes: layout.boxes.map((box) => {
      const look = box.bold ? master.title : master.body;
      return { ...box, id: createTextBoxId(), text: "", color: look.color, ...(look.font ? { font: look.font } : {}) };
    }),
  };
}
