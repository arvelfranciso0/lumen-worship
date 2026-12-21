"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Section, SongStyle } from "../data";
import { nameForNew } from "../lineups/builderReturn";
import { mergeLyricsIntoSlides } from "../song/sectionMatching";
import { extractMetadataHeader, parseLyricsBlock, sectionsToText } from "../song/songImport";
import type { UseLumen } from "../useLumen";

// The parts of the draft that Undo and Redo step through.
type Draft = { slides: Section[]; style: SongStyle | null };
type History = { past: Draft[]; future: Draft[] };

const EMPTY_HISTORY: History = { past: [], future: [] };

type Fields = { title: string; artist: string; key: string; bpm: string; cat: string; tagsText: string; ccli: string };
const BLANK_FIELDS: Fields = { title: "", artist: "", key: "", bpm: "", cat: "", tagsText: "", ccli: "" };
const fieldsKeyOf = (fields: Fields) => JSON.stringify([fields.title, fields.artist, fields.key, fields.bpm, fields.cat, fields.tagsText, fields.ccli]);
const EMPTY_SLIDES: Section[] = parseLyricsBlock("");
// Changes this close together are undone in one step, so typing isn't undone a letter at a time.
const UNDO_GROUP_MS = 1000;
const UNDO_LIMIT = 100;

