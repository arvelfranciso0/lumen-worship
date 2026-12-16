"use client";

import { useState } from "react";
import { nextTemplateName, TEMPLATE_NAME_MAX_LENGTH } from "../song/userTemplates";
import type { UseLumen } from "../useLumen";
import { NameDialog } from "../workspace/NameDialog";
import type { SermonEditor } from "./useSermonEditor";

export type SaveSermonTemplate = { open: () => void; notice: string | null; clearNotice: () => void };

// Save as Template: names the open sermon's slides, as they are in the editor, and adds them to My templates.
export function useSaveSermonTemplate(lumen: UseLumen, editor: SermonEditor) {
  const [naming, setNaming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const templates = lumen.state.userSermonTemplates;
  const title = editor.info.title.trim();
  const suggestedName = title && !/^Sermon \d+$/.test(title) ? title : nextTemplateName(templates);

  const element = naming && (
    <NameDialog
      title="Save as Template"
      fieldLabel="Template name"
      submitLabel="Save template"
      name={suggestedName}
      maxLength={TEMPLATE_NAME_MAX_LENGTH}
      keepUnchanged
      onCancel={() => setNaming(false)}
      onSubmit={(name) => {
        setNaming(false);
        const template = lumen.saveSermonTemplate(name, editor.slides.map((slide) => slide.section), editor.info.slideFit);
        setNotice("Saved “" + template.name + "” to My templates, on File → New.");
      }}
    />
  );
  const control: SaveSermonTemplate = {
    open: () => { setNotice(null); setNaming(true); },
    notice,
    clearNotice: () => setNotice(null),
  };
  return { control, element };
}
