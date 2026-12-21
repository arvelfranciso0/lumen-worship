"use client";

import { cx } from "../cx";
import { HighlightedLine } from "./HighlightedLine";
import { LookBackground } from "./LookBackground";
import { SlideTextBoxes } from "./SlideTextBoxes";
import { SlideVideoContext } from "./slideImages";
import { AudienceVideoBar } from "./AudienceVideoBar";
import { sendLiveVideoCommand } from "../hooks/useLiveVideo";
import { SlideCaption } from "./SlideCaption";
import {
  lyricStyleOn,
  fitForLines, stageLineStyle, VERSE_NUMBER_CLASS,
  STAGE_CANVAS_SCREEN, STAGE_CAPTION_EDGE_SCREEN, STAGE_LINE_GAP_SCREEN,
} from "./stage";
import type { UseLumen } from "../useLumen";
import { useSlideTransition } from "../hooks/useSlideTransition";

export function PresentationOverlay({ lumen }: { lumen: UseLumen }) {
  const { state, cur, hidden, idx, liveTransition, audienceLook, audienceLayers } = lumen;
  const slideTransitionStyle = useSlideTransition(liveTransition.type, liveTransition.durationMs, state.performanceMode);
  if (!state.presenting) return null;

  const effectiveLook = audienceLook;
  const hasTextBoxes = !!cur.textBoxes && cur.textBoxes.length > 0 && audienceLayers.text;
  const stageLines = hidden || hasTextBoxes || !audienceLayers.text ? [] : cur.lines;
  const fit = fitForLines(cur.lines, lumen.lyricScale, cur.textLayout);
  const lyricStyle = lyricStyleOn(lumen.lyricStyle, effectiveLook);
  const lineStyle = stageLineStyle(lyricStyle, lumen.lyricScale, fit, "vw", cur.textLayout);
  const verseNumber = cur.compare ? undefined : cur.textLayout?.verseNumber;
  // The slide's caption, suppressed when the slide has no visible text.
  const stageCaption = hidden || !audienceLayers.caption || !cur.lines.some((line) => line.trim().length > 0) ? "" : cur.caption;
  return (
    <div className="fixed inset-0 z-[200] bg-black overflow-hidden">
      {audienceLayers.background && (
        <LookBackground
          look={effectiveLook}
          black={state.black}
          still={state.performanceMode}
          playback={lumen.logoShowing ? undefined : cur.videoPlayback}
          audible
          restartKey={lumen.logoShowing ? effectiveLook.id : lumen.live.song.id + "|" + idx}
        />
      )}
      {hasTextBoxes && !hidden && (
        <SlideVideoContext.Provider value>
          <SlideTextBoxes
            key={lumen.live.song.id + "|" + idx}
            boxes={cur.textBoxes!}
            animations={cur.animations}
            revealStep={lumen.revealStep}
            animate
            style={slideTransitionStyle}
            className={lumen.lyricFamily}
          />
        </SlideVideoContext.Provider>
      )}
      <div className={cx(STAGE_CANVAS_SCREEN, lumen.lyricFamily)}>
        <div key={idx} style={slideTransitionStyle} className={cx("flex flex-col items-center", STAGE_LINE_GAP_SCREEN)}>
          {stageLines.map((line, lineIndex) => (
            <div
              key={lineIndex}
              data-verse-number={lineIndex === 0 ? verseNumber : undefined}
              className={lineIndex === 0 && verseNumber ? VERSE_NUMBER_CLASS : undefined}
              style={lineStyle}
            >
              {/* Bible Compare prefixes each line with the shared verse number. */}
              {cur.compare && <span className="text-[0.55em] align-super mr-[0.25em]">{cur.compare.verseNumber}</span>}
              <HighlightedLine line={line} highlights={cur.lineHighlights?.[lineIndex]} />
            </div>
          ))}
        </div>
      </div>
      <SlideCaption
        caption={stageCaption}
        lyricStyle={lyricStyle}
        fontClassName={lumen.lyricFamily}
        scale={lumen.lyricScale}
        fit={fit}
        unit="vw"
        layout={cur.textLayout}
        edge={STAGE_CAPTION_EDGE_SCREEN}
      />
      <div className="absolute bottom-[18px] right-[22px] font-mono text-[11px] text-[rgba(255,255,255,.16)]">Esc</div>
      <AudienceVideoBar slideKey={lumen.live.song.id + "|" + idx} onCommand={sendLiveVideoCommand} />
    </div>
  );
}
