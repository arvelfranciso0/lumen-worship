"use client";

import type { SermonEditor } from "./useSermonEditor";

// Slide name, reference line and speaker notes for the selected slide, under the canvas.
export function NotesBar({ editor }: { editor: SermonEditor }) {
  const { section, slideIndex, slides } = editor;
  if (!section) return null;
  const set = (change: Partial<typeof section>) => editor.updateSection((previous) => ({ ...previous, ...change }));
  return (
    <div className="flex-none flex flex-col border-t border-border bg-panel">
      <div className="flex items-center gap-2 px-3 pt-1.5 text-[11px] text-faint">
        <span className="flex-none">Slide {slideIndex + 1} of {slides.length}</span>
        <input
          value={section.label}
          onChange={(changeEvent) => set({ label: changeEvent.target.value })}
          placeholder="Slide name (only you see this)"
          aria-label="Slide name"
          className="w-56 h-6 px-1.5 rounded-1.25 border border-transparent bg-transparent text-[11.5px] text-muted outline-none hover:border-border focus:border-accent focus:text-text"
        />
        {section.caption !== undefined && !section.textBoxes && (
          <input
            value={section.caption}
            onChange={(changeEvent) => set({ caption: changeEvent.target.value })}
            placeholder="Reference line under the text"
            aria-label="Reference line"
            className="flex-1 min-w-0 h-6 px-1.5 rounded-1.25 border border-border bg-panel2 text-[11.5px] text-text outline-none focus:border-accent"
          />
        )}
      </div>
      <textarea
        value={section.note ?? ""}
        onChange={(changeEvent) => set({ note: changeEvent.target.value })}
        placeholder="Click to add speaker notes"
        aria-label="Speaker notes"
        rows={3}
        className="w-full px-3 py-1.5 border-none bg-transparent text-[12.5px] leading-normal text-text outline-none resize-none placeholder:text-faint"
      />
    </div>
  );
}
