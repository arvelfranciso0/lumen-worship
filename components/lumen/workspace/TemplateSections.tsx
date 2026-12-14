"use client";

import { useState, type ReactNode } from "react";

// In one row, the cards after the third show only once the row is wide enough for them.
const ROW_CARD_CLASSES = ["flex", "flex", "flex", "hidden @min-[560px]:flex", "hidden @min-[720px]:flex", "hidden @min-[880px]:flex", "hidden @min-[1040px]:flex"];
export const ROW_GRID_CLASS = "grid gap-3 grid-cols-3 @min-[560px]:grid-cols-4 @min-[720px]:grid-cols-5 @min-[880px]:grid-cols-6 @min-[1040px]:grid-cols-7";

// The display class of the card at this place in a single row: shown, shown when there's room, or hidden.
export const rowCardClass = (cardIndex: number) => ROW_CARD_CLASSES[cardIndex] ?? "hidden";

export type TemplateSection<Item> = { label: string; items: Item[] };

// Templates grouped under their labels, one row each until "Show more" opens the rest; `leading` is a card placed first in the first group.
export function TemplateSections<Item>({ sections, renderCard, leading, ariaLabel }: {
  sections: TemplateSection<Item>[];
  // Draws one card; `className` sets whether it shows.
  renderCard: (item: Item, className: string) => ReactNode;
  leading?: (className: string) => ReactNode;
  ariaLabel: string;
}) {
  const [openLabels, setOpenLabels] = useState<string[]>([]);
  return (
    <div role="group" className="@container flex flex-col gap-6" aria-label={ariaLabel}>
      {sections.map((section, sectionIndex) => {
        const open = openLabels.includes(section.label);
        const offset = sectionIndex === 0 && leading ? 1 : 0;
        const cardClass = (cardIndex: number) => (open ? "flex" : rowCardClass(cardIndex + offset));
        const toggle = () => setOpenLabels(open ? openLabels.filter((label) => label !== section.label) : [...openLabels, section.label]);
        return (
          <section key={section.label} aria-label={section.label}>
            <div className="flex items-baseline gap-2 mb-2.5">
              <h3 className="m-0 text-[13.5px] font-semibold">{section.label}</h3>
              <span className="text-[11.5px] text-faint">{section.items.length}</span>
              <button
                onClick={toggle}
                aria-expanded={open}
                className="ml-auto h-7 px-2.5 rounded-1.5 border-none bg-transparent text-[12px] font-semibold text-accent cursor-pointer hover:bg-accent/10"
              >
                {open ? "Show less" : "Show more"}
              </button>
            </div>
            <div className={ROW_GRID_CLASS}>
              {offset > 0 && leading?.(rowCardClass(0))}
              {section.items.map((item, itemIndex) => renderCard(item, cardClass(itemIndex)))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
