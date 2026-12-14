import type { UseLumen } from "../useLumen";

// Set by the open song editor: saves pending slide edits into its draft and says whether it has unsaved changes.
let unsavedChangesCheck: (() => boolean) | null = null;

export function setSongEditorChangesCheck(check: (() => boolean) | null) {
  unsavedChangesCheck = check;
}

// True when the song editor is open with changes that haven't been saved.
export function songEditorHasUnsavedChanges(): boolean {
  return !!unsavedChangesCheck?.();
}

// Leaves the song editor for something else, first asking whether to discard unsaved changes.
export function leaveSongEditor(lumen: UseLumen, leave: () => void) {
  if (!unsavedChangesCheck?.()) { leave(); return; }
  lumen.askConfirm({
    title: "Discard changes to this song?",
    body: "You haven't saved this song. Leaving the song editor throws away the changes; press Cancel to keep editing, then Save.",
    confirmLabel: "Discard changes",
    danger: true,
    onConfirm: leave,
  });
}
