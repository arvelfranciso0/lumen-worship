"use client";

import type { RefObject } from "react";
import { downloadSampleSongFile } from "../modals/sampleSongFile";
import { ImportIcon } from "../ui/icons";
import { RibbonButton, RibbonGroup, RibbonStack } from "../workspace/RibbonParts";
import { NewSlideIcon } from "../workspace/ribbonIcons";

const SECTION_NAMES = ["Verse", "Chorus", "Pre-Chorus", "Bridge", "Tag", "Intro", "Outro"];

// The next number for a section that's usually numbered, like "Verse 3".
function nextSectionLabel(name: string, lyricsText: string): string {
  if (name !== "Verse") return name;
  const numbers = [...lyricsText.matchAll(/^\s*\[?Verse\s+(\d+)/gim)].map((match) => Number(match[1]));
  return "Verse " + ((numbers.length ? Math.max(...numbers) : 0) + 1);
}

// Lyrics: fill the song in from a text file, and add section names or new slides where the cursor is.
export function SongLyricsRibbon({ fileRef, onFile, lyricsText, setLyricsText, textareaRef }: {
  fileRef: RefObject<HTMLInputElement | null>;
  onFile: (file: File | undefined) => void;
  lyricsText: string;
  setLyricsText: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}) {
  // Puts text in at the cursor on lines of its own, then leaves the cursor after it.
  const insertBlock = (block: string) => {
    const textarea = textareaRef.current;
    const at = textarea ? textarea.selectionEnd : lyricsText.length;
    const before = lyricsText.slice(0, at).replace(/\s+$/, "");
    const after = lyricsText.slice(at).replace(/^[^\S\n]*\n?/, "");
    const inserted = (before ? before + "\n\n" : "") + block;
    setLyricsText(inserted + (after ? "\n" + after : ""));
    requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(inserted.length, inserted.length);
    });
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".txt,text/plain"
        onChange={(changeEvent) => { onFile(changeEvent.target.files?.[0]); changeEvent.target.value = ""; }}
        className="hidden"
      />
      <RibbonGroup label="Import">
        <RibbonButton
          large
          label="From .txt file"
          icon={<ImportIcon className="w-6 h-6" />}
          onClick={() => fileRef.current?.click()}
          title="Fills in the song from a text file. Start it with Title:, Artist:, Key:, BPM:, Category:, Tags: or CCLI: lines; everything after the first blank line is the lyrics."
        />
        <RibbonStack>
          <RibbonButton label="Download sample" onClick={downloadSampleSongFile} title="A .txt file showing the layout Lumen reads" />
        </RibbonStack>
      </RibbonGroup>
      <RibbonGroup label="Insert">
        <RibbonButton
          large
          label="New Slide"
          icon={<NewSlideIcon />}
          onClick={() => insertBlock("")}
          title="A blank line starts a new slide"
        />
        <div className="grid grid-cols-4 gap-x-0.5 gap-y-0.5 content-center">
          {SECTION_NAMES.map((name) => (
            <RibbonButton
              key={name}
              label={name}
              onClick={() => insertBlock(nextSectionLabel(name, lyricsText) + "\n")}
              title={"Starts a " + name.toLowerCase() + " here"}
            />
          ))}
        </div>
      </RibbonGroup>
    </>
  );
}
