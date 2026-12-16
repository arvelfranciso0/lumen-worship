"use client";

import { cx } from "../../cx";
import {
  fontClassOf, LYRIC_FONTS, MAX_BACKGROUND_DIM, type LookOption, type Section, type ShapeEffect, type SlideFit, type SongStyle,
} from "../../data";
import {
  backgroundSections, effectOf, effectSections, FONT_PAIRS, fontPairIdOf, refontSections, schemeOfLook, sermonThemeIdOf,
  SLIDE_THEMES, themedSections, themeVariants, type FontPair,
} from "../../song/slideThemes";
import { backgroundStylesOf, COLOR_SCHEMES, colorSchemeById, recolorSections, type ColorScheme } from "../../sermons/themeColors";
import { SHAPE_EFFECTS } from "../../sermons/slideShapes";
import { isPageOf, slideLookOf } from "../SlidePicture";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGallery, RibbonGroup, RibbonMenu, RibbonNumber, RibbonStack } from "../../workspace/RibbonParts";
import { BackgroundStylesIcon, SaveTemplateIcon, ShapeEffectsIcon, ThemeColorsIcon, ThemeFontsIcon, ThemeIcon } from "../../workspace/ribbonIcons";
import { BackgroundTile } from "../../workspace/BackgroundTile";
import { ThemeTile } from "../../workspace/ThemeTile";
import { MENU_HEADING_CLASS } from "./DrawingGroup";

const SLIDE_FIT_OPTIONS: { fit: SlideFit; label: string; hint: string }[] = [
  { fit: "fit", label: "Fit", hint: "Shows the whole page; black bars fill any leftover space." },
  { fit: "fill", label: "Fill", hint: "Fills the screen; edges that don't fit are cropped." },
  { fit: "stretch", label: "Stretch", hint: "Fills the screen by stretching the page to its shape." },
];

// What the Design tab applies to: a song's design, or every slide of a sermon.
export type ThemeChoice = {
  // "plain", a theme's id, or null when the design matches no theme.
  activeId: string | null;
  // A first tile for going back to no theme (the sermon's plain slides).
  plainTile?: { style: SongStyle; look: LookOption; hint: string };
  // Applies a theme's design (null for plain) with its colors.
  pick: (style: SongStyle | null, colors: ColorScheme) => void;
  // A different preview for a theme's tile (the song editor's Lumen tile shows the editor's plain background).
  previewOf?: (themeId: string) => { style: SongStyle; look: LookOption } | undefined;
  // Slides showing a page imported from Canva or PowerPoint, which keep their own design.
  isPage: (lookId: string) => boolean;
  // A song's own design, which holds its font and background; unset in sermons.
  song?: { style: SongStyle; setStyle: (style: SongStyle) => void };
  // Saves the song's design as one of the user's templates; unset (or disabled with Lumen's design) hides or greys the button.
  saveTemplate?: { onClick: () => void; disabled: boolean };
};


// The Sermons editor's themes: a theme gives every slide its background and colors, and its text the theme's font and color.
export function sermonThemeChoice(lumen: UseLumen, editor: SermonEditor): ThemeChoice {
  const { allLooks, defaultSongStyle, sermonDefaultLook, sermonTextColor } = lumen;
  const isPage = isPageOf(allLooks);
  const sections = editor.slides.map((slide) => slide.section);
  const activeId = sermonThemeIdOf(sections, { isPage });
  return {
    activeId: activeId === "default" ? "plain" : activeId,
    plainTile: {
      style: { ...defaultSongStyle, lyricStyle: { ...defaultSongStyle.lyricStyle, color: sermonTextColor } },
      look: sermonDefaultLook,
      hint: "Plain: black slides (white in the light theme) and text in Lumen's font",
    },
    isPage,
    pick: (style, colors) => {
      const themed = themedSections(sections, style, { isPage, defaultTextColor: sermonTextColor, colors });
      editor.updateSlides((previous) => previous.map((slide, slideIndex) => ({ ...slide, section: themed[slideIndex] ?? slide.section })));
    },
  };
}

const fontName = (fontId: string) => LYRIC_FONTS.find((font) => font.id === fontId)?.name ?? fontId;

function ColorsMenu({ active, onPick }: { active: ColorScheme; onPick: (scheme: ColorScheme) => void }) {
  return (
    <>
      <div className={MENU_HEADING_CLASS}>Theme Colors</div>
      {COLOR_SCHEMES.map((scheme) => (
        <button
          key={scheme.id}
          role="menuitemradio"
          aria-checked={scheme.id === active.id}
          onClick={() => onPick(scheme)}
          className={cx(MENU_ITEM_CLASS, scheme.id === active.id && "bg-raise")}
        >
          <span className="flex gap-px flex-none" aria-hidden="true">
            {[scheme.dark2, scheme.light2, ...scheme.accents].map((color, colorIndex) => (
              <span key={colorIndex} className="w-3.5 h-3.5 border border-black/20" style={{ background: color }} />
            ))}
          </span>
          {scheme.name}
        </button>
      ))}
    </>
  );
}

