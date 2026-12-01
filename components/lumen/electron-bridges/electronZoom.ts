// Bridge for the Settings "Interface size" option, which zooms the operator window.
export type ElectronZoomBridge = {
  setZoomFactor: (factor: number) => void;
};

declare global {
  interface Window {
    electronZoom?: ElectronZoomBridge;
  }
}

export function getElectronZoom(): ElectronZoomBridge | null {
  return typeof window !== "undefined" ? window.electronZoom ?? null : null;
}
