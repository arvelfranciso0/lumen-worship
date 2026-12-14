"use client";

import { useState } from "react";
import { cx } from "../../cx";
import type { SlideTransition } from "../../data";
import { clampTransitionDurationMs, MAX_TRANSITION_MS, MIN_TRANSITION_MS, type TransitionType } from "../../hooks/useSlideTransition";
import { TRANSITIONS } from "../../presentation/TransitionDropdown";
import type { SermonEditor } from "../useSermonEditor";
import type { UseLumen } from "../../useLumen";
import { RibbonButton, RibbonGroup, RibbonNumber, RibbonStack } from "../../workspace/RibbonParts";
import { ApplyAllIcon, PreviewIcon } from "../../workspace/ribbonIcons";

const PREVIEW_PAUSE_MS = 900;

function TransitionTile({ label, title, animation, active, durationMs, onPick }: {
  label: string; title?: string; animation: string | null; active: boolean; durationMs: number; onPick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const animating = !!animation && (active || hovered);
  return (
    <button
      onClick={onPick}
      title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-pressed={active}
      className={cx(
        "flex-none h-full w-15 flex flex-col items-center justify-center gap-1 rounded-1.5 border cursor-pointer text-[11px]",
        active ? "border-accent bg-accent-soft text-accent font-semibold" : "border-transparent bg-transparent text-text hover:bg-raise"
      )}
    >
      <span className="w-10 h-6.5 rounded-1 overflow-hidden border border-border flex items-center justify-center bg-[linear-gradient(135deg,#241a45,#16233f)]">
        <span
          className="flex flex-col gap-0.5 items-center"
          style={animating ? { animation: animation + " " + (durationMs + PREVIEW_PAUSE_MS) + "ms ease-in-out infinite" } : undefined}
        >
          <span className="w-4.5 h-0.5 rounded-0.5 bg-white" />
          <span className="w-3 h-0.5 rounded-0.5 bg-white opacity-80" />
        </span>
      </span>
      {label}
    </button>
  );
}

// Transitions: how this slide comes onto the screen, its speed, and giving every slide the same one.
export function TransitionsTab({ lumen, editor }: { lumen: UseLumen; editor: SermonEditor }) {
  const { state } = lumen;
  const own = editor.section?.transition;
  const effective: SlideTransition = own ?? { type: state.transitionType, durationMs: state.transitionDurationMs };
  const defaultLabel = TRANSITIONS.find((transition) => transition.id === state.transitionType)?.label ?? "Cut";

  const setTransition = (transition: SlideTransition | undefined) => {
    editor.updateSection((previous) => {
      const next = { ...previous };
      if (transition) next.transition = transition;
      else delete next.transition;
      return next;
    });
    if (transition && transition.type !== "cut") requestAnimationFrame(editor.previewTransition);
  };

  const pick = (type: TransitionType) => setTransition({ type, durationMs: own?.durationMs ?? state.transitionDurationMs });

  const applyToAll = () => editor.updateSlides((previous) => previous.map((slide) => {
    const next = { ...slide.section };
    if (own) next.transition = own;
    else delete next.transition;
    return { ...slide, section: next };
  }));

  return (
    <>
      <RibbonGroup label="Preview">
        <RibbonButton
          large
          icon={<PreviewIcon />}
          label="Preview"
          disabled={effective.type === "cut"}
          onClick={editor.previewTransition}
          title="Play this slide's transition"
        />
      </RibbonGroup>

      <RibbonGroup label="Transition to This Slide">
        <div className="h-full flex gap-0.5">
          <TransitionTile
            label="Default"
            title={"The transition chosen for songs too (" + defaultLabel + ")"}
            animation={null}
            active={!own}
            durationMs={state.transitionDurationMs}
            onPick={() => setTransition(undefined)}
          />
          {TRANSITIONS.map((transition) => (
            <TransitionTile
              key={transition.id}
              label={transition.label}
              animation={transition.id === "cut" ? null : transition.animation}
              active={own?.type === transition.id}
              durationMs={effective.durationMs}
              onPick={() => pick(transition.id)}
            />
          ))}
        </div>
      </RibbonGroup>

      <RibbonGroup label="Timing">
        <RibbonStack>
          <RibbonNumber
            label="Duration"
            value={Math.round(effective.durationMs) / 1000}
            min={MIN_TRANSITION_MS / 1000}
            max={MAX_TRANSITION_MS / 1000}
            step={0.05}
            suffix="s"
            disabled={!own || own.type === "cut"}
            title={own ? "How long this slide's transition takes" : "Pick a transition for this slide to set its own duration"}
            onChange={(seconds) => own && setTransition({ ...own, durationMs: clampTransitionDurationMs(seconds * 1000) })}
          />
          <RibbonButton icon={<ApplyAllIcon />} label="Apply To All" onClick={applyToAll} title="Give every slide in this sermon this slide's transition" />
        </RibbonStack>
      </RibbonGroup>
    </>
  );
}
