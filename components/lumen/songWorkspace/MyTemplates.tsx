"use client";

import { cx } from "../cx";
import type { LookOption, SongStyle } from "../data";
import { colorVariantOf } from "../song/templateVariants";
import { userTemplateOf, type UserSongTemplate } from "../song/userTemplates";
import type { UseLumen } from "../useLumen";
import { MyTemplatesSection } from "../workspace/MyTemplatesSection";
import { TemplatePreviewFrame } from "../workspace/TemplatePreviewFrame";
import { fontName, PICTURE_CLASS, TemplatePicture } from "./TemplatePicture";
import { ColorStrip } from "../workspace/ColorStrip";

// A saved design, in words: its background and how its lyrics are drawn.
function describeStyle(style: SongStyle, look: LookOption): string {
  const { bold, italic, outlineWidth = 0 } = style.lyricStyle;
  const extras = [bold && "bold", italic && "italic", outlineWidth > 0 && "outlined"].filter(Boolean);
  return look.name + " background, with lyrics in " + fontName(style.font) + (extras.length ? ", " + extras.join(", ") : "") + ".";
}

// The words a template's picture shows: its name, without the color of a color variant.
const sampleOf = (template: UserSongTemplate) => colorVariantOf(template.name)?.base ?? template.name;

// The user's own song templates, first in the Templates tab and in the Media tab. The editor's Save as template adds them.
export function MyTemplates({
  lumen, style, onPick, heading, useLabel = "Use on this song", previewUseLabel = "Use this template",
  emptyHint = "Save a song's design with Save as template, at the top right.",
}: {
  lumen: UseLumen; style: SongStyle | null; onPick: (style: SongStyle) => void;
  heading?: string; useLabel?: string; previewUseLabel?: string; emptyHint?: string;
}) {
  const templates = lumen.state.userSongTemplates;
  const lookOf = (template: UserSongTemplate) => lumen.allLooks.find((lookOption) => lookOption.id === template.style.lookId) ?? lumen.sermonDefaultLook;
  return (
    <MyTemplatesSection
      lumen={lumen}
      heading={heading}
      templates={templates}
      activeId={userTemplateOf(style, templates)?.id}
      emptyHint={emptyHint}
      useLabel={useLabel}
      onUse={(template) => onPick(template.style)}
      pictureTitle={(template) => template.name + " · " + lookOf(template).name}
      renderPicture={(template) => <TemplatePicture look={lookOf(template)} style={template.style} sample={sampleOf(template)} moving={false} />}
      deleteBody="Songs that use this design keep it. Only the template is removed."
      onRename={lumen.renameSongTemplate}
      onDelete={lumen.deleteSongTemplate}
      onExport={lumen.exportSongTemplates}
      onImport={lumen.importSongTemplates}
      renderPreview={(previewed, { name, position, total, colors, previousId, nextId, onShow, onClose, onUse }) => (
        <TemplatePreviewFrame
          name={name}
          label="My templates"
          description={describeStyle(previewed.style, lookOf(previewed))}
          details={(colors.length > 1 ? colors.length + " colors · " : "") + position + " of " + total + " of your templates"}
          useLabel={previewUseLabel}
          onUse={onUse}
          onPrevious={previousId ? () => onShow(previousId) : undefined}
          onNext={nextId ? () => onShow(nextId) : undefined}
          onClose={onClose}
        >
          <div className={cx(PICTURE_CLASS, "cursor-default border-border")} aria-label={previewed.name + " · " + lookOf(previewed).name}>
            <TemplatePicture look={lookOf(previewed)} style={previewed.style} sample={sampleOf(previewed)} moving textSize={44} />
          </div>
          {colors.length > 1 && (
            <ColorStrip
              choices={colors.map(({ item, tint }) => ({ id: item.id, name: tint.name }))}
              activeId={previewed.id}
              onPick={onShow}
              renderPicture={(templateId) => {
                const colorTemplate = colors.find(({ item }) => item.id === templateId)?.item ?? previewed;
                return <TemplatePicture look={lookOf(colorTemplate)} style={colorTemplate.style} sample={sampleOf(colorTemplate)} moving={false} textSize={9} />;
              }}
            />
          )}
        </TemplatePreviewFrame>
      )}
    />
  );
}
