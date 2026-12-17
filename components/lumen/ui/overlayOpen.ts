// Dialogs and open menus that sit over the app; while one is open the app's shortcuts stand down.
export const OVERLAY_SELECTOR = "[role=dialog],[role=alertdialog],[aria-modal=true],[role=menu],[data-key-overlay]";

export function overlayIsOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector(OVERLAY_SELECTOR) !== null;
}
