"use client";

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "../cx";
import { TEMPLATE_FILE_EXTENSION } from "../lineups/lineupFile";
import { ContextMenu, menuPositionOf, type MenuPosition } from "../sermonWorkspace/ContextMenu";
import type { MotionTint } from "../media/motionBackgrounds";
import { groupColorVariants, type TemplateGroup } from "../song/templateVariants";
import { TEMPLATE_NAME_MAX_LENGTH } from "../song/userTemplates";
import { PICTURE_CLASS } from "../songWorkspace/TemplatePicture";
import type { UseLumen } from "../useLumen";
import { MoreButton } from "./MoreButton";
import { NameDialog } from "./NameDialog";
import { ROW_GRID_CLASS } from "./TemplateSections";
import { TintDots } from "./TintDots";

const HEADER_BUTTON_CLASS =
  "h-7 px-2.5 border-none bg-transparent text-[12px] font-semibold text-accent cursor-pointer hover:bg-accent/10 disabled:text-faint disabled:cursor-default disabled:hover:bg-transparent";

type Status = { text: string; error: boolean };

type TemplateItem = { id: string; name: string };

// What a template's preview shows and can do: its design's name and colors, where its card is, the cards beside it, and
// show another template, close, or use this one.
export type MyTemplatePreviewControls<Item extends TemplateItem = TemplateItem> = {
  name: string;
  position: number;
  total: number;
  colors: { item: Item; tint: MotionTint }[];
  previousId?: string;
  nextId?: string;
  onShow: (templateId: string) => void;
  onClose: () => void;
  onUse: () => void;
};

// A dashed card in the template row that runs a command (Import template) instead of showing a template.
function ActionCard({ icon, label, hint, title, onClick, pictureStyle }: {
  icon: string; label: string; hint: string; title: string; onClick: () => void; pictureStyle?: CSSProperties;
}) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <button
        onClick={onClick}
        aria-label={label}
        title={title}
        style={pictureStyle}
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

// One card: a template, or a design's colors with a dot each; the picture shows the color picked, and picking one on the
// card the open song or sermon uses applies it.
function TemplateCard<Item extends TemplateItem>({ group, activeId, pictureStyle, renderPicture, pictureTitle, onOpen, onMenu, onUseColor }: {
  group: TemplateGroup<Item>;
  activeId?: string;
  pictureStyle?: CSSProperties;
  renderPicture: (template: Item) => ReactNode;
  pictureTitle: (template: Item) => string;
  onOpen: (templateId: string) => void;
  onMenu: (templateId: string, position: MenuPosition) => void;
  onUseColor: (template: Item) => void;
}) {
  const activeVariant = group.variants.find((variant) => variant.item.id === activeId);
  const [shownId, setShownId] = useState(activeVariant?.item.id ?? group.variants[0].item.id);
  const shown = (group.variants.find((variant) => variant.item.id === shownId) ?? group.variants[0]).item;
  const colors = group.variants.flatMap((variant) => (variant.tint ? [{ id: variant.item.id, tint: variant.tint }] : []));
  const isActive = !!activeVariant;
  const openMenu = (position: MenuPosition) => onMenu(shown.id, position);
  const pickColor = (templateId: string) => {
    setShownId(templateId);
    const picked = group.variants.find((variant) => variant.item.id === templateId)?.item;
    if (isActive && picked && picked.id !== activeId) onUseColor(picked);
  };
  return (
    <div
      className="group flex flex-col gap-1.5 min-w-0"
      onContextMenu={(mouseEvent) => { mouseEvent.preventDefault(); openMenu(menuPositionOf(mouseEvent)); }}
    >
      <button
        onClick={() => onOpen(shown.id)}
        aria-pressed={isActive}
        aria-label={"My template " + shown.name}
        title={pictureTitle(shown)}
        style={pictureStyle}
        className={cx(PICTURE_CLASS, isActive ? "border-accent ring-2 ring-accent" : "border-border hover:border-accent")}
      >
        {renderPicture(shown)}
      </button>
      <div className="flex items-center gap-1 min-w-0 -mt-1">
        <div title={group.name} className="flex-1 min-w-0 text-[12.5px] font-semibold truncate">{group.name}</div>
        <MoreButton title={group.name} onMenu={openMenu} className="w-7 h-7" />
      </div>
      {colors.length > 1 && (
        <div className="-mt-1.5">
          <TintDots label={group.name} choices={colors} activeId={shown.id} onPick={pickColor} />
        </div>
      )}
    </div>
  );
}

