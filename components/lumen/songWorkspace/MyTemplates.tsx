"use client";

import { useRef, useState } from "react";
import { cx } from "../cx";
import type { LookOption, SongStyle } from "../data";
import { SONG_TEMPLATE_FILE_EXTENSION } from "../lineups/lineupFile";
import { SermonMoreButton } from "../sermonWorkspace/SermonLibrary";
import { ContextMenu, menuPositionOf, type MenuPosition } from "../sermonWorkspace/ContextMenu";
import { TEMPLATE_NAME_MAX_LENGTH, userTemplateOf, type UserSongTemplate } from "../song/userTemplates";
import type { UseLumen } from "../useLumen";
import { NameDialog } from "../workspace/NameDialog";
import { TemplatePreviewFrame } from "../workspace/TemplatePreviewFrame";
import { ROW_GRID_CLASS } from "../workspace/TemplateSections";
import { fontName, PICTURE_CLASS, TemplatePicture } from "./TemplatePicture";

const HEADER_BUTTON_CLASS =
  "h-7 px-2.5 border-none bg-transparent text-[12px] font-semibold text-accent cursor-pointer hover:bg-accent/10 disabled:text-faint disabled:cursor-default disabled:hover:bg-transparent";

// A saved design, in words: its background and how its lyrics are drawn.
function describeStyle(style: SongStyle, look: LookOption): string {
  const { bold, italic, outlineWidth = 0 } = style.lyricStyle;
  const extras = [bold && "bold", italic && "italic", outlineWidth > 0 && "outlined"].filter(Boolean);
  return look.name + " background, with lyrics in " + fontName(style.font) + (extras.length ? ", " + extras.join(", ") : "") + ".";
}

type Status = { text: string; error: boolean };

// A dashed card in the template row that runs a command (Import template) instead of showing a template.
function ActionCard({ icon, label, hint, title, onClick }: { icon: string; label: string; hint: string; title: string; onClick: () => void }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <button
        onClick={onClick}
        aria-label={label}
        title={title}
        className={cx(
          PICTURE_CLASS,
          "items-center justify-center border-dashed border-border2 bg-panel2 text-[28px] font-light leading-none text-muted hover:border-accent hover:text-accent"
        )}
      >
        {icon}
      </button>
      <div className="text-[12.5px] font-semibold truncate">{label}</div>
      <div className="-mt-1 text-[11px] text-muted truncate">{hint}</div>
    </div>
  );
}

