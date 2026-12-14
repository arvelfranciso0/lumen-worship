import { createContext } from "react";
import { isCustomBackground, type LookOption, type SlideTextBox } from "../data";

// Picture boxes' image addresses by media id; the operator window fills it from its library, the output window from its state.
export const SlideImagesContext = createContext<Record<string, string>>({});

export function slideImageUrls(looks: LookOption[]): Record<string, string> {
  return Object.fromEntries(looks.flatMap((look) => (isCustomBackground(look) && look.mediaType === "image" ? [[look.id, look.url]] : [])));
}

// Only the addresses these boxes show, for sending to the output window.
export function usedImageUrls(boxes: SlideTextBox[] | undefined, urls: Record<string, string>): Record<string, string> | undefined {
  const used = (boxes ?? []).flatMap((box) => (box.image && urls[box.image] ? [[box.image, urls[box.image]]] : []));
  return used.length > 0 ? Object.fromEntries(used) : undefined;
}
