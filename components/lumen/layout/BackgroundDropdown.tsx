"use client";

import { sameGroupSlides } from "../song/slideGrouping";
import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import type { UseLumen } from "../useLumen";
import { BackgroundMenu, REPLACE_PAGES_BODY, replacesImportedPages } from "../workspace/BackgroundMenu";

// The toolbar's quick background change: in a song it picks for the current slide, then Apply to All, to the slide's
// group (by the slides grid's grouping) or to Remaining; in the Bible it picks for every verse.
export function BackgroundDropdown({ lumen }: { lumen: UseLumen }) {
  const {
    state, patch, bible, song, idx, slides, view, pickableLooks, allLooks, viewLook: look, sermonDefaultLook, setSlideLooks, askConfirm,
  } = lumen;
  // In a preview, the current slide is the one it was opened at.
  const slideCount = slides.length;
  const shownIndex = view ? view.slideIndex ?? 0 : idx;
  const slideIndex = Math.min(Math.max(shownIndex, 0), Math.max(slideCount - 1, 0));
  const lookId = song.sections[slideIndex]?.lookId;

  const group = sameGroupSlides(song.sections, slideIndex, state.slideGrouping);

  // Gives this slide's background to these slides, asking first when that replaces imported pages.
  const applyTo = (indexes: number[], confirmLabel: string) => {
    const apply = () => setSlideLooks(indexes, lookId);
    if (!replacesImportedPages(indexes.map((index) => song.sections[index]), lookId, allLooks)) { apply(); return; }
    askConfirm({ title: "Replace imported pages?", body: REPLACE_PAGES_BODY, confirmLabel, danger: true, onConfirm: apply });
  };
  const indexesFrom = (fromIndex: number) => song.sections.map((_section, sectionIndex) => sectionIndex).filter((sectionIndex) => sectionIndex >= fromIndex);

  if (bible) {
    return (
      <ToolbarDropdown label="Background" title="Change the background behind every verse" panelClassName="w-[420px] p-0 gap-0 overflow-hidden">
        {(close) => (
          <BackgroundMenu
            looks={pickableLooks}
            activeId={state.bibleLookId ?? undefined}
            defaultLook={sermonDefaultLook}
            onPick={(nextLookId) => patch({ bibleLookId: nextLookId ?? null })}
            close={close}
          />
        )}
      </ToolbarDropdown>
    );
  }

  return (
    <ToolbarDropdown label="Background" title="Change the background of the current slide" panelClassName="w-[420px] p-0 gap-0 overflow-hidden">
      {(close) => (
        <BackgroundMenu
          looks={pickableLooks}
          activeId={lookId}
          defaultLook={look}
          onPick={(nextLookId) => setSlideLooks([slideIndex], nextLookId)}
          actions={{
            applyToAll: () => applyTo(indexesFrom(0), "Apply to all"),
            group: group.label ? { label: group.label, count: group.indexes.length, apply: () => applyTo(group.indexes, "Apply to " + group.label) } : undefined,
            applyToRemaining: () => applyTo(indexesFrom(slideIndex), "Apply to remaining"),
            noneRemaining: slideIndex >= slideCount - 1,
          }}
          close={close}
        />
      )}
    </ToolbarDropdown>
  );
}
