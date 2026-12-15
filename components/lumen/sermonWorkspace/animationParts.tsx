"use client";

import { cx } from "../cx";
import { NumberField } from "../ui/NumberField";
import type { AnimationAfter, AnimationLasting, AnimationSequence, SlideAnimation, SlideTextBox } from "../data";
import {
  AFTER_OPTIONS, AMOUNT_OPTIONS, DEFAULT_DIM_COLOR, DEFAULT_FONT_COLOR, DEFAULT_PULSE_COLOR, LASTING_OPTIONS, SEQUENCE_OPTIONS,
  amountOf, effectById, effectLabel, isLastingEffect, type Timeline,
} from "../sermons/slideAnimation";
import { withoutBlankMarks } from "../sermons/slideDesign";

export type EffectKind = "entrance" | "emphasis" | "exit";

export const KIND_GROUPS: { kind: EffectKind; label: string; starClass: string }[] = [
  { kind: "entrance", label: "Entrance", starClass: "text-[#3fb950]" },
  { kind: "emphasis", label: "Emphasis", starClass: "text-[#e3b341]" },
  { kind: "exit", label: "Exit", starClass: "text-[#f85149]" },
];
const BLANK_STAR_CLASS = "text-accent";
const FIELD_CLASS = "h-7 px-1.5 border border-border bg-panel2 text-[12px] text-text outline-none focus:border-accent";
const REPEAT_OPTIONS: { value: string; label: string }[] = [
  { value: "1", label: "None" }, { value: "2", label: "2 times" }, { value: "3", label: "3 times" }, { value: "4", label: "4 times" },
  { value: "5", label: "5 times" }, { value: "10", label: "10 times" }, { value: "untilNext", label: "Until next Next" },
];

export function starClassOf(animation: Pick<SlideAnimation, "kind">): string {
  return KIND_GROUPS.find((group) => group.kind === animation.kind)?.starClass ?? BLANK_STAR_CLASS;
}

// Which Next press each animation plays on, as PowerPoint's pane numbers it: "⚡" plays with the slide, "" follows the one above.
export function stepLabels(timeline: Timeline): Map<string, string> {
  const stepsById = new Map<string, { start: SlideAnimation["start"]; steps: number[] }>();
  for (const entry of timeline.entries) {
    const known = stepsById.get(entry.animation.id) ?? { start: entry.animation.start, steps: [] };
    known.steps.push(entry.step);
    stepsById.set(entry.animation.id, known);
  }
  const labels = new Map<string, string>();
  for (const [animationId, { start, steps }] of stepsById) {
    const first = steps[0];
    const last = steps[steps.length - 1];
    if (last === 0) labels.set(animationId, "⚡");
    else if (first === last) labels.set(animationId, start === "click" ? String(first) : "");
    else labels.set(animationId, (first === 0 ? "⚡" : String(first)) + "–" + last);
  }
  return labels;
}

export function boxSnippet(box: SlideTextBox | undefined, range?: { start: number; end: number }): string {
  const source = box ? (range ? box.text.slice(range.start, range.end) : box.text || box.placeholder || "") : "";
  const text = withoutBlankMarks(source).replace(/\s+/g, " ").trim();
  const short = text.length > 26 ? text.slice(0, 25) + "…" : text;
  // A highlighted part is quoted, so it reads as only those words.
  return range && short ? "“" + short + "”" : short || "Text box";
}

export function secondsOf(milliseconds: number): string {
  return String(Math.round(milliseconds / 10) / 100);
}

export function millisecondsOf(value: string, fallback: number): number {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.round(Math.min(seconds, 60) * 1000) : fallback;
}

// Sets or clears one field of an animation.
export function setField<Key extends keyof SlideAnimation>(animation: SlideAnimation, key: Key, value: SlideAnimation[Key] | undefined): SlideAnimation {
  const changed = { ...animation };
  if (value === undefined) delete changed[key];
  else changed[key] = value;
  return changed;
}

