"use client";

import { slideBackgroundOf } from "../presentation/slideBackground";
import { memo } from "react";
import { lyricStyleOn } from "../presentation/stage";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { StageElementView } from "../stage/StageElementView";
import { useStageTicker } from "../stage/useStageTicker";
import { isOverlay, slideFrameOf, slideSettingsOf, TRANSPARENT_BACKGROUND, type StageScreen } from "../stage/stageLayout";
import { BLANK_LOOK } from "../sampleLooks";
import type { StageState } from "../stage/stageSnapshot";
import type { UseLumen } from "../useLumen";


// The background showing on the audience output right now.
export function liveLookOf(lumen: UseLumen) {
  const { cur, look, allLooks } = lumen;
  return slideBackgroundOf(cur, allLooks, look);
}

// What the congregation sees right now, scaled to fit its box; before Present only the framing editor shows the slide anyway.
// seeThrough leaves out the background, as a livestream source with no slide background shows in OBS.
export function AudiencePreview({ lumen, children, showIdle = false, seeThrough = false, aspectRatio }: {
  lumen: UseLumen; children?: React.ReactNode; showIdle?: boolean; seeThrough?: boolean; aspectRatio?: string;
}) {
  const { cur, state, hidden, lyricFamily } = lumen;
  const outputAspectRatio = aspectRatio ?? lumen.outputAspectRatio;
  const curLook = lumen.audienceLook;
  const layers = lumen.audienceLayers;
  if (!lumen.isPresenting && !showIdle) {
    return (
      <div
        className="relative w-full overflow-hidden bg-black flex items-center justify-center text-[11px] font-semibold text-white/55"
        style={{ aspectRatio: outputAspectRatio }}
      >
        Not presenting
        {children}
      </div>
    );
  }
  return (
    <div
      className="relative w-full overflow-hidden bg-black"
      style={{ aspectRatio: outputAspectRatio, containerType: "size" }}
    >
      {seeThrough ? <div className="absolute inset-0" style={{ background: TRANSPARENT_BACKGROUND }} />
        : layers.background ? <LookBackground look={curLook} black={state.black} preview /> : <div className="absolute inset-0 bg-black" />}
      <SlideStage
        lines={layers.text ? cur.lines : []}
        textBoxes={layers.text ? cur.textBoxes : undefined}
        animations={cur.animations}
        revealStep={lumen.revealStep}
        lineHighlights={cur.lineHighlights}
        compareVerseNumber={cur.compare?.verseNumber}
        textLayout={cur.textLayout}
        caption={layers.caption ? cur.caption : ""}
        lyricStyle={lyricStyleOn(lumen.lyricStyle, seeThrough ? BLANK_LOOK : curLook)}
        fontClassName={lyricFamily}
        scale={lumen.lyricScale}
        hidden={hidden}
        captionMinFontSize="5px"
      />
      {children}
    </div>
  );
}

// Why a livestream source shows no real slide right now, or null when it does; matches slidePayload in electron/main/stageScreens.js.
export function slideSourceIdleText(screen: StageScreen, stageState: StageState): string | null {
  if (slideSettingsOf(screen).content === "none") return "Sermon slides are off";
  if (screen.blanked) return "Hidden from the stream";
  if (stageState.hidden) return "Nothing on the stream";
  if (stageState.contentKind !== "sermon") return "Waiting for a sermon";
  return null;
}

// What a livestream source shows now: the real slide in its frame, or its words.
export function LivestreamPreview({ lumen, screen }: { lumen: UseLumen; screen: StageScreen }) {
  if (!slideSourceIdleText(screen, lumen.stageState)) return <SlideSourcePreview lumen={lumen} screen={screen} />;
  return <StagePreview screen={screen} stageState={lumen.stageState} />;
}

// The slide a livestream source shows now, or a dashed box saying why it shows nothing (or placeholder, while placing it).
export function SlideSourceSlide({ lumen, screen, placeholder }: { lumen: UseLumen; screen: StageScreen; placeholder?: string }) {
  const idleText = slideSourceIdleText(screen, lumen.stageState);
  if (idleText) {
    return (
      <div className="w-full h-full flex items-center justify-center p-1 text-center border border-dashed border-white/40 bg-black/40 text-[11px] font-semibold tracking-[.08em] uppercase text-white/55">
        {placeholder ?? idleText}
      </div>
    );
  }
  // OBS draws the slide 16:9, whatever shape the projector is.
  return <AudiencePreview lumen={lumen} seeThrough={slideSettingsOf(screen).background === false} aspectRatio="16 / 9" />;
}

// Where a livestream source puts the real slide on the stream, and what it shows now, where it sits on the stream.
export function SlideSourcePreview({ lumen, screen, children }: { lumen: UseLumen; screen: StageScreen; children?: React.ReactNode }) {
  const frame = slideFrameOf(screen.slide);
  return (
    <div className="relative w-full aspect-video overflow-hidden" style={{ background: TRANSPARENT_BACKGROUND }}>
      {children ?? (
        <div className="absolute" style={{ left: frame.x + "%", top: frame.y + "%", width: frame.w + "%", height: frame.w + "%" }}>
          <SlideSourceSlide lumen={lumen} screen={screen} />
        </div>
      )}
    </div>
  );
}

// Whether a livestream source shows no words right now; matches overlayPayload in electron/main/stageScreens.js.
function overlayIsEmpty(screen: StageScreen, stageState: StageState): boolean {
  return stageState.hidden || !!screen.blanked || stageState.contentKind === "sermon";
}

// A stage screen's layout filled with what is live now; an overlay shows only what reaches the stream.
export const StagePreview = memo(function StagePreview({ screen, stageState }: { screen: StageScreen; stageState: StageState }) {
  const { clock, timerText, timerTone } = useStageTicker(stageState.timer);
  const overlay = isOverlay(screen) ? screen.overlay : undefined;
  const empty = overlay ? overlayIsEmpty(screen, stageState) : false;
  return (
    <div
      data-stage-canvas
      className="relative w-full aspect-video overflow-hidden pointer-events-none"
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
