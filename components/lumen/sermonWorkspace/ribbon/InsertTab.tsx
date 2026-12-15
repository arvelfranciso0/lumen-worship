"use client";

import { useRef } from "react";
import { SLIDE_IMPORT_ACCEPT } from "../../sermons/slideImport";
import { toggleBlankInEditedBox } from "../SlideCanvas";
import type { SlideImport } from "../useSlideImport";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { BackgroundGroup } from "./BackgroundGroup";
import { BibleVersesMenu } from "./BibleVersesMenu";
import { NewSlideMenu } from "./HomeTab";
import { TableMenu } from "./TableMenu";
import { RibbonButton, RibbonGroup } from "../../workspace/RibbonParts";
import { BlankWordIcon, NewSlideIcon, PictureIcon, TextBoxIcon, VideoIcon } from "../../workspace/ribbonIcons";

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

// Insert: slides, tables (sermons only), text boxes and blanks, backgrounds, pictures and designed pages, videos on the slide, and Bible verses.
export function InsertTab({ lumen, editor, slideImport, tables = false, templateId }: {
  lumen: UseLumen; editor: SermonEditor; slideImport: SlideImport; tables?: boolean; templateId?: string;
}) {
  const busy = !!slideImport.progress;
  const designedPicker = useFilePicker(SLIDE_IMPORT_ACCEPT, true, (files) => slideImport.importDesignedSlides(files));
  const placedPicturePicker = useFilePicker("image/png,image/jpeg,image/webp,image/gif", false, (files) => slideImport.insertPicture(files));
  const placedVideoPicker = useFilePicker("video/mp4,video/webm", false, (files) => slideImport.insertVideo(files));

  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideMenu lumen={lumen} editor={editor} templateId={templateId} />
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

      {tables && (
        <RibbonGroup label="Tables">
          <TableMenu editor={editor} />
        </RibbonGroup>
      )}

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

      <BackgroundGroup lumen={lumen} editor={editor} />

      <RibbonGroup label="Images">
        <RibbonButton
          large
          icon={<PictureIcon />}
          label="Picture"
          disabled={busy}
          onClick={placedPicturePicker.open}
          title="Place a picture on this slide; move, resize and rotate it like a shape"
        />
        {placedPicturePicker.input}
      </RibbonGroup>

      <RibbonGroup label="Media">
        <RibbonButton
          large
          icon={<VideoIcon />}
          label="Video"
          disabled={busy}
          onClick={placedVideoPicker.open}
          title="Place a video on this slide; move and resize it like a picture, and set loop and sound in Playback"
        />
        {placedVideoPicker.input}
      </RibbonGroup>

      <RibbonGroup label="Bible">
        <BibleVersesMenu lumen={lumen} slideImport={slideImport} />
      </RibbonGroup>
    </>
  );
}
