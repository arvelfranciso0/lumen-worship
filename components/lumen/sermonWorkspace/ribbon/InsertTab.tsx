"use client";

import { useRef, useState } from "react";
import { SLIDE_IMPORT_ACCEPT } from "../../sermons/slideImport";
import { toggleBlankInEditedBox } from "../SlideCanvas";
import type { SlideImport } from "../useSlideImport";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { NewSlideMenu } from "./HomeTab";
import { RibbonButton, RibbonGroup, RibbonMenu } from "./RibbonParts";
import { BibleIcon, BlankWordIcon, NewSlideIcon, PictureIcon, TextBoxIcon, VideoIcon } from "./ribbonIcons";

// A hidden file picker opened by a ribbon button.
function useFilePicker(accept: string, multiple: boolean, onPick: (files: File[]) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={accept}
      multiple={multiple}
      className="hidden"
      aria-hidden="true"
      tabIndex={-1}
      onChange={(changeEvent) => {
        onPick([...(changeEvent.target.files ?? [])]);
        changeEvent.target.value = "";
      }}
    />
  );
  return { open: () => inputRef.current?.click(), input };
}

function BibleVersesMenu({ lumen, slideImport }: { lumen: UseLumen; slideImport: SlideImport }) {
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  return (
    <RibbonMenu large icon={<BibleIcon />} label="Bible Verses" panelClassName="w-80 p-3 gap-2">
      {(close) => {
        const add = () => {
          const problem = slideImport.addVerses(reference);
          if (problem) { setError(problem); return; }
          setReference("");
          setError("");
          close();
        };
        return slideImport.hasBible ? (
          <>
            <div className="text-[12.5px] font-semibold text-text">Add Bible verses</div>
            <div className="flex gap-2">
              <input
                autoFocus
                value={reference}
                onChange={(changeEvent) => { setReference(changeEvent.target.value); setError(""); }}
                onKeyDown={(keyEvent) => { keyEvent.stopPropagation(); if (keyEvent.key === "Enter") add(); }}
                placeholder={"e.g. John 3:16-18 (" + lumen.shortTransLabel(lumen.state.trans) + ")"}
                aria-label="Bible reference"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-2 border border-border bg-panel2 text-[12.5px] text-text outline-none focus:border-accent"
              />
              <button
                onClick={add}
                disabled={!reference.trim()}
                className="h-8 px-3 rounded-2 border-none bg-accent text-white text-[12.5px] font-semibold disabled:opacity-40 not-disabled:cursor-pointer"
              >
                Add
              </button>
            </div>
            <div className={error ? "text-[12px] text-danger" : "text-[11.5px] text-faint"}>
              {error || "Adds one slide per verse after this slide, with the reference underneath."}
            </div>
          </>
        ) : (
          <div className="text-[12px] text-muted p-1">Import a Bible translation first (Bible tab → Get more translations).</div>
        );
      }}
    </RibbonMenu>
  );
}

// Insert: slides, text boxes and blanks, pictures and designed pages, videos, and Bible verses.
export function InsertTab({ lumen, editor, slideImport }: { lumen: UseLumen; editor: SermonEditor; slideImport: SlideImport }) {
  const busy = !!slideImport.progress;
  const designedPicker = useFilePicker(SLIDE_IMPORT_ACCEPT, true, (files) => slideImport.importDesignedSlides(files));
  const picturePicker = useFilePicker("image/png,image/jpeg,image/webp,image/gif", false, (files) => slideImport.setSlidePicture(files));
  const videoPicker = useFilePicker("video/mp4,video/webm", false, (files) => slideImport.setSlidePicture(files));

  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideMenu editor={editor} />
        <RibbonButton
          large
          icon={<NewSlideIcon />}
          label={busy ? "Importing " + slideImport.progress!.done + " / " + slideImport.progress!.total : "Designed Slides"}
          disabled={busy}
          onClick={designedPicker.open}
          title="From Canva or PowerPoint: download as PNG, JPG or MP4 (or the ZIP Canva gives you). Each page becomes a slide."
        />
        {designedPicker.input}
      </RibbonGroup>

      <RibbonGroup label="Text">
        <RibbonButton large icon={<TextBoxIcon />} label="Text Box" onClick={() => editor.addTextBox()} title="Add a text box to this slide" />
        <RibbonButton
          large
          keepFocus
          icon={<BlankWordIcon />}
          label="Fill-in Blank"
          disabled={!editor.editingBoxId}
          onClick={() => toggleBlankInEditedBox(editor)}
          title={editor.editingBoxId
            ? "Hides the selected word behind a line until Next fills it in. Select a blank to undo it."
            : "Double-click a text box and select a word first (or type [[word]])"}
        />
      </RibbonGroup>

      <RibbonGroup label="Images">
        <RibbonButton large icon={<PictureIcon />} label="Picture" disabled={busy} onClick={picturePicker.open} title="Show a picture behind this slide" />
        {picturePicker.input}
      </RibbonGroup>

      <RibbonGroup label="Media">
        <RibbonButton large icon={<VideoIcon />} label="Video" disabled={busy} onClick={videoPicker.open} title="Play a video behind this slide; the Playback tab sets loop and sound" />
        {videoPicker.input}
      </RibbonGroup>

      <RibbonGroup label="Bible">
        <BibleVersesMenu lumen={lumen} slideImport={slideImport} />
      </RibbonGroup>
    </>
  );
}
