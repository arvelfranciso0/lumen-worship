"use client";

import { useMemo, useState, type ReactNode } from "react";
import { cx } from "../cx";
import type { SermonTemplate } from "../sermons/sermonTemplates";
import { TemplatePreviewFrame } from "../workspace/TemplatePreviewFrame";
import { SlidePicture } from "./SlidePicture";
import type { SlideDisplay } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

const PREVIEW_DETAILS = { title: "", preacher: "Pastor's name", date: "", series: "" };

// One template's slides: a large picture of the one picked and a row of all of them.
function TemplateSlides({ lumen, display, slides }: { lumen: UseLumen; display: SlideDisplay; slides: ReturnType<SermonTemplate["build"]> }) {
  const [shownIndex, setShownIndex] = useState(0);
  return (
    <>
      <div className="overflow-hidden border border-border">
        <SlidePicture lumen={lumen} display={display} section={slides[shownIndex]} slideFit="fit" className="w-full" />
      </div>
      <div role="listbox" aria-label="Template slides" className="flex gap-2 overflow-x-auto pb-1">
        {slides.map((slide, slideIndex) => (
          <button
            key={slideIndex}
            role="option"
            aria-selected={slideIndex === shownIndex}
            aria-label={"Slide " + (slideIndex + 1) + ": " + slide.label}
            onClick={() => setShownIndex(slideIndex)}
            className={cx(
              "w-28 flex-none p-0 overflow-hidden border-2 bg-transparent cursor-pointer",
              slideIndex === shownIndex ? "border-accent" : "border-transparent hover:border-border2"
            )}
          >
            <SlidePicture lumen={lumen} display={display} section={slide} slideFit="fit" className="w-full" />
          </button>
        ))}
      </div>
    </>
  );
}

// Where a template sits among cards that may hold several of them (colors of one design): its name, place and neighbours.
export type TemplatePlace = { name: string; position: number; total: number; previousId?: string; nextId?: string };

// A sermon template's preview: its slides, arrows to the other templates and a button that uses it; children go under the slides.
export function TemplatePreview({ lumen, display, templates, templateId, onShow, onUse, onClose, useLabel, place, children }: {
  lumen: UseLumen;
  place?: TemplatePlace;
  children?: ReactNode;
  display: SlideDisplay;
  templates: SermonTemplate[];
  templateId: string;
  onShow: (templateId: string) => void;
  onUse: (templateId: string) => void;
  onClose: () => void;
  useLabel: string;
}) {
  const index = Math.max(0, templates.findIndex((candidate) => candidate.id === templateId));
  const template = templates[index];
  const slides = useMemo(() => template.build({ ...PREVIEW_DETAILS, title: template.name, series: template.name }), [template]);
  const previousId = place ? place.previousId : templates[index - 1]?.id;
  const nextId = place ? place.nextId : templates[index + 1]?.id;
  return (
    <TemplatePreviewFrame
      name={place?.name ?? template.name}
      label={template.label}
      description={template.description}
      details={slides.length + " slides · " + (place?.position ?? index + 1) + " of " + (place?.total ?? templates.length) + " templates"}
      useLabel={useLabel}
      onUse={() => onUse(template.id)}
      onPrevious={previousId ? () => onShow(previousId) : undefined}
      onNext={nextId ? () => onShow(nextId) : undefined}
      onClose={onClose}
    >
      <TemplateSlides key={template.id} lumen={lumen} display={display} slides={slides} />
      {children}
    </TemplatePreviewFrame>
  );
}
