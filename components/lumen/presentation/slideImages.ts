import { createContext } from "react";
import { isCustomBackground, type LookOption, type SlideTextBox } from "../data";

// A placed picture's or video's address; a video's still frame is shown wherever it doesn't play.
export type SlideMedia = { url: string; video?: boolean; poster?: string };

// Placed media by id; the operator window fills it from its library, the output window from its state.
export const SlideImagesContext = createContext<Record<string, SlideMedia>>({});

// True on the audience screens, where placed videos play; elsewhere they show their still frame.
export const SlideVideoContext = createContext(false);

// False where videos must stay silent whatever their own setting, such as a livestream source in OBS with sound off.
export const SlideSoundContext = createContext(true);

export function slideImageUrls(looks: LookOption[]): Record<string, SlideMedia> {
  return Object.fromEntries(looks.flatMap((look) => {
    if (!isCustomBackground(look)) return [];
    const media: SlideMedia = look.mediaType === "video" ? { url: look.url, video: true, poster: look.posterUrl } : { url: look.url };
    return [[look.id, media]];
  }));
}

// Only the media these boxes show, for sending to the output window, which plays videos and needs no still frames.
export function usedImageUrls(boxes: SlideTextBox[] | undefined, urls: Record<string, SlideMedia>): Record<string, SlideMedia> | undefined {
  const used = (boxes ?? []).flatMap((box) => {
    const media = box.image ? urls[box.image] : undefined;
    return media ? [[box.image!, media.video ? { url: media.url, video: true } : { url: media.url }]] : [];
  });
  return used.length > 0 ? Object.fromEntries(used) : undefined;
}
