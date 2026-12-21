"use client";

import { getElectronDisplay } from "../../electron-bridges/electronDisplay";
import { startsAutomatically, type VideoPlayback } from "../../data";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { END_SERMON_TITLE } from "../../presentation/PresentButton";
import { RibbonButton, RibbonGroup, RibbonStack } from "../../workspace/RibbonParts";
import { AddToLineupMenu } from "./AddToLineupMenu";
import { LoopIcon, PresentHereIcon, PresentIcon, ScreenIcon, ScreenOffIcon, SoundIcon, StageIcon } from "../../workspace/ribbonIcons";

// Puts the sermon on the live output at a slide, saving any edits first.
export function showSermonLive(lumen: UseLumen, editor: SermonEditor, slideIndex: number) {
  editor.flush();
  editor.commit?.();
  lumen.goLive({ kind: "song", songId: editor.documentId }, slideIndex);
}

// Starts the show at a slide, like F5 and Shift+F5 in PowerPoint.
export function presentSermon(lumen: UseLumen, editor: SermonEditor, slideIndex: number) {
  showSermonLive(lumen, editor, slideIndex);
  if (!lumen.isPresenting) lumen.startPresenting();
}

// Slide Show: present from the start or from this slide, send a slide live, set up screens, and blank the screen.
export function SlideShowTab({ lumen, editor }: { lumen: UseLumen; editor: SermonEditor }) {
  const { state, patch, isPresenting, stopPresenting, canEndSermon, endSermon, liveTarget } = lumen;
  // Ending belongs to this sermon's show; a song or the Bible on screen is stopped from the live column.
  const showingThisSermon = isPresenting && liveTarget.kind === "song" && liveTarget.songId === editor.documentId;
  const desktop = !!getElectronDisplay();
  const present = (slideIndex: number) => presentSermon(lumen, editor, slideIndex);
  const openScreens = (screensView: "audience" | "overview") => patch({ screensTabOpen: true, phonesTabOpen: false, mediaTabOpen: false, screensView });

  return (
    <>
      <RibbonGroup label="Start Slide Show">
        <RibbonButton large icon={<PresentIcon />} label="From Beginning" onClick={() => present(0)} title="Present this sermon from its first slide (F5)" />
        <RibbonButton large icon={<PresentHereIcon />} label="From Current Slide" onClick={() => present(editor.slideIndex)} title="Present this sermon from the selected slide (Shift+F5)" />
        {showingThisSermon && (canEndSermon
          ? <RibbonButton large icon={<ScreenOffIcon />} label="End Sermon" onClick={endSermon} title={END_SERMON_TITLE} />
          : <RibbonButton large icon={<ScreenOffIcon />} label="End Show" onClick={stopPresenting} title="Stop presenting this sermon (Esc)" />)}
      </RibbonGroup>

      <RibbonGroup label="Service">
        <AddToLineupMenu lumen={lumen} sermonId={editor.documentId} />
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

// Playback, for the selected video on the slide or else the slide's background video: how it starts, play once or loop, and sound.
export function PlaybackTab({ editor }: { editor: SermonEditor }) {
  const videoBox = selectedVideoBox(editor);
  const playback = (videoBox ? videoBox.videoPlayback : editor.section?.videoPlayback) ?? { loop: false, sound: true };
  const set = (change: Partial<VideoPlayback>) => {
    if (videoBox) {
      editor.updateBox(videoBox.id, (box) => ({ ...box, videoPlayback: { loop: false, sound: true, ...box.videoPlayback, ...change } }));
      return;
    }
    const lookId = editor.section?.lookId;
    editor.updateSelectedSections((previous) => (previous.lookId !== lookId ? previous : {
      ...previous, videoPlayback: { loop: false, sound: true, ...previous.videoPlayback, ...change },
    }));
  };
  return (
    <>
      <RibbonGroup label="Video Options">
        <label className="flex flex-col justify-center gap-1 px-1 text-[11.5px] text-muted">
          Start
          <select
            value={startsAutomatically(playback, !!videoBox) ? "auto" : "click"}
            onChange={(changeEvent) => set({ autoStart: changeEvent.target.value === "auto" })}
            title="When Clicked On waits for Play on the live controls, the audience screen or a phone"
            className="w-36 h-6.5 px-1 border border-border bg-panel text-[12px] text-text"
          >
            <option value="click">When Clicked On</option>
            <option value="auto">Automatically</option>
          </select>
        </label>
        <RibbonButton large icon={<LoopIcon />} label={playback.loop ? "Loop" : "Play Once"} active={playback.loop} onClick={() => set({ loop: !playback.loop })}
          title={playback.loop ? "Plays over and over" : "Plays once, then holds the last frame"} />
        <RibbonButton large icon={<SoundIcon />} label={playback.sound ? "Sound On" : "Muted"} active={playback.sound} onClick={() => set({ sound: !playback.sound })}
          title="Sound plays on the audience screen only" />
      </RibbonGroup>
    </>
  );
}

// The one selected box when it's a video placed on the slide.
export function selectedVideoBox(editor: SermonEditor) {
  const box = editor.selectedBoxes.length === 1 ? editor.selectedBox : null;
  return box?.videoPlayback ? box : null;
}
