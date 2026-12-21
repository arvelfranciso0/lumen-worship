"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "../cx";
import { fontClassOf, isCustomBackground, type SongStyle } from "../data";
import { backToBuilderPatch } from "../lineups/builderReturn";
import type { SongEditorTab } from "../lumenState";
import { SongEditorLyricsField } from "../modals/SongEditorLyricsField";
import { SongEditorMetadataFields } from "../modals/SongEditorMetadataFields";
import { useSongEditorForm } from "../modals/useSongEditorForm";
import { AnimationPane } from "../sermonWorkspace/AnimationPane";
import { NotesBar } from "../sermonWorkspace/NotesBar";
import { AnimationsTab } from "../sermonWorkspace/ribbon/AnimationsTab";
import { DesignTab, type ThemeChoice } from "../sermonWorkspace/ribbon/DesignTab";
import { HomeTab } from "../sermonWorkspace/ribbon/HomeTab";
import { InsertTab } from "../sermonWorkspace/ribbon/InsertTab";
import { PlaybackTab, selectedVideoBox } from "../sermonWorkspace/ribbon/SlideShowTab";
import { TransitionsTab } from "../sermonWorkspace/ribbon/TransitionsTab";
import { SlideImportStatus } from "../sermonWorkspace/SermonRibbon";
import { SlideCanvas } from "../sermonWorkspace/SlideCanvas";
import { isPageOf, slideLookOf } from "../sermonWorkspace/SlidePicture";
import { SlideThumbnails } from "../sermonWorkspace/SlideThumbnails";
import { useSlideEditor, type SermonInfo, type SlideDisplay, type SlideSource } from "../sermonWorkspace/useSermonEditor";
import { useSermonShortcuts } from "../sermonWorkspace/useSermonShortcuts";
import { useSlideImport } from "../sermonWorkspace/useSlideImport";
import { useTextFieldMenu } from "../sermonWorkspace/useTextFieldMenu";
import { schemeOfLook, themedSections, themeIdOf } from "../song/slideThemes";
import { sameSongStyle, SYSTEM_SONG_STYLE } from "../song/songStyle";
import type { UseLumen } from "../useLumen";
import { EditorSaveButton, EditorSecondaryButton } from "../workspace/EditorActions";
import { Ribbon, type RibbonTab } from "../workspace/Ribbon";
import { useRegisterUndoTarget } from "../workspace/undoTarget";
import { SlideRailHeader } from "../workspace/SlideRail";
import { SongChordSheet, SongChordsRibbon } from "./SongChords";
import { SongLyricsRibbon } from "./SongLyricsRibbon";
import { SongTemplateGallery } from "./SongTemplateGallery";
import { nextTemplateName, TEMPLATE_NAME_MAX_LENGTH, templateStyleOf } from "../song/userTemplates";
import { NameDialog } from "../workspace/NameDialog";
import { leaveSongEditor, setSongEditorChangesCheck } from "./songEditorLeave";
import { useRegisterPresentTarget } from "../workspace/presentTarget";

const TABS: RibbonTab<SongEditorTab>[] = [
  { id: "templates", label: "Templates", noCommands: true },
  { id: "lyrics", label: "Lyrics" },
  { id: "home", label: "Home" },
  { id: "insert", label: "Insert" },
  { id: "design", label: "Design" },
  { id: "transitions", label: "Transitions" },
  { id: "animations", label: "Animations" },
  { id: "chords", label: "Chords" },
];
const PLAYBACK_TAB: RibbonTab<SongEditorTab> = { id: "playback", label: "Playback", contextual: true };

// Songs have no sermon details; imported pages fit the screen.
const SONG_SLIDE_INFO: SermonInfo = { title: "", preacher: "", date: "", series: "", slideFit: "fit" };

const SECTION_HEADING_CLASS = "mb-2.5 text-[11px] font-semibold tracking-[.06em] uppercase text-faint";

