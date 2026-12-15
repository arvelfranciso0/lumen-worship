"use client";

import { editedTitleOf, editsOf, hasUnsavedEdits } from "../sermons/sermonEdits";
import { useMemo, useState } from "react";
import { cx } from "../cx";
import { filterSermons, nextSermonName, sermonSubtitle, slidesKey, sortSermons, todayIsoDate } from "../sermons/sermons";
import { SERMON_TEMPLATE_LABELS, SERMON_TEMPLATES, sermonTemplateSlides, type SermonTemplate } from "../sermons/sermonTemplates";
import { InteractiveInput } from "../ui/Interactive";
import { ROW_GRID_CLASS, rowCardClass, TemplateSections } from "../workspace/TemplateSections";
import { menuPositionOf, type MenuPosition } from "./ContextMenu";
import { SlidePicture } from "./SlidePicture";
import { TemplatePreview } from "./TemplatePreview";
import { LiveBadge } from "../ui/LiveBadge";
import type { UseLumen } from "../useLumen";
import type { SlideDisplay } from "./useSermonEditor";

// Makes a sermon named "Sermon N" from a template (or one title slide) and opens it in the editor; File → Info renames it.
export function useNewSermon(lumen: UseLumen) {
  const startFrom = (templateId: string | null) => {
    const date = todayIsoDate();
    const sections = sermonTemplateSlides(templateId, { title: "", preacher: "", date, series: "" }, lumen.sermonTextColor);
    const details = { title: nextSermonName(lumen.state.sermons), preacher: "", date, series: "" };
    const sermonId = lumen.saveSermon(null, {
      ...details, sections, slideFit: "fit", templateId: templateId ?? undefined, untouchedKey: slidesKey(sections),
    }, sections.map(() => null));
    lumen.patch({ openSermonId: sermonId, sermonSlideIndex: 0, sermonRibbonTab: "home", sidebarDrawerOpen: false });
  };
  return { start: () => startFrom(null), startFrom };
}

const PREVIEW_DETAILS = { title: "", preacher: "Pastor's name", date: "", series: "" };

const SECTIONS = SERMON_TEMPLATE_LABELS.map((label) => ({ label, items: SERMON_TEMPLATES.filter((template) => template.label === label) }));

// Home's row: the first template of each label.
const HOME_ROW = SECTIONS.map((section) => section.items[0]).filter(Boolean);

const CARD_CLASS = "group flex-col gap-1.5 text-left cursor-pointer bg-transparent border-none p-0 min-w-0";

// One template's card, shown by its first slide.
function TemplateCard({ lumen, display, template, onOpen, active, className }: {
  lumen: UseLumen; display: SlideDisplay; template: SermonTemplate; onOpen: (templateId: string) => void; active: boolean; className: string;
}) {
  const slides = useMemo(() => template.build({ ...PREVIEW_DETAILS, title: template.name, series: template.name }), [template]);
  return (
    <button onClick={() => onOpen(template.id)} title={template.description} aria-current={active || undefined} className={cx(CARD_CLASS, className)}>
      <div className={cx("rounded-1.5 overflow-hidden border", active ? "border-accent ring-2 ring-accent" : "border-border group-hover:border-accent")}>
        <SlidePicture lumen={lumen} display={display} section={slides[0]} slideFit="fit" className="w-full" />
      </div>
      <div className="min-w-0">
        <div className="text-[12.5px] font-semibold truncate">{template.name}</div>
        <div className="text-[11px] text-muted truncate">{slides.length} slides</div>
      </div>
    </button>
  );
}

