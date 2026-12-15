"use client";

import { useMemo } from "react";
import { cx } from "../cx";
import { LAYOUT_SIZE_LIMITS, PREVIEW_VIEWPORT_SHARE } from "../data";
import type { UseLumen } from "../useLumen";
import { useSlideTransition } from "../hooks/useSlideTransition";
import type { Breakpoint } from "../hooks/useViewportBreakpoint";
import { useLiveSelectionTracking } from "./useLiveSelectionTracking";
import { getProgressInfo } from "./previewPanelHelpers";
import { LiveOutputBox } from "./LiveOutputBox";
import { LiveVideoControls } from "./LiveVideoControls";
import { slideHasVideo } from "./audienceVideos";
import { liveSlideKey } from "../song/navigation";
import { PreviewThumbnail } from "./PreviewThumbnail";
import { ProgressBar } from "./ProgressBar";
import { TransportControls } from "./TransportControls";
import { OutputActionsRow } from "./OutputActionsRow";
import { PresentButton } from "./PresentButton";
import { PhoneRemotesList } from "./PhoneRemotesList";
import { OperatorNotes } from "./OperatorNotes";
import { SlideNotes } from "./SlideNotes";
import { usePresentTarget } from "../workspace/presentTarget";
import { StageScreensStrip } from "./StageScreensStrip";
import { CountdownChip } from "../screens/StageCountdown";

