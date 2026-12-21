"use client";

import { useMemo, useState, type MouseEvent } from "react";

// The picked rows; Shift ranges run from the anchor, and the arrow keys move from the focus.
type Selection = { entryIds: string[]; anchorId: string | null; focusId: string | null };

const NO_SELECTION: Selection = { entryIds: [], anchorId: null, focusId: null };

// Picking lineup rows like files: a click picks one, Ctrl+click adds or drops one, Shift+click picks a range.
// orderedIds are the rows as shown; picked ids come back in that order.
// firstPickedId is the row picked to begin with, if any.
export function useEntrySelection(orderedIds: string[], firstPickedId: string | null = null) {
  const [selection, setSelection] = useState<Selection>(
    firstPickedId ? { entryIds: [firstPickedId], anchorId: firstPickedId, focusId: firstPickedId } : NO_SELECTION
  );
  const positionOf = (entryId: string | null) => (entryId ? orderedIds.indexOf(entryId) : -1);
  const pickedSet = useMemo(() => new Set(selection.entryIds), [selection.entryIds]);
  const pickedIds = orderedIds.filter((entryId) => pickedSet.has(entryId));

  const selectOnly = (entryId: string) => setSelection({ entryIds: [entryId], anchorId: entryId, focusId: entryId });
  const selectRange = (anchorId: string, focusId: string) => {
    const [from, to] = [positionOf(anchorId), positionOf(focusId)].sort((first, second) => first - second);
    setSelection({ entryIds: orderedIds.slice(from, to + 1), anchorId, focusId });
  };
  const hasAnchor = positionOf(selection.anchorId) !== -1;

  // Returns whether the click picked just this row (a plain click).
  const click = (entryId: string, clickEvent: MouseEvent) => {
    if (clickEvent.shiftKey && hasAnchor && selection.anchorId) {
      selectRange(selection.anchorId, entryId);
      return false;
    }
    if (clickEvent.ctrlKey || clickEvent.metaKey) {
      const entryIds = pickedSet.has(entryId)
        ? selection.entryIds.filter((id) => id !== entryId)
        : [...selection.entryIds, entryId];
      setSelection({ entryIds, anchorId: entryId, focusId: entryId });
      return false;
    }
    selectOnly(entryId);
    return true;
  };

  // Up/Down from the focus row; with extend (Shift) the pick grows from the anchor.
  const step = (direction: 1 | -1, extend: boolean) => {
    const focus = positionOf(selection.focusId);
    const next = focus === -1 ? (direction > 0 ? 0 : orderedIds.length - 1) : focus + direction;
    const nextId = orderedIds[next];
    if (!nextId) return;
    if (extend && hasAnchor && selection.anchorId) selectRange(selection.anchorId, nextId);
    else selectOnly(nextId);
  };

  return {
    pickedIds,
    isPicked: (entryId: string) => pickedSet.has(entryId),
    click, selectOnly, step,
    selectAll: () => {
      if (orderedIds.length > 0) setSelection({ entryIds: orderedIds, anchorId: orderedIds[0], focusId: orderedIds[orderedIds.length - 1] });
    },
    clear: () => setSelection(NO_SELECTION),
  };
}

export type EntrySelection = ReturnType<typeof useEntrySelection>;
