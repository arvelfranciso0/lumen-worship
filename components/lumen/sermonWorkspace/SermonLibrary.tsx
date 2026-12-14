"use client";

import { useMemo, useState } from "react";
import { cx } from "../cx";
import { filterSermons, sermonSubtitle, sortSermons } from "../sermons/sermons";
import { SERMON_TEMPLATES, sermonTemplateSlides } from "../sermons/sermonTemplates";
import { InteractiveInput } from "../ui/Interactive";
import { menuPositionOf, type MenuPosition } from "./ContextMenu";
import { SermonInfoDialog, todayIsoDate } from "./SermonInfoDialog";
import { SlidePicture } from "./SlidePicture";
import type { UseLumen } from "../useLumen";
import type { SlideDisplay } from "./useSermonEditor";

// Asks for the sermon's details, makes it from a template (or one title slide) and opens it in the editor.
export function useNewSermon(lumen: UseLumen) {
  const [templateId, setTemplateId] = useState<string | null | undefined>(undefined);
  const element = templateId !== undefined ? (
    <SermonInfoDialog
      creating
      initial={{ title: "", preacher: "", date: todayIsoDate(), series: "" }}
      onCancel={() => setTemplateId(undefined)}
      onDone={(details) => {
        const sections = sermonTemplateSlides(templateId, details, lumen.sermonTextColor);
        const sermonId = lumen.saveSermon(null, { ...details, sections, slideFit: "fit" }, [null]);
        lumen.patch({ openSermonId: sermonId, sermonSlideIndex: 0, sermonRibbonTab: "home", sidebarDrawerOpen: false });
        setTemplateId(undefined);
      }}
    />
  ) : null;
  return { start: () => setTemplateId(null), startFrom: (template: string | null) => setTemplateId(template), element };
}

const PREVIEW_DETAILS = { title: "", preacher: "Pastor's name", date: "", series: "" };

// In one row, the cards after the third show only once the row is wide enough for them.
const ROW_CARD_CLASSES = ["", "", "", "hidden @min-[560px]:flex", "hidden @min-[720px]:flex", "hidden @min-[880px]:flex", "hidden @min-[1040px]:flex"];
const ROW_GRID_CLASS = "grid-cols-3 @min-[560px]:grid-cols-4 @min-[720px]:grid-cols-5 @min-[880px]:grid-cols-6 @min-[1040px]:grid-cols-7";

// A blank sermon and the Sunday service templates, each shown by its first slide; `oneRow` keeps them to a single row.
export function TemplateGallery({ lumen, display, onPick, oneRow }: {
  lumen: UseLumen;
  display: SlideDisplay;
  onPick: (templateId: string | null) => void;
  oneRow?: boolean;
}) {
  const previews = useMemo(() => SERMON_TEMPLATES.map((template) => ({
    template, slides: template.build({ ...PREVIEW_DETAILS, title: template.name, series: template.name }),
  })), []);
  const cardClass = (cardIndex: number) => cx("group flex-col gap-1.5 text-left cursor-pointer bg-transparent border-none p-0 min-w-0", oneRow ? ROW_CARD_CLASSES[cardIndex] || "flex" : "flex");
  return (
    <div className={cx(oneRow && "@container")}>
      <div className={cx("grid gap-3", oneRow ? ROW_GRID_CLASS : "grid-cols-[repeat(auto-fill,minmax(150px,1fr))]")}>
        <button onClick={() => onPick(null)} title="A sermon with one title slide" className={cardClass(0)}>
          <div className="w-full rounded-1.5 border border-border bg-panel2 flex items-center justify-center text-[34px] font-light text-accent group-hover:border-accent" style={{ aspectRatio: lumen.outputAspectRatio }}>
            +
          </div>
          <div className="text-[12.5px] font-semibold truncate">Blank sermon</div>
        </button>
        {previews.map(({ template, slides }, templateIndex) => (
          <button key={template.id} onClick={() => onPick(template.id)} title={template.description} className={cardClass(templateIndex + 1)}>
            <div className="rounded-1.5 overflow-hidden border border-border group-hover:border-accent">
              <SlidePicture lumen={lumen} display={display} section={slides[0]} slideFit="fit" className="w-full" />
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold truncate">{template.name}</div>
              <div className="text-[11px] text-muted truncate">{slides.length} slides</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// Opens a sermon's menu (Open, Export…, Delete…) at a point on screen.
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
            const live = state.mode === "songs" && state.songId === sermon.id;
            const title = sermon.title || "Untitled sermon";
            return (
              <div key={sermon.id} className="group relative" onContextMenu={sermonMenuOnRightClick(sermon.id, onMenu)}>
                <button
                  onClick={() => onOpen(sermon.id)}
                  title={"Open " + (sermon.title || "sermon")}
                  className="w-full flex flex-col gap-2 p-2 rounded-3 border border-border bg-panel text-left cursor-pointer hover:border-accent hover:shadow-app"
                >
                  <div className="relative rounded-1.5 overflow-hidden">
                    {sermon.sections[0] && <SlidePicture lumen={lumen} display={display} section={sermon.sections[0]} slideFit={sermon.slideFit ?? "fit"} className="w-full" />}
                    {live && <span className="absolute top-1.5 right-1.5 px-1.5 rounded-1 bg-danger text-white text-[9.5px] font-bold uppercase tracking-[.06em] leading-4">Live</span>}
                  </div>
                  <div className="px-1 pr-9 min-w-0">
                    <div className="text-[13.5px] font-semibold truncate">{title}</div>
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
