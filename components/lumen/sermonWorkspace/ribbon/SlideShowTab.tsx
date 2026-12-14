"use client";

import { getElectronDisplay } from "../../electron-bridges/electronDisplay";
import type { VideoPlayback } from "../../data";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { RibbonButton, RibbonGroup, RibbonStack } from "../../workspace/RibbonParts";
import { LoopIcon, PresentHereIcon, PresentIcon, ScreenIcon, ScreenOffIcon, SoundIcon, StageIcon } from "../../workspace/ribbonIcons";

// Puts the sermon on the live output at a slide, saving any edits first.
export function showSermonLive(lumen: UseLumen, editor: SermonEditor, slideIndex: number) {
  editor.flush();
  lumen.patch({
    mode: "songs", songId: editor.documentId, liveEntryId: null, liveLineupId: null, idx: slideIndex, reveal: { key: "", step: 0 },
  });
}

// Starts the show at a slide, like F5 and Shift+F5 in PowerPoint.
export function presentSermon(lumen: UseLumen, editor: SermonEditor, slideIndex: number) {
  showSermonLive(lumen, editor, slideIndex);
  if (!lumen.isPresenting && lumen.state.presentCountdown === null) lumen.startPresenting();
}

// Slide Show: present from the start or from this slide, send a slide live, set up screens, and blank the screen.
export function SlideShowTab({ lumen, editor }: { lumen: UseLumen; editor: SermonEditor }) {
  const { state, patch, isPresenting, stopPresenting } = lumen;
  const desktop = !!getElectronDisplay();
  const present = (slideIndex: number) => presentSermon(lumen, editor, slideIndex);
  const openScreens = (screensView: "audience" | "overview") => patch({ screensTabOpen: true, phonesTabOpen: false, mediaTabOpen: false, screensView });

  return (
    <>
      <RibbonGroup label="Start Slide Show">
        <RibbonButton large icon={<PresentIcon />} label="From Beginning" onClick={() => present(0)} title="Present this sermon from its first slide (F5)" />
        <RibbonButton large icon={<PresentHereIcon />} label="From Current Slide" onClick={() => present(editor.slideIndex)} title="Present this sermon from the selected slide (Shift+F5)" />
        {isPresenting && <RibbonButton large icon={<ScreenOffIcon />} label="End Show" onClick={stopPresenting} />}
      </RibbonGroup>

      <RibbonGroup label="Live">
        <RibbonButton
          large
          icon={<ScreenIcon />}
          label="Show This Slide"
          onClick={() => showSermonLive(lumen, editor, editor.slideIndex)}
          title="Put this slide on the live output without starting the show"
        />
      </RibbonGroup>

      {desktop && (
        <RibbonGroup label="Set Up">
          <RibbonButton large icon={<ScreenIcon />} label="Audience Screen" onClick={() => openScreens("audience")} title="Choose which monitors show the slides" />
          <RibbonButton large icon={<StageIcon />} label="Stage Screens" onClick={() => openScreens("overview")} title="Set up screens for the team" />
        </RibbonGroup>
      )}

      <RibbonGroup label="Screen">
        <RibbonStack>
          <RibbonButton
            label="Blank (B)"
            active={state.blank}
            onClick={() => patch((previousState) => ({ blank: !previousState.blank, black: false }))}
            title="Hide the words, keep the background"
          />
          <RibbonButton
            label="Black (Shift+B)"
            active={state.black}
            onClick={() => patch((previousState) => ({ black: !previousState.black, blank: false }))}
            title="Turn the audience screen black"
          />
        </RibbonStack>
      </RibbonGroup>
    </>
  );
}

// Playback, shown for a slide with a video: play it once or on a loop, with or without sound.
export function PlaybackTab({ editor }: { editor: SermonEditor }) {
  const playback = editor.section?.videoPlayback ?? { loop: false, sound: true };
  const set = (change: Partial<VideoPlayback>) => editor.updateSection((previous) => ({
    ...previous, videoPlayback: { loop: false, sound: true, ...previous.videoPlayback, ...change },
  }));
  return (
    <>
      <RibbonGroup label="Video Options">
        <RibbonButton large icon={<LoopIcon />} label={playback.loop ? "Loop" : "Play Once"} active={playback.loop} onClick={() => set({ loop: !playback.loop })}
          title={playback.loop ? "Plays over and over" : "Plays once, then holds the last frame"} />
        <RibbonButton large icon={<SoundIcon />} label={playback.sound ? "Sound On" : "Muted"} active={playback.sound} onClick={() => set({ sound: !playback.sound })}
          title="Sound plays on the audience screen only" />
      </RibbonGroup>
    </>
  );
}
