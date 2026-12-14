"use client";

import { cx } from "../../cx";
import { SLIDE_LAYOUTS, type SlideLayoutId } from "../../sermons/slideDesign";
import { slideFromMaster, type SlideMaster } from "../../sermons/slideMaster";
import { SERMON_TEMPLATES, type SermonTemplate } from "../../sermons/sermonTemplates";
import type { UseLumen } from "../../useLumen";
import { addSlideWithLayout, masterOfEditor } from "../slideCommands";
import { SlidePicture } from "../SlidePicture";
import type { SermonEditor } from "../useSermonEditor";
import { DrawingGroup, MENU_HEADING_CLASS } from "./DrawingGroup";
import { FontGroup } from "./FontGroup";
import { ParagraphGroup } from "./ParagraphGroup";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGroup, RibbonMenu, RibbonStack } from "../../workspace/RibbonParts";
import { DeleteIcon, DuplicateSlideIcon, NewSlideIcon } from "../../workspace/ribbonIcons";

// A small picture of a layout in the document's design, its empty boxes drawn dashed in their text colors, for the New Slide menu.
function LayoutPicture({ lumen, editor, layoutId, master }: { lumen: UseLumen; editor: SermonEditor; layoutId: SlideLayoutId; master: SlideMaster }) {
  const layout = SLIDE_LAYOUTS.find((candidate) => candidate.id === layoutId);
  return (
    <span className="relative flex-none w-16 rounded-1 overflow-hidden border border-border2">
      <SlidePicture lumen={lumen} display={editor.display} section={slideFromMaster(layoutId, "", master)} slideFit="fit" className="w-full" />
      {layout?.boxes.map((box, boxIndex) => (
        <span
          key={boxIndex}
          className="absolute rounded-0.5 border border-dashed opacity-70"
          style={{ left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%", borderColor: (box.bold ? master.title : master.body).color }}
        />
      ))}
    </span>
  );
}

// The template's own slides, ready-made with its shapes and sample text, for the New Slide menu.
function TemplateSlideChoices({ lumen, editor, template, close }: { lumen: UseLumen; editor: SermonEditor; template: SermonTemplate; close: () => void }) {
  const details = { ...editor.info, title: "" };
  const slides = template.build(details);
  return (
    <>
      <div className={MENU_HEADING_CLASS}>{template.name} slides</div>
      <div className="grid grid-cols-3 gap-2 p-1.5">
        {slides.map((slide, slideIndex) => (
          <button
            key={slideIndex}
            role="menuitem"
            aria-label={"Add " + template.name + " slide " + (slideIndex + 1) + ": " + slide.label}
            onClick={() => { editor.insertSlides([template.build(details)[slideIndex]]); close(); }}
            className="group flex flex-col gap-1 p-0 border-none bg-transparent text-left cursor-pointer min-w-0"
          >
            <span className="block rounded-1 overflow-hidden border border-border2 group-hover:border-accent">
              <SlidePicture lumen={lumen} display={editor.display} section={slide} slideFit="fit" className="w-full" />
            </span>
            <span className="text-[11.5px] text-muted truncate group-hover:text-text">{slide.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

// "New Slide" split button: adds a Title and Content slide, or from its menu one of the template's slides or a layout in the document's design.
export function NewSlideMenu({ lumen, editor, templateId }: { lumen: UseLumen; editor: SermonEditor; templateId?: string }) {
  const template = templateId ? SERMON_TEMPLATES.find((candidate) => candidate.id === templateId) : undefined;
  return (
    <RibbonMenu
      large
      icon={<NewSlideIcon />}
      label="New Slide"
      title="Add a slide after this one (Ctrl+M)"
      onMainClick={() => addSlideWithLayout(editor, "titleContent")}
      panelClassName={template ? "w-[520px] max-h-[75vh] overflow-y-auto" : "w-64"}
    >
      {(close) => {
        const master = masterOfEditor(editor);
        const layouts = SLIDE_LAYOUTS.map((layout) => (
          <button key={layout.id} role="menuitem" onClick={() => { addSlideWithLayout(editor, layout.id); close(); }} className={MENU_ITEM_CLASS}>
            <LayoutPicture lumen={lumen} editor={editor} layoutId={layout.id} master={master} />
            {layout.label}
          </button>
        ));
        if (!template) return layouts;
        return (
          <>
            <TemplateSlideChoices lumen={lumen} editor={editor} template={template} close={close} />
            <div className={MENU_HEADING_CLASS}>Layouts</div>
            <div className="grid grid-cols-2">{layouts}</div>
          </>
        );
      }}
    </RibbonMenu>
  );
}

// Home: slides, Font and Paragraph (formatting the selected text, or the selected boxes), and Arrange (or, in sermons, Drawing).
export function HomeTab({ lumen, editor, drawing = false, templateId }: { lumen: UseLumen; editor: SermonEditor; drawing?: boolean; templateId?: string }) {
  const selectedBox = editor.selectedBox;
  const selectedIds = editor.selectedBoxes.map((selected) => selected.id);
  const noBoxHint = editor.designed ? "Select a text box first" : "Click the slide's text, or insert a text box, first";

  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideMenu lumen={lumen} editor={editor} templateId={templateId} />
        <RibbonStack>
          <RibbonButton icon={<DuplicateSlideIcon />} label="Duplicate" onClick={() => editor.duplicateSlides(editor.selectedSlideIndexes)} title="Duplicate the selected slides (Ctrl+D)" />
          <RibbonButton
            icon={<DeleteIcon />}
            label="Delete"
            disabled={editor.selectedSlideIndexes.length >= editor.slides.length}
            onClick={() => editor.deleteSlides(editor.selectedSlideIndexes)}
            title={editor.selectedSlideIndexes.length >= editor.slides.length ? "A sermon keeps at least one slide" : "Delete the selected slides"}
          />
        </RibbonStack>
      </RibbonGroup>

      <FontGroup editor={editor} hint={noBoxHint} />
      <ParagraphGroup editor={editor} hint={noBoxHint} />

      {drawing ? <DrawingGroup editor={editor} /> : (
        <RibbonGroup label="Arrange">
          <RibbonStack className={cx(!selectedBox && "opacity-45")}>
            <RibbonButton label="Duplicate box" title="Duplicate the selected boxes (Ctrl+D)" disabled={!selectedBox} onClick={() => editor.duplicateBoxes(selectedIds)} />
            <RibbonButton label="Delete box" title="Delete the selected boxes (Del)" disabled={!selectedBox} onClick={() => editor.removeBoxes(selectedIds)} />
          </RibbonStack>
          <RibbonStack className={cx(!selectedBox && "opacity-45")}>
            <RibbonButton label="Bring to Front" title="Bring to Front (Ctrl+Shift+])" disabled={!selectedBox} onClick={() => editor.arrangeBoxes(selectedIds, "front")} />
            <RibbonButton label="Send to Back" title="Send to Back (Ctrl+Shift+[)" disabled={!selectedBox} onClick={() => editor.arrangeBoxes(selectedIds, "back")} />
          </RibbonStack>
          <RibbonStack>
            <RibbonButton label="Group" title="Group the selected objects (Ctrl+G)" disabled={!editor.canGroupSelection} onClick={editor.groupSelection} />
            <RibbonButton label="Ungroup" title="Ungroup the selected group (Ctrl+Shift+G)" disabled={!editor.canUngroupSelection} onClick={editor.ungroupSelection} />
          </RibbonStack>
        </RibbonGroup>
      )}
    </>
  );
}