// Adding or editing a song with the Sermons slide editor: Lyrics fills in the slides, the other tabs design them. Nothing saves until Save.
export function SongWorkspace({ lumen }: { lumen: UseLumen }) {
  const { state, patch, allLooks, sermonDefaultLook, sermonTextColor } = lumen;
  const form = useSongEditorForm(lumen, { keepOpen: true });
  const [slideIndex, setSlideIndex] = useState(0);
  const [paneOpen, setPaneOpen] = useState(false);
  const [namingTemplate, setNamingTemplate] = useState(false);
  const lyricsRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldMenu = useTextFieldMenu();
  const { setSlides } = form;

  // Slides show the song's own design, or with none Lumen's words on a plain black (light theme: white) background.
  const ownStyle = form.style;
  const display = useMemo<SlideDisplay>(() => {
    if (!ownStyle) {
      return {
        defaultLook: sermonDefaultLook,
        lyricStyle: SYSTEM_SONG_STYLE.lyricStyle, fontClassName: fontClassOf(SYSTEM_SONG_STYLE.font),
        scale: SYSTEM_SONG_STYLE.scale, textColor: "#ffffff", adaptTextToTheme: true, boxTextColor: sermonTextColor, canPresent: false, canSplitSlides: true, isPage: isPageOf(allLooks),
      };
    }
    return {
      defaultLook: allLooks.find((lookOption) => lookOption.id === ownStyle.lookId) ?? sermonDefaultLook,
      lyricStyle: ownStyle.lyricStyle, fontClassName: fontClassOf(ownStyle.font), scale: ownStyle.scale,
      textColor: ownStyle.lyricStyle.color || "#ffffff", adaptTextToTheme: false, canPresent: false, canSplitSlides: true, isPage: isPageOf(allLooks),
    };
  }, [allLooks, ownStyle, sermonDefaultLook, sermonTextColor]);

  // Ctrl+S runs the latest Save.
  const saveRef = useRef<() => void>(() => {});
  const source = useMemo<SlideSource>(() => ({
    id: form.isEdit ? form.song.id : "new-song", version: form.sections, info: SONG_SLIDE_INFO, sections: form.sections,
    save: (fields) => setSlides(fields.sections), commit: () => saveRef.current(), slideIndex, setSlideIndex,
    openTab: (tab) => patch({ songEditorTab: tab === "file" || tab === "slideShow" || tab === "tableDesign" || tab === "tableLayout" ? "home" : tab }), display,
  }), [form.isEdit, form.song.id, form.sections, setSlides, slideIndex, patch, display]);
  const editor = useSlideEditor(source);
  const slideImport = useSlideImport(lumen, editor);
  const history = { undo: () => { editor.flush(); form.undo(); }, redo: () => { editor.flush(); form.redo(); } };
  useSermonShortcuts(lumen, editor, slideImport, rootRef, history);
  useRegisterUndoTarget({ ...history, canUndo: form.canUndo || editor.hasPendingEdits, canRedo: form.canRedo && !editor.hasPendingEdits });

  // Lets the app's tab bar ask before leaving with unsaved changes.
  useEffect(() => {
    setSongEditorChangesCheck(() => { editor.flush(); return form.hasChanges(); });
    return () => setSongEditorChangesCheck(null);
  });

  const look = slideLookOf(lumen, display, editor.section);
  const hasVideo = (!!editor.section?.lookId && isCustomBackground(look) && look.mediaType === "video") || !!selectedVideoBox(editor);
  const tabs = hasVideo ? [...TABS.slice(0, -1), PLAYBACK_TAB, TABS[TABS.length - 1]] : TABS;
  const tab = tabs.some((candidate) => candidate.id === state.songEditorTab) ? state.songEditorTab : "home";
  const editingSlides = tab !== "lyrics" && tab !== "chords" && tab !== "templates";

  const selectTab = (tabId: SongEditorTab) => { editor.flush(); patch({ songEditorTab: tabId }); };
  // Templates has no command row to show a problem in, so a missing title is shown on Lyrics.
  const save = () => {
    editor.flush();
    if (tab === "templates" && !form.title.trim()) selectTab("lyrics");
    return form.submit();
  };
  // Present (and F5) saves the song, then shows it from its first slide.
  const saveAndPresent = () => {
    if (lumen.isPresenting) return;
    const songId = save();
    if (!songId) return;
    // Keeps the lineup it was opened from, so Next carries on through that lineup.
    const shown = lumen.view ?? lumen.liveTarget;
    lumen.goLive(shown.kind === "song" && shown.songId === songId ? { ...shown, slideIndex: undefined } : { kind: "song", songId }, 0);
    lumen.startPresenting();
  };
  useEffect(() => { saveRef.current = () => { save(); }; });
  useRegisterPresentTarget("Save this song and present it from the start (F5)", saveAndPresent);
  const unsaved = form.changed || editor.hasPendingEdits;
  // A song made for a lineup goes back to the lineup builder.
  const builderReturn = state.builderReturn?.kind === "song" ? state.builderReturn : null;
  const close = () => leaveSongEditor(lumen, () => {
    editor.discard();
    form.close();
    if (builderReturn) patch(backToBuilderPatch(builderReturn));
  });
  const discard = () => lumen.askConfirm({
    title: "Discard your changes to this song?",
    body: form.isEdit ? "The song goes back to how it was last saved." : "The new song goes back to empty.",
    confirmLabel: "Discard changes",
    danger: true,
    onConfirm: () => { editor.discard(); form.revert(); },
  });

  // Themes set the song's design (Lumen's is no design of its own); slides drop their own backgrounds (imported pages stay)
  // and text boxes take the theme's text.
  const isPage = isPageOf(allLooks);
  const templateStyle = templateStyleOf(form.style, editor.slides.map((slide) => slide.section), isPage);
  const themes: ThemeChoice = {
    activeId: form.style ? themeIdOf(form.style) : "lumen",
    previewOf: (themeId) => (themeId === "lumen" ? {
      style: { ...SYSTEM_SONG_STYLE, lyricStyle: { ...SYSTEM_SONG_STYLE.lyricStyle, color: sermonTextColor } },
      look: sermonDefaultLook,
    } : undefined),
    isPage,
    song: {
      style: form.style ?? SYSTEM_SONG_STYLE,
      setStyle: (style) => form.setStyle(sameSongStyle(style, SYSTEM_SONG_STYLE) ? null : style),
    },
    saveTemplate: {
      onClick: () => setNamingTemplate(true),
      disabled: !templateStyle,
      title: templateStyle
        ? "Save this song's background and lyric font, size and style as one of your templates"
        : "This song uses Lumen's design. Pick a theme or template, or give every slide a background, first.",
    },
    pick: (themeStyle, colors) => {
      const style = themeStyle && !sameSongStyle(themeStyle, SYSTEM_SONG_STYLE) ? themeStyle : null;
      const textColor = (style ?? SYSTEM_SONG_STYLE).lyricStyle.color || "#ffffff";
      const sections = editor.slides.map((slide) => slide.section);
      const themed = themedSections(sections, style, { isPage, defaultTextColor: textColor, forSong: true, colors });
      form.setStyle(style);
      editor.updateSlides((previous) => previous.map((slide, slideIndex) => ({ ...slide, section: themed[slideIndex] ?? slide.section })));
    },
  };

  // A template sets the song's design; a new song with no words yet goes on to Lyrics.
  const pickTemplate = (style: SongStyle) => {
    themes.pick(style, schemeOfLook(style.lookId));
    if (!form.isEdit && !form.lyricsText.trim()) selectTab("lyrics");
  };

  const title = form.title.trim() || (form.isEdit ? form.song.title : "New song");
  const slideCount = editor.slides.length;
  const status = form.error || form.notice;

  return (
    <div
      ref={rootRef}
      className="flex-1 flex flex-col min-w-0 min-h-0"
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === "Escape" && editor.painterSourceId) { keyEvent.stopPropagation(); editor.setPainterSourceId(null); }
      }}
      onContextMenu={fieldMenu.onContextMenu}
    >
      <Ribbon
        label="Song editor"
        tabs={tabs}
        activeTab={tab}
        onSelect={selectTab}
        actions={(
          <>
            {unsaved && <EditorSecondaryButton onClick={discard} title="Go back to the last saved song">Discard</EditorSecondaryButton>}
            <EditorSecondaryButton
              onClick={() => setNamingTemplate(true)}
              disabled={!templateStyle}
              title={templateStyle
                ? "Save this song's background and lyric font, size and style as one of your templates"
                : "This song uses Lumen's design. Pick a template, or give every slide a background, first."}
            >
              Save as template
            </EditorSecondaryButton>
            <EditorSecondaryButton onClick={close} title={builderReturn ? "Back to the lineup" : "Back to the song library"}>Close</EditorSecondaryButton>
            <EditorSaveButton onClick={save} saved={!unsaved && form.isEdit} empty={!unsaved && !form.isEdit} tourId="song-editor-save" />
          </>
        )}
      >
        {tab === "lyrics" && (
          <SongLyricsRibbon
            fileRef={form.fileRef}
            onFile={form.onFile}
            lyricsText={form.lyricsText}
            setLyricsText={form.setLyricsText}
            textareaRef={lyricsRef}
          />
        )}
        {tab === "home" && <HomeTab lumen={lumen} editor={editor} />}
        {tab === "insert" && <InsertTab lumen={lumen} editor={editor} slideImport={slideImport} />}
        {tab === "design" && (
          <DesignTab
            lumen={lumen}
            editor={editor}
            slideSize={false}
            themes={themes}
          />
        )}
        {tab === "transitions" && <TransitionsTab editor={editor} />}
        {tab === "animations" && <AnimationsTab editor={editor} paneOpen={paneOpen} onTogglePane={() => setPaneOpen(!paneOpen)} />}
        {tab === "playback" && <PlaybackTab editor={editor} />}
        {tab === "chords" && (
          <SongChordsRibbon
            lumen={lumen}
            edits={{ title: form.title, songKey: form.key, sections: form.sections, setSongKey: form.setKey, setLyricsText: form.setLyricsText }}
          />
        )}
        {status ? (
          <div
            role={form.error ? "alert" : "status"}
            className={cx("ml-auto flex-none self-center max-w-72 pl-3 text-[11.5px] line-clamp-3", form.error ? "text-danger" : "text-ok")}
          >
            {status}
          </div>
        ) : <SlideImportStatus slideImport={slideImport} />}
      </Ribbon>

      <div className="flex-1 flex min-h-0">
        <SlideThumbnails
          lumen={lumen}
          editor={editor}
          header={(
            <SlideRailHeader
              title={title}
              subtitle={(form.style ? "Own design" : "Lumen design") + " · " + slideCount + (slideCount === 1 ? " slide" : " slides")}
            />
          )}
          onDropFiles={(files, atIndex) => slideImport.importDesignedSlides(files, atIndex)}
        />
        <div
          className="flex-1 flex flex-col min-w-0 min-h-0 bg-bg"
          onDragOver={(dragEvent) => { if (editingSlides && dragEvent.dataTransfer.types.includes("Files")) dragEvent.preventDefault(); }}
          onDrop={(dropEvent) => {
            const files = [...dropEvent.dataTransfer.files];
            if (!editingSlides || files.length === 0) return;
            dropEvent.preventDefault();
            slideImport.dropOnSlide(files);
          }}
        >
          {tab === "lyrics" && (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="max-w-245 mx-auto p-[24px_28px]">
                <div className="flex gap-4 items-start max-[900px]:flex-col">
                  <div className="w-80 flex-none max-[900px]:w-full p-4 border border-border bg-panel">
                    <div className={SECTION_HEADING_CLASS}>Details</div>
                    <SongEditorMetadataFields
                      title={form.title}
                      onTitleChange={(value) => { form.setTitle(value); form.setError(""); }}
                      artist={form.artist}
                      onArtistChange={form.setArtist}
                      songKey={form.key}
                      onKeyChange={form.setKey}
                      bpm={form.bpm}
                      onBpmChange={form.setBpm}
                      cat={form.cat}
                      onCatChange={form.setCat}
                      tagsText={form.tagsText}
                      onTagsTextChange={form.setTagsText}
                      ccli={form.ccli}
                      onCcliChange={form.setCcli}
                    />
                  </div>
                  <div className="flex-1 min-w-0 max-[900px]:w-full p-4 border border-border bg-panel">
                    <div className={SECTION_HEADING_CLASS}>Lyrics</div>
                    <SongEditorLyricsField
                      lyricsText={form.lyricsText}
                      onLyricsTextChange={form.setLyricsText}
                      error=""
                      rows={22}
                      textareaRef={lyricsRef}
                    />
                  </div>
                </div>
                <LyricsNextBar ready={!!form.title.trim() && !!form.lyricsText.trim()} onNext={() => selectTab("home")} />
              </div>
            </div>
          )}

          {tab === "templates" && <SongTemplateGallery lumen={lumen} style={form.style} onPick={pickTemplate} />}

          {tab === "chords" && <SongChordSheet sections={form.sections} onGoToLyrics={() => selectTab("lyrics")} />}

          {editingSlides && (
            <>
              <SlideCanvas lumen={lumen} editor={editor} showStepBadges={tab === "animations" || paneOpen} />
              <NotesBar editor={editor} />
            </>
          )}
        </div>
        {editingSlides && paneOpen && <AnimationPane editor={editor} onClose={() => setPaneOpen(false)} />}
      </div>
      {fieldMenu.element}
      {namingTemplate && templateStyle && (
        <NameDialog
          title="Save as template"
          fieldLabel="Template name"
          submitLabel="Save template"
          name={nextTemplateName(state.userSongTemplates)}
          maxLength={TEMPLATE_NAME_MAX_LENGTH}
          keepUnchanged
          onCancel={() => setNamingTemplate(false)}
          onSubmit={(name) => {
            setNamingTemplate(false);
            const template = lumen.saveSongTemplate(name, templateStyle);
            form.setNotice("Saved “" + template.name + "” to My templates, in the Templates tab.");
          }}
        />
      )}
    </div>
  );
}

// Below the lyrics: goes on to Home once the song has a title and words.
function LyricsNextBar({ ready, onNext }: { ready: boolean; onNext: () => void }) {
  return (
    <div className="mt-4 flex items-center justify-end gap-3">
      <span className="text-[12px] text-faint">
        {ready ? "Next, design the slides in Home." : "Add a title and lyrics to go on to Home."}
      </span>
      <button
        onClick={onNext}
        disabled={!ready}
        title={ready ? "Go to Home to design the slides" : "Add a title and lyrics first"}
        className="h-9 px-5 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer hover:brightness-110 disabled:bg-panel2 disabled:text-muted disabled:font-medium disabled:cursor-default disabled:hover:brightness-100"
      >
        Next →
      </button>
    </div>
  );
}
