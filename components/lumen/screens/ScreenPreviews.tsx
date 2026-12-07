"use client";

import { memo, useEffect, useState } from "react";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { StageElementView } from "../stage/StageElementView";
import type { StageScreen } from "../stage/stageLayout";
import type { StageState } from "../stage/stageSnapshot";
import type { UseLumen } from "../useLumen";

function useClock() {
  const format = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const [clock, setClock] = useState(format);
  useEffect(() => {
    const timer = setInterval(() => setClock(format()), 10000);
    return () => clearInterval(timer);
  }, []);
  return clock;
}

// The background showing on the audience output right now.
export function liveLookOf(lumen: UseLumen) {
  const { cur, look, allLooks } = lumen;
  return (cur.lookId && allLooks.find((candidate) => candidate.id === cur.lookId)) || look;
}

// What the congregation sees right now, scaled to fit its box.
export function AudiencePreview({ lumen, children }: { lumen: UseLumen; children?: React.ReactNode }) {
  const { cur, state, hidden, lyricFamily, outputAspectRatio } = lumen;
  const curLook = liveLookOf(lumen);
  const layers = state.audienceLayers;
  return (
    <div
      className="relative w-full rounded-2 overflow-hidden bg-black"
      style={{ aspectRatio: outputAspectRatio, containerType: "size" }}
    >
      {layers.background ? <LookBackground look={curLook} black={state.black} preview /> : <div className="absolute inset-0 bg-black" />}
      <SlideStage
        lines={layers.text ? cur.lines : []}
        lineHighlights={cur.lineHighlights}
        compareVerseNumber={cur.compare?.verseNumber}
        caption={layers.caption ? cur.caption : ""}
        lyricStyle={state.lyricStyle}
        fontClassName={lyricFamily}
        scale={state.scale}
        hidden={hidden}
        captionMinFontSize="5px"
      />
      {children}
    </div>
  );
}

// A stage screen's layout filled with what is live now.
export const StagePreview = memo(function StagePreview({ screen, stageState }: { screen: StageScreen; stageState: StageState }) {
  const clock = useClock();
  return (
    <div
      data-stage-canvas
      className="relative w-full aspect-video rounded-2 overflow-hidden pointer-events-none"
      style={{ background: screen.background, containerType: "size" }}
    >
      {screen.blanked && (
        <div className="absolute inset-0 z-10 bg-black flex items-center justify-center text-[11px] font-semibold tracking-[.08em] uppercase text-warn">
          Blanked
        </div>
      )}
      {screen.elements.map((element) => (
        <div
          key={element.kind}
          className="absolute"
          style={{ left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%" }}
        >
          <StageElementView element={element} state={stageState} clock={clock} />
        </div>
      ))}
    </div>
  );
});
