"use client";

import { memo } from "react";
import { lyricStyleOn } from "../presentation/stage";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { StageElementView } from "../stage/StageElementView";
import { useStageTicker } from "../stage/useStageTicker";
import { isOverlay, TRANSPARENT_BACKGROUND, type StageScreen } from "../stage/stageLayout";
import type { StageState } from "../stage/stageSnapshot";
import type { UseLumen } from "../useLumen";


// The background showing on the audience output right now.
export function liveLookOf(lumen: UseLumen) {
  const { cur, look, allLooks } = lumen;
  return (cur.lookId && allLooks.find((candidate) => candidate.id === cur.lookId)) || look;
}

// What the congregation sees right now, scaled to fit its box; before Present only the framing editor shows the slide anyway.
export function AudiencePreview({ lumen, children, showIdle = false }: { lumen: UseLumen; children?: React.ReactNode; showIdle?: boolean }) {
  const { cur, state, hidden, lyricFamily, outputAspectRatio } = lumen;
  const curLook = liveLookOf(lumen);
  const layers = state.audienceLayers;
  if (!lumen.isPresenting && !showIdle) {
    return (
      <div
        className="relative w-full rounded-2 overflow-hidden bg-black flex items-center justify-center text-[11px] font-semibold text-white/55"
        style={{ aspectRatio: outputAspectRatio }}
      >
        Not presenting
        {children}
      </div>
    );
  }
  return (
    <div
      className="relative w-full rounded-2 overflow-hidden bg-black"
      style={{ aspectRatio: outputAspectRatio, containerType: "size" }}
    >
      {layers.background ? <LookBackground look={curLook} black={state.black} preview /> : <div className="absolute inset-0 bg-black" />}
      <SlideStage
        lines={layers.text ? cur.lines : []}
        textBoxes={layers.text ? cur.textBoxes : undefined}
        animations={cur.animations}
        revealStep={lumen.revealStep}
        lineHighlights={cur.lineHighlights}
        compareVerseNumber={cur.compare?.verseNumber}
        caption={layers.caption ? cur.caption : ""}
        lyricStyle={lyricStyleOn(lumen.lyricStyle, curLook)}
        fontClassName={lyricFamily}
        scale={lumen.lyricScale}
        hidden={hidden}
        captionMinFontSize="5px"
      />
      {children}
    </div>
  );
}

// Whether a livestream overlay shows nothing right now; matches overlayPayload in electron/main/stageScreens.js.
function overlayIsEmpty(screen: StageScreen, stageState: StageState): boolean {
  return stageState.hidden || !!screen.blanked || (stageState.contentKind === "sermon" && !screen.overlay?.showSermons);
}

// A stage screen's layout filled with what is live now; an overlay shows only what reaches the stream.
export const StagePreview = memo(function StagePreview({ screen, stageState }: { screen: StageScreen; stageState: StageState }) {
  const { clock, timerText, timerTone } = useStageTicker(stageState.timer);
  const overlay = isOverlay(screen) ? screen.overlay : undefined;
  const empty = overlay ? overlayIsEmpty(screen, stageState) : false;
  return (
    <div
      data-stage-canvas
      className="relative w-full aspect-video rounded-2 overflow-hidden pointer-events-none"
      style={{ background: overlay ? TRANSPARENT_BACKGROUND : screen.background, containerType: "size" }}
    >
      {screen.blanked && !overlay && (
        <div className="absolute inset-0 z-10 bg-black flex items-center justify-center text-[11px] font-semibold tracking-[.08em] uppercase text-warn">
          Blanked
        </div>
      )}
      {overlay && empty && (
        <div className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold tracking-[.08em] uppercase text-white/55">
          {screen.blanked ? "Hidden from the stream" : "Nothing on the stream"}
        </div>
      )}
      {!empty && screen.elements.map((element) => (
        <div
          key={element.kind}
          className="absolute"
          style={{ left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%" }}
        >
          <StageElementView
            element={element}
            state={stageState}
            clock={clock}
            overlay={overlay}
            sample={!overlay}
            {...(element.kind === "timer" ? { timerText, timerTone } : {})}
          />
        </div>
      ))}
    </div>
  );
});