// Owns the create/edit song form: details, the slides (with their designs), the song's design, undo, and saving.
export function useSongEditorForm(lumen: UseLumen, { keepOpen = false } = {}) {
  const { state, patch, song, songBaseSections, saveEditedSlides, setSongMetaOverride, addSong, addMadeToLineup } = lumen;
  const isEdit = state.songEditorMode === "edit";

  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [key, setKey] = useState("");
  const [bpm, setBpm] = useState("");
  const [cat, setCat] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [ccli, setCcli] = useState("");
  const [lyricsText, setLyricsTextState] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // The slides with their designs, and the song's own design (null uses the default design).
  const [draft, setDraft] = useState<Draft>({ slides: EMPTY_SLIDES, style: null });
  const [history, setHistoryState] = useState<History>(EMPTY_HISTORY);
  // The newest draft and history, ahead of rendering, so Save or Undo right after the slide editor flushes sees its edits.
  const draftRef = useRef(draft);
  const historyRef = useRef(history);
  const lastChangeAtRef = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    draftRef.current = draft;
    historyRef.current = history;
  }, [draft, history]);

  const setHistory = (next: History) => {
    historyRef.current = next;
    setHistoryState(next);
  };

  // What was loaded, to tell whether anything has changed since.
  const [loaded, setLoaded] = useState<{ draft: Draft; fields: Fields }>({ draft, fields: BLANK_FIELDS });
  const fields: Fields = { title, artist, key, bpm, cat, tagsText, ccli };
  const fieldsKey = fieldsKeyOf(fields);

  const load = (fields: Fields, slides: Section[], style: SongStyle | null) => {
    setTitle(fields.title); setArtist(fields.artist); setKey(fields.key); setBpm(fields.bpm); setCat(fields.cat);
    setTagsText(fields.tagsText); setCcli(fields.ccli); setError(""); setNotice("");
    const loadedDraft = { slides, style };
    setDraft(loadedDraft);
    setLoaded({ draft: loadedDraft, fields });
    setHistoryState(EMPTY_HISTORY);
    setLyricsTextState(slides === EMPTY_SLIDES ? "" : sectionsToText(slides));
  };

  const reset = () => load(BLANK_FIELDS, EMPTY_SLIDES, null);

  // Loads the song (or a blank one) whenever the editor opens or switches to another song.
  const openKey = !state.songEditorOpen ? "closed" : isEdit ? "edit:" + song.id : "create";
  const [loadedKey, setLoadedKey] = useState("closed");
  if (loadedKey !== openKey) {
    setLoadedKey(openKey);
    if (openKey.startsWith("edit:")) {
      load({
        title: song.title, artist: song.artist, key: song.key, bpm: song.bpm, cat: song.cat,
        tagsText: song.tags.join(", "), ccli: song.ccli || "",
      }, songBaseSections, song.style ?? null);
    } else if (openKey === "create") {
      load({ ...BLANK_FIELDS, title: nameForNew(state.builderReturn, "song") }, EMPTY_SLIDES, state.newSongStyle);
    }
  }
  // A template's design is for the one new song it started.
  useEffect(() => {
    if (loadedKey === "create" && state.newSongStyle) patch({ newSongStyle: null });
  }, [loadedKey, state.newSongStyle, patch]);

  // Whether anything differs from what was loaded or last saved, including slide edits just flushed.
  const hasChanges = () => draftRef.current !== loaded.draft || fieldsKey !== fieldsKeyOf(loaded.fields);
  const changed = draft !== loaded.draft || fieldsKey !== fieldsKeyOf(loaded.fields);

  const markSaved = () => { setLoaded({ draft: draftRef.current, fields }); setError(""); };
  // Goes back to the song as it was last saved.
  const revert = () => load(loaded.fields, loaded.draft.slides, loaded.draft.style);

  // Applies a change to the draft, remembering the previous one for Undo unless it was moments ago.
  const changeDraft = useCallback((change: (previous: Draft) => Draft, options: { fromLyrics?: boolean } = {}) => {
    const previous = draftRef.current;
    const next = change(previous);
    if (next === previous) return;
    const now = Date.now();
    const grouped = now - lastChangeAtRef.current < UNDO_GROUP_MS;
    lastChangeAtRef.current = now;
    const current = historyRef.current;
    const nextHistory = grouped ? { ...current, future: [] } : { past: [...current.past.slice(-UNDO_LIMIT), previous], future: [] };
    historyRef.current = nextHistory;
    setHistoryState(nextHistory);
    draftRef.current = next;
    setDraft(next);
    if (!options.fromLyrics) setLyricsTextState(sectionsToText(next.slides));
  }, []);

  const setSlides = useCallback((slides: Section[]) => {
    changeDraft((previous) => (previous.slides === slides ? previous : { ...previous, slides }));
  }, [changeDraft]);

  const setStyle = useCallback((style: SongStyle | null) => {
    changeDraft((previous) => ({ ...previous, style }));
  }, [changeDraft]);

  // Typing in Lyrics: slides follow the words, keeping the designs of slides that match.
  const setLyricsText = useCallback((text: string) => {
    setLyricsTextState(text);
    changeDraft((previous) => ({ ...previous, slides: mergeLyricsIntoSlides(previous.slides, parseLyricsBlock(text)) }), { fromLyrics: true });
  }, [changeDraft]);

  const stepHistory = (direction: "undo" | "redo") => {
    const { past, future } = historyRef.current;
    const restored = (direction === "undo" ? past : future).at(-1);
    if (!restored) return;
    lastChangeAtRef.current = 0;
    const current = draftRef.current;
    setHistory(direction === "undo"
      ? { past: past.slice(0, -1), future: [...future, current] }
      : { past: [...past, current], future: future.slice(0, -1) });
    draftRef.current = restored;
    setDraft(restored);
    setLyricsTextState(sectionsToText(restored.slides));
  };

  const close = () => { patch({ songEditorOpen: false }); reset(); };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    // Fills in only what the file names, so a file of lyrics alone keeps the song's details.
    reader.onload = () => {
      const parsed = extractMetadataHeader(String(reader.result || ""));
      if (parsed.title) setTitle(parsed.title);
      if (parsed.artist) setArtist(parsed.artist);
      if (parsed.key) setKey(parsed.key);
      if (parsed.bpm) setBpm(parsed.bpm);
      if (parsed.cat) setCat(parsed.cat);
      if (parsed.tags.length) setTagsText(parsed.tags.join(", "));
      if (parsed.ccli) setCcli(parsed.ccli);
      if (parsed.body.trim()) setLyricsText(parsed.body);
      setError("");
    };
    reader.onerror = () => setError(file.name + " couldn't be read.");
    reader.readAsText(file);
  };

  // Saves the song and returns its id, or false when it can't be saved yet.
  const submit = (): string | false => {
    const tags = tagsText.split(",").map((tag) => tag.trim()).filter(Boolean);
    const { slides, style } = draftRef.current;
    if (isEdit) {
      if (!hasChanges()) return song.id;
      saveEditedSlides(slides);
      setSongMetaOverride(song.id, {
        title: title.trim() || song.title, artist: artist.trim(), key: key.trim(), bpm: bpm.trim(),
        cat: cat.trim() || song.cat, tags, ccli: ccli.trim(), style,
      });
      if (keepOpen) markSaved();
      else close();
      return song.id;
    }
    if (!title.trim()) { setError("Add a title before saving."); return false; }
    // A new song opens as a preview on the Songs tab; what's on screen stays.
    const songId = addSong({
      title: title.trim(), artist: artist.trim(), key: key.trim(), bpm: bpm.trim(),
      cat: cat.trim() || "Contemporary", tags, ccli: ccli.trim(), sections: slides,
    }, { style });
    addMadeToLineup("song", songId);
    // The editor stays open on the new song, now editing it.
    if (keepOpen) {
      patch({ songEditorMode: "edit" });
      setLoadedKey("edit:" + songId);
      markSaved();
      return songId;
    }
    reset();
    setNotice("“" + title.trim() + "” is in your library. The screen didn't change.");
    return songId;
  };

  return {
    isEdit, song,
    title, setTitle, artist, setArtist, key, setKey, bpm, setBpm, cat, setCat,
    tagsText, setTagsText, ccli, setCcli, lyricsText, setLyricsText, error, setError, notice, setNotice,
    style: draft.style, setStyle, sections: draft.slides, setSlides,
    canUndo: history.past.length > 0, canRedo: history.future.length > 0,
    undo: () => stepHistory("undo"), redo: () => stepHistory("redo"), hasChanges, changed,
    fileRef, close, revert, onFile, submit,
  };
}
