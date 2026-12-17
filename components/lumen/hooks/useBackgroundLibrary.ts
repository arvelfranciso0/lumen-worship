"use client";

import { useCallback, useRef } from "react";
import { getRepository } from "@/lib/repository";
import { LOOKS } from "../data";
import { downscaleImage, generateVideoPoster, MAX_BACKGROUND_IMAGE_DIMENSION } from "../media/backgroundMedia";
import type { LumenState } from "../lumenState";
import type { ImportedPage } from "../sermons/slideImport";
import { clampFraming, hasManualPosition, type BackgroundFraming } from "../presentation/backgroundFraming";
import type { PatchFn } from "./useUndoRedoHistory";

// The map without one look's entry.
function withoutLook<TValue>(valuesById: Record<string, TValue>, lookId: string) {
  const remaining = { ...valuesById };
  delete remaining[lookId];
  return remaining;
}

// Uploading and deleting custom image/video backgrounds.
export function useBackgroundLibrary(patch: PatchFn<LumenState>) {
  // The dragged position waiting for the next frame, so a drag updates the screens once per frame.
  const framingFrameRef = useRef<{ frameId: number; draft: { lookId: string; framing: BackgroundFraming } } | null>(null);
  const addBackground = useCallback(async (file: File) => {
    const backgroundId = "bg-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const mediaType: "image" | "video" = file.type.startsWith("video/") ? "video" : "image";

    if (mediaType === "image") {
      const { blob: downscaledBlob, mimeType } = await downscaleImage(file, MAX_BACKGROUND_IMAGE_DIMENSION);
      const objectUrl = URL.createObjectURL(downscaledBlob);
      const fileData = await downscaledBlob.arrayBuffer();
      getRepository().addBackground({ id: backgroundId, name: file.name, mediaType, mimeType, data: fileData });
      patch((previousState) => ({
        customBackgrounds: [{ id: backgroundId, name: file.name, mediaType, url: objectUrl }, ...previousState.customBackgrounds],
      }));
      return;
    }

    // Video is left untouched, but a poster frame is captured so previews can skip decoding it.
    const objectUrl = URL.createObjectURL(file);
    const fileData = await file.arrayBuffer();
    getRepository().addBackground({ id: backgroundId, name: file.name, mediaType, mimeType: file.type, data: fileData });
    patch((previousState) => ({
      customBackgrounds: [{ id: backgroundId, name: file.name, mediaType, url: objectUrl }, ...previousState.customBackgrounds],
    }));
    // Not awaited, so a large upload isn't stalled by seeking the clip.
    generateVideoPoster(objectUrl).then((posterUrl) => {
      patch((previousState) => ({
        customBackgrounds: previousState.customBackgrounds.map((entry) =>
          entry.id === backgroundId ? { ...entry, posterUrl } : entry
        ),
      }));
    }).catch((error) => {
      console.error("Failed to generate poster for background " + backgroundId + ":", error);
    });
  }, [patch]);

  // Stores one imported design page as a slide background, kept out of the Media library; returns its id.
  const addSlideDesign = useCallback(async (page: ImportedPage): Promise<string> => {
    const backgroundId = "bg-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const { blob, mimeType } = page.mediaType === "image"
      ? await downscaleImage(page.data, MAX_BACKGROUND_IMAGE_DIMENSION, { keepIfSmall: true, quality: 0.92 })
      : { blob: page.data, mimeType: page.mimeType };
    await getRepository().addBackground({
      id: backgroundId, name: page.name, mediaType: page.mediaType, mimeType, data: await blob.arrayBuffer(), forSlide: true,
    });
    const objectUrl = URL.createObjectURL(blob);
    patch((previousState) => ({
      customBackgrounds: [
        ...previousState.customBackgrounds,
        { id: backgroundId, name: page.name, mediaType: page.mediaType, url: objectUrl, forSlide: true },
      ],
    }));
    if (page.mediaType === "video") {
      generateVideoPoster(objectUrl).then((posterUrl) => {
        patch((previousState) => ({
          customBackgrounds: previousState.customBackgrounds.map((entry) => (entry.id === backgroundId ? { ...entry, posterUrl } : entry)),
        }));
      }).catch((error) => console.error("Failed to generate poster for slide design " + backgroundId + ":", error));
    }
    return backgroundId;
  }, [patch]);

  const deleteBackground = useCallback((backgroundId: string) => {
    getRepository().deleteBackground(backgroundId);
    patch((previousState) => ({
      customBackgrounds: previousState.customBackgrounds.filter((background) => background.id !== backgroundId),
      look: previousState.look === backgroundId ? LOOKS[0].id : previousState.look,
      backgroundFraming: withoutLook(previousState.backgroundFraming, backgroundId),
      backgroundDim: withoutLook(previousState.backgroundDim, backgroundId),
    }));
  }, [patch]);

  // Saves one background's size and position as one undo step; the default framing is stored as nothing.
  const setBackgroundFraming = useCallback((lookId: string, framing: BackgroundFraming) => {
    const clamped = clampFraming(framing);
    if (framingFrameRef.current) cancelAnimationFrame(framingFrameRef.current.frameId);
    framingFrameRef.current = null;
    patch((previousState) => ({
      backgroundFramingDraft: null,
      backgroundFraming: hasManualPosition(clamped)
        ? { ...previousState.backgroundFraming, [lookId]: clamped }
        : withoutLook(previousState.backgroundFraming, lookId),
    }));
  }, [patch]);

  // Shows a position on every screen while dragging, without saving it or adding undo steps.
  const previewBackgroundFraming = useCallback((lookId: string, framing: BackgroundFraming) => {
    const draft = { lookId, framing: clampFraming(framing) };
    if (framingFrameRef.current) {
      framingFrameRef.current.draft = draft;
      return;
    }
    const frameId = requestAnimationFrame(() => {
      const pending = framingFrameRef.current;
      framingFrameRef.current = null;
      if (pending) patch({ backgroundFramingDraft: pending.draft });
    });
    framingFrameRef.current = { frameId, draft };
  }, [patch]);

  return { addBackground, addSlideDesign, deleteBackground, setBackgroundFraming, previewBackgroundFraming };
}
