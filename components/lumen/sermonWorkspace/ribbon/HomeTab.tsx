"use client";

import { cx } from "../../cx";
import { SLIDE_LAYOUTS, type SlideLayoutId } from "../../sermons/slideDesign";
import { slideFromMaster, type SlideMaster } from "../../sermons/slideMaster";
import type { UseLumen } from "../../useLumen";
import { addSlideWithLayout, masterOfEditor } from "../slideCommands";
import { SlidePicture } from "../SlidePicture";
import type { SermonEditor } from "../useSermonEditor";
import { DrawingGroup } from "./DrawingGroup";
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

// "New Slide" split button: adds a Title and Content slide, or one of the layouts from its menu, in the document's design.
export function NewSlideMenu({ lumen, editor }: { lumen: UseLumen; editor: SermonEditor }) {
  return (
    <RibbonMenu
      large
      icon={<NewSlideIcon />}
      label="New Slide"
      title="Add a slide after this one (Ctrl+M)"
      onMainClick={() => addSlideWithLayout(editor, "titleContent")}
      panelClassName="w-64"
    >
      {(close) => {
        const master = masterOfEditor(editor);
        return SLIDE_LAYOUTS.map((layout) => (
        <button key={layout.id} role="menuitem" onClick={() => { addSlideWithLayout(editor, layout.id); close(); }} className={MENU_ITEM_CLASS}>
          <LayoutPicture lumen={lumen} editor={editor} layoutId={layout.id} master={master} />
          {layout.label}
        </button>
        ));
      }}
    </RibbonMenu>
  );
}

// Home: slides, Font and Paragraph (formatting the selected text, or the selected boxes), and Arrange (or, in sermons, Drawing).
export function HomeTab({ lumen, editor, drawing = false }: { lumen: UseLumen; editor: SermonEditor; drawing?: boolean }) {
  const selectedBox = editor.selectedBox;
  const selectedIds = editor.selectedBoxes.map((selected) => selected.id);
  const noBoxHint = editor.designed ? "Select a text box first" : "Click the slide's text, or insert a text box, first";

  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideMenu lumen={lumen} editor={editor} />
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
