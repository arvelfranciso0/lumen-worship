"use client";

import { useState } from "react";
import { cx } from "../../cx";
import type { SlideTransition } from "../../data";
import { clampTransitionDurationMs, DEFAULT_TRANSITION, MAX_TRANSITION_MS, MIN_TRANSITION_MS, type TransitionType } from "../../hooks/useSlideTransition";
import { TRANSITIONS } from "../../presentation/transitions";
import type { SermonEditor } from "../useSermonEditor";
import { RibbonButton, RibbonGallery, RibbonGroup, RibbonNumber, RibbonStack } from "../../workspace/RibbonParts";
import { ApplyAllIcon, PreviewIcon } from "../../workspace/ribbonIcons";

const PREVIEW_PAUSE_MS = 900;

// Transition tiles per row in the gallery, and in its More panel.
const GALLERY_COLUMNS = 6;
const MORE_COLUMNS = 5;

function TransitionTile({ label, title, animation, active, durationMs, onPick, inGallery = false }: {
  label: string; title?: string; animation: string | null; active: boolean; durationMs: number; onPick: () => void;
  // A gallery tile is one fixed-height row that snaps into place as the gallery pages.
  inGallery?: boolean;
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
        "flex-none w-15 flex flex-col items-center justify-center gap-1 border cursor-pointer text-[11px]",
        inGallery ? "h-[51px] snap-start" : "h-full",
        active ? "border-accent bg-accent-soft text-accent font-semibold" : "border-transparent bg-transparent text-text hover:bg-raise"
      )}
    >
      <span className="w-10 h-6.5 overflow-hidden border border-border flex items-center justify-center bg-[linear-gradient(135deg,#241a45,#16233f)]">
        <span
          className="flex flex-col gap-0.5 items-center"
          style={animating ? { animation: animation + " " + (durationMs + PREVIEW_PAUSE_MS) + "ms ease-in-out infinite" } : undefined}
        >
          <span className="w-4.5 h-0.5 bg-white" />
          <span className="w-3 h-0.5 bg-white opacity-80" />
        </span>
      </span>
      {label}
    </button>
  );
}

// Transitions: how the selected slides come onto the screen, their speed, and giving every slide the same one.
export function TransitionsTab({ editor }: { editor: SermonEditor }) {
  const own = editor.section?.transition;
  const effective: SlideTransition = own ?? DEFAULT_TRANSITION;
  const defaultLabel = TRANSITIONS.find((transition) => transition.id === DEFAULT_TRANSITION.type)?.label ?? "Cut";

  const setTransition = (transition: SlideTransition | undefined) => {
    editor.updateSelectedSections((previous) => {
      const next = { ...previous };
      if (transition) next.transition = transition;
      else delete next.transition;
      return next;
    });
    if (transition && transition.type !== "cut") requestAnimationFrame(editor.previewTransition);
  };

  const pick = (type: TransitionType) => setTransition({ type, durationMs: own?.durationMs ?? DEFAULT_TRANSITION.durationMs });

  // Changes how long each selected slide's own transition takes, keeping its type.
  const setDuration = (seconds: number) => {
    const durationMs = clampTransitionDurationMs(seconds * 1000);
    editor.updateSelectedSections((previous) => (previous.transition ? { ...previous, transition: { ...previous.transition, durationMs } } : previous));
  };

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
            durationMs={DEFAULT_TRANSITION.durationMs}
            onPick={() => setTransition(undefined)}
          />
          <RibbonGallery
            label="Transitions"
            columns={GALLERY_COLUMNS}
            activeIndex={own ? TRANSITIONS.findIndex((transition) => transition.id === own.type) : -1}
            tall
            more={{
              content: (close) => (
                <div className="grid gap-0.5 p-1.5" style={{ gridTemplateColumns: "repeat(" + MORE_COLUMNS + ", auto)" }}>
                  {TRANSITIONS.map((transition) => (
                    <TransitionTile
                      key={transition.id}
                      label={transition.label}
                      animation={transition.id === "cut" ? null : transition.animation}
                      active={own?.type === transition.id}
                      durationMs={effective.durationMs}
                      onPick={() => { pick(transition.id); close(); }}
                      inGallery
                    />
                  ))}
                </div>
              ),
            }}
          >
            {TRANSITIONS.map((transition) => (
              <TransitionTile
                key={transition.id}
                label={transition.label}
                animation={transition.id === "cut" ? null : transition.animation}
                active={own?.type === transition.id}
                durationMs={effective.durationMs}
                onPick={() => pick(transition.id)}
                inGallery
              />
            ))}
          </RibbonGallery>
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
            onChange={(seconds) => own && setDuration(seconds)}
          />
          <RibbonButton icon={<ApplyAllIcon />} label="Apply To All" onClick={applyToAll} title="Give every slide in this sermon this slide's transition" />
        </RibbonStack>
      </RibbonGroup>
    </>
  );
}