// The user's own templates, first among the templates: use one, rename, delete, and share them as files.
export function MyTemplatesSection<Item extends TemplateItem>({
  lumen, heading = "My templates", templates, activeId, emptyHint, useLabel, onUse, renderPicture, pictureTitle, pictureStyle, deleteBody,
  onRename, onDelete, onExport, onImport, renderPreview,
}: {
  lumen: UseLumen;
  heading?: string;
  templates: Item[];
  // The template the open song or sermon uses, marked.
  activeId?: string;
  // Shown beside the heading while there are none.
  emptyHint: string;
  // The menu's first entry, which uses the template.
  useLabel: string;
  onUse: (template: Item) => void;
  renderPicture: (template: Item) => ReactNode;
  pictureTitle: (template: Item) => string;
  // Sizes each picture, such as the screen's shape.
  pictureStyle?: CSSProperties;
  // Said when asking before a delete.
  deleteBody: string;
  onRename: (templateId: string, name: string) => void;
  onDelete: (templateId: string) => void;
  onExport: (templateIds: string[]) => Promise<void>;
  // Returns what the import did in words, or throws an Error fit to show.
  onImport: (file: File) => Promise<string>;
  renderPreview: (template: Item, controls: MyTemplatePreviewControls<Item>) => ReactNode;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ templateId: string; position: MenuPosition } | null>(null);
  // The template being renamed, or every color of a design at once.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const groups = useMemo(() => groupColorVariants(templates), [templates]);
  const groupOf = (templateId: string) => groups.find((group) => group.variants.some((variant) => variant.item.id === templateId));
  const [status, setStatus] = useState<Status | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportTemplates = (templateIds: string[]) => {
    setStatus(null);
    onExport(templateIds).catch((error: unknown) => {
      setStatus({ text: error instanceof Error ? error.message : "The templates couldn't be exported.", error: true });
    });
  };
  const importFile = (file: File) => {
    setStatus(null);
    onImport(file)
      .then((message) => setStatus({ text: message, error: false }))
      .catch((error: unknown) => setStatus({ text: error instanceof Error ? error.message : "This file couldn't be read.", error: true }));
  };
  const confirmDeleteAll = (group: TemplateGroup<Item>) => lumen.askConfirm({
    title: "Delete “" + group.name + "” in all " + group.variants.length + " colors?",
    body: deleteBody,
    confirmLabel: "Delete " + group.variants.length + " templates",
    danger: true,
    onConfirm: () => group.variants.forEach((variant) => onDelete(variant.item.id)),
  });
  // Renames one template, or each color of a design, keeping its color at the end.
  const rename = (templateId: string, name: string) => {
    const group = groupOf(templateId);
    if (group && group.variants.length > 1) {
      group.variants.forEach((variant) => onRename(variant.item.id, variant.tint ? name + " · " + variant.tint.name : name));
    } else onRename(templateId, name);
  };
  const confirmDelete = (template: Item) => lumen.askConfirm({
    title: "Delete “" + template.name + "”?",
    body: deleteBody,
    confirmLabel: "Delete template",
    danger: true,
    onConfirm: () => onDelete(template.id),
  });

  const menuTemplate = menu ? templates.find((template) => template.id === menu.templateId) : undefined;
  const renaming = renamingId ? templates.find((template) => template.id === renamingId) : undefined;
  const menuGroup = menuTemplate ? groupOf(menuTemplate.id) : undefined;
  const menuColors = menuGroup && menuGroup.variants.length > 1 ? menuGroup : undefined;
  const renamingGroup = renaming ? groupOf(renaming.id) : undefined;
  const renamingColors = renamingGroup && renamingGroup.variants.length > 1 ? renamingGroup : undefined;
  const longestColor = Math.max(0, ...(renamingColors?.variants ?? []).map((variant) => (variant.tint ? variant.tint.name.length + 3 : 0)));
  const previewed = previewId ? templates.find((template) => template.id === previewId) : undefined;
  const previewGroupIndex = previewed ? groups.findIndex((group) => group.variants.some((variant) => variant.item.id === previewed.id)) : -1;
  const previewGroup = groups[previewGroupIndex];
  const previewTint = previewGroup?.variants.find((variant) => variant.item.id === previewed?.id)?.tint;
  // A card beside the previewed one, in the same color when it has it.
  const variantBeside = (group: TemplateGroup<Item> | undefined) => (
    group ? (group.variants.find((variant) => previewTint && variant.tint?.id === previewTint.id) ?? group.variants[0]).item.id : undefined
  );

  return (
    <section aria-label={heading} className="@container mb-6">
      <div className="flex items-baseline gap-2 mb-2.5">
        <h3 className="m-0 text-[13.5px] font-semibold">{heading}</h3>
        <span className="text-[11.5px] text-faint">{templates.length}</span>
        {templates.length === 0 && <span className="text-[11.5px] text-muted">{emptyHint}</span>}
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
          accept={TEMPLATE_FILE_EXTENSION}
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
          hint={"From a " + TEMPLATE_FILE_EXTENSION + " file"}
          title="Add templates someone shared with you"
          onClick={() => fileRef.current?.click()}
          pictureStyle={pictureStyle}
        />
        {groups.map((group) => (
          <TemplateCard
            key={group.key}
            group={group}
            activeId={activeId}
            pictureStyle={pictureStyle}
            renderPicture={renderPicture}
            pictureTitle={pictureTitle}
            onOpen={setPreviewId}
            onMenu={(templateId, position) => setMenu({ templateId, position })}
            onUseColor={onUse}
          />
        ))}
      </div>

      {menu && menuTemplate && (
        <ContextMenu
          label={menuTemplate.name}
          position={menu.position}
          onClose={() => setMenu(null)}
          entries={[
            { label: useLabel, onSelect: () => { setMenu(null); onUse(menuTemplate); } },
            { label: "Rename…", onSelect: () => { setMenu(null); setRenamingId(menuTemplate.id); } },
            {
              label: menuColors ? "Export All Colors…" : "Export…",
              onSelect: () => { setMenu(null); exportTemplates(menuColors ? menuColors.variants.map((variant) => variant.item.id) : [menuTemplate.id]); },
            },
            "separator",
            ...(menuColors ? [
              { label: "Delete This Color…", danger: true, onSelect: () => { setMenu(null); confirmDelete(menuTemplate); } },
              { label: "Delete All Colors…", danger: true, onSelect: () => { setMenu(null); confirmDeleteAll(menuColors); } },
            ] : [
              { label: "Delete…", danger: true, onSelect: () => { setMenu(null); confirmDelete(menuTemplate); } },
            ]),
          ]}
        />
      )}
      {renaming && (
        <NameDialog
          title="Rename template"
          fieldLabel="Template name"
          submitLabel="Rename"
          name={renamingColors ? renamingColors.name : renaming.name}
          maxLength={TEMPLATE_NAME_MAX_LENGTH - longestColor}
          onCancel={() => setRenamingId(null)}
          onSubmit={(name) => { rename(renaming.id, name); setRenamingId(null); }}
        />
      )}
      {previewed && previewGroup && renderPreview(previewed, {
        name: previewGroup.name,
        position: previewGroupIndex + 1,
        total: groups.length,
        colors: previewGroup.variants.length > 1
          ? previewGroup.variants.flatMap((variant) => (variant.tint ? [{ item: variant.item, tint: variant.tint }] : []))
          : [],
        previousId: variantBeside(groups[previewGroupIndex - 1]),
        nextId: variantBeside(groups[previewGroupIndex + 1]),
        onShow: setPreviewId,
        onClose: () => setPreviewId(null),
        onUse: () => { setPreviewId(null); onUse(previewed); },
      })}
    </section>
  );
}
