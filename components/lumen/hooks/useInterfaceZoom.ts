"use client";

import { useEffect } from "react";
import { getElectronZoom } from "../electron-bridges/electronZoom";

// Applies the saved interface size to the desktop window's zoom.
export function useInterfaceZoom(uiScale: number) {
  useEffect(() => {
    getElectronZoom()?.setZoomFactor(uiScale);
  }, [uiScale]);
}