// The user's own templates, first in the Templates tab: use one, rename, delete, and share them as files. The editor's Save as template adds them.
export function MyTemplates({ lumen, style, onPick }: { lumen: UseLumen; style: SongStyle | null; onPick: (style: SongStyle) => void }) {
  const templates = lumen.state.userSongTemplates;
  const active = userTemplateOf(style, templates);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ templateId: string; position: MenuPosition } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lookOf = (template: UserSongTemplate) => lumen.allLooks.find((lookOption) => lookOption.id === template.style.lookId) ?? lumen.sermonDefaultLook;

  const exportTemplates = (templateIds: string[]) => {
    setStatus(null);
    lumen.exportSongTemplates(templateIds).catch((error: unknown) => {
      setStatus({ text: error instanceof Error ? error.message : "The templates couldn't be exported.", error: true });
    });
  };
  const importFile = (file: File) => {
    setStatus(null);
    lumen.importSongTemplates(file)
      .then((message) => setStatus({ text: message, error: false }))
      .catch((error: unknown) => setStatus({ text: error instanceof Error ? error.message : "This file couldn't be read.", error: true }));
  };
  const confirmDelete = (template: UserSongTemplate) => lumen.askConfirm({
    title: "Delete “" + template.name + "”?",
    body: "Songs that use this design keep it. Only the template is removed.",
    confirmLabel: "Delete template",
    danger: true,
    onConfirm: () => lumen.deleteSongTemplate(template.id),
  });

  const menuTemplate = menu ? templates.find((template) => template.id === menu.templateId) : undefined;
  const renaming = renamingId ? templates.find((template) => template.id === renamingId) : undefined;
  const previewIndex = previewId ? templates.findIndex((template) => template.id === previewId) : -1;
  const previewed = previewIndex >= 0 ? templates[previewIndex] : undefined;

  return (
    <section aria-label="My templates" className="@container mb-6">
      <div className="flex items-baseline gap-2 mb-2.5">
        <h3 className="m-0 text-[13.5px] font-semibold">My templates</h3>
        <span className="text-[11.5px] text-faint">{templates.length}</span>
        {templates.length === 0 && (
          <span className="text-[11.5px] text-muted">Save a song&apos;s design with Save as template, at the top right.</span>
        )}
        {templates.length > 1 && (
          <button
            onClick={() => exportTemplates(templates.map((template) => template.id))}
            title="Save all your templates to one file to share"
            className={cx(HEADER_BUTTON_CLASS, "ml-auto")}
          >
            Export all…
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={SONG_TEMPLATE_FILE_EXTENSION}
          hidden
          aria-label="Template file"
          onChange={(changeEvent) => {
            const file = changeEvent.target.files?.[0];
            changeEvent.target.value = "";
            if (file) importFile(file);
          }}
        />
      </div>
      {status && (
        <div role={status.error ? "alert" : "status"} className={cx("mb-2.5 text-[12px]", status.error ? "text-danger" : "text-ok")}>{status.text}</div>
      )}
      <div className={ROW_GRID_CLASS}>
        <ActionCard
          icon="↓"
          label="Import template"
          hint="From a .lumentemplate file"
          title="Add templates someone shared with you"
          onClick={() => fileRef.current?.click()}
        />
        {templates.map((template) => {
            const isActive = active?.id === template.id;
            const openMenu = (position: MenuPosition) => setMenu({ templateId: template.id, position });
            return (
              <div
                key={template.id}
                className="group flex flex-col gap-1.5 min-w-0"
                onContextMenu={(mouseEvent) => { mouseEvent.preventDefault(); openMenu(menuPositionOf(mouseEvent)); }}
              >
                <button
                  onClick={() => setPreviewId(template.id)}
                  aria-pressed={isActive}
                  aria-label={"My template " + template.name}
                  title={template.name + " · " + lookOf(template).name}
                  className={cx(PICTURE_CLASS, isActive ? "border-accent ring-2 ring-accent" : "border-border hover:border-accent")}
                >
                  <TemplatePicture look={lookOf(template)} style={template.style} sample={template.name} moving={false} />
                </button>
                <div className="flex items-center gap-1 min-w-0 -mt-1">
                  <div className="flex-1 min-w-0 text-[12.5px] font-semibold truncate">{template.name}</div>
                  <SermonMoreButton title={template.name} onMenu={openMenu} className="w-7 h-7" />
                </div>
              </div>
            );
          })}
      </div>

      {menu && menuTemplate && (
        <ContextMenu
          label={menuTemplate.name}
          position={menu.position}
          onClose={() => setMenu(null)}
          entries={[
            { label: "Use on this song", onSelect: () => { setMenu(null); onPick(menuTemplate.style); } },
            { label: "Rename…", onSelect: () => { setMenu(null); setRenamingId(menuTemplate.id); } },
            { label: "Export…", onSelect: () => { setMenu(null); exportTemplates([menuTemplate.id]); } },
            "separator",
            { label: "Delete…", danger: true, onSelect: () => { setMenu(null); confirmDelete(menuTemplate); } },
          ]}
        />
      )}
      {renaming && (
        <NameDialog
          title="Rename template"
          fieldLabel="Template name"
          submitLabel="Rename"
          name={renaming.name}
          maxLength={TEMPLATE_NAME_MAX_LENGTH}
          onCancel={() => setRenamingId(null)}
          onSubmit={(name) => { lumen.renameSongTemplate(renaming.id, name); setRenamingId(null); }}
        />
      )}
      {previewed && (
        <TemplatePreviewFrame
          name={previewed.name}
          label="My templates"
          description={describeStyle(previewed.style, lookOf(previewed))}
          details={(previewIndex + 1) + " of " + templates.length + " of your templates"}
          useLabel="Use this template"
          onUse={() => { setPreviewId(null); onPick(previewed.style); }}
          onPrevious={previewIndex > 0 ? () => setPreviewId(templates[previewIndex - 1].id) : undefined}
          onNext={previewIndex < templates.length - 1 ? () => setPreviewId(templates[previewIndex + 1].id) : undefined}
          onClose={() => setPreviewId(null)}
        >
          <div className={cx(PICTURE_CLASS, "cursor-default border-border")} aria-label={previewed.name + " · " + lookOf(previewed).name}>
            <TemplatePicture look={lookOf(previewed)} style={previewed.style} sample={previewed.name} moving textSize={44} />
          </div>
        </TemplatePreviewFrame>
      )}
    </section>
  );
}
