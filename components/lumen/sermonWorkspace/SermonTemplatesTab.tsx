"use client";

import { slidesKey } from "../sermons/sermons";
import { sermonTemplateSlides } from "../sermons/sermonTemplates";
import { TemplateGallery } from "./SermonLibrary";
import type { SermonEditor } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

// Swaps an untouched sermon's slides for another template's (null is Blank); undone like any other edit.
export function switchSermonTemplate(lumen: UseLumen, editor: SermonEditor, templateId: string | null) {
  editor.flush();
  const { title, preacher, date, series } = editor.info;
  const sections = sermonTemplateSlides(templateId, { title: "", preacher, date, series }, lumen.sermonTextColor, lumen.sermonTemplateList);
  const slideFit = lumen.state.userSermonTemplates.find((template) => template.id === templateId)?.slideFit ?? editor.info.slideFit;
  lumen.saveSermon(editor.documentId, {
    title, preacher, date, series, slideFit, sections, templateId: templateId ?? undefined, untouchedKey: slidesKey(sections),
  }, sections.map(() => null));
  lumen.patch({ sermonSlideIndex: 0 });
}

// The Templates tab, shown until a slide is changed: picking a template replaces the whole sermon with it and opens Home.
export function SermonTemplatesTab({ lumen, editor, templateId }: { lumen: UseLumen; editor: SermonEditor; templateId?: string }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1180px] mx-auto p-[22px_28px_40px]">
        <div className="mb-5">
          <h2 className="m-0 text-[18px] font-semibold">Change template</h2>
          <p className="m-0 mt-1 text-[12.5px] text-muted">
            You haven&apos;t changed any slides yet, so another template replaces the whole sermon. This tab goes away once you edit a slide.
          </p>
        </div>
        <TemplateGallery
          lumen={lumen}
          display={editor.display}
          activeId={templateId ?? "blank"}
          useLabel="Switch to this template"
          onPick={(pickedId) => {
            switchSermonTemplate(lumen, editor, pickedId);
            lumen.patch({ sermonRibbonTab: "home" });
          }}
        />
      </div>
    </div>
  );
}
