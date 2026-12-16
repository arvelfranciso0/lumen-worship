"use client";

import type { UseLumen } from "../useLumen";
import { MyTemplatesSection } from "../workspace/MyTemplatesSection";
import { SlidePicture } from "./SlidePicture";
import { TemplatePreview } from "./TemplatePreview";
import type { SlideDisplay } from "./useSermonEditor";
import { ColorStrip } from "../workspace/ColorStrip";

// The user's own sermon templates, above the built-in ones and in the Media tab. File → Save as Template and Design → Save as Template add them.
export function MySermonTemplates({
  lumen, display, onPick, activeId, useLabel, heading, emptyHint = "Save a sermon's slides with Save as Template, on the File or Design tab.",
}: {
  lumen: UseLumen;
  heading?: string;
  emptyHint?: string;
  display: SlideDisplay;
  onPick: (templateId: string) => void;
  activeId?: string;
  useLabel: string;
}) {
  const templates = lumen.state.userSermonTemplates;
  return (
    <MyTemplatesSection
      lumen={lumen}
      heading={heading}
      templates={templates}
      activeId={activeId}
      emptyHint={emptyHint}
      useLabel={useLabel}
      onUse={(template) => onPick(template.id)}
      pictureTitle={(template) => template.name + " · " + (template.sections.length === 1 ? "1 slide" : template.sections.length + " slides")}
      pictureStyle={{ aspectRatio: lumen.outputAspectRatio }}
      renderPicture={(template) => (
        <SlidePicture lumen={lumen} display={display} section={template.sections[0]} slideFit={template.slideFit ?? "fit"} className="w-full" />
      )}
      deleteBody="Sermons made from this template keep their slides. Only the template is removed."
      onRename={lumen.renameSermonTemplate}
      onDelete={lumen.deleteSermonTemplate}
      onExport={lumen.exportSermonTemplates}
      onImport={lumen.importSermonTemplates}
      renderPreview={(previewed, { name, position, total, colors, previousId, nextId, onShow, onClose, onUse }) => (
        <TemplatePreview
          lumen={lumen}
          display={display}
          templates={lumen.sermonTemplateList}
          templateId={previewed.id}
          onShow={onShow}
          onUse={onUse}
          onClose={onClose}
          useLabel={useLabel}
          place={{ name, position, total, previousId, nextId }}
        >
          {colors.length > 1 && (
            <ColorStrip
              heading="Colors"
              choices={colors.map(({ item, tint }) => ({ id: item.id, name: tint.name }))}
              activeId={previewed.id}
              onPick={onShow}
              pictureStyle={{ aspectRatio: lumen.outputAspectRatio }}
              renderPicture={(templateId) => {
                const colorTemplate = colors.find(({ item }) => item.id === templateId)?.item ?? previewed;
                return <SlidePicture lumen={lumen} display={display} section={colorTemplate.sections[0]} slideFit={colorTemplate.slideFit ?? "fit"} className="w-full" />;
              }}
            />
          )}
        </TemplatePreview>
      )}
    />
  );
}
