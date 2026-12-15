"use client";

import { useState } from "react";
import type { OverlaySettings, StageElement } from "./stageLayout";
import { StageElementView } from "./StageElementView";
import type { StageContentKind, StageSlide, StageState } from "./stageSnapshot";

// What the hub sends a livestream source's page in its state events.
export type OverlayStatePayload = { current: StageSlide | null; songTitle: string; contentKind: StageContentKind; hidden: boolean };

type WordsLayer = { key: number; signature: string; state: StageState; leaving: boolean };

const NO_TIMER: StageState["timer"] = { endsAt: null, remainingMs: 0 };

function overlayStageState(payload: OverlayStatePayload): StageState {
  return {
    current: payload.current, next: null, songTitle: payload.songTitle, songKey: "", nextSong: "", notes: "", message: "",
    timer: NO_TIMER, hidden: payload.hidden, contentKind: payload.contentKind, presenting: true,
  };
}

function signatureOf(payload: OverlayStatePayload | null): string {
  if (!payload || payload.hidden) return "";
  return JSON.stringify([payload.current, payload.songTitle, payload.contentKind]);
}

function WordsPieces({ elements, overlay, state }: { elements: StageElement[]; overlay: OverlaySettings; state: StageState }) {
  return elements.map((element) => (
    <div key={element.kind} className="absolute" style={{ left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%" }}>
      <StageElementView element={element} state={state} clock="" overlay={overlay} sample={false} />
    </div>
  ));
}

// A livestream source's words on a see-through page, cross-fading when they change, like the stage page's overlay mode.
export function OverlayWords({ elements, overlay, payload }: { elements: StageElement[]; overlay: OverlaySettings; payload: OverlayStatePayload | null }) {
  const signature = signatureOf(payload);
  const [layers, setLayers] = useState<WordsLayer[]>([]);
  const shownSignature = layers.find((layer) => !layer.leaving)?.signature ?? "";

  // Derived during render: a change adds the new words and lets the old ones fade out.
  if (signature !== shownSignature) {
    const nextKey = (layers[layers.length - 1]?.key ?? 0) + 1;
    const kept = overlay.fadeMs > 0 ? layers.map((layer) => ({ ...layer, leaving: true })) : [];
    setLayers(signature && payload ? [...kept, { key: nextKey, signature, state: overlayStageState(payload), leaving: false }] : kept);
  }

  const removeLayer = (key: number) => setLayers((current) => current.filter((layer) => layer.key !== key || !layer.leaving));
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" style={{ containerType: "size" }}>
      {layers.map((layer) => (
        <div
          key={layer.key}
          className="absolute inset-0"
          style={overlay.fadeMs > 0 ? {
            animation: (layer.leaving ? "lumenFadeOut " : "lumenTransFade ") + overlay.fadeMs + "ms ease both",
          } : undefined}
          onAnimationEnd={(animationEvent) => { if (layer.leaving && animationEvent.target === animationEvent.currentTarget) removeLayer(layer.key); }}
        >
          <WordsPieces elements={elements} overlay={overlay} state={layer.state} />
        </div>
      ))}
    </div>
  );
}
