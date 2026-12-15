"use client";

import { useState } from "react";
import { cx } from "../cx";
import { NumberField } from "../ui/NumberField";
import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import type { UseLumen } from "../useLumen";
import {
  clampTransitionDurationMs, MAX_TRANSITION_MS, MIN_TRANSITION_MS, type TransitionType,
} from "../hooks/useSlideTransition";

// Each item animates a miniature of what its transition does; see the
// lumenPreview* keyframes in app/globals.css.
export const TRANSITIONS: { id: TransitionType; label: string; animation: string }[] = [
  { id: "cut", label: "Cut", animation: "lumenPreviewCut" },
  { id: "fade", label: "Fade", animation: "lumenPreviewFade" },
  { id: "slide", label: "Slide", animation: "lumenPreviewSlide" },
  { id: "zoom", label: "Zoom", animation: "lumenPreviewZoom" },
  { id: "push", label: "Push", animation: "lumenPreviewPush" },
];

// Gap between preview animation loops.
const PREVIEW_PAUSE_MS = 900;

// Toolbar "Transition ▾" button with a vertical list of transitions and the duration control.
export function TransitionDropdown({ lumen }: { lumen: UseLumen }) {
  const { state, patch } = lumen;
  // Which item the pointer/keyboard focus is on.
  const [previewingId, setPreviewingId] = useState<TransitionType | null>(null);

  const active = TRANSITIONS.find((transition) => transition.id === state.transitionType) ?? TRANSITIONS[0];
  // Preview loop duration: the configured transition duration plus a pause.
  const previewCycleMs = state.transitionDurationMs + PREVIEW_PAUSE_MS;
  const setDuration = (value: number) => patch({ transitionDurationMs: clampTransitionDurationMs(value) });

  return (
    <ToolbarDropdown
      label="Transition"
      dataTour="transition"
      title={active.label + " · " + state.transitionDurationMs + "ms"}
      panelClassName="w-52"
    >
      {() => (
          <>
            {state.performanceMode && (
              <div className="text-[10.5px] text-warn p-[4px_8px_6px]">Performance Mode forces every transition to Cut</div>
            )}
            {TRANSITIONS.map((transition) => {
              const isActive = transition.id === state.transitionType;
              // "cut" never animates — it's an instant swap.
              const animating = (isActive || previewingId === transition.id) && transition.id !== "cut";
              return (
                <button
                  key={transition.id}
                  onClick={() => patch({ transitionType: transition.id })}
                  onMouseEnter={() => setPreviewingId(transition.id)}
                  onMouseLeave={() => setPreviewingId((current) => (current === transition.id ? null : current))}
                  onFocus={() => setPreviewingId(transition.id)}
                  onBlur={() => setPreviewingId((current) => (current === transition.id ? null : current))}
                  className={cx(
                    "flex items-center gap-2.5 w-full p-1.5 border-none cursor-pointer text-left",
                    isActive ? "bg-accent-soft" : "bg-transparent hover:bg-panel2"
                  )}
                >
                  <div
                    className={cx(
                      "w-10 h-7 flex-none overflow-hidden border-2 flex items-center justify-center bg-[linear-gradient(135deg,#241a45,#16233f)]",
                      isActive ? "border-accent" : "border-border"
                    )}
                  >
                    <div
                      className="flex flex-col gap-0.5 items-center"
                      style={animating ? { animation: transition.animation + " " + previewCycleMs + "ms ease-in-out infinite" } : undefined}
                    >
                      <div className="w-4.5 h-0.5 bg-white" />
                      <div className="w-3 h-0.5 bg-white opacity-80" />
                    </div>
                  </div>
                  <span className={cx("flex-1 text-[12.5px]", isActive ? "text-accent font-semibold" : "text-text")}>
                    {transition.label}
                  </span>
                  {isActive && <span className="text-accent text-[12px]">✓</span>}
                </button>
              );
            })}

            <div className="mt-1 pt-2 px-1.5 pb-1 border-t border-border flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10.5px] text-faint">Duration</label>
                <div className="flex items-center gap-1">
                  <NumberField
                    min={MIN_TRANSITION_MS}
                    max={MAX_TRANSITION_MS}
                    step={10}
                    value={state.transitionDurationMs}
                    // Clamps the value on blur, not on every keystroke.
                    onChange={(changeEvent) => patch({ transitionDurationMs: Number(changeEvent.target.value) })}
                    onBlur={(blurEvent) => setDuration(Number(blurEvent.target.value))}
                    disabled={state.transitionType === "cut"}
                    wrapperClassName="w-15"
                    className="h-6 pl-1.5 border border-border bg-panel2 text-text font-mono text-[10.5px] outline-none focus:border-accent disabled:opacity-40"
                  />
                  <span className="text-[10px] text-faint">ms</span>
                </div>
              </div>
              <input
                type="range"
                min={MIN_TRANSITION_MS}
                max={MAX_TRANSITION_MS}
                step={10}
                value={state.transitionDurationMs}
                onChange={(changeEvent) => setDuration(Number(changeEvent.target.value))}
                title={state.transitionDurationMs + "ms"}
                disabled={state.transitionType === "cut"}
                className="w-full cursor-pointer accent-accent disabled:opacity-40"
              />
            </div>
          </>
      )}
    </ToolbarDropdown>
  );
}