function FontsMenu({ activeId, onPick }: { activeId: string | null; onPick: (pair: FontPair) => void }) {
  return (
    <>
      <div className={MENU_HEADING_CLASS}>Theme Fonts</div>
      {FONT_PAIRS.map((pair) => (
        <button
          key={pair.id}
          role="menuitemradio"
          aria-checked={pair.id === activeId}
          onClick={() => onPick(pair)}
          className={cx(MENU_ITEM_CLASS, "py-1.5", pair.id === activeId && "bg-raise")}
        >
          <span className={cx("w-10 flex-none text-[22px] leading-none text-center", fontClassOf(pair.heading))} aria-hidden="true">Aa</span>
          <span className="flex flex-col min-w-0 leading-tight">
            <span className="font-semibold">{pair.name}</span>
            <span className={cx("text-[12px]", fontClassOf(pair.heading))}>{fontName(pair.heading)}</span>
            <span className={cx("text-[11.5px] text-muted", fontClassOf(pair.body))}>{fontName(pair.body)}</span>
          </span>
        </button>
      ))}
    </>
  );
}

// Design, like PowerPoint's: themes and their variants, theme colors, fonts, effects and background styles, and how imported pages fill the screen.
export function DesignTab({ lumen, editor, themes, slideSize = true }: {
  lumen: UseLumen;
  editor: SermonEditor;
  themes: ThemeChoice;
  slideSize?: boolean;
}) {
  const { allLooks, sermonDefaultLook } = lumen;
  const shownLook = slideLookOf(lumen, editor.display, editor.section);
  const darkenPct = Math.round((shownLook.dim ?? 0) * 100);
  const lookOf = (style: SongStyle) => allLooks.find((lookOption) => lookOption.id === style.lookId) ?? editor.display.defaultLook;
  const { plainTile, isPage, song } = themes;
  const sections = editor.slides.map((slide) => slide.section);
  const activeIndex = (themes.activeId === "plain" ? -1 : SLIDE_THEMES.findIndex((theme) => theme.id === themes.activeId)) + (plainTile ? 1 : 0);
  const activeTheme = SLIDE_THEMES.find((theme) => theme.id === themes.activeId);
  const scheme = editor.colorScheme;

  // Sets how much the selected slides darken their backgrounds.
  const darkenSelectedSlides = (dim: number) => {
    const picked = new Set(editor.selectedSlideIndexes);
    const amount = Math.round(Math.min(Math.max(dim, 0), MAX_BACKGROUND_DIM) * 100) / 100;
    editor.updateSlides((previous) => previous.map((slide, index) => (
      picked.has(index) ? { ...slide, section: { ...slide.section, backgroundDim: amount } } : slide
    )));
  };

  const changeSections = (change: (sections: Section[]) => Section[]) => {
    editor.updateSlides((previous) => {
      const changed = change(previous.map((slide) => slide.section));
      return previous.map((slide, slideIndex) => ({ ...slide, section: changed[slideIndex] ?? slide.section }));
    });
  };
  const recolor = (next: ColorScheme) => changeSections((current) => recolorSections(current, next, isPage));
  const refont = (pair: FontPair) => {
    if (song) song.setStyle({ ...song.style, font: pair.heading });
    changeSections((current) => refontSections(current, pair, isPage));
  };
  const restyleBackground = (lookOption: LookOption | null) => {
    const look = lookOption ?? sermonDefaultLook;
    const light = "light" in look && !!look.light;
    if (song && lookOption) song.setStyle({ ...song.style, lookId: lookOption.id });
    changeSections((current) => backgroundSections(current, lookOption?.id, light, { isPage, forSong: !!song }));
  };
  const setEffect = (effect: ShapeEffect | null) => changeSections((current) => effectSections(current, effect, isPage));

  const fontPairId = fontPairIdOf(sections, isPage, song?.style.font);
  const currentEffect = effectOf(sections);
  const currentLookId = song ? song.style.lookId : editor.section?.lookId;
  const backgroundStyles = backgroundStylesOf(scheme).map((styleLook) => allLooks.find((lookOption) => lookOption.id === styleLook.id) ?? styleLook);

  const tiles = (size: "small" | "large", close?: () => void) => [
    ...(plainTile ? [
      <ThemeTile
        key="plain"
        name="Plain"
        hint={plainTile.hint}
        look={plainTile.look}
        style={plainTile.style}
        colors={colorSchemeById("office")}
        active={themes.activeId === "plain"}
        onPick={() => { themes.pick(null, colorSchemeById("office")); close?.(); }}
        size={size}
      />,
    ] : []),
    ...SLIDE_THEMES.map((theme) => (
      <ThemeTile
        key={theme.id}
        name={theme.name}
        look={themes.previewOf?.(theme.id)?.look ?? lookOf(theme.style)}
        style={themes.previewOf?.(theme.id)?.style ?? theme.style}
        colors={schemeOfLook(theme.style.lookId)}
        active={themes.activeId === theme.id}
        onPick={() => { themes.pick(theme.style, schemeOfLook(theme.style.lookId)); close?.(); }}
        size={size}
      />
    )),
  ];

  const variants = activeTheme ? themeVariants(activeTheme) : [];
  const variantActive = (variant: SongStyle) => (song ? song.style.lookId === variant.lookId
    : sections.filter((section) => !(section.lookId && isPage(section.lookId))).every((section) => section.lookId === variant.lookId));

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

      <RibbonGroup label="Variants">
        {variants.length > 0 ? (
          <RibbonGallery label="Variants" columns={4} activeIndex={variants.findIndex(variantActive)} tall>
            {variants.map((variant, variantIndex) => (
              <ThemeTile
                key={variant.lookId}
                name={(activeTheme?.name ?? "") + " variant " + (variantIndex + 1)}
                look={lookOf(variant)}
                style={variant}
                colors={schemeOfLook(variant.lookId)}
                active={variantActive(variant)}
                onPick={() => themes.pick(variant, schemeOfLook(variant.lookId))}
                size="small"
              />
            ))}
          </RibbonGallery>
        ) : (
          <div className="h-[57px] w-[150px] flex items-center justify-center px-3 border border-dashed border-border text-[11px] text-faint text-center">
            Pick a theme to see its variants
          </div>
        )}
      </RibbonGroup>

      <RibbonGroup label="Customize">
        <RibbonMenu large icon={<ThemeColorsIcon />} label="Colors" title="Theme colors for shapes, tables and the color pickers" panelClassName="w-64 max-h-[60vh] overflow-y-auto">
          {(close) => <ColorsMenu active={scheme} onPick={(next) => { recolor(next); close(); }} />}
        </RibbonMenu>
        <RibbonMenu large icon={<ThemeFontsIcon />} label="Fonts" title="Theme fonts: one for headings, one for body text" panelClassName="w-64 max-h-[60vh] overflow-y-auto">
          {(close) => <FontsMenu activeId={fontPairId} onPick={(pair) => { refont(pair); close(); }} />}
        </RibbonMenu>
        <RibbonMenu large icon={<ShapeEffectsIcon />} label="Effects" title="The effect on every shape" panelClassName="w-48">
          {(close) => (
            <>
              <div className={MENU_HEADING_CLASS}>Shape Effects</div>
              {SHAPE_EFFECTS.map((choice) => (
                <button
                  key={choice.label}
                  role="menuitemradio"
                  aria-checked={(choice.id ?? "none") === currentEffect}
                  onClick={() => { setEffect(choice.id); close(); }}
                  className={cx(MENU_ITEM_CLASS, (choice.id ?? "none") === currentEffect && "bg-raise")}
                >
                  {choice.label}
                </button>
              ))}
            </>
          )}
        </RibbonMenu>
        <RibbonMenu large icon={<BackgroundStylesIcon />} label="Background Styles" title="Backgrounds made from the theme colors, for every slide" panelClassName="w-[300px] p-2.5">
          {(close) => (
            <>
              <div className="grid grid-cols-4 gap-1.5">
                {backgroundStyles.map((styleLook) => (
                  <BackgroundTile
                    key={styleLook.id}
                    lookOption={styleLook}
                    active={currentLookId === styleLook.id}
                    onPick={() => { restyleBackground(styleLook); close(); }}
                    size="large"
                    defaultLook={sermonDefaultLook}
                  />
                ))}
              </div>
              {!song && (
                <button role="menuitem" className={cx(MENU_ITEM_CLASS, "mt-1.5")} onClick={() => { restyleBackground(null); close(); }}>
                  Reset Slide Background
                </button>
              )}
            </>
          )}
        </RibbonMenu>
        <RibbonNumber
          label="Darken"
          value={darkenPct}
          min={0}
          max={MAX_BACKGROUND_DIM * 100}
          step={5}
          suffix="%"
          title="Darken the background behind the words, on the selected slides"
          onChange={(value) => darkenSelectedSlides(value / 100)}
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

      {themes.saveTemplate && (
        <RibbonGroup label="Template">
          <RibbonButton
            large
            icon={<SaveTemplateIcon />}
            label="Save as Template"
            disabled={themes.saveTemplate.disabled}
            title={themes.saveTemplate.disabled
              ? "This song uses Lumen's design. Pick a theme or template, or give every slide a background, first."
              : "Save this song's background and lyric font, size and style as one of your templates"}
            onClick={themes.saveTemplate.onClick}
          />
        </RibbonGroup>
      )}
    </>
  );
}
