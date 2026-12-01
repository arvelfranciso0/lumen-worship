"use client";

import { MainPanelToolbar } from "./MainPanelToolbar";
import { SlidesPanel } from "../presentation/SlidesPanel";
import type { UseLumen } from "../useLumen";

// Authoring half of the operator screen: toolbar and slides.
export function MainPanel({ lumen }: { lumen: UseLumen }) {
  return (
    <>
      <MainPanelToolbar lumen={lumen} />
      <SlidesPanel lumen={lumen} />
    </>
  );
}
