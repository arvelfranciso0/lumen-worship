"use client";

import { useMemo, useRef, useState } from "react";
import { cx } from "../cx";
import { isCustomBackground, LOOK_CATEGORIES } from "../data";
import { BLANK_LOOK, WHITE_LOOK } from "../sampleLooks";
import { InteractiveButton } from "../ui/Interactive";
import { UploadIcon } from "../ui/icons";
import { LookBackground } from "../presentation/LookBackground";
import { isBackgroundInUse } from "../sermons/slideMedia";
import type { UseLumen } from "../useLumen";
import { MediaTemplates } from "./MediaTemplates";

const BACKGROUND_ACTION_CLASS =
  "w-7 h-7 flex-none flex items-center justify-center border-none bg-transparent p-0 transition-colors disabled:opacity-40 not-disabled:cursor-pointer";

// The Media tab: every saved background, to upload, browse and delete (backgrounds are applied from the editors), and the user's own templates.
// wide fills the sidebar and slides area on desktop, with bigger tiles.
export function BackgroundsPanel({ lumen, wide = false }: { lumen: UseLumen; wide?: boolean }) {
  const { state, patch, pickableLooks, addBackground, deleteBackground, askConfirm, outputAspectRatio } = lumen;
  const backgroundFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState("");

  // Stores an uploaded file, saying so when it can't be opened.
  const upload = (file: File) => {
    setUploadError("");
    addBackground(file).catch(() => setUploadError(file.name + " couldn't be opened as a picture or video."));
  };
  // A file with the name of one already here is likely the same file, so asks before adding it again.
  const uploadAfterCheck = (file: File) => {
    if (!pickableLooks.some((lookOption) => isCustomBackground(lookOption) && lookOption.name === file.name)) { upload(file); return; }
    askConfirm({
      title: "Add this background again?", body: file.name + " is already in your backgrounds.", confirmLabel: "Add again",
      onConfirm: () => upload(file),
    });
  };
  const category = state.backgroundCategory;
  const templateCount = state.userSongTemplates.length + state.userSermonTemplates.length;
  const views = [
    { id: "backgrounds" as const, label: "Backgrounds", count: pickableLooks.length },
    { id: "templates" as const, label: "Templates", count: templateCount },
  ];

  const deleteBuiltinLook = (id: string) => {
    patch((previousState) => ({ deletedLookIds: [...previousState.deletedLookIds, id] }));
  };

  const filteredLooks = useMemo(() => category === "All" ? pickableLooks : pickableLooks.filter((lookOption) => {
    const custom = isCustomBackground(lookOption);
    return custom ? category === (lookOption.mediaType === "video" ? "Video" : "Image") : lookOption.kind === category;
  }), [category, pickableLooks]);

  return (
    <div
      className={cx("flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden", wide ? "p-[16px_20px]" : "p-3.5")}
      data-tour="backgrounds"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div role="tablist" aria-label="Media" className="flex items-center gap-3.5">
          {views.map((view) => (
            <button
              key={view.id}
              role="tab"
              aria-selected={state.mediaView === view.id}
              onClick={() => patch({ mediaView: view.id })}
              className={cx(
                "h-6.5 px-0 border-0 border-b-2 bg-transparent text-[11px] font-semibold tracking-[.06em] uppercase cursor-pointer",
                state.mediaView === view.id ? "text-text border-accent" : "text-faint border-transparent hover:text-muted"
              )}
            >
              {view.label} <span className="font-normal text-faint">{view.count}</span>
            </button>
          ))}
        </div>
        {state.mediaView === "backgrounds" && <div className="flex items-center gap-1.5 flex-wrap">
          {state.deletedLookIds.length > 0 && (
            <InteractiveButton
              onClick={() => patch({ deletedLookIds: [] })}
              className="h-6 px-2.5 border border-border bg-transparent text-accent text-[11px] cursor-pointer hover:bg-panel"
            >
              Restore hidden
            </InteractiveButton>
          )}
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
              if (file) uploadAfterCheck(file);
              changeEvent.target.value = "";
            }}
            className="hidden"
          />
        </div>}
      </div>
      {state.mediaView === "templates" ? <MediaTemplates lumen={lumen} /> : <>
        {uploadError && <div role="alert" className="mt-2 text-[11.5px] text-danger">{uploadError}</div>}

        <div className="flex gap-1.5 flex-wrap mt-2.5">
          {["All", ...LOOK_CATEGORIES].map((categoryOption) => (
            <button
              key={categoryOption}
              onClick={() => patch({ backgroundCategory: categoryOption })}
              className={cx(
                "h-5.5 px-2.25 text-[10.5px] cursor-pointer border",
                category === categoryOption ? "border-accent bg-accent-soft text-accent" : "border-border bg-transparent text-muted"
              )}
            >
              {categoryOption}
            </button>
          ))}
        </div>

        <div className={cx(
          "grid content-start",
          wide ? "gap-4 mt-4 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]" : "gap-3 mt-2.5 justify-center grid-cols-[repeat(auto-fill,210px)]"
        )}>
          {filteredLooks.map((lookOption) => {
            const custom = isCustomBackground(lookOption);
            return (
              <div key={lookOption.id} className="relative">
                <div className="flex flex-col items-start gap-1.25 p-1.5 text-text border border-border bg-panel2 w-full">
                  <span
                    className="relative block w-full border border-border overflow-hidden bg-black"
                    style={{ aspectRatio: outputAspectRatio }}
                  >
                    <LookBackground look={lookOption} preview />
                  </span>
                  <span title={lookOption.name} className="text-[11px] truncate w-full text-left">{lookOption.name}</span>
                </div>
                {lookOption.id !== BLANK_LOOK.id && lookOption.id !== WHITE_LOOK.id && <button
                  onClick={(clickEvent) => {
                    clickEvent.stopPropagation();
                    if (custom) {
                      askConfirm({
                        title: "Delete background?",
                        body: lookOption.name + (isBackgroundInUse(state, lookOption.id)
                          ? " is in use. Slides showing it go back to the default background."
                          : " will be removed.") + " This can't be undone.",
                        danger: true, onConfirm: () => deleteBackground(lookOption.id),
                      });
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
      </>}
    </div>
  );
}
