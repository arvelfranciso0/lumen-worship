"use client";

import { useMemo } from "react";
import { cx } from "../cx";
import { SEQUENCE_OPTIONS, effectLabel } from "../sermons/slideAnimation";
import { boxSnippet, starClassOf, stepLabels } from "./animationParts";
import type { SermonEditor } from "./useSermonEditor";

const SMALL_BUTTON_CLASS =
  "h-6 min-w-6 px-1 flex items-center justify-center rounded-1.25 border-none bg-transparent text-[11px] text-muted cursor-pointer hover:text-text disabled:opacity-30 disabled:cursor-default";

// PowerPoint's Animation Pane: every animation on the slide in play order, numbered by the Next press that plays it.
export function AnimationPane({ editor, onClose }: { editor: SermonEditor; onClose: () => void }) {
  const { animations, timeline, boxes, selectedAnimation } = editor;
  const labels = useMemo(() => stepLabels(timeline), [timeline]);
  const boxesById = new Map(boxes.map((box) => [box.id, box]));
  const firstStepOf = (animationId: string) => timeline.entries.find((entry) => entry.animation.id === animationId)?.step ?? 0;

  const move = (animationId: string, offset: -1 | 1) => editor.setAnimations((previous) => {
    const index = previous.findIndex((animation) => animation.id === animationId);
    const target = index + offset;
    if (index === -1 || target < 0 || target >= previous.length) return previous;
    const next = previous.slice();
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  const remove = (animationId: string) => {
    editor.setAnimations((previous) => previous.filter((animation) => animation.id !== animationId));
    if (selectedAnimation?.id === animationId) editor.selectAnimation(null);
  };

  return (
    <aside aria-label="Animation Pane" className="w-64 flex-none flex flex-col min-h-0 border-l border-border bg-panel">
      <div className="flex-none flex items-center justify-between gap-2 p-[8px_8px_8px_12px] border-b border-border">
        <div className="text-[12.5px] font-semibold">Animation Pane</div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => (editor.preview ? editor.stopPreview() : editor.startPreview(selectedAnimation ? firstStepOf(selectedAnimation.id) : 0))}
            disabled={animations.length === 0}
            className="h-6.5 px-2 rounded-1.5 border border-border bg-panel2 text-[11.5px] text-text cursor-pointer hover:border-accent disabled:opacity-40 disabled:cursor-default"
          >
            {editor.preview ? "■ Stop" : selectedAnimation ? "▶ Play From" : "▶ Play All"}
          </button>
          <button onClick={onClose} aria-label="Close Animation Pane" className={SMALL_BUTTON_CLASS}>✕</button>
        </div>
      </div>
      {editor.preview && (
        <div className="flex-none flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border text-[11.5px] text-muted">
          {editor.preview.step < timeline.steps ? "Step " + editor.preview.step + " of " + timeline.steps : "All steps played"}
          <button
            onClick={editor.stepPreview}
            disabled={editor.preview.step >= timeline.steps}
            className="h-6 px-2 rounded-1.25 border border-border bg-panel2 text-[11.5px] text-text cursor-pointer disabled:opacity-40 disabled:cursor-default"
          >
            Next ▸
          </button>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto p-1.5">
        {animations.length === 0 ? (
          <div className="p-3 text-[12px] text-faint leading-normal">
            Nothing animates on this slide yet. Select a text box and pick an effect in the Animations tab.
          </div>
        ) : (
          <ol className="flex flex-col gap-0.5" aria-label="Animation order">
            {animations.map((animation, animationIndex) => {
              const selected = selectedAnimation?.id === animation.id;
              const label = labels.get(animation.id) ?? "";
              const sequence = animation.sequence && animation.sequence !== "object"
                ? SEQUENCE_OPTIONS.find((option) => option.id === animation.sequence)?.label.toLowerCase() : "";
              return (
                <li
                  key={animation.id}
                  className={cx(
                    "group flex items-center gap-1 pl-1 pr-0.5 py-0.5 rounded-1.5 border",
                    selected ? "border-accent bg-accent-soft" : "border-transparent hover:bg-raise"
                  )}
                >
                  <span
                    className="w-6 flex-none text-center text-[11px] font-mono text-faint"
                    title={label === "⚡" ? "Plays as the slide appears" : label ? "Next press " + label : "Follows the one above"}
                  >
                    {label || (animation.start === "with" ? "+" : "↳")}
                  </span>
                  <button
                    onClick={() => editor.selectAnimation(animation)}
                    className="flex-1 min-w-0 flex items-center gap-1.5 border-none bg-transparent p-0 text-left cursor-pointer"
                  >
                    <span className={cx("flex-none text-[12px]", starClassOf(animation))}>★</span>
                    <span className="min-w-0 flex flex-col">
                      <span className="text-[12px] text-text truncate">{boxSnippet(boxesById.get(animation.boxId), animation.range)}</span>
                      <span className="text-[10.5px] text-faint truncate">
                        {effectLabel(animation)}
                        {animation.kind === "blank" && animation.blankIndex !== undefined ? " " + (animation.blankIndex + 1) : ""}
                        {sequence ? " · " + sequence : ""}
                      </span>
                    </span>
                  </button>
                  <span className="flex opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                    <button onClick={() => move(animation.id, -1)} disabled={animationIndex === 0} title="Move earlier" aria-label="Move earlier" className={SMALL_BUTTON_CLASS}>▲</button>
                    <button onClick={() => move(animation.id, 1)} disabled={animationIndex === animations.length - 1} title="Move later" aria-label="Move later" className={SMALL_BUTTON_CLASS}>▼</button>
                    {animation.kind !== "blank" && (
                      <button onClick={() => remove(animation.id)} title="Remove animation" aria-label="Remove animation" className={cx(SMALL_BUTTON_CLASS, "hover:text-danger")}>✕</button>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
}
