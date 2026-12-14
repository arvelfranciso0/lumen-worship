"use client";

import { useEffect, useRef, type ReactNode } from "react";

const ARROW_CLASS = "w-11 h-11 flex-none flex items-center justify-center rounded-full border border-border2 bg-panel text-[22px] leading-none text-text cursor-pointer hover:border-accent hover:text-accent disabled:opacity-30 disabled:cursor-default";

// A template's preview, like PowerPoint's: its pictures (children), its details, arrows to the other templates and a button that uses it.
export function TemplatePreviewFrame({ name, label, description, details, useLabel, onUse, onPrevious, onNext, onClose, children }: {
  name: string;
  label: string;
  description: string;
  details: string;
  useLabel: string;
  onUse: () => void;
  // Unset at the first or last template.
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const keysRef = useRef({ onPrevious, onNext, onClose });
  useEffect(() => {
    keysRef.current = { onPrevious, onNext, onClose };
  });
  // Keys work wherever the focus is, and don't reach the app's own shortcuts while the preview is open.
  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      keyEvent.stopPropagation();
      const keys = keysRef.current;
      if (keyEvent.key === "Escape") keys.onClose();
      else if (keyEvent.key === "ArrowLeft") keys.onPrevious?.();
      else if (keyEvent.key === "ArrowRight") keys.onNext?.();
      else return;
      keyEvent.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  return (
    <div
      className="fixed inset-0 z-160 bg-[rgba(6,6,8,.6)] backdrop-blur-[4px] flex items-center justify-center gap-4 p-6"
      onPointerDown={(pointerEvent) => { if (pointerEvent.target === pointerEvent.currentTarget) onClose(); }}
    >
      <button onClick={onPrevious} disabled={!onPrevious} aria-label="Previous template" title="Previous template (←)" className={ARROW_CLASS}>‹</button>
      <div
        role="dialog"
        aria-label={"Template preview: " + name}
        className="w-full max-w-[1040px] max-h-[90vh] rounded-4 border border-border2 bg-panel shadow-app flex overflow-hidden animate-[fadeUp_.18s_ease_both]"
      >
        <div className="flex-1 min-w-0 flex flex-col gap-3 p-5 bg-bg overflow-hidden">{children}</div>
        <div className="w-[270px] flex-none flex flex-col gap-2.5 p-5 border-l border-border">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-[.08em] uppercase text-accent">{label}</span>
            <button onClick={onClose} aria-label="Close preview" className="w-7 h-7 rounded-1.5 border-none bg-transparent text-muted cursor-pointer hover:bg-panel2 hover:text-text">✕</button>
          </div>
          <h2 className="m-0 text-[19px] font-semibold tracking-[-0.02em]">{name}</h2>
          <p className="m-0 text-[13px] leading-normal text-muted">{description}</p>
          <div className="text-[12px] text-faint">{details}</div>
          <div className="flex-1" />
          <button
            autoFocus
            onClick={onUse}
            className="h-10 rounded-2 border-none bg-accent text-white text-[13.5px] font-semibold cursor-pointer hover:brightness-110"
          >
            {useLabel}
          </button>
          <div className="text-[11.5px] text-faint text-center">← and → show the other templates</div>
        </div>
      </div>
      <button onClick={onNext} disabled={!onNext} aria-label="Next template" title="Next template (→)" className={ARROW_CLASS}>›</button>
    </div>
  );
}
