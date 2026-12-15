import { sectionTypeName } from "./sectionColors.ts";

export type SlideGrouping = "section" | "type" | "none";

export const SLIDE_GROUPINGS: { id: SlideGrouping; label: string; description: string }[] = [
  { id: "section", label: "By section", description: "Slides grouped under each section, in song order" },
  { id: "type", label: "By section type", description: "All verses together, all choruses together, …" },
  { id: "none", label: "No grouping", description: "One list in song order" },
];

export type SlideGroup<SlideType> = { label: string; items: { slide: SlideType; index: number }[] };

// Groups slides for the slides grid; each item keeps its original deck index.
export function groupSlides<SlideType extends { label: string }>(
  slides: SlideType[], grouping: SlideGrouping
): SlideGroup<SlideType>[] {
  if (grouping === "none") return [{ label: "", items: slides.map((slide, index) => ({ slide, index })) }];

  const groups: SlideGroup<SlideType>[] = [];
  if (grouping === "section") {
    slides.forEach((slide, index) => {
      const last = groups[groups.length - 1];
      if (last && last.label === slide.label) last.items.push({ slide, index });
      else groups.push({ label: slide.label, items: [{ slide, index }] });
    });
    return groups;
  }

  // "type": one group per section type, ordered by first appearance.
  const groupsByType = new Map<string, SlideGroup<SlideType>>();
  slides.forEach((slide, index) => {
    const typeName = sectionTypeName(slide.label);
    let group = groupsByType.get(typeName);
    if (!group) {
      group = { label: typeName, items: [] };
      groupsByType.set(typeName, group);
      groups.push(group);
    }
    group.items.push({ slide, index });
  });
  return groups;
}

// The slides in the same group as one slide, wherever they are in the song: the same section type when grouped by type, else the same name.
export function sameGroupSlides(slides: { label: string }[], slideIndex: number, grouping: SlideGrouping): { label: string; indexes: number[] } {
  const slide = slides[slideIndex];
  if (!slide) return { label: "", indexes: [] };
  const groupOf = (label: string) => (grouping === "type" ? sectionTypeName(label) : label);
  const label = groupOf(slide.label);
  const indexes = slides.flatMap((candidate, index) => (groupOf(candidate.label) === label ? [index] : []));
  return { label, indexes };
}
