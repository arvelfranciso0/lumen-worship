"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Sermon } from "../data";
import {
  editsOf, hasUnsavedEdits, recordEdit, redoEdit, savedFieldsOf, undoEdit, type SermonEdits,
} from "../sermons/sermonEdits";
import type { UseLumen } from "../useLumen";
import type { SavedFields } from "./useSermonEditor";

export type SermonEditsControl = ReturnType<typeof useSermonEdits>;

// Set by the open sermon editor: writes its latest typing into the edits and says whether any are unsaved.
let openEditorCheck: (() => boolean) | null = null;

export function setSermonEditorChangesCheck(check: (() => boolean) | null) {
  openEditorCheck = check;
}

export function openSermonEditorHasUnsavedChanges(): boolean {
  return !!openEditorCheck?.();
}

// The open sermon's edits waiting for Save, with their own undo and redo; the saved sermon (and the screen) changes only on Save.
export function useSermonEdits(lumen: UseLumen, sermon: Sermon) {
  const { patch, saveSermon } = lumen;
  const edits = editsOf(lumen.state.sermonEdits, sermon);
  const editsRef = useRef(edits);
  const sermonRef = useRef(sermon);
  useEffect(() => {
    editsRef.current = edits;
    sermonRef.current = sermon;
  });

  const store = useCallback((next: SermonEdits | null) => {
    editsRef.current = next;
    const sermonId = sermonRef.current.id;
    patch((previousState) => {
      const sermonEdits = { ...previousState.sermonEdits };
      if (next) sermonEdits[sermonId] = next;
      else delete sermonEdits[sermonId];
      return { sermonEdits };
    });
  }, [patch]);

  const record = useCallback((fields: SavedFields, sourceIndexes: (number | null)[], importedPageIds: string[]) => {
    store(recordEdit(editsRef.current, sermonRef.current, fields, sourceIndexes, importedPageIds));
  }, [store]);

  const undo = useCallback(() => {
    const current = editsRef.current;
    if (current && current.undo.length > 0) store(undoEdit(current));
  }, [store]);

  const redo = useCallback(() => {
    const current = editsRef.current;
    if (current && current.redo.length > 0) store(redoEdit(current));
  }, [store]);

  // Puts the edits into the sermon, which updates the screen when it's live.
  const commit = useCallback(() => {
    const current = editsRef.current;
    if (!current) return;
    if (hasUnsavedEdits(current)) saveSermon(sermonRef.current.id, current.fields, current.sourceIndexes, current.importedPageIds);
    store(null);
  }, [saveSermon, store]);

  const discardAll = useCallback(() => store(null), [store]);

  const fields = useMemo(() => edits?.fields ?? savedFieldsOf(sermon), [edits, sermon]);
  return {
    fields, record, undo, redo, commit, discardAll,
    hasChanges: hasUnsavedEdits(edits),
    canUndo: (edits?.undo.length ?? 0) > 0,
    canRedo: (edits?.redo.length ?? 0) > 0,
    // Whether the latest edits (already written into the edits) are unsaved.
    hasChangesNow: () => hasUnsavedEdits(editsRef.current),
  };
}
