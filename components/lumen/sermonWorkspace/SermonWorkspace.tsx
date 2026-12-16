"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { isCustomBackground, type Sermon } from "../data";
import { isUntouched, sermonSubtitle } from "../sermons/sermons";
import { AnimationPane } from "./AnimationPane";
import { NotesBar } from "./NotesBar";
import { SermonBackstage } from "./SermonBackstage";
import { SermonRibbon } from "./SermonRibbon";
import { SermonTemplatesTab } from "./SermonTemplatesTab";
import { presentSermon, selectedVideoBox } from "./ribbon/SlideShowTab";
import { useRegisterPresentTarget } from "../workspace/presentTarget";
import { SlideCanvas } from "./SlideCanvas";
import { SlideThumbnails } from "./SlideThumbnails";
import { slideLookOf, useSermonDisplay } from "./SlidePicture";
import { useSermonEditor, type SermonEditor } from "./useSermonEditor";
import { setSermonEditorChangesCheck, useSermonEdits } from "./useSermonEdits";
import { useSlideImport } from "./useSlideImport";
import { useSermonShortcuts } from "./useSermonShortcuts";
import { useSaveSermonTemplate } from "./useSaveSermonTemplate";
import { useTextFieldMenu } from "./useTextFieldMenu";
import type { UseLumen } from "../useLumen";
import { SlideRailHeader } from "../workspace/SlideRail";
import { EditorSaveButton, EditorSecondaryButton } from "../workspace/EditorActions";
import { useRegisterUndoTarget } from "../workspace/undoTarget";

// The Sermons tab: PowerPoint-style slide editing for the open sermon, or the File page when none is open.
export function SermonWorkspace({ lumen }: { lumen: UseLumen }) {
  const { openSermonId, sermons } = lumen.state;
  const sermon = openSermonId ? sermons.find((candidate) => candidate.id === openSermonId) : undefined;
  if (!sermon) return <SermonBackstage lumen={lumen} />;
  // Remounts per sermon so the editor starts from that sermon's saved slides.
  return <SermonDocument key={sermon.id} lumen={lumen} sermon={sermon} />;
}

// The top of the slide list: the open sermon's title and details.
function SermonHeader({ editor }: { editor: SermonEditor }) {
  const { info } = editor;
  return (
    <SlideRailHeader
      title={info.title || "Untitled sermon"}
      subtitle={sermonSubtitle(info) || editor.slides.length + (editor.slides.length === 1 ? " slide" : " slides")}
      hint="File → Info renames the sermon"
    />
  );
}

