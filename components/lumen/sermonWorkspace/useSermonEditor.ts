"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Section, Sermon, SlideAnimation, SlideFit, SlideTextBox } from "../data";
import { createTextBoxId, designFromPlain, linesFromTextBoxes, newTextBox, nextBoxTop } from "../sermons/slideDesign";
import { animationsOf, buildTimeline, createAnimationId, syncBlankAnimations } from "../sermons/slideAnimation";
import { moveElement } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";

// One slide in the editor; sourceIndex is its position in the last saved copy, or null when added since.
export type SlideDraft = { key: string; sourceIndex: number | null; section: Section };
export type SermonInfo = Pick<Sermon, "title" | "preacher" | "date" | "series"> & { slideFit: SlideFit };
// generation changes when the document is replaced; revision counts edits, savedRevision the last one saved.
type SermonDocument = { info: SermonInfo; slides: SlideDraft[]; generation: number; revision: number; savedRevision: number };
type SavedFields = Pick<Sermon, keyof SermonInfo | "sections">;

// Edits wait this long after the last change before they're saved.
const SAVE_DELAY_MS = 400;
// Pause after a preview step's animations finish before the next step starts.
const PREVIEW_PAUSE_MS = 900;

let slideKeyCounter = 0;
const nextSlideKey = () => "slide-" + (slideKeyCounter += 1);

export function slideDraftOf(section: Section, sourceIndex: number | null = null): SlideDraft {
  return { key: nextSlideKey(), sourceIndex, section };
}

function documentOf(sermon: Sermon, generation: number): SermonDocument {
  return {
    info: { title: sermon.title, preacher: sermon.preacher, date: sermon.date, series: sermon.series, slideFit: sermon.slideFit ?? "fit" },
    slides: sermon.sections.map((section, sectionIndex) => slideDraftOf(section, sectionIndex)),
    generation, revision: 0, savedRevision: 0,
  };
}

function sameSaved(saved: SavedFields, sermon: Sermon): boolean {
  return saved.sections === sermon.sections && saved.title === sermon.title && saved.preacher === sermon.preacher
    && saved.date === sermon.date && saved.series === sermon.series && (saved.slideFit ?? "fit") === (sermon.slideFit ?? "fit");
}

// Keeps a designed slide's plain lines and fill-in animations in step with its boxes.
function normalizedSection(section: Section, previous: Section): Section {
  if (!section.textBoxes) return section;
  const textBoxes = section.textBoxes.map((box) => {
    if (box.animation === undefined && box.appearOnNext === undefined) return box;
    const cleaned = { ...box };
    delete cleaned.animation;
    delete cleaned.appearOnNext;
    return cleaned;
  });
  const animations = syncBlankAnimations(textBoxes, animationsOf(section));
  const lines = linesFromTextBoxes(textBoxes);
  const linesChanged = lines.join("\n") !== previous.lines.join("\n");
  const next: Section = { ...section, textBoxes, lines };
  if (animations.length > 0) next.animations = animations;
  else delete next.animations;
  if (linesChanged) {
    delete next.lineHighlights;
    delete next.lineChords;
  }
  return next;
}

// A copy of a slide whose boxes and animations get new ids, so it can sit beside the original.
function freshCopyOf(section: Section): Section {
  if (!section.textBoxes) return { ...section };
  const textBoxes = section.textBoxes.map((box) => ({ ...box, id: createTextBoxId() }));
  const boxIds = new Map(section.textBoxes.map((box, boxIndex) => [box.id, textBoxes[boxIndex].id]));
  const animations = animationsOf(section).map((animation) => ({
    ...animation, id: createAnimationId(), boxId: boxIds.get(animation.boxId) ?? animation.boxId,
  }));
  return { ...section, textBoxes, animations };
}

export type BoxOrder = "front" | "back" | "forward" | "backward";

type Preview = { step: number; run: number; auto: boolean };

