"use client";

import { cx } from "../../cx";
import { SLIDE_LAYOUTS, type SlideLayoutId } from "../../sermons/slideDesign";
import { addSlideWithLayout } from "../slideCommands";
import type { SermonEditor } from "../useSermonEditor";
import { DrawingGroup } from "./DrawingGroup";
import { FontGroup } from "./FontGroup";
import { ParagraphGroup } from "./ParagraphGroup";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGroup, RibbonMenu, RibbonStack } from "../../workspace/RibbonParts";
import { DeleteIcon, DuplicateSlideIcon, NewSlideIcon } from "../../workspace/ribbonIcons";

// A small drawing of a layout's boxes, for the New Slide menu.
function LayoutPicture({ layoutId }: { layoutId: SlideLayoutId }) {
  const layout = SLIDE_LAYOUTS.find((candidate) => candidate.id === layoutId);
  return (
    <span className="relative flex-none w-14 aspect-video rounded-1 border border-border2 bg-panel2">
      {layout?.boxes.map((box, boxIndex) => (
        <span
          key={boxIndex}
          className={cx("absolute rounded-0.5 border border-dashed", box.bold ? "border-accent/70 bg-accent/15" : "border-muted/50")}
          style={{ left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%" }}
        />
      ))}
    </span>
  );
}

// "New Slide" split button: adds a Title and Content slide, or one of the layouts from its menu.
export function NewSlideMenu({ editor }: { editor: SermonEditor }) {
  return (
    <RibbonMenu
      large
      icon={<NewSlideIcon />}
      label="New Slide"
      title="Add a slide after this one (Ctrl+M)"
      onMainClick={() => addSlideWithLayout(editor, "titleContent")}
      panelClassName="w-60"
    >
      {(close) => SLIDE_LAYOUTS.map((layout) => (
        <button key={layout.id} role="menuitem" onClick={() => { addSlideWithLayout(editor, layout.id); close(); }} className={MENU_ITEM_CLASS}>
          <LayoutPicture layoutId={layout.id} />
          {layout.label}
        </button>
      ))}
    </RibbonMenu>
  );
}

// Home: slides, Font and Paragraph (formatting the selected text, or the selected boxes), and Arrange (or, in sermons, Drawing).
export function HomeTab({ editor, drawing = false }: { editor: SermonEditor; drawing?: boolean }) {
  const selectedBox = editor.selectedBox;
  const selectedIds = editor.selectedBoxes.map((selected) => selected.id);
  const noBoxHint = editor.designed ? "Select a text box first" : "Click the slide's text, or insert a text box, first";

  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideMenu editor={editor} />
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
        </RibbonGroup>
      )}
    </>
  );
}
