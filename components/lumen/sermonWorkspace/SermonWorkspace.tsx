"use client";

import { useRef, useState } from "react";
import { isCustomBackground, type Sermon } from "../data";
import { sermonSubtitle } from "../sermons/sermons";
import { AnimationPane } from "./AnimationPane";
import { NotesBar } from "./NotesBar";
import { SermonInfoDialog } from "./SermonInfoDialog";
import { SermonBackstage } from "./SermonBackstage";
import { SermonRibbon } from "./SermonRibbon";
import { SlideCanvas } from "./SlideCanvas";
import { SlideThumbnails } from "./SlideThumbnails";
import { slideLookOf, useSermonDisplay } from "./SlidePicture";
import { useSermonEditor, type SermonEditor } from "./useSermonEditor";
import { useSlideImport } from "./useSlideImport";
import { useSermonShortcuts } from "./useSermonShortcuts";
import { useTextFieldMenu } from "./useTextFieldMenu";
import type { UseLumen } from "../useLumen";
import { SlideRailHeader } from "../workspace/SlideRail";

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
      hint="File → Info edits the sermon's details"
    />
  );
}

function SermonDocument({ lumen, sermon }: { lumen: UseLumen; sermon: Sermon }) {
  const display = useSermonDisplay(lumen);
  const editor = useSermonEditor(lumen, sermon, display);
  const slideImport = useSlideImport(lumen, editor);
  const [paneOpen, setPaneOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const look = slideLookOf(lumen, editor.display, editor.section);
  const hasVideo = !!editor.section?.lookId && isCustomBackground(look) && look.mediaType === "video";
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldMenu = useTextFieldMenu();
  useSermonShortcuts(lumen, editor, slideImport, rootRef);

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
        hasVideo={hasVideo}
        paneOpen={paneOpen}
        onTogglePane={() => setPaneOpen(!paneOpen)}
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
            slideImport.importDesignedSlides(files);
          }}
        >
          <SlideCanvas lumen={lumen} editor={editor} showStepBadges={lumen.state.sermonRibbonTab === "animations" || paneOpen} />
          <NotesBar editor={editor} />
        </div>
        {paneOpen && <AnimationPane editor={editor} onClose={() => setPaneOpen(false)} />}
      </div>
      {lumen.state.sermonRibbonTab === "file" && (
        <SermonBackstage
          lumen={lumen}
          sermonDocument={{ sermon, editor, onBack: () => lumen.patch({ sermonRibbonTab: "home" }), onEditInfo: () => setInfoOpen(true) }}
        />
      )}
      {fieldMenu.element}
      {infoOpen && (
        <SermonInfoDialog
          creating={false}
          initial={editor.info}
          onCancel={() => setInfoOpen(false)}
          onDone={(details) => { editor.updateInfo(details); setInfoOpen(false); }}
        />
      )}
    </div>
  );
}
