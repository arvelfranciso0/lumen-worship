"use client";

import { cx } from "../../cx";
import { isCustomBackground, MAX_BACKGROUND_DIM, type LookOption, type SlideFit } from "../../data";
import { LookBackground } from "../../presentation/LookBackground";
import { slideLookOf } from "../SlidePicture";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { RibbonButton, RibbonGallery, RibbonGroup, RibbonMenu, RibbonNumber, RibbonStack } from "./RibbonParts";
import { ApplyAllIcon, BackgroundIcon } from "./ribbonIcons";

const SLIDE_FIT_OPTIONS: { fit: SlideFit; label: string; hint: string }[] = [
  { fit: "fit", label: "Fit", hint: "Shows the whole page; black bars fill any leftover space." },
  { fit: "fill", label: "Fill", hint: "Fills the screen; edges that don't fit are cropped." },
  { fit: "stretch", label: "Stretch", hint: "Fills the screen by stretching the page to its shape." },
];

function BackgroundTile({ lookOption, active, onPick, size, defaultLook }: {
  lookOption: LookOption | null; active: boolean; onPick: () => void; size: "small" | "large"; defaultLook: LookOption;
}) {
  return (
    <button
      onClick={onPick}
      aria-pressed={active}
      aria-label={lookOption ? "Background " + lookOption.name : "Default background"}
      title={lookOption ? lookOption.name : "Default: black in dark mode, white in light mode"}
      className={cx(
        "relative flex-none aspect-video rounded-1 overflow-hidden border cursor-pointer p-0 bg-panel2",
        size === "small" ? "h-6 snap-start" : "w-full",
        active ? "border-accent ring-2 ring-accent" : "border-border hover:border-border2"
      )}
    >
      {lookOption ? <LookBackground look={lookOption} preview /> : (
        <>
          <LookBackground look={defaultLook} preview />
          <span className="relative text-[9.5px] text-[#888]">Default</span>
        </>
      )}
    </button>
  );
}

// Design: the slide's background, applying it to every slide, darkening it, and how imported pages fill the screen.
export function DesignTab({ lumen, editor }: { lumen: UseLumen; editor: SermonEditor }) {
  const { pickableLooks, allLooks, setBackgroundDim, askConfirm } = lumen;
  const section = editor.section;
  const lookId = section?.lookId;
  const ownPage = lookId ? allLooks.find((lookOption) => lookOption.id === lookId) : undefined;
  const choices: LookOption[] = [
    ...(ownPage && isCustomBackground(ownPage) && ownPage.forSlide ? [ownPage] : []),
    ...pickableLooks,
  ];
  const shownLook = slideLookOf(lumen, section);
  const darkenPct = Math.round((shownLook.dim ?? 0) * 100);
  const pick = (nextLookId: string | undefined) => editor.updateSection((previous) => {
    const next = { ...previous };
    if (nextLookId) next.lookId = nextLookId;
    else delete next.lookId;
    if (nextLookId !== previous.lookId) delete next.videoPlayback;
    return next;
  });

  const applyToAll = () => {
    const apply = () => editor.updateSlides((previous) => previous.map((slide) => {
      const next = { ...slide.section };
      if (lookId) next.lookId = lookId;
      else delete next.lookId;
      if (slide.section.lookId !== lookId) delete next.videoPlayback;
      return { ...slide, section: next };
    }));
    const replacesPages = editor.slides.some((slide) => {
      const page = slide.section.lookId && slide.section.lookId !== lookId ? allLooks.find((lookOption) => lookOption.id === slide.section.lookId) : undefined;
      return !!page && isCustomBackground(page) && !!page.forSlide;
    });
    if (!replacesPages) { apply(); return; }
    askConfirm({
      title: "Replace imported pages?",
      body: "Some slides show pages imported from Canva or PowerPoint. Applying this background to every slide removes those pages.",
      confirmLabel: "Apply to all", danger: true, onConfirm: apply,
    });
  };

  return (
    <>
      <RibbonGroup label="Background">
        <RibbonGallery label="Backgrounds" columns={8} activeIndex={lookId ? choices.findIndex((lookOption) => lookOption.id === lookId) + 1 : 0}>
          <BackgroundTile lookOption={null} active={!lookId} onPick={() => pick(undefined)} size="small" defaultLook={lumen.sermonDefaultLook} />
          {choices.map((lookOption) => (
            <BackgroundTile key={lookOption.id} lookOption={lookOption} active={lookId === lookOption.id} onPick={() => pick(lookOption.id)} size="small" defaultLook={lumen.sermonDefaultLook} />
          ))}
        </RibbonGallery>
        <RibbonMenu large icon={<BackgroundIcon />} label="More" panelClassName="w-[420px] max-h-[60vh] overflow-y-auto p-2.5">
          {(close) => (
            <div className="grid grid-cols-4 gap-1.5">
              <BackgroundTile lookOption={null} active={!lookId} onPick={() => { pick(undefined); close(); }} size="large" defaultLook={lumen.sermonDefaultLook} />
              {choices.map((lookOption) => (
                <BackgroundTile key={lookOption.id} lookOption={lookOption} active={lookId === lookOption.id} onPick={() => { pick(lookOption.id); close(); }} size="large" defaultLook={lumen.sermonDefaultLook} />
              ))}
            </div>
          )}
        </RibbonMenu>
        <RibbonButton large icon={<ApplyAllIcon />} label="Apply to All" onClick={applyToAll} title="Give every slide this slide's background" />
      </RibbonGroup>

      <RibbonGroup label="Customize">
        <RibbonNumber
          label="Darken"
          value={darkenPct}
          min={0}
          max={MAX_BACKGROUND_DIM * 100}
          step={5}
          suffix="%"
          title={"Darken the background behind the words (" + shownLook.name + "), wherever it's used"}
          onChange={(value) => setBackgroundDim(shownLook.id, value / 100)}
        />
      </RibbonGroup>

      <RibbonGroup label="Slide Size">
        <RibbonStack>
          <div role="radiogroup" aria-label="Slide size" className="flex gap-0.5">
            {SLIDE_FIT_OPTIONS.map((option) => (
              <RibbonButton
                key={option.fit}
                label={option.label}
                active={editor.info.slideFit === option.fit}
                title={option.hint + " For imported pages whose shape differs from the screen."}
                onClick={() => editor.updateInfo({ slideFit: option.fit })}
              />
            ))}
          </div>
          <span className="text-[10.5px] text-faint whitespace-nowrap">For imported pages</span>
        </RibbonStack>
      </RibbonGroup>
    </>
  );
}
