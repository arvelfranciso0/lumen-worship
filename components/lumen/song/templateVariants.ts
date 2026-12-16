import { MOTION_TINTS, type MotionTint } from "../media/motionBackgrounds.ts";

type NamedItem = { id: string; name: string };

// One card in My templates: a template, or several colors of one design named "<Name> · <Color>".
export type TemplateGroup<Item extends NamedItem> = {
  key: string;
  name: string;
  variants: { item: Item; tint: MotionTint | null }[];
};

const VARIANT_NAME = /^(.*\S)\s+[·•|–—-]\s+(\S+)$/;

// The design name and Lumen tint a name like "Hands Raised · Sapphire" stands for; null when it names no tint.
export function colorVariantOf(name: string): { base: string; tint: MotionTint } | null {
  const match = VARIANT_NAME.exec(name.trim());
  if (!match) return null;
  const color = match[2].toLowerCase();
  const tint = MOTION_TINTS.find((candidate) => candidate.id === color || candidate.name.toLowerCase() === color);
  return tint ? { base: match[1], tint } : null;
}

// Puts colors of the same design on one card, where it first appears; a lone color keeps its own card and full name.
export function groupColorVariants<Item extends NamedItem>(items: Item[]): TemplateGroup<Item>[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const variant = colorVariantOf(item.name);
    if (variant) counts.set(variant.base.toLowerCase(), (counts.get(variant.base.toLowerCase()) ?? 0) + 1);
  }
  const groups: TemplateGroup<Item>[] = [];
  const byBase = new Map<string, TemplateGroup<Item>>();
  for (const item of items) {
    const variant = colorVariantOf(item.name);
    const baseKey = variant?.base.toLowerCase();
    if (!variant || !baseKey || (counts.get(baseKey) ?? 0) < 2) {
      groups.push({ key: item.id, name: item.name, variants: [{ item, tint: null }] });
      continue;
    }
    const existing = byBase.get(baseKey);
    if (existing) {
      existing.variants.push({ item, tint: variant.tint });
      continue;
    }
    const group: TemplateGroup<Item> = { key: "colors:" + item.id, name: variant.base, variants: [{ item, tint: variant.tint }] };
    byBase.set(baseKey, group);
    groups.push(group);
  }
  return groups;
}