function SermonDocument({ lumen, sermon }: { lumen: UseLumen; sermon: Sermon }) {
  const display = useSermonDisplay(lumen);
  const edits = useSermonEdits(lumen, sermon);
  const editor = useSermonEditor(lumen, sermon, display, edits);
  const slideImport = useSlideImport(lumen, editor);
  const saveTemplate = useSaveSermonTemplate(lumen, editor);
  // Undo and redo go through the unsaved edits first, then the app's history (a Save or a template switch).
  const ownUndo = edits.canUndo || editor.hasPendingEdits;
  const ownRedo = edits.canRedo && !editor.hasPendingEdits;
  const history = {
    undo: () => { if (!ownUndo) { lumen.undo(); return; } editor.flush(); edits.undo(); },
    redo: () => { if (!ownRedo) { lumen.redo(); return; } editor.flush(); edits.redo(); },
  };
  useRegisterUndoTarget({ ...history, canUndo: ownUndo || lumen.canUndo, canRedo: ownRedo || lumen.canRedo });
  const unsaved = edits.hasChanges || editor.hasPendingEdits;
  const save = () => { editor.flush(); edits.commit(); };
  const discard = () => lumen.askConfirm({
    title: "Discard your changes to this sermon?",
    body: "The sermon goes back to how it was last saved.",
    confirmLabel: "Discard changes",
    danger: true,
    onConfirm: () => { editor.discard(); edits.discardAll(); },
  });
  // Lets closing Lumen ask about edits not yet saved.
  useEffect(() => {
    setSermonEditorChangesCheck(() => { editor.flush(); return edits.hasChangesNow(); });
    return () => setSermonEditorChangesCheck(null);
  });
  const [paneOpen, setPaneOpen] = useState(false);
  const look = slideLookOf(lumen, editor.display, editor.section);
  const hasVideo = (!!editor.section?.lookId && isCustomBackground(look) && look.mediaType === "video") || !!selectedVideoBox(editor);
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldMenu = useTextFieldMenu();
  useSermonShortcuts(lumen, editor, slideImport, rootRef, history);
  useRegisterPresentTarget("Present this sermon from the start (F5)", () => presentSermon(lumen, editor, 0));
  // Templates stays until a slide is changed; after that the sermon is the user's own.
  const untouched = useMemo(() => isUntouched(sermon.untouchedKey, editor.slides.map((slide) => slide.section)), [sermon.untouchedKey, editor.slides]);
  const templatesOpen = untouched && lumen.state.sermonRibbonTab === "templates";
  const { patch } = lumen;
  const leftTemplates = !untouched && lumen.state.sermonRibbonTab === "templates";
  useEffect(() => {
    if (leftTemplates) patch({ sermonRibbonTab: "home" });
  }, [leftTemplates, patch]);

  return (
    <div
      ref={rootRef}
      className="relative flex-1 flex flex-col min-w-0 min-h-0"
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === "Escape" && editor.painterSourceId) { keyEvent.stopPropagation(); editor.setPainterSourceId(null); }
      }}
      onContextMenu={fieldMenu.onContextMenu}
    >
      <SermonRibbon
        lumen={lumen}
        editor={editor}
        slideImport={slideImport}
        saveTemplate={saveTemplate.control}
        hasVideo={hasVideo}
        paneOpen={paneOpen}
        onTogglePane={() => setPaneOpen(!paneOpen)}
        showTemplates={untouched}
        templateId={sermon.templateId}
        actions={(
          <>
            {unsaved && <EditorSecondaryButton onClick={discard} title="Go back to the last saved sermon">Discard</EditorSecondaryButton>}
            <EditorSaveButton onClick={save} saved={!unsaved} />
          </>
        )}
      />
      <div className="flex-1 flex min-h-0">
        <SlideThumbnails
          lumen={lumen}
          editor={editor}
          header={<SermonHeader editor={editor} />}
          onDropFiles={(files, atIndex) => slideImport.importDesignedSlides(files, atIndex)}
        />
        <div
          className="flex-1 flex flex-col min-w-0 min-h-0 bg-bg"
          onDragOver={(dragEvent) => { if (dragEvent.dataTransfer.types.includes("Files")) dragEvent.preventDefault(); }}
          onDrop={(dropEvent) => {
            const files = [...dropEvent.dataTransfer.files];
            if (files.length === 0) return;
            dropEvent.preventDefault();
            slideImport.dropOnSlide(files);
          }}
        >
          {templatesOpen ? <SermonTemplatesTab lumen={lumen} editor={editor} templateId={sermon.templateId} /> : (
            <>
              <SlideCanvas lumen={lumen} editor={editor} showStepBadges={lumen.state.sermonRibbonTab === "animations" || paneOpen} />
              <NotesBar editor={editor} />
            </>
          )}
        </div>
        {paneOpen && <AnimationPane editor={editor} onClose={() => setPaneOpen(false)} />}
      </div>
      {lumen.state.sermonRibbonTab === "file" && (
        <SermonBackstage
          lumen={lumen}
          sermonDocument={{ sermon, editor, saveTemplate: saveTemplate.control, onBack: () => lumen.patch({ sermonRibbonTab: "home" }) }}
        />
      )}
      {saveTemplate.element}
      {fieldMenu.element}
    </div>
  );
}