// The Sermons tab editor's state: the sermon being edited (saved shortly after each change), the slide and box selected, and previews.
export function useSermonEditor(lumen: UseLumen, sermon: Sermon) {
  const { saveSermon, state, patch, sermonTextColor: textColor } = lumen;
  const [document, setDocument] = useState<SermonDocument>(() => documentOf(sermon, 0));
  // What this editor last saved, so its own saves aren't mistaken for edits made elsewhere.
  const [saved, setSaved] = useState<SavedFields>(sermon);
  const [seenSermon, setSeenSermon] = useState(sermon);
  // Selected boxes in the order they were picked; the last is the one the ribbon shows.
  const [selectedBoxIds, setSelectedBoxIds] = useState<string[]>([]);
  // Extra slides selected in the slide list (Ctrl+A, Shift- or Ctrl-click); empty means just the current slide.
  const [slideSelection, setSlideSelection] = useState<{ keys: string[]; anchorKey: string | null }>({ keys: [], anchorKey: null });
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [selectedAnimationId, setSelectedAnimationId] = useState<string | null>(null);
  // The box whose animations the Animation Painter copies onto the next box clicked.
  const [painterSourceId, setPainterSourceId] = useState<string | null>(null);
  // While previewing, how many Next presses the slide has played; null is editing.
  const [preview, setPreview] = useState<Preview | null>(null);
  const [transitionRun, setTransitionRun] = useState(0);
  const documentRef = useRef(document);
  const saveTimerRef = useRef<number | null>(null);
  const importedPageIdsRef = useRef<string[]>([]);
  const saveSermonRef = useRef(saveSermon);
  useEffect(() => {
    documentRef.current = document;
    saveSermonRef.current = saveSermon;
  });

  // Undo, redo or an edit made elsewhere replaces the document; unsaved edits to the old one are dropped.
  if (seenSermon !== sermon) {
    setSeenSermon(sermon);
    if (!sameSaved(saved, sermon)) {
      setSaved(sermon);
      setDocument((previous) => documentOf(sermon, previous.generation + 1));
    }
  }

  // Saves the document now if it has unsaved edits; slides keep their keys and learn their new saved positions.
  const flush = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    const saving = documentRef.current;
    if (saving.revision === saving.savedRevision) return;
    const sections = saving.slides.map((slide) => slide.section);
    saveSermonRef.current(sermon.id, { ...saving.info, sections }, saving.slides.map((slide) => slide.sourceIndex), importedPageIdsRef.current);
    importedPageIdsRef.current = [];
    setSaved({ ...saving.info, sections });
    const savedIndexes = new Map(saving.slides.map((slide, slideIndex) => [slide.key, slideIndex]));
    const markSaved = (previous: SermonDocument): SermonDocument => (previous.generation !== saving.generation ? previous : {
      ...previous,
      savedRevision: saving.revision,
      slides: previous.slides.map((slide) => ({ ...slide, sourceIndex: savedIndexes.get(slide.key) ?? null })),
    });
    documentRef.current = markSaved(documentRef.current);
    setDocument(markSaved);
  }, [sermon.id]);

  // Drops edits not yet saved, for when the sermon is about to be deleted.
  const discard = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    documentRef.current = { ...documentRef.current, savedRevision: documentRef.current.revision };
  }, []);

  useEffect(() => () => flush(), [flush]);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(flush, SAVE_DELAY_MS);
  }, [flush]);

  const edit = useCallback((change: (previous: SermonDocument) => Pick<SermonDocument, "info" | "slides">) => {
    setDocument((previous) => ({ ...previous, ...change(previous), revision: previous.revision + 1 }));
    scheduleSave();
  }, [scheduleSave]);

  const { info, slides } = document;
  const slideIndex = Math.min(Math.max(state.sermonSlideIndex, 0), Math.max(slides.length - 1, 0));
  const current = slides[slideIndex] ?? null;
  const section = current?.section ?? null;

  // Shows a slide in the editor without changing which slides are selected in the list.
  const showSlide = useCallback((index: number) => {
    patch({ sermonSlideIndex: Math.max(0, index) });
    setSelectedBoxIds([]);
    setEditingBoxId(null);
    setSelectedAnimationId(null);
    setPreview(null);
  }, [patch]);

  const goToSlide = useCallback((index: number) => {
    showSlide(index);
    setSlideSelection({ keys: [], anchorKey: null });
  }, [showSlide]);

  // The selected slides' positions, in order; always includes the current slide.
  const selectedSlideIndexes = useMemo(() => {
    const indexes = slides.flatMap((slide, index) => (index === slideIndex || slideSelection.keys.includes(slide.key) ? [index] : []));
    return slideSelection.keys.includes(slides[slideIndex]?.key ?? "") || slideSelection.keys.length === 0 ? indexes : [slideIndex];
  }, [slides, slideIndex, slideSelection.keys]);

  const selectAllSlides = useCallback(() => {
    setSlideSelection({ keys: slides.map((slide) => slide.key), anchorKey: slides[slideIndex]?.key ?? null });
  }, [slides, slideIndex]);

  // Ctrl-click: adds a slide to the selection and shows it, or takes it out.
  const toggleSlideSelection = useCallback((index: number) => {
    const clicked = slides[index];
    if (!clicked) return;
    const keys = selectedSlideIndexes.map((selectedIndex) => slides[selectedIndex].key);
    if (!keys.includes(clicked.key)) {
      setSlideSelection({ keys: [...keys, clicked.key], anchorKey: clicked.key });
      showSlide(index);
      return;
    }
    const remaining = keys.filter((key) => key !== clicked.key);
    if (remaining.length === 0) return;
    setSlideSelection({ keys: remaining, anchorKey: remaining[remaining.length - 1] });
    if (index === slideIndex) showSlide(slides.findIndex((slide) => slide.key === remaining[remaining.length - 1]));
  }, [slides, slideIndex, selectedSlideIndexes, showSlide]);

  // Shift-click: selects every slide from the last one picked to this one.
  const selectSlideRange = useCallback((index: number) => {
    const anchorKey = slideSelection.anchorKey ?? slides[slideIndex]?.key ?? null;
    const anchorIndex = Math.max(0, slides.findIndex((slide) => slide.key === anchorKey));
    const [from, to] = anchorIndex <= index ? [anchorIndex, index] : [index, anchorIndex];
    setSlideSelection({ keys: slides.slice(from, to + 1).map((slide) => slide.key), anchorKey });
    showSlide(index);
  }, [slides, slideIndex, slideSelection.anchorKey, showSlide]);

  const updateInfo = useCallback((change: Partial<SermonInfo>) => {
    edit((previous) => ({ info: { ...previous.info, ...change }, slides: previous.slides }));
  }, [edit]);

  const updateSlides = useCallback((change: (slides: SlideDraft[]) => SlideDraft[]) => {
    edit((previous) => {
      const previousByKey = new Map(previous.slides.map((slide) => [slide.key, slide.section]));
      const nextSlides = change(previous.slides).map((slide) => {
        const before = previousByKey.get(slide.key);
        return before && before !== slide.section ? { ...slide, section: normalizedSection(slide.section, before) } : slide;
      });
      return { info: previous.info, slides: nextSlides };
    });
  }, [edit]);

  const currentKey = current?.key ?? null;
  const updateSection = useCallback((change: (section: Section) => Section) => {
    if (!currentKey) return;
    updateSlides((previous) => previous.map((slide) => (slide.key === currentKey ? { ...slide, section: change(slide.section) } : slide)));
  }, [currentKey, updateSlides]);

  // Inserts slides after the selected one (or at atIndex) and selects the first.
  const insertSlides = useCallback((sections: Section[], atIndex?: number) => {
    if (sections.length === 0) return;
    const insertAt = atIndex ?? (slides.length === 0 ? 0 : slideIndex + 1);
    updateSlides((previous) => [...previous.slice(0, insertAt), ...sections.map((added) => slideDraftOf(added)), ...previous.slice(insertAt)]);
    goToSlide(insertAt);
  }, [slides.length, slideIndex, updateSlides, goToSlide]);

  // Pastes copied slides after the last selected one.
  const pasteSlides = useCallback((sections: Section[]) => {
    insertSlides(sections.map(freshCopyOf), slides.length === 0 ? 0 : Math.max(...selectedSlideIndexes) + 1);
  }, [insertSlides, slides.length, selectedSlideIndexes]);

  const deleteSlides = useCallback((indexes: number[]) => {
    const keys = new Set(indexes.map((index) => slides[index]?.key).filter(Boolean));
    updateSlides((previous) => previous.filter((slide) => !keys.has(slide.key)));
    goToSlide(Math.min(Math.min(...indexes), slides.length - 1 - keys.size));
  }, [slides, updateSlides, goToSlide]);

  // Moves slides together so they land before the slide now at insertAt (slides.length puts them last); they stay selected.
  const moveSlides = useCallback((indexes: number[], insertAt: number) => {
    const keys = new Set(indexes.map((index) => slides[index]?.key).filter(Boolean));
    if (keys.size === 0) return;
    const reorder = (list: SlideDraft[]) => {
      const rest = list.filter((slide) => !keys.has(slide.key));
      const before = list.slice(0, Math.max(0, insertAt)).filter((slide) => !keys.has(slide.key)).length;
      return [...rest.slice(0, before), ...list.filter((slide) => keys.has(slide.key)), ...rest.slice(before)];
    };
    const reordered = reorder(slides);
    if (reordered.every((slide, index) => slide.key === slides[index].key)) return;
    updateSlides(reorder);
    showSlide(reordered.findIndex((slide) => slide.key === currentKey));
    setSlideSelection((previous) => ({ ...previous, keys: keys.size > 1 ? [...keys] : [] }));
  }, [slides, currentKey, updateSlides, showSlide]);

  // Copies the slides after the last of them.
  const duplicateSlides = useCallback((indexes: number[]) => {
    const sources = indexes.map((index) => slides[index]).filter(Boolean);
    if (sources.length > 0) insertSlides(sources.map((source) => freshCopyOf(source.section)), Math.max(...indexes) + 1);
  }, [slides, insertSlides]);

  // ---- Text boxes ----

  const designed = !!section && section.textBoxes !== undefined;
  const boxes = useMemo(() => section?.textBoxes ?? [], [section]);
  const selectedBoxes = useMemo(() => boxes.filter((box) => selectedBoxIds.includes(box.id)), [boxes, selectedBoxIds]);
  const selectedBoxId = [...selectedBoxIds].reverse().find((boxId) => boxes.some((box) => box.id === boxId)) ?? null;
  const selectedBox = boxes.find((box) => box.id === selectedBoxId) ?? null;

  // Turns the selected plain slide into text boxes, returning them.
  const designCurrent = useCallback((): SlideTextBox[] => {
    if (!section) return [];
    if (section.textBoxes) return section.textBoxes;
    const designedBoxes = designFromPlain(section, textColor);
    updateSection((previous) => ({ ...previous, textBoxes: designedBoxes }));
    return designedBoxes;
  }, [section, updateSection, textColor]);

  const setBoxes = useCallback((change: (boxes: SlideTextBox[]) => SlideTextBox[]) => {
    updateSection((previous) => ({ ...previous, textBoxes: change(previous.textBoxes ?? designFromPlain(previous, textColor)) }));
  }, [updateSection, textColor]);

  const updateBoxes = useCallback((boxIds: string[], change: (box: SlideTextBox) => SlideTextBox) => {
    setBoxes((previous) => previous.map((box) => (boxIds.includes(box.id) ? change(box) : box)));
  }, [setBoxes]);

  const updateBox = useCallback((boxId: string, change: (box: SlideTextBox) => SlideTextBox) => {
    updateBoxes([boxId], change);
  }, [updateBoxes]);

  // Adds a box and starts typing in it, or adds one holding pasted text.
  const addTextBox = useCallback((text = "") => {
    const existing = section?.textBoxes ?? (section ? designFromPlain(section, textColor) : []);
    const height = Math.min(80, Math.max(14, text.split("\n").length * 8));
    const box = newTextBox({ text, placeholder: "Click to add text", y: nextBoxTop(existing, height), h: height, fontSize: 6, color: textColor });
    setBoxes((previous) => [...previous, box]);
    setSelectedBoxIds([box.id]);
    setEditingBoxId(text ? null : box.id);
  }, [section, setBoxes, textColor]);

  // Adds copies of boxes with their animations, moved by offset, and selects the copies.
  const addCopies = useCallback((sources: SlideTextBox[], sourceAnimations: SlideAnimation[], offset: number) => {
    if (!section || sources.length === 0) return;
    const existing = section.textBoxes ?? designFromPlain(section, textColor);
    const copies = sources.map((box) => ({ ...moveElement(box, offset, offset), id: createTextBoxId() }));
    const copyIds = new Map(sources.map((box, boxIndex) => [box.id, copies[boxIndex].id]));
    const copiedAnimations = sourceAnimations
      .filter((animation) => animation.kind !== "blank" && copyIds.has(animation.boxId))
      .map((animation) => ({ ...animation, id: createAnimationId(), boxId: copyIds.get(animation.boxId)! }));
    updateSection((previous) => ({
      ...previous,
      textBoxes: [...(previous.textBoxes ?? existing), ...copies],
      animations: [...animationsOf(previous), ...copiedAnimations],
    }));
    setSelectedBoxIds(copies.map((copy) => copy.id));
    setEditingBoxId(null);
  }, [section, textColor, updateSection]);

  // Pastes copied boxes in place, stepped down and right while they would land exactly on boxes already there.
  const pasteBoxes = useCallback((sources: SlideTextBox[], sourceAnimations: SlideAnimation[]) => {
    const existing = section?.textBoxes ?? [];
    let offset = 0;
    const covers = (step: number) => sources.some((box) => {
      const moved = moveElement(box, step, step);
      return existing.some((other) => other.x === moved.x && other.y === moved.y);
    });
    while (offset < 60 && covers(offset)) offset += 3;
    addCopies(sources, sourceAnimations, offset);
  }, [section, addCopies]);

  const duplicateBoxes = useCallback((boxIds: string[]) => {
    addCopies(boxes.filter((box) => boxIds.includes(box.id)), section ? animationsOf(section) : [], 3);
  }, [boxes, section, addCopies]);

  // Moves boxes in front of or behind the others, keeping their own order; later boxes draw on top.
  const arrangeBoxes = useCallback((boxIds: string[], order: BoxOrder) => {
    setBoxes((previous) => {
      const isMoving = (box: SlideTextBox) => boxIds.includes(box.id);
      if (order === "front") return [...previous.filter((box) => !isMoving(box)), ...previous.filter(isMoving)];
      if (order === "back") return [...previous.filter(isMoving), ...previous.filter((box) => !isMoving(box))];
      const next = previous.slice();
      const step = order === "forward" ? 1 : -1;
      const indexes = next.map((_box, boxIndex) => boxIndex);
      for (const boxIndex of step > 0 ? indexes.reverse() : indexes) {
        const target = boxIndex + step;
        if (target < 0 || target >= next.length || !isMoving(next[boxIndex]) || isMoving(next[target])) continue;
        [next[boxIndex], next[target]] = [next[target], next[boxIndex]];
      }
      return next;
    });
  }, [setBoxes]);

  const removeBoxes = useCallback((boxIds: string[]) => {
    setBoxes((previous) => previous.filter((box) => !boxIds.includes(box.id)));
    setSelectedBoxIds([]);
    setEditingBoxId(null);
  }, [setBoxes]);

  const selectBox = useCallback((boxId: string | null) => {
    setSelectedBoxIds(boxId ? [boxId] : []);
    if (boxId !== editingBoxId) setEditingBoxId(null);
  }, [editingBoxId]);

  // Shift- or Ctrl-click: adds a box to the selection, or takes it out.
  const toggleBoxSelection = useCallback((boxId: string) => {
    setSelectedBoxIds((previous) => (previous.includes(boxId) ? previous.filter((selectedId) => selectedId !== boxId) : [...previous, boxId]));
    setEditingBoxId(null);
  }, []);

  const selectBoxes = useCallback((boxIds: string[]) => {
    setSelectedBoxIds(boxIds);
    setEditingBoxId(null);
  }, []);

  // ---- Animations ----

  const animations = useMemo(() => (section ? animationsOf(section) : []), [section]);
  const timeline = useMemo(() => buildTimeline(boxes, animations), [boxes, animations]);
  const selectedAnimation = animations.find((animation) => animation.id === selectedAnimationId) ?? null;
  const setAnimations = useCallback((change: (animations: SlideAnimation[]) => SlideAnimation[]) => {
    updateSection((previous) => ({ ...previous, animations: change(animationsOf(previous)) }));
  }, [updateSection]);

  const selectAnimation = useCallback((animation: SlideAnimation | null) => {
    setSelectedAnimationId(animation?.id ?? null);
    if (animation) setSelectedBoxIds([animation.boxId]);
  }, []);

  // Selecting a box also selects its first animation, so the Animations tab shows it.
  const selectBoxWithAnimation = useCallback((boxId: string | null) => {
    selectBox(boxId);
    if (boxId && selectedAnimation?.boxId !== boxId) {
      setSelectedAnimationId(animations.find((animation) => animation.boxId === boxId)?.id ?? null);
    }
  }, [selectBox, selectedAnimation, animations]);

  // Gives the clicked box copies of the painter's source box animations, replacing its own (fill-ins stay).
  const pasteAnimations = useCallback((targetId: string) => {
    const sourceId = painterSourceId;
    setPainterSourceId(null);
    if (!sourceId || sourceId === targetId) return;
    setAnimations((previous) => {
      const copies = previous
        .filter((animation) => animation.boxId === sourceId && animation.kind !== "blank")
        .map((animation) => ({ ...animation, id: createAnimationId(), boxId: targetId }));
      return [...previous.filter((animation) => animation.boxId !== targetId || animation.kind === "blank"), ...copies];
    });
  }, [painterSourceId, setAnimations]);

  // ---- Previews ----

  useEffect(() => {
    if (!preview || !preview.auto) return;
    const stepEnd = Math.max(0, ...timeline.entries.filter((entry) => entry.step === preview.step).map((entry) => entry.endMs));
    const finished = preview.step >= timeline.steps;
    const timer = window.setTimeout(
      () => setPreview(finished ? null : { ...preview, step: preview.step + 1 }),
      stepEnd + PREVIEW_PAUSE_MS + (finished ? 600 : 0)
    );
    return () => window.clearTimeout(timer);
  }, [preview, timeline]);

  // Plays the slide's animations; from a later step it shows the step before finished, then plays that step.
  const startPreview = useCallback((fromStep = 0, auto = true) => {
    setEditingBoxId(null);
    setPreview((previous) => ({ step: Math.max(0, fromStep - 1), run: (previous?.run ?? 0) + 1, auto }));
    if (fromStep > 0) requestAnimationFrame(() => setPreview((previous) => (previous ? { ...previous, step: fromStep } : previous)));
  }, []);

  const stepPreview = useCallback(() => {
    setPreview((previous) => (!previous ? null : previous.step < timeline.steps ? { ...previous, step: previous.step + 1, auto: false } : null));
  }, [timeline.steps]);

  const stopPreview = useCallback(() => setPreview(null), []);

  const previewTransition = useCallback(() => {
    setPreview(null);
    setTransitionRun((run) => run + 1);
  }, []);

  const addImportedPageIds = useCallback((pageIds: string[]) => {
    importedPageIdsRef.current.push(...pageIds);
  }, []);

  return {
    sermonId: sermon.id, textColor, info, slides, slideIndex, current, section, designed,
    flush, discard, goToSlide, updateInfo, updateSlides, updateSection, insertSlides, duplicateSlides, pasteSlides, deleteSlides, moveSlides,
    selectedSlideIndexes, selectAllSlides, toggleSlideSelection, selectSlideRange,
    boxes, selectedBox, selectedBoxId, selectedBoxIds, selectedBoxes, editingBoxId, setEditingBoxId,
    selectBox: selectBoxWithAnimation, toggleBoxSelection, selectBoxes,
    designCurrent, setBoxes, updateBox, updateBoxes, addTextBox, pasteBoxes, arrangeBoxes, removeBoxes, duplicateBoxes,
    animations, timeline, selectedAnimation, selectAnimation, setAnimations,
    painterSourceId, setPainterSourceId, pasteAnimations,
    preview, startPreview, stepPreview, stopPreview, transitionRun, previewTransition, addImportedPageIds,
  };
}

export type SermonEditor = ReturnType<typeof useSermonEditor>;
