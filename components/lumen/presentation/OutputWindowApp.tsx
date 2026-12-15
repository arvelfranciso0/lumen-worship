"use client";

import { SlideImagesContext, SlideVideoContext, type SlideMedia } from "./slideImages";
import { useEffect, useState } from "react";
import { cx } from "../cx";
import { DEFAULT_LYRIC_STYLE, LOOKS } from "../data";
import { getElectronDisplay, type OutputState } from "../electron-bridges/electronDisplay";
import { HighlightedLine } from "./HighlightedLine";
import { InkLayer, type Ink } from "./InkLayer";
import { audienceVideoStatus, runVideoCommand, sameVideoStatus, type VideoCommand, type VideoStatus } from "./audienceVideos";
import { AudienceVideoBar } from "./AudienceVideoBar";
import { LookBackground } from "./LookBackground";
import { SlideCaption } from "./SlideCaption";
import { SlideTextBoxes } from "./SlideTextBoxes";
import {
  lyricStyleOn,
  stageFontSize, stageLineStyle,
  STAGE_CANVAS_SCREEN, STAGE_CAPTION_BOTTOM_SCREEN, STAGE_CAPTION_RATIO, STAGE_LINE_GAP_SCREEN,
} from "./stage";
import { BLANK_LOOK } from "../sampleLooks";
import { DEFAULT_TRANSITION_MS, useSlideTransition } from "../hooks/useSlideTransition";

const DEFAULT_OUTPUT_STATE: OutputState = {
  lines: [], look: LOOKS[0], black: false, hidden: false,
  lyricStyle: DEFAULT_LYRIC_STYLE, fontClassName: "font-sans", scale: 1, fit: 1, caption: "",
  slideKey: "", transitionType: "cut", transitionDurationMs: DEFAULT_TRANSITION_MS, performanceMode: false,
};

// Renders whatever state the operator window last pushed over IPC.
const NO_IMAGES: Record<string, SlideMedia> = {};

// How often the slide's video is reported to the operator's live controls.
const VIDEO_REPORT_MS = 250;

// This window's play bar: plays here at once and on the other audience windows through the main process.
function runOwnVideoCommand(command: VideoCommand) {
  runVideoCommand(command);
  getElectronDisplay()?.sendVideoCommand?.(command);
}

export function OutputWindowApp() {
  const [outputState, setOutputState] = useState<OutputState>(DEFAULT_OUTPUT_STATE);
  const [ink, setInk] = useState<Ink | null>(null);
  const [screenHeight, setScreenHeight] = useState(1080);

  useEffect(() => {
    const measure = () => setScreenHeight(window.innerHeight);
    measure();
    window.addEventListener("resize", measure);
    const unsubscribe = getElectronDisplay()?.onInk?.(setInk);
    return () => {
      window.removeEventListener("resize", measure);
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    console.log("[output] OutputWindowApp mounted; electronDisplay bridge present:", !!electronDisplay);
    if (!electronDisplay) return;
    const unsubscribe = electronDisplay.onState((newState) => {
      console.log("[output] received state push:", newState);
      setOutputState(newState);
    });
    electronDisplay.notifyReady();
    console.log("[output] notifyReady() sent");
    return unsubscribe;
  }, []);

  useEffect(() => getElectronDisplay()?.onVideoCommand?.(runVideoCommand), []);

  // Tells the operator how the slide's video is playing whenever that changes.
  const currentSlideKey = outputState.slideKey;
  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    if (!electronDisplay?.sendVideoStatus) return;
    let lastStatus: VideoStatus | null = null;
    const report = window.setInterval(() => {
      const status = audienceVideoStatus(currentSlideKey);
      if (!status || sameVideoStatus(status, lastStatus)) return;
      lastStatus = status;
      electronDisplay.sendVideoStatus?.(status);
    }, VIDEO_REPORT_MS);
    return () => window.clearInterval(report);
  }, [currentSlideKey]);

  const {
    lines, lineHighlights, look, black, hidden, lyricStyle, fontClassName, scale, fit, caption,
    slideKey, transitionType, transitionDurationMs, performanceMode, compare, layers, videoPlayback, textBoxes, animations, revealStep, imageUrls,
  } = outputState;
  const showTextBoxes = !hidden && layers?.text !== false && !!textBoxes && textBoxes.length > 0;
  const showText = layers?.text !== false;
  const stageLines = hidden || !showText || (textBoxes && textBoxes.length > 0) ? [] : lines;
  const slideTransitionStyle = useSlideTransition(transitionType, transitionDurationMs, performanceMode);
  // Caption text, suppressed when the slide has no visible text.
  const captionLines = compare ? compare.lines : lines;
  const stageCaption = hidden || !showText || layers?.caption === false || !captionLines.some((line) => line.trim().length > 0)
    ? ""
    : compare ? compare.caption : caption;
  const shownLyricStyle = lyricStyleOn(lyricStyle, layers?.background === false ? BLANK_LOOK : look);
  const lineStyle = stageLineStyle(shownLyricStyle, scale, fit, "vw");

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      {layers?.background === false ? <div className="absolute inset-0 bg-black" /> : <LookBackground look={look} black={black} playback={videoPlayback} audible restartKey={slideKey} />}
      {showTextBoxes && (
        <SlideImagesContext.Provider value={imageUrls ?? NO_IMAGES}>
          <SlideVideoContext.Provider value>
            <SlideTextBoxes key={slideKey} boxes={textBoxes} animations={animations} revealStep={revealStep ?? 0} animate style={slideTransitionStyle} className={fontClassName} />
          </SlideVideoContext.Provider>
        </SlideImagesContext.Provider>
      )}
      <div className={cx(STAGE_CANVAS_SCREEN, fontClassName)}>
        <div key={slideKey} style={slideTransitionStyle} className={cx("flex flex-col items-center", STAGE_LINE_GAP_SCREEN)}>
          {compare && !hidden && showText ? (
            compare.lines.map((line, compareIndex) => (
              <div key={compareIndex} style={lineStyle}>
                <span className="text-[0.55em] align-super mr-[0.25em]">{compare.verseNumber}</span>
                {line}
              </div>
            ))
          ) : (
            stageLines.map((line, lineIndex) => (
              <div key={lineIndex} style={lineStyle}>
                <HighlightedLine line={line} highlights={lineHighlights?.[lineIndex]} />
              </div>
            ))
          )}
        </div>
      </div>
      <SlideCaption
        caption={stageCaption}
        lyricStyle={shownLyricStyle}
        fontClassName={fontClassName}
        baseFontSize={stageFontSize(scale, fit, "vw")}
        ratio={STAGE_CAPTION_RATIO}
        bottom={STAGE_CAPTION_BOTTOM_SCREEN}
      />
      {/* A phone's pen drawing stays only on the slide it was drawn on. */}
      {ink && ink.slideKey === slideKey && !black && <InkLayer ink={ink} screenHeight={screenHeight} />}
      <AudienceVideoBar slideKey={slideKey} onCommand={runOwnVideoCommand} />
    </div>
  );
}
