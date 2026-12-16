"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CharStyle, LookOption, LyricStyle, ParagraphFormat, Section, Sermon, SlideAnimation, SlideFit, SlideShape, SlideTextBox, TextAlign, VideoPlayback } from "../data";
import { createTextBoxId, designFromPlain, linesFromTextBoxes, newTextBox, nextBoxTop } from "../sermons/slideDesign";
import { newShapeBox, newTableBox, shapeChoicesOf } from "../sermons/slideShapes";
import { schemeOfSections, shapeColorsOf, themeColorRow } from "../sermons/themeColors";
import { cellFormatBox, cellRectAt, expandToMerges, styleTableCells, type CellRect } from "../sermons/slideTables";
import { splitSection } from "../song/slideSplit";
import { animationsOf, buildTimeline, createAnimationId, freshCopyOf, shiftAnimationRanges, syncBlankAnimations } from "../sermons/slideAnimation";
import { moveElement } from "../stage/stageLayout";
import { canGroup, canUngroup, groupBoxes, groupMemberIds, ungroupBoxes, withNewGroupIds, withoutLoneGroups } from "../sermons/slideGroups";
import { adjustForEdit, boxCharStyle, commonCharStyle, paragraphSpan, styleOver, wordAround, type CaseChange, type RichValue } from "../sermons/richText";
import { fitForLines, SLIDE_ASPECT, STAGE_FONT_SIZE_RATIO } from "../presentation/stage";
import {
  alignWholeBox, caseTextRange, caseWholeBox, formatBoxParagraphs, formatTextRange, formatWholeBox, paragraphSummary, rangeFormat,
  richValueOf, textBaseOf, wholeBoxFormat, withRichValue, type CellPoint, type CharChange, type ParagraphSummary,
} from "../sermons/textFormat";
import { rangeEnd, rangeStart, type TextRange } from "./RichTextEditable";
import type { SermonRibbonTab } from "../lumenState";
import type { UseLumen } from "../useLumen";
import type { SermonEditsControl } from "./useSermonEdits";

// One slide in the editor; sourceIndex is its position in the last saved copy, or null when added since.
export type SlideDraft = { key: string; sourceIndex: number | null; section: Section };
export type SermonInfo = Pick<Sermon, "title" | "preacher" | "date" | "series"> & { slideFit: SlideFit };
// generation changes when the document is replaced; revision counts edits, savedRevision the last one saved.
type SermonDocument = { info: SermonInfo; slides: SlideDraft[]; generation: number; revision: number; savedRevision: number };
export type SavedFields = Pick<Sermon, keyof SermonInfo | "sections">;

// How slides without their own design are drawn, and what this editor may do beyond editing.
export type SlideDisplay = {
  // Background for slides without their own.
  defaultLook: LookOption;
  // Text style for slides that aren't made of text boxes.
  lyricStyle: LyricStyle;
  fontClassName: string;
  scale: number;
  // Color for new text boxes.
  textColor: string;
  // Swaps white and near-black text so it shows on the theme's default background (sermons).
  adaptTextToTheme: boolean;
  // When set, only text boxes swap, to this color, and plain slides keep their lyric style (songs).
  boxTextColor?: string;
  // Whether F5 and Present commands put this document on screen.
  canPresent: boolean;
  // Whether a slide's lyrics can be split into two slides (songs).
  canSplitSlides?: boolean;
  // Whether a background is a slide's own (an imported page or picture), so new slides don't take it.
  isPage: (lookId: string) => boolean;
};

// What the editor edits: a sermon, or a song's unsaved draft.
export type SlideSource = {
  id: string;
  // Changes whenever the saved document changes, including by undo or another editor.
  version: object;
  info: SermonInfo;
  sections: Section[];
  save: (fields: SavedFields, sourceIndexes: (number | null)[], importedPageIds: string[]) => void;
  slideIndex: number;
  setSlideIndex: (index: number) => void;
  // Opens one of the editor's ribbon tabs, for right-click commands like Format Background.
  openTab: (tab: SermonRibbonTab) => void;
  display: SlideDisplay;
  // Saves the edits for real, so they reach the screen (a sermon's Save); unset when save already does.
  commit?: () => void;
};

// Edits wait this long after the last change before they're saved.
const SAVE_DELAY_MS = 400;
// Pause after a preview step's animations finish before the next step starts.
const PREVIEW_PAUSE_MS = 900;

let slideKeyCounter = 0;
const nextSlideKey = () => "slide-" + (slideKeyCounter += 1);

export function slideDraftOf(section: Section, sourceIndex: number | null = null): SlideDraft {
  return { key: nextSlideKey(), sourceIndex, section };
}

