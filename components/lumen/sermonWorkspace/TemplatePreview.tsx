"use client";

import { useMemo, useState } from "react";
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
      <div className="rounded-2 overflow-hidden border border-border">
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
              "w-28 flex-none p-0 rounded-1.5 overflow-hidden border-2 bg-transparent cursor-pointer",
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

// A sermon template's preview: its slides, arrows to the other templates and a button that uses it.
export function TemplatePreview({ lumen, display, templates, templateId, onShow, onUse, onClose, useLabel }: {
  lumen: UseLumen;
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
  const previous = templates[index - 1];
  const next = templates[index + 1];
  return (
    <TemplatePreviewFrame
      name={template.name}
      label={template.label}
      description={template.description}
      details={slides.length + " slides · " + (index + 1) + " of " + templates.length + " templates"}
      useLabel={useLabel}
      onUse={() => onUse(template.id)}
      onPrevious={previous ? () => onShow(previous.id) : undefined}
      onNext={next ? () => onShow(next.id) : undefined}
      onClose={onClose}
    >
      <TemplateSlides key={template.id} lumen={lumen} display={display} slides={slides} />
    </TemplatePreviewFrame>
  );
}
