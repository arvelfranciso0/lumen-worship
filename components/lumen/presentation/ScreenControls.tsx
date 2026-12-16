"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "../cx";
import type { LookOption } from "../data";
import { ClearBackgroundIcon, ClearTextIcon, LogoIcon, ScreenBlackIcon } from "../ui/icons";
import { BackgroundTile } from "../workspace/BackgroundTile";
import type { UseLumen } from "../useLumen";
import { anythingCleared, showEverything, toggleBlack, toggleClearBackground, toggleClearText, toggleLogo } from "./screenClears";

const LOGO_PICKER_WIDTH = 300;
const LOGO_PICKER_MAX_HEIGHT = 340;

function ClearButton({ icon, label, keys, active, title, onClick, className }: {
  icon: ReactNode; label: string; keys: string; active: boolean; title: string; onClick: () => void; className?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={title + " (" + keys + ")"}
      className={cx(
        "h-8 min-w-0 flex items-center gap-1.5 px-2 border text-[11.5px] cursor-pointer transition-colors",
        active ? "border-accent bg-accent-soft text-accent" : "border-border bg-transparent text-muted hover:text-text hover:border-border2",
        className
      )}
    >
      <span className="flex-none w-4 h-4">{icon}</span>
      <span className="flex-1 min-w-0 truncate text-left">{label}</span>
      <span className={cx("flex-none font-mono text-[9.5px]", active ? "text-accent/70" : "text-faint")}>{keys}</span>
    </button>
  );
}

// Picks the background the Logo button shows, in a panel fixed to the window so the scrolling column doesn't cut it off.
function LogoPicker({ anchor, looks, activeId, defaultLook, onPick, onClose }: {
  anchor: DOMRect; looks: LookOption[]; activeId: string | null; defaultLook: LookOption;
  onPick: (lookId: string) => void; onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);
  const left = Math.max(8, Math.min(anchor.right - LOGO_PICKER_WIDTH, window.innerWidth - LOGO_PICKER_WIDTH - 8));
  const roomBelow = window.innerHeight - anchor.bottom - 14;
  const top = roomBelow >= 200 ? anchor.bottom + 6 : Math.max(8, anchor.top - 6 - Math.min(LOGO_PICKER_MAX_HEIGHT, anchor.top - 14));
  const maxHeight = roomBelow >= 200 ? Math.min(LOGO_PICKER_MAX_HEIGHT, roomBelow) : Math.min(LOGO_PICKER_MAX_HEIGHT, anchor.top - 14);
  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-90" />
      <div
        role="dialog"
        aria-label="Choose the logo"
        className="fixed z-100 flex flex-col border border-border2 bg-panel shadow-app"
        style={{ left, top, width: LOGO_PICKER_WIDTH, maxHeight }}
      >
        <div className="flex-none px-2.5 pt-2 pb-1.5 text-[11.5px] text-muted">
          The Logo button shows this background with no words. Upload your own in Media.
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 pt-0.5">
          <div className="grid grid-cols-3 gap-1.5">
            {looks.map((lookOption) => (
              <BackgroundTile
                key={lookOption.id}
                lookOption={lookOption}
                active={activeId === lookOption.id}
                onPick={() => onPick(lookOption.id)}
                size="large"
                defaultLook={defaultLook}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// The live column's screen controls: clear the words or the background, black, the logo, Show all, and Present.
export function ScreenControls({ lumen, presentButton }: { lumen: UseLumen; presentButton: ReactNode }) {
  const { state, patch, pickableLooks, sermonDefaultLook } = lumen;
  const logoButtonRef = useRef<HTMLDivElement>(null);
  // Where the logo picker opens, and whether picking also puts the logo up (when Logo was pressed with none chosen).
  const [picker, setPicker] = useState<{ anchor: DOMRect; showOnPick: boolean } | null>(null);
  const logoChosen = !!state.logoLookId && lumen.allLooks.some((lookOption) => lookOption.id === state.logoLookId);
  const openPicker = (showOnPick: boolean) => {
    const anchor = logoButtonRef.current?.getBoundingClientRect();
    if (anchor) setPicker({ anchor, showOnPick });
  };
  const pressLogo = () => {
    if (!logoChosen) { openPicker(true); return; }
    patch(toggleLogo);
  };
  const logoTitle = !logoChosen ? "Choose a logo to show between songs" : state.logo ? "Take the logo down" : "Show the logo instead of the slide";

  return (
    <div className="flex-none flex flex-col gap-2 mt-3 pt-3 border-t border-border" data-tour="transport">
      <div className="flex items-center">
        <span className="text-[10.5px] font-semibold tracking-[.06em] uppercase text-faint">Screen</span>
        <button
          onClick={() => patch(showEverything())}
          disabled={!anythingCleared(state)}
          title="Show the text, background and slide again"
          className="ml-auto h-5 px-1.5 border-none bg-transparent text-[11px] text-accent cursor-pointer hover:underline disabled:text-faint disabled:cursor-default disabled:no-underline"
        >
          Show all
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <ClearButton
          icon={<ClearTextIcon className="w-4 h-4" />} label="Clear text" keys="B" active={state.blank}
          title={state.blank ? "Show the words again" : "Take the words off and keep the background"}
          onClick={() => patch(toggleClearText)}
        />
        <ClearButton
          icon={<ClearBackgroundIcon className="w-4 h-4" />} label="Clear background" keys="G" active={state.clearBackground}
          title={state.clearBackground ? "Show the background again" : "Keep the words on plain black"}
          onClick={() => patch(toggleClearBackground)}
        />
        <ClearButton
          icon={<ScreenBlackIcon className="w-4 h-4" />} label="Black" keys="Shift+B" active={state.black}
          title={state.black ? "Show the screen again" : "Black out the screen"}
          onClick={() => patch(toggleBlack)}
        />
        <div ref={logoButtonRef} className="flex min-w-0">
          <ClearButton
            icon={<LogoIcon className="w-4 h-4" />} label="Logo" keys="L" active={state.logo && logoChosen}
            title={logoTitle} onClick={pressLogo} className="flex-1"
          />
          <button
            onClick={() => openPicker(false)}
            aria-label="Choose the logo"
            title="Choose the logo"
            className={cx(
              "flex-none w-6 h-8 -ml-px border text-[8px] cursor-pointer transition-colors",
              state.logo && logoChosen ? "border-accent bg-accent-soft text-accent" : "border-border bg-transparent text-muted hover:text-text hover:border-border2"
            )}
          >
            ▼
          </button>
        </div>
      </div>
      {presentButton}
      {picker && (
        <LogoPicker
          anchor={picker.anchor}
          looks={pickableLooks}
          activeId={state.logoLookId}
          defaultLook={sermonDefaultLook}
          onPick={(lookId) => {
            patch((previousState) => ({ logoLookId: lookId, ...(picker.showOnPick ? { ...toggleLogo({ ...previousState, logo: false }) } : {}) }));
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}