// Plain lyrics' size in slide-height units, so a box made from them looks the same.
export function plainFontSizeOf(section: Section, display: SlideDisplay): number {
  return Math.round(STAGE_FONT_SIZE_RATIO * display.scale * fitForLines(section.lines) * SLIDE_ASPECT * 100) / 100;
}

// Whether a box has text the Font and Paragraph groups can format.
const hasFormattableText = (box: SlideTextBox) => !box.image && box.text.trim() !== "";

// What the Paragraph group shows for several boxes: the first one's, with values they don't share left at their defaults.
function paragraphsSummaryOf(boxes: SlideTextBox[]): ParagraphSummary {
  const summaries = boxes.map((box) => (box.table ? { align: box.align, lineSpacing: 1, level: 0 } : paragraphSummary(box, null)));
  const [first] = summaries;
  const shared = <TKey extends keyof ParagraphSummary>(key: TKey) => summaries.every((summary) => summary[key] === first[key]);
  return {
    align: first.align,
    bullet: shared("bullet") ? first.bullet : undefined,
    lineSpacing: shared("lineSpacing") ? first.lineSpacing : 0,
    level: shared("level") ? first.level : 0,
  };
}

export function sermonInfoOf(sermon: Sermon): SermonInfo {
  return { title: sermon.title, preacher: sermon.preacher, date: sermon.date, series: sermon.series, slideFit: sermon.slideFit ?? "fit" };
}

function documentOf(source: SlideSource, generation: number): SermonDocument {
  return {
    info: source.info,
    slides: source.sections.map((section, sectionIndex) => slideDraftOf(section, sectionIndex)),
    generation, revision: 0, savedRevision: 0,
  };
}

function sameSaved(saved: SavedFields, source: SlideSource): boolean {
  const info = source.info;
  return saved.sections === source.sections && saved.title === info.title && saved.preacher === info.preacher
    && saved.date === info.date && saved.series === info.series && (saved.slideFit ?? "fit") === info.slideFit;
}

// A box whose text was changed without its formatting, with its runs and line formats moved to match.
function withFormattingKept(box: SlideTextBox, before: SlideTextBox | undefined): SlideTextBox {
  if (!before || before.text === box.text || (!box.runs && !box.paragraphs) || box.runs !== before.runs || box.paragraphs !== before.paragraphs) return box;
  return withRichValue(box, null, adjustForEdit(richValueOf(before, null), box.text));
}

// Keeps a designed slide's plain lines and fill-in animations in step with its boxes.
function normalizedSection(section: Section, previous: Section): Section {
  if (!section.textBoxes) return section;
  const textBoxes = section.textBoxes.map((edited) => {
    const box = withFormattingKept(edited, previous.textBoxes?.find((candidate) => candidate.id === edited.id));
    if (box.animation === undefined && box.appearOnNext === undefined) return box;
    const cleaned = { ...box };
    delete cleaned.animation;
    delete cleaned.appearOnNext;
    return cleaned;
  });
  const animations = syncBlankAnimations(textBoxes, shiftAnimationRanges(animationsOf(section), previous.textBoxes ?? [], textBoxes));
  const lines = linesFromTextBoxes(textBoxes);
  const linesChanged = lines.join("\n") !== previous.lines.join("\n");
  const next: Section = { ...section, textBoxes, lines };
  if (animations.length > 0) next.animations = animations;
  else delete next.animations;
  if (linesChanged) {
    delete next.lineHighlights;
    if (lines.length !== previous.lines.length) delete next.lineChords;
  }
  return next;
}

export type BoxOrder = "front" | "back" | "forward" | "backward";

// Where the selection is in the box, or table cell, being typed in.
export type TextSelection = { boxId: string; cell: CellPoint | null; range: TextRange };

const sameCell = (first: CellPoint | null, second: CellPoint | null) =>
  first === second || (!!first && !!second && first.row === second.row && first.column === second.column);
const sameSelection = (first: TextSelection, second: TextSelection) =>
  first.boxId === second.boxId && sameCell(first.cell, second.cell) && rangeStart(first.range) === rangeStart(second.range) && rangeEnd(first.range) === rangeEnd(second.range);

type Preview = { step: number; run: number; auto: boolean };

// The Sermons tab editor for one sermon, saved shortly after each change.
// Edits a sermon's unsaved copy; Save puts it into the sermon, and so on screen.
export function useSermonEditor(lumen: UseLumen, sermon: Sermon, display: SlideDisplay, edits: SermonEditsControl) {
  const { state, patch } = lumen;
  const { fields, record, commit } = edits;
  const source = useMemo<SlideSource>(() => ({
    id: sermon.id, version: fields, info: { ...fields, slideFit: fields.slideFit ?? "fit" }, sections: fields.sections,
    save: record, commit,
    slideIndex: state.sermonSlideIndex, setSlideIndex: (index) => patch({ sermonSlideIndex: index }),
    openTab: (tab) => patch({ sermonRibbonTab: tab }), display,
  }), [sermon.id, fields, record, commit, state.sermonSlideIndex, patch, display]);
  return useSlideEditor(source);
}

