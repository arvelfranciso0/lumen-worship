"use client";

import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import type { UseLumen } from "../useLumen";
import { BackgroundMenu, REPLACE_PAGES_BODY, replacesImportedPages } from "../workspace/BackgroundMenu";

// The toolbar's quick background change: in a song it picks for the current slide, then Apply to All or Apply to
// Remaining; in the Bible it picks for every verse.
export function BackgroundDropdown({ lumen }: { lumen: UseLumen }) {
  const { state, patch, bible, song, idx, slideCount, pickableLooks, allLooks, look, sermonDefaultLook, setSlideLooks, askConfirm } = lumen;
  const slideIndex = Math.min(Math.max(idx, 0), Math.max(slideCount - 1, 0));
  const lookId = song.sections[slideIndex]?.lookId;

  // Gives this slide's background to the slides from `fromIndex` on, asking first when that replaces imported pages.
  const applyFrom = (fromIndex: number) => {
    const indexes = song.sections.map((_section, sectionIndex) => sectionIndex).filter((sectionIndex) => sectionIndex >= fromIndex);
    const apply = () => setSlideLooks(indexes, lookId);
    if (!replacesImportedPages(song.sections.slice(fromIndex), lookId, allLooks)) { apply(); return; }
    askConfirm({
      title: "Replace imported pages?", body: REPLACE_PAGES_BODY,
      confirmLabel: fromIndex === 0 ? "Apply to all" : "Apply to remaining", danger: true, onConfirm: apply,
    });
  };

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
            applyToAll: () => applyFrom(0),
            applyToRemaining: () => applyFrom(slideIndex),
            noneRemaining: slideIndex >= slideCount - 1,
          }}
          close={close}
        />
      )}
    </ToolbarDropdown>
  );
}
