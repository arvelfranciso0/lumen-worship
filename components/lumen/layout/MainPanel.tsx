"use client";

import { MainPanelToolbar } from "./MainPanelToolbar";
import { SlidesPanel } from "../presentation/SlidesPanel";
import { ScreensMain } from "../screens/ScreensMain";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { PhonesMain } from "../phones/PhonesMain";
import { isSermonShownElsewhere, SermonLiveNotice } from "./SermonLiveNotice";
import type { UseLumen } from "../useLumen";

// Authoring half of the operator screen: toolbar and slides, or the Screens or Phones tab's controls.
export function MainPanel({ lumen }: { lumen: UseLumen }) {
  if (lumen.state.screensTabOpen && getElectronDisplay()) return <ScreensMain lumen={lumen} />;
  if (lumen.state.phonesTabOpen && getElectronRemote()) return <PhonesMain lumen={lumen} />;
  if (isSermonShownElsewhere(lumen)) return <SermonLiveNotice lumen={lumen} />;
  return (
    <>
      <MainPanelToolbar lumen={lumen} />
      <SlidesPanel lumen={lumen} />
    </>
  );
}
