"use client";

import { useMemo, useRef } from "react";
import { cx } from "../cx";
import { isCustomBackground, LOOK_CATEGORIES } from "../data";
import { BLANK_LOOK, WHITE_LOOK } from "../sampleLooks";
import { isLineupItemSongId } from "../song/lineupItems";
import { InteractiveButton } from "../ui/Interactive";
import { ApplyToAllIcon, ApplyToRemainingIcon, UploadIcon } from "../ui/icons";
import { LookBackground } from "../presentation/LookBackground";
import type { UseLumen } from "../useLumen";

const BACKGROUND_ACTION_CLASS =
  "w-7 h-7 flex-none flex items-center justify-center border-none bg-transparent p-0 transition-colors disabled:opacity-40 not-disabled:cursor-pointer";

// Backgrounds library shown in the sidebar's Media tab.
export function BackgroundsPanel({ lumen }: { lumen: UseLumen }) {
  const {
    state, patch, bible, idx, cur, slideCount, pickableLooks, addBackground, deleteBackground, askConfirm,
    setSlideLook, applySlideLookToLabel, applyLookToAllSlides, outputAspectRatio, song,
  } = lumen;
  const backgroundFileInputRef = useRef<HTMLInputElement>(null);
  const category = state.backgroundCategory;
  const armed = state.backgroundApplyAllArmed;

  // Clamps the current slide index into the deck's valid range.
  const slideIndex = Math.min(Math.max(idx, 0), Math.max(slideCount - 1, 0));

  // The look this panel considers "current": a per-slide override if the live
  // slide has one, otherwise the deck-wide default.
  const targetLookId = (!bible && cur.lookId) || state.look;

  const selectLook = (lookId: string) => {
    // Bible verses have no per-slide backgrounds, so the pick becomes the deck-wide look.
    if (bible) {
      patch({ look: lookId, backgroundApplyAllArmed: false });
      return;
    }
    // Apply to all: every slide of the current song only; other songs are untouched.
    if (armed) {
      patch({ backgroundApplyAllArmed: false });
      applyLookToAllSlides(lookId);
      return;
    }
    setSlideLook(slideIndex, lookId);
    // Songs share a background across same-named sections; lineup items (e.g. standby) are set one slide at a time.
    if (!isLineupItemSongId(song.id)) applySlideLookToLabel(slideIndex, lookId);
  };

  // Applies the current slide's background to every slide in the deck.
  const applyToRemaining = () => applyLookToAllSlides(targetLookId);

  const deleteBuiltinLook = (id: string) => {
    patch((previousState) => ({ deletedLookIds: [...previousState.deletedLookIds, id] }));
  };

  const filteredLooks = useMemo(() => category === "All" ? pickableLooks : pickableLooks.filter((lookOption) => {
    const custom = isCustomBackground(lookOption);
    return custom ? category === (lookOption.mediaType === "video" ? "Video" : "Image") : lookOption.kind === category;
  }), [category, pickableLooks]);

  return (
    <div
      className="flex-1 min-h-0 flex flex-col p-3.5 overflow-y-auto overflow-x-hidden"
      data-tour="backgrounds"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">Backgrounds</div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {state.deletedLookIds.length > 0 && (
            <InteractiveButton
              onClick={() => patch({ deletedLookIds: [] })}
              className="h-6 px-2.5 rounded-full border border-border bg-transparent text-accent text-[11px] cursor-pointer hover:bg-panel"
            >
              Restore hidden
            </InteractiveButton>
          )}
          {armed && !bible && <span className="text-[11px] text-accent">Pick a background…</span>}
          <button
            onClick={() => patch((previousState) => ({ backgroundApplyAllArmed: !previousState.backgroundApplyAllArmed }))}
            title={bible
              ? "Not needed in Bible mode — a background picked here already applies to every verse"
              : armed ? "Cancel apply to all" : "Apply to all — choose a background for every slide of this song"}
            aria-label="Apply to all"
            aria-pressed={armed && !bible}
            disabled={bible}
            className={cx(BACKGROUND_ACTION_CLASS, armed && !bible ? "text-accent" : "text-muted not-disabled:hover:text-text")}
          >
            <ApplyToAllIcon className="w-4.5 h-4.5" />
          </button>
          <button
            onClick={applyToRemaining}
            title={bible
              ? "Not needed in Bible mode — a background picked here already applies to every verse"
              : "Apply to remaining — use this slide's background on every slide in the deck"}
            aria-label="Apply to remaining"
            disabled={bible}
            className={cx(BACKGROUND_ACTION_CLASS, "text-muted not-disabled:hover:text-text")}
          >
            <ApplyToRemainingIcon className="w-4.5 h-4.5" />
          </button>
          <InteractiveButton
            onClick={() => backgroundFileInputRef.current?.click()}
            title="Upload background (image or video)"
            aria-label="Upload background"
            className={cx(BACKGROUND_ACTION_CLASS, "text-muted cursor-pointer hover:text-text")}
          >
            <UploadIcon className="w-4.5 h-4.5" />
          </InteractiveButton>
          <input
            ref={backgroundFileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(changeEvent) => {
              const file = changeEvent.target.files?.[0];
              if (file) addBackground(file);
              changeEvent.target.value = "";
            }}
            className="hidden"
          />
        </div>
      </div>

      <div className="flex gap-1.5 flex-wrap mt-2.5">
        {["All", ...LOOK_CATEGORIES].map((categoryOption) => (
          <button
            key={categoryOption}
            onClick={() => patch({ backgroundCategory: categoryOption })}
            className={cx(
              "h-5.5 px-2.25 rounded-full text-[10.5px] cursor-pointer border",
              category === categoryOption ? "border-accent bg-accent-soft text-accent" : "border-border bg-transparent text-muted"
            )}
          >
            {categoryOption}
          </button>
        ))}
      </div>

      <div className="grid gap-3 mt-2.5 content-start justify-center grid-cols-[repeat(auto-fill,210px)]">
        {filteredLooks.map((lookOption) => {
          const on = lookOption.id === targetLookId;
          const custom = isCustomBackground(lookOption);
          return (
            <div key={lookOption.id} className="relative">
              <button
                onClick={() => selectLook(lookOption.id)}
                className={cx(
                  "flex flex-col items-start gap-1.25 p-1.5 rounded-2.25 cursor-pointer text-text border w-full",
                  on ? "border-accent bg-accent-soft" : "border-border bg-panel2"
                )}
              >
                {custom ? (
                  <span
                    className="relative block w-full rounded-1.5 border border-border overflow-hidden bg-black"
                    style={{ aspectRatio: outputAspectRatio }}
                  >
                    <LookBackground look={lookOption} preview />
                  </span>
                ) : (
                  <span
                    className="block w-full rounded-1.5 border border-border"
                    style={{ background: lookOption.css, aspectRatio: outputAspectRatio }}
                  />
                )}
                <span title={lookOption.name} className="text-[11px] truncate w-full text-left">{lookOption.name}</span>
              </button>
              {lookOption.id !== BLANK_LOOK.id && lookOption.id !== WHITE_LOOK.id && <button
                onClick={(clickEvent) => {
                  clickEvent.stopPropagation();
                  if (custom) {
                    askConfirm({ title: "Delete background?", body: lookOption.name, danger: true, onConfirm: () => deleteBackground(lookOption.id) });
                  } else {
                    askConfirm({ title: "Remove built-in background?", body: lookOption.name, onConfirm: () => deleteBuiltinLook(lookOption.id) });
                  }
                }}
                title={custom ? "Remove background" : "Hide this built-in background"}
                className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[rgba(0,0,0,.55)] text-white text-[11px] cursor-pointer border-none flex items-center justify-center z-1"
              >
                ✕
              </button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