// Operator screen's right-hand column: live output and navigation.
export function PreviewPanel({ lumen, breakpoint }: { lumen: UseLumen; breakpoint: Breakpoint }) {
  const {
    state, patch, go, cur, nxt, prv, idx, hidden, look, allLooks, lyricFamily,
    outputAspectRatio, boundaryPrevLabel, boundaryNextLabel,
    canGoNext, canGoPrev, atEndOverflow, atStartOverflow, slideCount, isPresenting,
    stopPresenting,
  } = lumen;

  const editorTarget = usePresentTarget();
  const isMobile = breakpoint === "mobile";
  // Panel width: fixed on tablet, draggable on desktop.
  const panelWidth = isMobile
    ? undefined
    : breakpoint === "tablet"
      ? "320px"
      : `min(${state.layoutSizes.previewWidth}px, max(${LAYOUT_SIZE_LIMITS.previewWidth.min}px, ${PREVIEW_VIEWPORT_SHARE}))`;

  // Per-slide background look, falling back to the global look.
  const curLook = useMemo(() => (cur.lookId && allLooks.find((l) => l.id === cur.lookId)) || look, [cur, allLooks, look]);
  const nxtLook = useMemo(() => (nxt?.lookId && allLooks.find((l) => l.id === nxt.lookId)) || look, [nxt, allLooks, look]);
  const prvLook = useMemo(() => (prv?.lookId && allLooks.find((l) => l.id === prv.lookId)) || look, [prv, allLooks, look]);
  const slideTransitionStyle = useSlideTransition(lumen.liveTransition.type, lumen.liveTransition.durationMs, state.performanceMode);

  const liveOutputRef = useLiveSelectionTracking(lumen);

  const { progressPct, progressLabel } = getProgressInfo(idx, slideCount);
  // Before Present, Previous and Next move the slide selected in the slides area.
  const selectedIndex = lumen.view?.slideIndex ?? 0;
  const canStepBack = isPresenting ? canGoPrev : selectedIndex > 0;
  const canStepOn = isPresenting ? canGoNext : selectedIndex < lumen.slides.length - 1;
  // "End" label only once past the last slide, otherwise "Next up".
  const nextUpLabel = atEndOverflow ? "End" : "Next up";
  const prevLabel = atStartOverflow ? "Start" : "Previous";

  return (
    <div
      className={cx(
        "flex flex-col gap-3.5 short:gap-2.5 bg-panel2 overflow-hidden self-stretch box-border p-3.5 short:p-2.5",
        isMobile ? "flex-1 min-w-0" : "flex-none",
        // Desktop gets its divider from the resize handle beside it; only tablet
        // (which has no handle) needs a border of its own here.
        breakpoint === "tablet" && "border-l border-border"
      )}
      style={panelWidth === undefined ? undefined : { width: panelWidth }}
    >
      {/* Fixed top section: live output, previous/next, progress, transport. */}
      <div className="flex-none flex flex-col gap-3.5 short:gap-2.5">
        <LiveOutputBox
          liveOutputRef={liveOutputRef}
          cur={cur}
          curLook={curLook}
          black={state.black}
          presentingPreview={state.presenting}
          hidden={hidden}
          lyricStyle={lumen.lyricStyle}
          fontClassName={lyricFamily}
          scale={lumen.lyricScale}
          transitionStyle={slideTransitionStyle}
          transitionKey={idx}
          outputAspectRatio={outputAspectRatio}
          isPresenting={isPresenting}
          audienceLayers={state.audienceLayers}
          revealStep={lumen.revealStep}
          revealTotal={lumen.revealTotal}
          headerExtra={<CountdownChip timer={state.stageTimer} patch={patch} />}
        />

        {/* While the slides area previews something else, names what's on screen and goes back to it. */}
        {isPresenting && lumen.isPreview && !state.songEditorOpen && (
          <button
            onClick={lumen.showLive}
            title="Show the slides of what's on screen"
            className="-mt-1.5 flex items-center gap-1.5 min-w-0 border-none bg-transparent p-0 text-left text-[12px] cursor-pointer group"
          >
            <span className="flex-none text-faint">On screen:</span>
            <span className="min-w-0 truncate font-semibold text-text">{lumen.live.bible ? lumen.ref : lumen.live.song.title}</span>
            <span className="flex-none ml-auto text-accent group-hover:underline">Show slides</span>
          </button>
        )}

        {isPresenting && slideHasVideo(cur) && (
          <LiveVideoControls slideKey={liveSlideKey(state.mode, lumen.live.song.id, state.book, state.chapter, idx)} />
        )}

        {/* PREVIOUS / NEXT UP */}
        {isPresenting && <>
        <div className={cx("flex gap-2.5 flex-none min-w-0", isMobile ? "flex-col" : "flex-row")} data-tour="preview">
          <PreviewThumbnail
            variant="previous"
            sectionLabel={prevLabel}
            boundaryLabel={boundaryPrevLabel}
            slide={prv}
            look={prvLook}
            outputAspectRatio={outputAspectRatio}
            lyricStyle={lumen.lyricStyle}
            fontClassName={lyricFamily}
            scale={lumen.lyricScale}
          />
          <PreviewThumbnail
            variant="next"
            sectionLabel={nextUpLabel}
            boundaryLabel={boundaryNextLabel}
            slide={nxt}
            look={nxtLook}
            black={state.black}
            outputAspectRatio={outputAspectRatio}
            lyricStyle={lumen.lyricStyle}
            fontClassName={lyricFamily}
            scale={lumen.lyricScale}
          />
        </div>

        <ProgressBar progressPct={progressPct} progressLabel={progressLabel} />
        </>}

        <TransportControls
          onPrevious={() => go(-1)}
          onNext={() => go(1)}
          canGoPrev={canStepBack}
          canGoNext={canStepOn}
        />
      </div>

      {/* Scrollable bottom section: slide notes, blank/black/fullscreen, stage screens, phones, operator notes. */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3.5">
        {isPresenting && state.mode !== "bible" && <SlideNotes note={cur.note} nextNote={nxt?.note} />}

        <OutputActionsRow
          blank={state.blank}
          black={state.black}
          onToggleBlank={() => patch((previousState) => ({ blank: !previousState.blank, black: false }))}
          onToggleBlack={() => patch((previousState) => ({ black: !previousState.black, blank: false }))}
          presentButton={
            <PresentButton
              isPresenting={isPresenting}
              startPresenting={editorTarget?.present ?? lumen.presentSelection}
              presentTitle={editorTarget?.title}
              stopPresenting={stopPresenting}
            />
          }
        />

        <StageScreensStrip lumen={lumen} />

        <PhoneRemotesList
          remoteStatus={lumen.remoteStatus}
          onManagePhones={() => patch({ phonesTabOpen: true, screensTabOpen: false, mediaTabOpen: false })}
          onOpenInbox={() => patch({ inboxOpen: true })}
        />

        <OperatorNotes
          open={state.operatorNotesOpen}
          notes={state.operatorNotes}
          onToggleOpen={() => patch((previousState) => ({ operatorNotesOpen: !previousState.operatorNotesOpen }))}
          onChangeNotes={(value) => patch({ operatorNotes: value })}
        />
      </div>
    </div>
  );
}
