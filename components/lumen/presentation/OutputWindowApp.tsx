"use client";

import { SlideImagesContext, SlideSoundContext, SlideVideoContext, type SlideMedia } from "./slideImages";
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
  lyricStyleOn, stageLineStyle, VERSE_NUMBER_CLASS,
  STAGE_CANVAS_SCREEN, STAGE_CAPTION_EDGE_SCREEN, STAGE_LINE_GAP_SCREEN,
} from "./stage";
import { BLANK_LOOK } from "../sampleLooks";
import { DEFAULT_TRANSITION_MS, useSlideTransition } from "../hooks/useSlideTransition";

export const DEFAULT_OUTPUT_STATE: OutputState = {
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
    if (!electronDisplay) return;
    const unsubscribe = electronDisplay.onState(setOutputState);
    electronDisplay.notifyReady();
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

  return <AudienceSlide outputState={outputState} ink={ink} screenHeight={screenHeight} onVideoCommand={runOwnVideoCommand} />;
}

type AudienceSlideProps = {
  outputState: OutputState;
  ink?: Ink | null;
  screenHeight?: number;
  // Leaves out the slide's background, so only its words, shapes and pictures show (an OBS source over the camera).
  seeThrough?: boolean;
  // False keeps every video silent.
  sound?: boolean;
  // The play bar shown over a video when the mouse moves; left out where nobody points at the screen.
  onVideoCommand?: (command: VideoCommand) => void;
};

// One audience slide as the projector shows it.
export function AudienceSlide({ outputState, ink = null, screenHeight = 1080, seeThrough = false, sound = true, onVideoCommand }: AudienceSlideProps) {
  const {
    lines, lineHighlights, look, black, hidden, lyricStyle, fontClassName, scale, fit, caption,
    slideKey, transitionType, transitionDurationMs, performanceMode, compare, layers, videoPlayback, textBoxes, animations, revealStep, imageUrls,
    textLayout,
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
  const shownLyricStyle = lyricStyleOn(lyricStyle, layers?.background === false || seeThrough ? BLANK_LOOK : look);
  const lineStyle = stageLineStyle(shownLyricStyle, scale, fit, "vw", textLayout);

  return (
    <SlideSoundContext.Provider value={sound}>
    <div className={cx("fixed inset-0 overflow-hidden", !seeThrough && "bg-black")}>
      {seeThrough ? null : layers?.background === false
        ? <div className="absolute inset-0 bg-black" />
        : <LookBackground look={look} black={black} still={performanceMode} playback={videoPlayback} audible restartKey={slideKey} />}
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
              <div
                key={lineIndex}
                data-verse-number={lineIndex === 0 ? textLayout?.verseNumber : undefined}
                className={lineIndex === 0 && textLayout?.verseNumber ? VERSE_NUMBER_CLASS : undefined}
                style={lineStyle}
              >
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
        scale={scale}
        fit={fit}
        unit="vw"
        layout={textLayout}
        edge={STAGE_CAPTION_EDGE_SCREEN}
      />
      {/* A phone's pen drawing stays only on the slide it was drawn on. */}
      {ink && ink.slideKey === slideKey && !black && <InkLayer ink={ink} screenHeight={screenHeight} />}
      {onVideoCommand && <AudienceVideoBar slideKey={slideKey} onCommand={onVideoCommand} />}
    </div>
    </SlideSoundContext.Provider>
  );
}