// The PowerPoint-style slide editor's state: the document being edited (saved shortly after each change), the slide and box selected, and previews.
export function useSlideEditor(source: SlideSource) {
  const { display } = source;
  const textColor = display.textColor;
  const [document, setDocument] = useState<SermonDocument>(() => documentOf(source, 0));
  // What this editor last saved, so its own saves aren't mistaken for edits made elsewhere.
  const [saved, setSaved] = useState<SavedFields>(() => ({ ...source.info, sections: source.sections }));
  const [seenVersion, setSeenVersion] = useState(source.version);
  // Selected boxes in the order they were picked; the last is the one the ribbon shows.
  const [selectedBoxIds, setSelectedBoxIds] = useState<string[]>([]);
  // Extra slides selected in the slide list (Ctrl+A, Shift- or Ctrl-click); empty means just the current slide.
  const [slideSelection, setSlideSelection] = useState<{ keys: string[]; anchorKey: string | null }>({ keys: [], anchorKey: null });
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  // A plain slide's lyrics, clicked so the ribbon can style them: the slide and the lyrics' size.
  const [plainSelection, setPlainSelection] = useState<{ key: string; fontSize: number } | null>(null);
  const [selectedAnimationId, setSelectedAnimationId] = useState<string | null>(null);
  // Counts boxes added and selected from the ribbon or by pasting, so the slide takes the keyboard for them.
  const [slideFocusRun, setSlideFocusRun] = useState(0);
  // The table cell last typed in, so Table Layout and Shading know which row, column and cell to work on.
  const [activeCell, setActiveCell] = useState<{ boxId: string; row: number; column: number } | null>(null);
  // The box whose animations the Animation Painter copies onto the next box clicked.
  const [painterSourceId, setPainterSourceId] = useState<string | null>(null);
  // While previewing, how many Next presses the slide has played; null is editing.
  const [preview, setPreview] = useState<Preview | null>(null);
  const [transitionRun, setTransitionRun] = useState(0);
  // Where the selection is in the box or table cell being typed in.
  const [textSelection, setTextSelectionState] = useState<TextSelection | null>(null);
  // A format picked with the caret between words, which the next letters typed there take.
  const [pendingStyle, setPendingStyle] = useState<{ at: TextSelection; style: CharStyle } | null>(null);
  const documentRef = useRef(document);
  const saveTimerRef = useRef<number | null>(null);
  const importedPageIdsRef = useRef<string[]>([]);
  const saveRef = useRef(source.save);
  useEffect(() => {
    documentRef.current = document;
    saveRef.current = source.save;
  });

  // Undo, redo or an edit made elsewhere replaces the document; unsaved edits to the old one are dropped.
  if (seenVersion !== source.version) {
    setSeenVersion(source.version);
    if (!sameSaved(saved, source)) {
      setSaved({ ...source.info, sections: source.sections });
      setDocument((previous) => documentOf(source, previous.generation + 1));
    }
  }

  // Saves the document now if it has unsaved edits; slides keep their keys and learn their new saved positions.
  const flush = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    const saving = documentRef.current;
    if (saving.revision === saving.savedRevision) return;
    const sections = saving.slides.map((slide) => slide.section);
    saveRef.current({ ...saving.info, sections }, saving.slides.map((slide) => slide.sourceIndex), importedPageIdsRef.current);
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
  }, []);

  // Drops edits not yet saved, for when the document is about to be deleted.
  const discard = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    documentRef.current = { ...documentRef.current, savedRevision: documentRef.current.revision };
  }, []);

  useEffect(() => () => flush(), [flush]);

  // Saves pending edits when the window closes, which unmounts nothing.
  useEffect(() => {
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [flush]);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(flush, SAVE_DELAY_MS);
  }, [flush]);

  const edit = useCallback((change: (previous: SermonDocument) => Pick<SermonDocument, "info" | "slides">) => {
    setDocument((previous) => ({ ...previous, ...change(previous), revision: previous.revision + 1 }));
    scheduleSave();
  }, [scheduleSave]);

  const { info, slides } = document;
  const slideIndex = Math.min(Math.max(source.slideIndex, 0), Math.max(slides.length - 1, 0));
  const current = slides[slideIndex] ?? null;
  const section = current?.section ?? null;

  // Shows a slide in the editor without changing which slides are selected in the list.
  const setSlideIndex = source.setSlideIndex;
  const showSlide = useCallback((index: number) => {
    setSlideIndex(Math.max(0, index));
    setSelectedBoxIds([]);
    setEditingBoxId(null);
    setSelectedAnimationId(null);
    setPreview(null);
  }, [setSlideIndex]);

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
    setSelectedBoxIds([]);
    setEditingBoxId(null);
    setPlainSelection(null);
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

  // Changes every selected slide in one edit; just the current slide when no others are picked.
  const updateSelectedSections = useCallback((change: (section: Section) => Section) => {
    const keys = new Set(selectedSlideIndexes.map((index) => slides[index]?.key).filter(Boolean));
    updateSlides((previous) => previous.map((slide) => (keys.has(slide.key) ? { ...slide, section: change(slide.section) } : slide)));
  }, [selectedSlideIndexes, slides, updateSlides]);

  // Inserts slides after the selected one (or at atIndex) and selects the first.
  const insertSlides = useCallback((sections: Section[], atIndex?: number) => {
    if (sections.length === 0) return;
    const insertAt = atIndex ?? (slides.length === 0 ? 0 : slideIndex + 1);
    const tagged = sections.map((added) => (added.colorScheme || !section?.colorScheme ? added : { ...added, colorScheme: section.colorScheme }));
    updateSlides((previous) => [...previous.slice(0, insertAt), ...tagged.map((added) => slideDraftOf(added)), ...previous.slice(insertAt)]);
    goToSlide(insertAt);
  }, [slides.length, slideIndex, updateSlides, goToSlide, section]);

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

  // Splits a slide's lyrics into two slides that keep its design.
  const splitSlide = useCallback((index: number) => {
    const target = slides[index];
    const halves = target ? splitSection(target.section) : null;
    if (!target || !halves) return;
    updateSlides((previous) => previous.flatMap((slide) => (
      slide.key === target.key ? [{ ...slide, section: halves[0] }, slideDraftOf(halves[1])] : [slide]
    )));
    goToSlide(index);
  }, [slides, updateSlides, goToSlide]);

  // ---- Text boxes ----

  // The theme colors: this slide's scheme, or the one the other slides use.
  const colorScheme = useMemo(() => schemeOfSections(slides.map((slide) => slide.section), section), [slides, section]);
  const shapeColors = useMemo(() => shapeChoicesOf(shapeColorsOf(colorScheme)), [colorScheme]);
  const themeColors = useMemo(() => themeColorRow(colorScheme), [colorScheme]);

  const designed = !!section && section.textBoxes !== undefined;
  const boxes = useMemo(() => section?.textBoxes ?? [], [section]);
  const selectedBoxes = useMemo(() => boxes.filter((box) => selectedBoxIds.includes(box.id)), [boxes, selectedBoxIds]);
  const selectedBoxId = [...selectedBoxIds].reverse().find((boxId) => boxes.some((box) => box.id === boxId)) ?? null;
  const selectedBox = boxes.find((box) => box.id === selectedBoxId) ?? null;

  // Turns the selected plain slide into text boxes, returning them; a font size keeps the text where and as big as it was.
  const designCurrent = useCallback((plainFontSize?: number): SlideTextBox[] => {
    if (!section) return [];
    if (section.textBoxes) return section.textBoxes;
    const designedBoxes = designFromPlain(section, textColor, plainFontSize);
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
    if (text) setSlideFocusRun((run) => run + 1);
  }, [section, setBoxes, textColor]);

  // Adds a shape in the middle of the slide and selects it.
  const addShape = useCallback((shape: SlideShape) => {
    const box = newShapeBox(shape, textColor, shapeColors[0]);
    setBoxes((previous) => [...previous, box]);
    setSelectedBoxIds([box.id]);
    setEditingBoxId(null);
    setSlideFocusRun((run) => run + 1);
  }, [setBoxes, textColor, shapeColors]);

  // Places a stored picture, or a video with its playback, in the middle of the slide; aspect is its width over height in slide percentages.
  const addPicture = useCallback((imageId: string, aspect: number, videoPlayback?: VideoPlayback) => {
    let height = 60;
    let width = height * aspect;
    if (width > 80) { width = 80; height = width / aspect; }
    const box = newTextBox({
      text: "", image: imageId, x: Math.round((50 - width / 2) * 10) / 10, y: Math.round((50 - height / 2) * 10) / 10,
      w: Math.round(width * 10) / 10, h: Math.round(height * 10) / 10, color: textColor, ...(videoPlayback ? { videoPlayback } : {}),
    });
    setBoxes((previous) => [...previous, box]);
    setSelectedBoxIds([box.id]);
    setEditingBoxId(null);
    setSlideFocusRun((run) => run + 1);
  }, [setBoxes, textColor]);

  // Adds an empty table and starts typing in its first cell.
  const addTable = useCallback((rows: number, columns: number) => {
    const box = newTableBox(rows, columns, textColor, shapeColors[0].color);
    setBoxes((previous) => [...previous, box]);
    setSelectedBoxIds([box.id]);
    setActiveCell({ boxId: box.id, row: 0, column: 0 });
    setEditingBoxId(box.id);
  }, [setBoxes, textColor, shapeColors]);

  const tableBox = selectedBoxes.length === 1 && selectedBox?.table ? selectedBox : null;
  const tableCell = tableBox && activeCell?.boxId === tableBox.id
    ? {
      row: Math.min(activeCell.row, tableBox.table!.length - 1),
      column: Math.min(activeCell.column, (tableBox.table![0]?.length ?? 1) - 1),
    }
    : null;

  // Cells picked by dragging or Shift-clicking in the table being typed in.
  const [cellRange, setCellRange] = useState<{ boxId: string; area: CellRect } | null>(null);
  const tableRange = tableBox && editingBoxId === tableBox.id && cellRange?.boxId === tableBox.id
    && cellRange.area.bottom < tableBox.table!.length && cellRange.area.right < (tableBox.table![0]?.length ?? 0)
    ? expandToMerges(tableBox, cellRange.area)
    : null;
  // Draw Table's pen splits cells along a drawn line; the Eraser merges the cells on either side of a clicked line.
  const [tableTool, setTableTool] = useState<"draw" | "erase" | null>(null);
  if (tableTool && !tableBox) setTableTool(null);

  // The cells that formatting goes to: the picked cells, or the cell being typed in; null is the whole table.
  const tableFormatArea = tableRange ?? (tableBox && tableCell && editingBoxId === tableBox.id ? cellRectAt(tableBox, tableCell.row, tableCell.column) : null);
  // The box whose font and alignment the ribbon shows; in a table, the first of those cells.
  const formatBox = tableBox && tableFormatArea ? cellFormatBox(tableBox, tableFormatArea.top, tableFormatArea.left) : selectedBox;

  // Changes the selected table; a change giving null deletes it.
  const changeTable = (change: (box: SlideTextBox) => SlideTextBox | null) => {
    if (!tableBox) return;
    const next = change(tableBox);
    if (next) { updateBox(tableBox.id, () => next); return; }
    setBoxes((previous) => previous.filter((box) => box.id !== tableBox.id));
    setSelectedBoxIds([]);
    setEditingBoxId(null);
  };

  // Adds copies of boxes with their animations, moved by offset, and selects the copies.
  const addCopies = useCallback((sources: SlideTextBox[], sourceAnimations: SlideAnimation[], offset: number) => {
    if (!section || sources.length === 0) return;
    const existing = section.textBoxes ?? designFromPlain(section, textColor);
    const copies = withNewGroupIds(sources.map((box) => ({ ...moveElement(box, offset, offset), id: createTextBoxId() })));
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
    setSlideFocusRun((run) => run + 1);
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
    setBoxes((previous) => withoutLoneGroups(previous.filter((box) => !boxIds.includes(box.id))));
    setSelectedBoxIds([]);
    setEditingBoxId(null);
  }, [setBoxes]);

  const plainSelectedFontSize = !designed && plainSelection && plainSelection.key === currentKey ? plainSelection.fontSize : null;
  const selectPlainText = useCallback((fontSize: number | null) => {
    setPlainSelection(fontSize !== null && currentKey ? { key: currentKey, fontSize } : null);
  }, [currentKey]);

  // Several slides picked in the slide list and nothing picked on the slide: formatting goes to all their text.
  const slidesTargeted = selectedSlideIndexes.length > 1 && selectedBoxes.length === 0 && !editingBoxId && plainSelectedFontSize === null;
  // A slide's boxes with text, its plain lyrics standing in as the box they'd become.
  const formattableBoxesOf = useCallback((slideSection: Section): SlideTextBox[] => (
    slideSection.textBoxes ?? (slideSection.lines.some((line) => line.trim()) ? designFromPlain(slideSection, textColor, plainFontSizeOf(slideSection, display)) : [])
  ).filter(hasFormattableText), [textColor, display]);
  const slideTargetBoxes = useMemo(() => (
    slidesTargeted ? selectedSlideIndexes.flatMap((index) => formattableBoxesOf(slides[index].section)) : []
  ), [slidesTargeted, selectedSlideIndexes, slides, formattableBoxesOf]);

  // Changes every box with text on the selected slides as one edit, turning plain lyrics into boxes of the same size first.
  const changeSelectedSlides = (change: (box: SlideTextBox) => SlideTextBox) => {
    const keys = new Set(selectedSlideIndexes.map((index) => slides[index].key));
    updateSlides((previous) => previous.map((slide) => {
      if (!keys.has(slide.key)) return slide;
      const { section: slideSection } = slide;
      const own = slideSection.textBoxes ?? (slideSection.lines.some((line) => line.trim()) ? designFromPlain(slideSection, textColor, plainFontSizeOf(slideSection, display)) : null);
      if (!own || !own.some(hasFormattableText)) return slide;
      return { ...slide, section: { ...slideSection, textBoxes: own.map((box) => (hasFormattableText(box) ? change(box) : box)) } };
    }));
  };

  // Styles boxes; in a table the change goes to the cells picked or being typed in, otherwise to every cell.
  const styleBoxes = (boxIds: string[], change: (box: SlideTextBox) => SlideTextBox) => {
    updateBoxes(boxIds, (box) => (box.table ? styleTableCells(box, box.id === tableBox?.id ? tableFormatArea : null, change) : change(box)));
  };

  // Styles the selected boxes, or turns the selected plain lyrics into a box of the same size and styles that.
  const styleSelection = (change: (box: SlideTextBox) => SlideTextBox) => {
    if (slidesTargeted) { changeSelectedSlides((box) => (box.table ? styleTableCells(box, null, change) : change(box))); return; }
    if (selectedBoxes.length > 0) { styleBoxes(selectedBoxes.map((box) => box.id), change); return; }
    if (plainSelectedFontSize === null) return;
    const [first] = designCurrent(plainSelectedFontSize);
    if (!first) return;
    setSelectedBoxIds([first.id]);
    updateBox(first.id, change);
  };

  // ---- Text formatting, as in PowerPoint and Word ----

  const editingBox = editingBoxId ? boxes.find((box) => box.id === editingBoxId) ?? null : null;
  const editedCell: CellPoint | null = editingBox?.table && tableBox?.id === editingBox.id ? tableCell : null;
  const pickedCells = !!tableRange && (tableRange.bottom > tableRange.top || tableRange.right > tableRange.left);
  // The selection in the text being typed in, when formatting should go to it rather than to whole boxes or cells.
  const liveOf = (candidate: TextSelection | null) => (
    editingBox && candidate && candidate.boxId === editingBox.id && sameCell(candidate.cell, editedCell) && !pickedCells && (!editingBox.table || editedCell)
      ? candidate : null
  );
  const liveSelection = liveOf(textSelection);
  const selectionStart = liveSelection ? rangeStart(liveSelection.range) : 0;
  const selectionEnd = liveSelection ? rangeEnd(liveSelection.range) : 0;
  const shownPending = liveSelection && pendingStyle && sameSelection(pendingStyle.at, liveSelection) ? pendingStyle.style : null;
  // The selection as last reported, which a key pressed right after moving it may be ahead of the drawn state with.
  const selectionRef = useRef<TextSelection | null>(null);
  // Where formatting goes now: the selection in the text being typed in, or null for whole boxes.
  const targetSelection = () => {
    const current = liveOf(selectionRef.current ?? textSelection);
    return current ? { selection: current, start: rangeStart(current.range), end: rangeEnd(current.range) } : null;
  };

  const setTextSelection = (next: TextSelection) => {
    const current = selectionRef.current;
    if (current && current.boxId === next.boxId && sameCell(current.cell, next.cell)
      && current.range.anchor === next.range.anchor && current.range.focus === next.range.focus) return;
    selectionRef.current = next;
    setTextSelectionState(next);
    setPendingStyle((previous) => (previous && !sameSelection(previous.at, next) ? null : previous));
  };

  // Saves what was typed in a box or table cell, with its formatting, and where the caret ended up.
  const setEditedText = (boxId: string, cell: CellPoint | null, value: RichValue, range: TextRange) => {
    updateBox(boxId, (box) => withRichValue(box, cell, value));
    selectionRef.current = { boxId, cell, range };
    setTextSelectionState({ boxId, cell, range });
    setPendingStyle(null);
  };

  // A plain slide's clicked lyrics as the box they'd become.
  const plainBox: SlideTextBox | null = plainSelectedFontSize !== null ? {
    id: "", text: "", x: 0, y: 0, w: 0, h: 0, fontSize: plainSelectedFontSize, align: "center", color: textColor, bold: true,
  } : null;

  // What the Font group shows: the selected text, the format waiting for the next letters, or the selected boxes.
  const charFormat: CharStyle | null = editingBox && liveSelection
    ? shownPending ? { ...textBaseOf(editingBox, editedCell), ...shownPending } : rangeFormat(editingBox, editedCell, selectionStart, selectionEnd)
    : selectedBox ? wholeBoxFormat(selectedBox, selectedBox.id === tableBox?.id ? tableFormatArea : null)
      : plainBox ? boxCharStyle(plainBox)
        : slideTargetBoxes.length > 0 ? commonCharStyle(slideTargetBoxes.map((box) => wholeBoxFormat(box, null))) : null;

  // What the Paragraph group shows.
  const paragraphFormat: ParagraphSummary | null = editingBox && !editingBox.table && liveSelection
    ? paragraphSummary(editingBox, paragraphSpan(editingBox.text, selectionStart, selectionEnd))
    : formatBox ? (formatBox.table ? { align: formatBox.align, lineSpacing: 1, level: 0 } : paragraphSummary(formatBox, null))
      : plainBox ? paragraphSummary(plainBox, null)
        : slideTargetBoxes.length > 0 ? paragraphsSummaryOf(slideTargetBoxes) : null;

  // Applies a change to the selected boxes' whole text, or to the clicked plain lyrics made into a box.
  const changeWholeBoxes = (change: (box: SlideTextBox) => SlideTextBox) => {
    if (slidesTargeted) { changeSelectedSlides(change); return; }
    if (selectedBoxes.length > 0) { updateBoxes(selectedBoxes.map((box) => box.id), change); return; }
    if (plainSelectedFontSize === null) return;
    const [first] = designCurrent(plainSelectedFontSize);
    if (!first) return;
    setSelectedBoxIds([first.id]);
    updateBox(first.id, change);
  };

  // Font formatting: the selected text; with the caret in a word, that word; between words, the next letters typed;
  // with no text being typed in, every selected box (in a table, the cells picked or typed in).
  const formatCharacters = (change: CharChange) => {
    const target = targetSelection();
    if (editingBox && target) {
      const word = target.start === target.end ? wordAround(richValueOf(editingBox, editedCell).text, target.start) : null;
      if (target.start === target.end && !word) {
        const base = textBaseOf(editingBox, editedCell);
        const shown = shownPending && sameSelection(target.selection, liveSelection ?? target.selection) ? { ...base, ...shownPending } : rangeFormat(editingBox, editedCell, target.start, target.end);
        setPendingStyle({ at: target.selection, style: styleOver(change(shown, base), base) });
        return;
      }
      const [start, end] = word ? [word.start, word.end] : [target.start, target.end];
      updateBox(editingBox.id, (box) => formatTextRange(box, editedCell, start, end, change));
      return;
    }
    changeWholeBoxes((box) => formatWholeBox(box, box.table && box.id === tableBox?.id ? tableFormatArea : null, change));
  };

  // Bold, Italic and the other switches: on for all of the target unless all of it has it already.
  const toggleFormat = (key: "bold" | "italic" | "underline" | "strike" | "shadow") => {
    const target = targetSelection();
    let on = !!charFormat?.[key];
    if (editingBox && target) {
      const word = target.start === target.end ? wordAround(richValueOf(editingBox, editedCell).text, target.start) : null;
      const [start, end] = word ? [word.start, word.end] : [target.start, target.end];
      const pending = start === end && shownPending && liveSelection && sameSelection(liveSelection, target.selection) ? shownPending : null;
      on = !!(pending ? { ...textBaseOf(editingBox, editedCell), ...pending } : rangeFormat(editingBox, editedCell, start, end))[key];
    }
    formatCharacters((shown) => ({ ...shown, [key]: !on }));
  };

  // Resets the font formatting but keeps the size; the color goes back to the box's, or the theme's for a whole box.
  const clearFormatting = () => {
    formatCharacters((shown, base) => (base ? { ...base, fontSize: shown.fontSize } : { fontSize: shown.fontSize, color: textColor }));
  };

  // Paragraph formatting: the lines the selection touches, or every line of the selected boxes. Tables have none.
  const formatParagraphs = (change: (format: ParagraphFormat) => ParagraphFormat) => {
    const target = targetSelection();
    if (editingBox && target) {
      if (editingBox.table) return;
      const lines = paragraphSpan(editingBox.text, target.start, target.end);
      updateBox(editingBox.id, (box) => formatBoxParagraphs(box, lines, change));
      return;
    }
    if (slidesTargeted) { changeSelectedSlides((box) => (box.table ? box : formatBoxParagraphs(box, null, change))); return; }
    if (selectedBoxes.length > 0) {
      updateBoxes(selectedBoxes.filter((box) => !box.table && !box.image).map((box) => box.id), (box) => formatBoxParagraphs(box, null, change));
      return;
    }
    changeWholeBoxes((box) => formatBoxParagraphs(box, null, change));
  };

  // Left, center, right or justified: per line while typing, else the whole box (in a table, the cells).
  const alignText = (align: TextAlign) => {
    if (editingBox && !editingBox.table && targetSelection()) { formatParagraphs((format) => ({ ...format, align })); return; }
    styleSelection((box) => (box.table ? { ...box, align } : alignWholeBox(box, align)));
  };

  // Change Case: the selected text or the word at the caret, else all the text of the selected boxes.
  const changeTextCase = (mode: CaseChange) => {
    const target = targetSelection();
    if (editingBox && target) {
      const word = target.start === target.end ? wordAround(richValueOf(editingBox, editedCell).text, target.start) : null;
      const [start, end] = word ? [word.start, word.end] : [target.start, target.end];
      if (start !== end) updateBox(editingBox.id, (box) => caseTextRange(box, editedCell, start, end, mode));
      return;
    }
    changeWholeBoxes((box) => caseWholeBox(box, box.table && box.id === tableBox?.id ? tableFormatArea : null, mode));
  };

  const selectBox = useCallback((boxId: string | null) => {
    setSelectedBoxIds(boxId ? [boxId] : []);
    if (boxId !== editingBoxId) setEditingBoxId(null);
  }, [editingBoxId]);

  // Shift- or Ctrl-click: adds a box (with the rest of its group) to the selection, or takes it out.
  const toggleBoxSelection = useCallback((boxId: string) => {
    const members = groupMemberIds(boxes, boxId);
    setSelectedBoxIds((previous) => (previous.includes(boxId)
      ? previous.filter((selectedId) => !members.includes(selectedId))
      : [...previous.filter((selectedId) => !members.includes(selectedId)), ...members]));
    setEditingBoxId(null);
  }, [boxes]);

  const selectBoxes = useCallback((boxIds: string[]) => {
    setSelectedBoxIds(boxIds);
    setEditingBoxId(null);
  }, []);

  // ---- Groups ----

  // The boxes last ungrouped on this slide, for Regroup.
  const [ungrouped, setUngrouped] = useState<{ key: string; boxIds: string[] } | null>(null);
  const regroupIds = ungrouped && ungrouped.key === currentKey
    ? ungrouped.boxIds.filter((boxId) => boxes.some((box) => box.id === boxId)) : [];
  const canGroupSelection = canGroup(boxes, selectedBoxIds);
  const canUngroupSelection = canUngroup(boxes, selectedBoxIds);
  const canRegroup = regroupIds.length > 1 && selectedBoxIds.some((boxId) => regroupIds.includes(boxId)) && canGroup(boxes, regroupIds);

  const groupIds = (boxIds: string[]) => {
    if (!canGroup(boxes, boxIds)) return;
    const result = groupBoxes(boxes, boxIds);
    setBoxes(() => result.boxes);
    setSelectedBoxIds(result.memberIds);
    setEditingBoxId(null);
  };
  const groupSelection = () => groupIds(selectedBoxIds);
  const ungroupSelection = () => {
    if (!canUngroupSelection || !currentKey) return;
    const result = ungroupBoxes(boxes, selectedBoxIds);
    setBoxes(() => result.boxes);
    setSelectedBoxIds(result.memberIds);
    setEditingBoxId(null);
    setUngrouped({ key: currentKey, boxIds: result.memberIds });
  };
  const regroup = () => {
    if (!canRegroup) return;
    groupIds(regroupIds);
    setUngrouped(null);
  };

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
        // A highlighted part of the source's text means nothing in another box, so the copy animates the whole box.
        .map((animation) => {
          const copy = { ...animation, id: createAnimationId(), boxId: targetId };
          delete copy.range;
          return copy;
        });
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
    documentId: source.id, display, openTab: source.openTab, textColor, info, slides, slideIndex, current, section, designed,
    flush, discard, commit: source.commit, hasPendingEdits: document.revision !== document.savedRevision, goToSlide, updateInfo, updateSlides, updateSection, updateSelectedSections, insertSlides, duplicateSlides, splitSlide, pasteSlides, deleteSlides, moveSlides,
    selectedSlideIndexes, selectAllSlides, toggleSlideSelection, selectSlideRange,
    colorScheme, shapeColors, themeColors,
    boxes, selectedBox, selectedBoxId, selectedBoxIds, selectedBoxes, editingBoxId, setEditingBoxId,
    selectBox: selectBoxWithAnimation, toggleBoxSelection, selectBoxes,
    canGroupSelection, canUngroupSelection, canRegroup, groupSelection, ungroupSelection, regroup, plainSelectedFontSize, selectPlainText, styleSelection, styleBoxes, formatBox, slideFocusRun,
    textSelection: liveSelection, setTextSelection, setEditedText, pendingStyle: shownPending, charFormat, paragraphFormat,
    formatCharacters, toggleFormat, clearFormatting, formatParagraphs, alignText, changeTextCase,
    designCurrent, setBoxes, updateBox, updateBoxes, addTextBox, addShape, addPicture, addTable, tableBox, tableCell, setActiveCell, changeTable, tableRange, setCellRange, tableTool, setTableTool, pasteBoxes, arrangeBoxes, removeBoxes, duplicateBoxes,
    animations, timeline, selectedAnimation, selectAnimation, setAnimations,
    painterSourceId, setPainterSourceId, pasteAnimations,
    preview, startPreview, stepPreview, stopPreview, transitionRun, previewTransition, addImportedPageIds,
  };
}

export type SermonEditor = ReturnType<typeof useSlideEditor>;
