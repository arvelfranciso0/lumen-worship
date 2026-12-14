"use client";

import { useState } from "react";
import { cx } from "../cx";
import type { Section } from "../data";
import { RibbonButton, RibbonGroup, RibbonStack } from "../workspace/RibbonParts";
import { hasChords } from "../song/chords";
import { chordSheetLine, chordSheetText, transposeSections, withoutChords } from "../song/chordSheet";
import { sectionsToText } from "../song/songImport";
import { transposeKey } from "../song/transpose";
import type { UseLumen } from "../useLumen";

export type ChordEdits = {
  title: string;
  songKey: string;
  sections: Section[];
  setSongKey: (value: string) => void;
  setLyricsText: (value: string) => void;
};

const songHasChords = (sections: Section[]) => sections.some((section) => hasChords(section.lineChords));

// Chords: move the song to another key, copy a chord sheet for the band, or take the chords out.
export function SongChordsRibbon({ lumen, edits }: { lumen: UseLumen; edits: ChordEdits }) {
  const [copied, setCopied] = useState(false);
  const withChords = songHasChords(edits.sections);
  const canTranspose = withChords || transposeKey(edits.songKey, 1) !== edits.songKey;

  const transpose = (semitones: number) => {
    edits.setLyricsText(sectionsToText(transposeSections(edits.sections, semitones)));
    edits.setSongKey(transposeKey(edits.songKey, semitones));
  };

  const copySheet = async () => {
    await navigator.clipboard.writeText(chordSheetText(edits.title, edits.songKey, edits.sections));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const removeChords = () => lumen.askConfirm({
    title: "Remove every chord?",
    body: "The words stay as they are. Nothing changes in your library until you save the song.",
    confirmLabel: "Remove chords", danger: true,
    onConfirm: () => edits.setLyricsText(sectionsToText(withoutChords(edits.sections))),
  });

  return (
    <>
      <RibbonGroup label="Transpose">
        <RibbonButton large label="Key down" disabled={!canTranspose} onClick={() => transpose(-1)} title="Every chord and the key go down a half step" icon={<span className="text-[18px]">♭</span>} />
        <div className="flex-none w-16 flex flex-col items-center justify-center">
          <span className="text-[10.5px] text-faint">Key</span>
          <span className="text-[17px] font-semibold text-text">{edits.songKey || "—"}</span>
        </div>
        <RibbonButton large label="Key up" disabled={!canTranspose} onClick={() => transpose(1)} title="Every chord and the key go up a half step" icon={<span className="text-[18px]">♯</span>} />
      </RibbonGroup>
      <RibbonGroup label="Chord sheet">
        <RibbonStack>
          <RibbonButton label={copied ? "Copied" : "Copy chord sheet"} disabled={!withChords} onClick={copySheet} title="Copies the song with chords above the words, to paste in a message to the band" />
          <RibbonButton label="Remove chords" disabled={!withChords} onClick={removeChords} />
        </RibbonStack>
      </RibbonGroup>
      <RibbonGroup label="How to add chords">
        <div className="w-72 text-[11.5px] leading-snug text-muted">
          In Lyrics, put a chord in brackets before its word, like <code>[G]Amazing [C]grace</code>, or paste a chord sheet with the chords above the words.
          Only the band sees chords.
        </div>
      </RibbonGroup>
    </>
  );
}

// The song as the band reads it: chords above the words, section by section.
export function SongChordSheet({ sections, onGoToLyrics }: { sections: Section[]; onGoToLyrics: () => void }) {
  if (!songHasChords(sections)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="text-[15px] font-semibold text-text">No chords yet</div>
        <div className="max-w-md text-[12.5px] leading-normal text-muted">
          Type them in Lyrics in brackets, like <code>[G]Amazing [C]grace</code>, or paste a chord sheet with the chords on the line above the words.
        </div>
        <button onClick={onGoToLyrics} className="h-8 px-3.5 rounded-2 border border-border bg-panel text-[12.5px] text-text cursor-pointer hover:border-accent hover:text-accent">
          Go to Lyrics
        </button>
      </div>
    );
  }
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-3xl mx-auto p-[24px_32px] flex flex-col gap-4">
        {sections.map((section, slideIndex) => {
          const startsSection = slideIndex === 0 || sections[slideIndex - 1].label !== section.label;
          return (
            <section key={slideIndex} aria-label={section.label} className={cx(!startsSection && "-mt-1")}>
              {startsSection && <h3 className="m-0 mb-1.5 text-[11px] font-semibold tracking-[.06em] uppercase text-accent">{section.label}</h3>}
              <div className="font-mono text-[13.5px] leading-[1.35] whitespace-pre">
                {section.lines.map((words, lineIndex) => {
                  const sheetLine = chordSheetLine(words, section.lineChords?.[lineIndex]);
                  return (
                    <div key={lineIndex} className="mb-1">
                      {sheetLine.chords && <div className="text-accent font-semibold">{sheetLine.chords}</div>}
                      <div className="text-text">{words || " "}</div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
