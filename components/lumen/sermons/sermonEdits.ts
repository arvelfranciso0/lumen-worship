// A sermon's edits waiting for Save: what the editor shows, kept apart from the saved sermon that's on screen.

import type { Sermon } from "../data";
import type { SavedFields } from "../sermonWorkspace/useSermonEditor";

const MAX_UNDO_STEPS = 100;

// One state of the edits; sourceIndexes says which saved slide each slide came from (null when added since).
type EditStep = { fields: SavedFields; sourceIndexes: (number | null)[] };

export type SermonEdits = EditStep & {
  // The saved sermon these edits were made on.
  base: Sermon;
  // Pages imported while editing, for the sermon's picture cleanup when it's saved.
  importedPageIds: string[];
  undo: EditStep[];
  redo: EditStep[];
};

export function savedFieldsOf(sermon: Sermon): SavedFields {
  return {
    title: sermon.title, preacher: sermon.preacher, date: sermon.date, series: sermon.series,
    slideFit: sermon.slideFit ?? "fit", sections: sermon.sections,
  };
}

// The edits still waiting for Save, or null when there are none or the saved sermon changed since.
export function editsOf(all: Record<string, SermonEdits>, sermon: Sermon): SermonEdits | null {
  const edits = all[sermon.id];
  return edits && edits.base === sermon ? edits : null;
}

export function hasUnsavedEdits(edits: SermonEdits | null): boolean {
  if (!edits) return false;
  const { fields, base } = edits;
  return fields.sections !== base.sections || fields.title !== base.title || fields.preacher !== base.preacher
    || fields.date !== base.date || fields.series !== base.series || (fields.slideFit ?? "fit") !== (base.slideFit ?? "fit");
}

// The sermon's name as it will be saved, so a rename waiting for Save shows in the lists.
export function editedTitleOf(all: Record<string, SermonEdits>, sermon: Sermon): string {
  return editsOf(all, sermon)?.fields.title ?? sermon.title;
}

// Ids of the sermons with edits that haven't been saved.
export function unsavedSermonIds(sermons: Sermon[], all: Record<string, SermonEdits>): string[] {
  return sermons.filter((sermon) => hasUnsavedEdits(editsOf(all, sermon))).map((sermon) => sermon.id);
}

// Adds the editor's latest save; its sourceIndexes point into the previous edits, so they're mapped back to the saved sermon.
export function recordEdit(
  edits: SermonEdits | null, sermon: Sermon, fields: SavedFields, sourceIndexes: (number | null)[], importedPageIds: string[]
): SermonEdits {
  const before: EditStep = edits
    ? { fields: edits.fields, sourceIndexes: edits.sourceIndexes }
    : { fields: savedFieldsOf(sermon), sourceIndexes: sermon.sections.map((_section, sectionIndex) => sectionIndex) };
  return {
    base: sermon,
    fields,
    sourceIndexes: sourceIndexes.map((sourceIndex) => (sourceIndex === null ? null : before.sourceIndexes[sourceIndex] ?? null)),
    importedPageIds: [...(edits?.importedPageIds ?? []), ...importedPageIds],
    undo: [...(edits?.undo ?? []), before].slice(-MAX_UNDO_STEPS),
    redo: [],
  };
}

export function undoEdit(edits: SermonEdits): SermonEdits {
  const step = edits.undo[edits.undo.length - 1];
  if (!step) return edits;
  return {
    ...edits, ...step,
    undo: edits.undo.slice(0, -1),
    redo: [...edits.redo, { fields: edits.fields, sourceIndexes: edits.sourceIndexes }],
  };
}

export function redoEdit(edits: SermonEdits): SermonEdits {
  const step = edits.redo[edits.redo.length - 1];
  if (!step) return edits;
  return {
    ...edits, ...step,
    redo: edits.redo.slice(0, -1),
    undo: [...edits.undo, { fields: edits.fields, sourceIndexes: edits.sourceIndexes }],
  };
}
