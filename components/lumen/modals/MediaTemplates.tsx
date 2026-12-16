"use client";

import type { SongStyle } from "../data";
import { MySermonTemplates } from "../sermonWorkspace/MySermonTemplates";
import { useNewSermon } from "../sermonWorkspace/SermonLibrary";
import { useSermonDisplay } from "../sermonWorkspace/SlidePicture";
import { MyTemplates } from "../songWorkspace/MyTemplates";
import type { UseLumen } from "../useLumen";

const NEW_SONG_LABEL = "New song with this design";

// The Media tab's Templates: the user's own song and sermon templates, each kind in its own group, to manage or start from.
export function MediaTemplates({ lumen }: { lumen: UseLumen }) {
  const display = useSermonDisplay(lumen);
  const newSermon = useNewSermon(lumen);

  const startSong = (style: SongStyle) => {
    lumen.patch({ songEditorOpen: true, songEditorMode: "create", songEditorTab: "lyrics", newSongStyle: style, sidebarDrawerOpen: false });
  };
  const startSermon = (templateId: string) => {
    newSermon.startFrom(templateId);
    lumen.patch({ sidebarTab: "sermons", mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false });
  };

  return (
    <div className="mt-4">
      <MyTemplates
        lumen={lumen}
        style={null}
        onPick={startSong}
        heading="Song templates"
        useLabel={NEW_SONG_LABEL}
        previewUseLabel={NEW_SONG_LABEL}
        emptyHint="Save one in the song editor with Save as template, or import a .lumentemplate file."
      />
      <MySermonTemplates
        lumen={lumen}
        display={display}
        onPick={startSermon}
        heading="Sermon templates"
        useLabel="New sermon from this template"
        emptyHint="Save one in Sermons with File → Save as Template, or import a .lumentemplate file."
      />
    </div>
  );
}
