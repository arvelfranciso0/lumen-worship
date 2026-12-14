"use client";

import { isCustomBackground, MAX_BACKGROUND_DIM, type LookOption, type SlideFit, type SongStyle } from "../../data";
import { sermonThemeIdOf, SLIDE_THEMES, themedSections } from "../../song/slideThemes";
import { slideLookOf } from "../SlidePicture";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { RibbonButton, RibbonGallery, RibbonGroup, RibbonMenu, RibbonNumber, RibbonStack } from "../../workspace/RibbonParts";
import { ThemeIcon } from "../../workspace/ribbonIcons";
import { ThemeTile } from "../../workspace/ThemeTile";

const SLIDE_FIT_OPTIONS: { fit: SlideFit; label: string; hint: string }[] = [
  { fit: "fit", label: "Fit", hint: "Shows the whole page; black bars fill any leftover space." },
  { fit: "fill", label: "Fill", hint: "Fills the screen; edges that don't fit are cropped." },
  { fit: "stretch", label: "Stretch", hint: "Fills the screen by stretching the page to its shape." },
];

// What the Themes gallery applies to: a song's design, or every slide of a sermon.
export type ThemeChoice = {
  // "plain", a theme's id, or null when the design matches no theme.
  activeId: string | null;
  // A first tile for going back to no theme (the sermon's plain slides).
  plainTile?: { style: SongStyle; look: LookOption; hint: string };
  // Applies a theme's design, or null for plain.
  pick: (style: SongStyle | null) => void;
  // A different preview for a theme's tile (the song editor's Lumen tile shows the editor's plain background).
  previewOf?: (themeId: string) => { style: SongStyle; look: LookOption } | undefined;
};

// The Sermons editor's themes: a theme gives every slide its background and its text the theme's font and color.
export function sermonThemeChoice(lumen: UseLumen, editor: SermonEditor): ThemeChoice {
  const { allLooks, defaultSongStyle, sermonDefaultLook, sermonTextColor } = lumen;
  const isPage = (lookId: string) => {
    const lookOption = allLooks.find((candidate) => candidate.id === lookId);
    return !!lookOption && isCustomBackground(lookOption) && !!lookOption.forSlide;
  };
  const sections = editor.slides.map((slide) => slide.section);
  const activeId = sermonThemeIdOf(sections, { isPage });
  return {
    activeId: activeId === "default" ? "plain" : activeId,
    plainTile: {
      style: { ...defaultSongStyle, lyricStyle: { ...defaultSongStyle.lyricStyle, color: sermonTextColor } },
      look: sermonDefaultLook,
      hint: "Plain: black slides (white in the light theme) and text in Lumen's font",
    },
    pick: (style) => {
      const themed = themedSections(sections, style, { isPage, defaultTextColor: sermonTextColor });
      editor.updateSlides((previous) => previous.map((slide, slideIndex) => ({ ...slide, section: themed[slideIndex] ?? slide.section })));
    },
  };
}

// Design: themes, darkening the background, and how imported pages fill the screen.
export function DesignTab({ lumen, editor, themes, slideSize = true }: {
  lumen: UseLumen;
  editor: SermonEditor;
  themes: ThemeChoice;
  slideSize?: boolean;
}) {
  const { allLooks, setBackgroundDim } = lumen;
  const shownLook = slideLookOf(lumen, editor.display, editor.section);
  const darkenPct = Math.round((shownLook.dim ?? 0) * 100);
  const lookOf = (style: SongStyle) => allLooks.find((lookOption) => lookOption.id === style.lookId) ?? editor.display.defaultLook;
  const { plainTile } = themes;
  const activeIndex = (themes.activeId === "plain" ? -1 : SLIDE_THEMES.findIndex((theme) => theme.id === themes.activeId)) + (plainTile ? 1 : 0);

  const tiles = (size: "small" | "large", close?: () => void) => [
    ...(plainTile ? [
      <ThemeTile
        key="plain"
        name="Plain"
        hint={plainTile.hint}
        look={plainTile.look}
        style={plainTile.style}
        active={themes.activeId === "plain"}
        onPick={() => { themes.pick(null); close?.(); }}
        size={size}
      />,
    ] : []),
    ...SLIDE_THEMES.map((theme) => (
      <ThemeTile
        key={theme.id}
        name={theme.name}
        look={themes.previewOf?.(theme.id)?.look ?? lookOf(theme.style)}
        style={themes.previewOf?.(theme.id)?.style ?? theme.style}
        active={themes.activeId === theme.id}
        onPick={() => { themes.pick(theme.style); close?.(); }}
        size={size}
      />
    )),
  ];

  return (
    <>
      <RibbonGroup label="Themes">
        <RibbonGallery label="Themes" columns={5} activeIndex={activeIndex} tall>
          {tiles("small")}
        </RibbonGallery>
        <RibbonMenu large icon={<ThemeIcon />} label="More" panelClassName="w-[460px] max-h-[60vh] overflow-y-auto p-2.5">
          {(close) => <div className="grid grid-cols-4 gap-1.5">{tiles("large", close)}</div>}
        </RibbonMenu>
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

      {slideSize && (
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
      )}
    </>
  );
}