// A blank sermon and the templates, each shown by its first slide: grouped by label, or in a single row with `oneRow`.
// A template opens a preview first, whose button calls onPick.
export function TemplateGallery({ lumen, display, onPick, oneRow, activeId, useLabel = "Use this template" }: {
  lumen: UseLumen;
  display: SlideDisplay;
  onPick: (templateId: string | null) => void;
  oneRow?: boolean;
  // The template the open sermon uses, marked; "blank" for a blank sermon.
  activeId?: string;
  useLabel?: string;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = previewId && (
    <TemplatePreview
      lumen={lumen}
      display={display}
      templates={SERMON_TEMPLATES}
      templateId={previewId}
      onShow={setPreviewId}
      onUse={(templateId) => { setPreviewId(null); onPick(templateId); }}
      onClose={() => setPreviewId(null)}
      useLabel={useLabel}
    />
  );
  const blankCard = (className: string) => (
    <button key="blank" onClick={() => onPick(null)} title="A sermon with one title slide" aria-current={activeId === "blank" || undefined} className={cx(CARD_CLASS, className)}>
      <div
        className={cx(
          "w-full rounded-1.5 border bg-panel2 flex items-center justify-center text-[34px] font-light text-accent",
          activeId === "blank" ? "border-accent ring-2 ring-accent" : "border-border group-hover:border-accent"
        )}
        style={{ aspectRatio: lumen.outputAspectRatio }}
      >
        +
      </div>
      <div className="text-[12.5px] font-semibold truncate">Blank sermon</div>
    </button>
  );
  const card = (template: SermonTemplate, className: string) => (
    <TemplateCard key={template.id} lumen={lumen} display={display} template={template} onOpen={setPreviewId} active={activeId === template.id} className={className} />
  );
  if (oneRow) {
    return (
      <div className="@container">
        <div className={ROW_GRID_CLASS}>
          {blankCard(rowCardClass(0))}
          {HOME_ROW.map((template, templateIndex) => card(template, rowCardClass(templateIndex + 1)))}
        </div>
        {preview}
      </div>
    );
  }
  return (
    <>
      <TemplateSections ariaLabel="Sermon templates" sections={SECTIONS} leading={blankCard} renderCard={card} />
      {preview}
    </>
  );
}

// Opens a sermon's menu (Open, Rename…, Export…, Delete…) at a point on screen.
export type SermonMenuRequest = (sermonId: string, position: MenuPosition) => void;

// The "⋯" button that opens a sermon's menu under itself.
export function SermonMoreButton({ title, onMenu, className }: { title: string; onMenu: (position: MenuPosition) => void; className?: string }) {
  return (
    <button
      aria-label={"More options for " + title}
      title="More options"
      aria-haspopup="menu"
      onClick={(clickEvent) => {
        const rect = clickEvent.currentTarget.getBoundingClientRect();
        onMenu({ x: rect.left, y: rect.bottom + 4 });
      }}
      className={cx("w-8 h-8 flex-none flex items-center justify-center rounded-1.5 border-none bg-transparent text-[16px] leading-none text-faint cursor-pointer group-hover:text-muted hover:bg-panel2 hover:text-text", className)}
    >
      ⋯
    </button>
  );
}

// Right-clicking opens the sermon's menu where the pointer is.
export const sermonMenuOnRightClick = (sermonId: string, onMenu: SermonMenuRequest) => (mouseEvent: React.MouseEvent) => {
  mouseEvent.preventDefault();
  onMenu(sermonId, menuPositionOf(mouseEvent));
};

// Every sermon as a card, with a search box; picking one opens it, and right-click or "⋯" opens its menu.
export function SermonGrid({ lumen, display, onOpen, onMenu }: { lumen: UseLumen; display: SlideDisplay; onOpen: (sermonId: string) => void; onMenu: SermonMenuRequest }) {
  const { state, patch } = lumen;
  const visibleSermons = useMemo(() => filterSermons(sortSermons(state.sermons), state.sermonQuery), [state.sermons, state.sermonQuery]);

  if (state.sermons.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 text-center py-16 text-muted">
        <div className="text-[14px] font-semibold text-text">No sermons yet</div>
        <div className="text-[12.5px] max-w-sm leading-normal">Make slides for a sermon once, then show them here or add them to any lineup.</div>
      </div>
    );
  }
  return (
    <>
      <InteractiveInput
        value={state.sermonQuery}
        onChange={(changeEvent) => patch({ sermonQuery: changeEvent.target.value })}
        placeholder="Search title, preacher, series, or text"
        aria-label="Search sermons"
        className="h-9 max-w-md px-3 rounded-2.25 border border-border bg-panel text-[13px] outline-none focus:border-accent"
      />
      {visibleSermons.length === 0 ? (
        <div className="flex flex-col items-center gap-2 text-center py-16 text-muted">
          <div className="text-[13px] font-semibold text-text">No sermons found</div>
          <button onClick={() => patch({ sermonQuery: "" })} className="mt-1 h-7.5 px-3 rounded-2 border border-border bg-panel text-[12px] text-muted cursor-pointer hover:text-text">
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {visibleSermons.map((sermon) => {
            const subtitle = sermonSubtitle(sermon);
            const slideCount = sermon.sections.length;
            const live = lumen.isPresenting && state.mode === "songs" && state.songId === sermon.id;
            const title = editedTitleOf(state.sermonEdits, sermon) || "Untitled sermon";
            return (
              <div key={sermon.id} className="group relative" onContextMenu={sermonMenuOnRightClick(sermon.id, onMenu)}>
                <button
                  onClick={() => onOpen(sermon.id)}
                  title={"Open " + title}
                  className="w-full flex flex-col gap-2 p-2 rounded-3 border border-border bg-panel text-left cursor-pointer hover:border-accent hover:shadow-app"
                >
                  <div className="relative rounded-1.5 overflow-hidden">
                    {sermon.sections[0] && <SlidePicture lumen={lumen} display={display} section={sermon.sections[0]} slideFit={sermon.slideFit ?? "fit"} className="w-full" />}
                    {live && <LiveBadge className="absolute top-1.5 right-1.5" />}
                  </div>
                  <div className="px-1 pr-9 min-w-0">
                    <div className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                      <span className="truncate">{title}</span>
                      {hasUnsavedEdits(editsOf(state.sermonEdits, sermon)) && <span className="flex-none px-1.5 rounded-1 bg-warn/20 text-warn text-[9.5px] font-bold uppercase tracking-[.06em] leading-4">Unsaved</span>}
                    </div>
                    <div className="text-[11.5px] text-muted truncate">
                      {[subtitle, slideCount === 1 ? "1 slide" : slideCount + " slides"].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                </button>
                <SermonMoreButton title={title} onMenu={(position) => onMenu(sermon.id, position)} className="absolute right-2 bottom-2.5" />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