// Direction, text sequence, repeat and "after" options of one animation, as in PowerPoint's Effect Options.
export function EffectOptionsFields({ animation, onChange }: {
  animation: SlideAnimation;
  onChange: (change: (animation: SlideAnimation) => SlideAnimation) => void;
}) {
  const effect = effectById(animation.effect);
  const isBlank = animation.kind === "blank";
  const sequence = animation.sequence ?? "object";
  const staggered = sequence === "lineAuto" || sequence === "word" || sequence === "letter";
  const set = <Key extends keyof SlideAnimation>(key: Key, value: SlideAnimation[Key] | undefined) => onChange((current) => setField(current, key, value));
  const rowClass = "flex items-center justify-between gap-3 text-[12px] text-muted";
  const amountOptions = AMOUNT_OPTIONS[animation.effect];
  const amount = amountOptions ? amountOf(animation) : 0;
  const directionShown = effect?.directions?.some((direction) => direction.id === animation.direction) ? animation.direction : effect?.directions?.[0].id;

  return (
    <div className="flex flex-col gap-2">
      <div className="text-[12px] font-semibold text-text">
        <span className={starClassOf(animation)}>★</span> {effectLabel(animation)}
      </div>
      {effect?.directions && (
        <label className={rowClass}>
          Direction
          <select value={directionShown} onChange={(changeEvent) => onChange((current) => ({ ...current, direction: changeEvent.target.value, amount: amountOptions ? amountOf(current) : current.amount }))} className={cx(FIELD_CLASS, "w-36")}>
            {effect.directions.map((direction) => <option key={direction.id} value={direction.id}>{direction.label}</option>)}
          </select>
        </label>
      )}
      {amountOptions && (
        <label className={rowClass}>
          {amountOptions.label}
          <select value={String(amount)} onChange={(changeEvent) => set("amount", Number(changeEvent.target.value))} className={cx(FIELD_CLASS, "w-36")}>
            {!amountOptions.choices.some((choice) => choice.value === amount) && <option value={String(amount)}>{amount + (animation.effect === "spin" ? "°" : "%")}</option>}
            {amountOptions.choices.map((choice) => <option key={choice.value} value={String(choice.value)}>{choice.label}</option>)}
          </select>
        </label>
      )}
      {animation.effect === "fontColor" && (
        <label className={rowClass}>
          Font color
          <input
            type="color" value={animation.color ?? DEFAULT_FONT_COLOR}
            onChange={(changeEvent) => set("color", changeEvent.target.value)}
            className="w-10 h-7 border border-border bg-panel2 p-0.5 cursor-pointer"
          />
        </label>
      )}
      {isLastingEffect(animation) && (
        <label className={rowClass}>
          Keep the change
          <select
            value={animation.lasting ?? "slide"}
            onChange={(changeEvent) => set("lasting", changeEvent.target.value === "slide" ? undefined : (changeEvent.target.value as AnimationLasting))}
            className={cx(FIELD_CLASS, "w-36")}
          >
            {LASTING_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
      )}
      {!isBlank && (
        <label className={rowClass}>
          Text
          <select
            value={sequence}
            onChange={(changeEvent) => set("sequence", changeEvent.target.value === "object" ? undefined : (changeEvent.target.value as AnimationSequence))}
            className={cx(FIELD_CLASS, "w-36")}
          >
            {SEQUENCE_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
      )}
      {staggered && (
        <label className={rowClass}>
          Gap between (s)
          <NumberField
            min={0} max={5} step={0.05}
            value={secondsOf(animation.gapMs ?? (sequence === "letter" ? 45 : 120))}
            onChange={(changeEvent) => set("gapMs", millisecondsOf(changeEvent.target.value, 120))}
            wrapperClassName="w-20"
            className={cx(FIELD_CLASS, "text-right")}
          />
        </label>
      )}
      {animation.effect === "colorPulse" && (
        <label className={rowClass}>
          Pulse color
          <input
            type="color" value={animation.color ?? DEFAULT_PULSE_COLOR}
            onChange={(changeEvent) => set("color", changeEvent.target.value)}
            className="w-10 h-7 border border-border bg-panel2 p-0.5 cursor-pointer"
          />
        </label>
      )}
      {!isBlank && (
        <label className={rowClass}>
          Repeat
          <select
            value={String(animation.repeat ?? 1)}
            onChange={(changeEvent) => {
              const value = changeEvent.target.value;
              set("repeat", value === "untilNext" ? "untilNext" : Number(value) > 1 ? Number(value) : undefined);
            }}
            className={cx(FIELD_CLASS, "w-36")}
          >
            {REPEAT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      )}
      {!isBlank && animation.kind !== "exit" && (
        <label className={rowClass}>
          After animation
          <select
            value={animation.after ?? "keep"}
            onChange={(changeEvent) => set("after", changeEvent.target.value === "keep" ? undefined : (changeEvent.target.value as AnimationAfter))}
            className={cx(FIELD_CLASS, "w-36")}
          >
            {AFTER_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
      )}
      {animation.after === "dim" && (
        <label className={rowClass}>
          Dim color
          <input
            type="color" value={animation.dimColor ?? DEFAULT_DIM_COLOR}
            onChange={(changeEvent) => set("dimColor", changeEvent.target.value)}
            className="w-10 h-7 border border-border bg-panel2 p-0.5 cursor-pointer"
          />
        </label>
      )}
    </div>
  );
}
