"use client";

import { isCustomBackground, type LookOption } from "../../data";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { RibbonGallery, RibbonGroup, RibbonMenu } from "../../workspace/RibbonParts";
import { BackgroundMenu } from "../../workspace/BackgroundMenu";
import { BackgroundIcon } from "../../workspace/ribbonIcons";
import { BackgroundTile } from "../../workspace/BackgroundTile";

// The selected slides' background: a gallery, and More for the whole Media library.
export function BackgroundGroup({ lumen, editor }: { lumen: UseLumen; editor: SermonEditor }) {
  const { pickableLooks, allLooks } = lumen;
  const section = editor.section;
  const lookId = section?.lookId;
  const ownPage = lookId ? allLooks.find((lookOption) => lookOption.id === lookId) : undefined;
  const choices: LookOption[] = [
    ...(ownPage && isCustomBackground(ownPage) && ownPage.forSlide ? [ownPage] : []),
    ...pickableLooks,
  ];
  const pick = (nextLookId: string | undefined) => editor.updateSelectedSections((previous) => {
    const next = { ...previous };
    if (nextLookId) next.lookId = nextLookId;
    else delete next.lookId;
    if (nextLookId !== previous.lookId) delete next.videoPlayback;
    return next;
  });

  return (
    <RibbonGroup label="Background">
      <RibbonGallery
        label="Backgrounds"
        columns={6}
        activeIndex={lookId ? choices.findIndex((lookOption) => lookOption.id === lookId) + 1 : 0}
      >
        <BackgroundTile lookOption={null} active={!lookId} onPick={() => pick(undefined)} size="small" defaultLook={editor.display.defaultLook} />
        {choices.map((lookOption) => (
          <BackgroundTile key={lookOption.id} lookOption={lookOption} active={lookId === lookOption.id} onPick={() => pick(lookOption.id)} size="small" defaultLook={editor.display.defaultLook} />
        ))}
      </RibbonGallery>
      <RibbonMenu large icon={<BackgroundIcon />} label="More" panelClassName="w-[420px] p-0 gap-0 overflow-hidden">
        {(close) => (
          <BackgroundMenu looks={choices} activeId={lookId} defaultLook={editor.display.defaultLook} onPick={pick} close={close} />
        )}
      </RibbonMenu>
    </RibbonGroup>
  );
}
