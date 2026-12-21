"use client";

import type { CSSProperties, ReactNode, RefObject } from "react";
import { isCustomBackground, type LookOption, type LyricStyle } from "../data";
import type { AudienceLayers } from "../electron-bridges/electronDisplay";
import { cx } from "../cx";
import { LookBackground } from "./LookBackground";
import { SlideStage } from "./SlideStage";
import { lyricStyleOn } from "./stage";
import type { UseLumen } from "../useLumen";

// True when a looping background has a still frame to show here, so the computer draws it only once, on the audience screen.
const hasStillFrame = (look: LookOption) => (isCustomBackground(look) ? look.mediaType === "video" && !!look.posterUrl : !!look.still);

// Minimum caption font size for the live output box.
const LIVE_CAPTION_MIN_SIZE = "7px";

// The audience-facing Live output box: current slide, plus a LIVE badge while presenting.
export function LiveOutputBox({
  liveOutputRef, cur, curLook, black, presentingPreview, hidden, lyricStyle, fontClassName, scale,
  transitionStyle, transitionKey, outputAspectRatio, isPresenting, audienceLayers, revealStep, revealTotal, headerExtra, idle, clearedLabel,
}: {
  liveOutputRef: RefObject<HTMLDivElement | null>;
  cur: UseLumen["cur"];
  curLook: LookOption;
  black: boolean;
  presentingPreview: boolean;
  hidden: boolean;
  lyricStyle: LyricStyle;
  fontClassName: string;
  scale: number;
  transitionStyle: CSSProperties;
  transitionKey: number;
  outputAspectRatio: number;
  isPresenting: boolean;
  audienceLayers: AudienceLayers;
  revealStep: number;
  revealTotal: number;
  // Shown at the end of the header row, such as the stage countdown.
  headerExtra?: ReactNode;
  // Shown in the box before Present, such as the slide Present will start from.
  idle?: ReactNode;
  // What the operator has taken off the screen (Clear text, Logo, ...), named over the picture.
  clearedLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 flex-none">
      <div className="flex items-center gap-2.5 flex-none">
        <span className={cx("flex-none flex items-center gap-1.5 text-[11px] font-semibold tracking-[.06em] uppercase", isPresenting ? "text-danger" : "text-faint")}>
          {isPresenting && <span className="w-1.5 h-1.5 rounded-full bg-danger animate-pulse" />}
          Live output
        </span>
        <span className="text-[12.5px] text-muted truncate">{isPresenting ? cur.label : "Not presenting"}</span>
        <span className="ml-auto" />
        {isPresenting && revealTotal > 0 && (
          <span
            className={cx(
              "flex-none text-[11px] font-medium px-2 py-0.5 border",
              revealStep < revealTotal ? "border-accent/50 text-accent" : "border-border2 text-faint"
            )}
            title="Next plays the slide's animations one step at a time before moving on"
          >
            {revealStep < revealTotal ? "Step " + revealStep + " / " + revealTotal : "All steps played"}
          </span>
        )}
        {headerExtra}
      </div>
      {/* containerType "size" scales SlideStage's contents to this box's dimensions. */}
      <div
        className={cx("relative w-full overflow-hidden border-2 bg-black shadow-app flex-none", isPresenting ? "border-danger" : "border-border2")}
        style={{ aspectRatio: outputAspectRatio, containerType: "size" }}
      >
        {!isPresenting ? (idle ?? (
          // Nothing reaches the screen before Present.
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-4 text-center">
            <span className="text-[13px] font-semibold text-white/80">Not presenting</span>
            <span className="text-[11.5px] text-white/50">Select a slide, then press Present (F5).</span>
          </div>
        )) : <>
        {/* Preview mode only while the single-monitor fullscreen overlay is active. */}
        {audienceLayers.background
          ? (
            <LookBackground
              look={curLook}
              black={black}
              preview={presentingPreview || (!cur.videoPlayback && hasStillFrame(curLook))}
              playback={cur.videoPlayback}
              restartKey={transitionKey + "|" + curLook.id}
            />
          )
          : <div className="absolute inset-0 bg-black" />}
        <SlideStage
          stageRef={liveOutputRef}
          selectable
          lines={audienceLayers.text ? cur.lines : []}
          textBoxes={audienceLayers.text ? cur.textBoxes : undefined}
          animations={cur.animations}
          revealStep={revealStep}
          animate
          lineHighlights={cur.lineHighlights}
          compareVerseNumber={cur.compare?.verseNumber}
          textLayout={cur.textLayout}
          caption={audienceLayers.caption ? cur.caption : ""}
          lyricStyle={lyricStyleOn(lyricStyle, curLook)}
          fontClassName={fontClassName}
          scale={scale}
          hidden={hidden}
          transitionStyle={transitionStyle}
          transitionKey={transitionKey}
          captionMinFontSize={LIVE_CAPTION_MIN_SIZE}
        />
        </>}
        {isPresenting && (
          <div className="absolute top-2 left-2 flex items-center gap-1.5 p-[4px_8px] bg-[rgba(0,0,0,.45)] backdrop-blur">
            <span className="w-1.5 h-1.5 rounded-full bg-danger" />
            <span className="font-mono text-[9.5px] text-white tracking-[.06em]">LIVE</span>
          </div>
        )}
        {isPresenting && clearedLabel && (
          <div className="absolute top-2 right-2 p-[4px_8px] bg-[rgba(0,0,0,.6)] backdrop-blur font-mono text-[9.5px] text-warn tracking-[.04em] uppercase">
            {clearedLabel}
          </div>
        )}
      </div>
    </div>
  );
}
