import type {
  AnimationAfter, AnimationKind, AnimationLasting, AnimationSequence, AnimationStart, Section, SlideAnimation, SlideTextBox, TextAnimation,
} from "../data";
import { createTextBoxId, inReadingOrder, textPieces } from "./slideDesign.ts";

type EffectKind = Exclude<AnimationKind, "blank">;
export type EffectDirection = { id: string; label: string };

export type EffectDefinition = {
  id: string;
  label: string;
  exitLabel?: string;
  kinds: EffectKind[];
  directions?: EffectDirection[];
  defaultSequence?: AnimationSequence;
};

const EIGHT_WAYS: EffectDirection[] = [
  { id: "bottom", label: "Bottom" }, { id: "left", label: "Left" }, { id: "right", label: "Right" }, { id: "top", label: "Top" },
  { id: "bottomLeft", label: "Bottom left" }, { id: "bottomRight", label: "Bottom right" },
  { id: "topLeft", label: "Top left" }, { id: "topRight", label: "Top right" },
];
const FOUR_WAYS = EIGHT_WAYS.slice(0, 4);

// Every effect the slide designer offers; entrance effects double as exits, played backwards.
export const EFFECTS: EffectDefinition[] = [
  { id: "appear", label: "Appear", exitLabel: "Disappear", kinds: ["entrance", "exit"] },
  { id: "fade", label: "Fade", kinds: ["entrance", "exit"] },
  { id: "fly", label: "Fly In", exitLabel: "Fly Out", kinds: ["entrance", "exit"], directions: EIGHT_WAYS },
  {
    id: "float", label: "Float In", exitLabel: "Float Out", kinds: ["entrance", "exit"],
    directions: [{ id: "up", label: "Float up" }, { id: "down", label: "Float down" }],
  },
  {
    id: "split", label: "Split", kinds: ["entrance", "exit"],
    directions: [
      { id: "verticalOut", label: "Vertical out" }, { id: "verticalIn", label: "Vertical in" },
      { id: "horizontalOut", label: "Horizontal out" }, { id: "horizontalIn", label: "Horizontal in" },
    ],
  },
  { id: "wipe", label: "Wipe", kinds: ["entrance", "exit"], directions: [{ id: "left", label: "From left" }, ...FOUR_WAYS.filter((way) => way.id !== "left").map((way) => ({ ...way, label: "From " + way.label.toLowerCase() }))] },
  {
    id: "shape", label: "Shape", kinds: ["entrance", "exit"],
    directions: [
      { id: "circleOut", label: "Circle out" }, { id: "circleIn", label: "Circle in" },
      { id: "boxOut", label: "Box out" }, { id: "boxIn", label: "Box in" },
      { id: "diamondOut", label: "Diamond out" }, { id: "diamondIn", label: "Diamond in" },
    ],
  },
  {
    id: "wheel", label: "Wheel", kinds: ["entrance", "exit"],
    directions: ["1", "2", "3", "4", "8"].map((spokes) => ({ id: spokes, label: spokes + (spokes === "1" ? " spoke" : " spokes") })),
  },
  {
    id: "bars", label: "Random Bars", kinds: ["entrance", "exit"],
    directions: [{ id: "horizontal", label: "Horizontal" }, { id: "vertical", label: "Vertical" }],
  },
  { id: "growTurn", label: "Grow & Turn", exitLabel: "Shrink & Turn", kinds: ["entrance", "exit"] },
  { id: "zoom", label: "Zoom", kinds: ["entrance", "exit"] },
  { id: "swivel", label: "Swivel", kinds: ["entrance", "exit"] },
  { id: "bounce", label: "Bounce", kinds: ["entrance", "exit"] },
  { id: "pulse", label: "Pulse", kinds: ["emphasis"] },
  { id: "colorPulse", label: "Color Pulse", kinds: ["emphasis"] },
  { id: "teeter", label: "Teeter", kinds: ["emphasis"] },
  {
    id: "spin", label: "Spin", kinds: ["emphasis"],
    directions: [{ id: "clockwise", label: "Clockwise" }, { id: "counterclockwise", label: "Counterclockwise" }],
  },
  {
    id: "growShrink", label: "Grow/Shrink", kinds: ["emphasis"],
    directions: [{ id: "both", label: "Both" }, { id: "horizontal", label: "Across" }, { id: "vertical", label: "Up and down" }],
  },
  { id: "transparency", label: "Transparency", kinds: ["emphasis"] },
  { id: "fontColor", label: "Font Color", kinds: ["emphasis"] },
  { id: "boldFlash", label: "Bold Flash", kinds: ["emphasis"] },
  { id: "wave", label: "Wave", kinds: ["emphasis"], defaultSequence: "letter" },
];

export const SEQUENCE_OPTIONS: { id: AnimationSequence; label: string }[] = [
  { id: "object", label: "As one object" },
  { id: "allAtOnce", label: "All lines at once" },
  { id: "lineClick", label: "By line, each on Next" },
  { id: "lineAuto", label: "By line, one after another" },
  { id: "word", label: "By word" },
  { id: "letter", label: "By letter" },
];

export const START_OPTIONS: { id: AnimationStart; label: string }[] = [
  { id: "click", label: "On Next" }, { id: "with", label: "With previous" }, { id: "after", label: "After previous" },
];

export const AFTER_OPTIONS: { id: AnimationAfter | "keep"; label: string }[] = [
  { id: "keep", label: "Don't dim" }, { id: "dim", label: "Dim on next Next" },
  { id: "hideNext", label: "Hide on next Next" }, { id: "hide", label: "Hide after animation" },
];

export const DEFAULT_DIM_COLOR = "#7a7a85";
export const DEFAULT_PULSE_COLOR = "#ffd54a";
export const DEFAULT_FONT_COLOR = "#ff5a5f";

// Emphasis effects that keep their change after playing, as in PowerPoint.
const LASTING_EFFECTS = ["growShrink", "spin", "transparency", "fontColor"];

export const isLastingEffect = (animation: Pick<SlideAnimation, "kind" | "effect">) =>
  animation.kind === "emphasis" && LASTING_EFFECTS.includes(animation.effect);

export const LASTING_OPTIONS: { id: AnimationLasting | "slide"; label: string }[] = [
  { id: "slide", label: "Until end of slide" }, { id: "untilNext", label: "Until next Next" }, { id: "rewind", label: "No, rewind when done" },
];

// PowerPoint's size, turn and transparency choices; amountOf gives an animation's own.
export const AMOUNT_OPTIONS: Record<string, { label: string; choices: { value: number; label: string }[]; fallback: number; min: number; max: number }> = {
  growShrink: {
    label: "Size", fallback: 150, min: 10, max: 400,
    choices: [
      { value: 25, label: "Tiny (25%)" }, { value: 50, label: "Smaller (50%)" }, { value: 80, label: "Slightly smaller (80%)" },
      { value: 125, label: "Slightly larger (125%)" }, { value: 150, label: "Larger (150%)" }, { value: 200, label: "Double (200%)" },
      { value: 400, label: "Huge (400%)" },
    ],
  },
  spin: {
    label: "Amount", fallback: 360, min: 1, max: 1440,
    choices: [{ value: 90, label: "Quarter spin" }, { value: 180, label: "Half spin" }, { value: 360, label: "Full spin" }, { value: 720, label: "Two spins" }],
  },
  transparency: {
    label: "Amount", fallback: 50, min: 0, max: 100,
    choices: [{ value: 25, label: "25%" }, { value: 50, label: "50%" }, { value: 75, label: "75%" }, { value: 100, label: "100% (gone)" }],
  },
};

// Older Grow/Shrink animations stored "grow" or "shrink" as their direction.
const LEGACY_SIZES: Record<string, number> = { grow: 125, shrink: 80 };

export function amountOf(animation: Pick<SlideAnimation, "effect" | "amount" | "direction">): number {
  const options = AMOUNT_OPTIONS[animation.effect];
  if (!options) return 0;
  if (typeof animation.amount === "number" && Number.isFinite(animation.amount)) return Math.min(options.max, Math.max(options.min, animation.amount));
  return (animation.effect === "growShrink" && LEGACY_SIZES[animation.direction ?? ""]) || options.fallback;
}
const DEFAULT_GAP_MS = 120;
const LETTER_GAP_MS = 45;

export function effectById(effectId: string): EffectDefinition | undefined {
  return EFFECTS.find((effect) => effect.id === effectId);
}

export function effectLabel(animation: Pick<SlideAnimation, "kind" | "effect">): string {
  if (animation.kind === "blank") return "Fill blank";
  const effect = effectById(animation.effect);
  if (!effect) return animation.effect;
  return animation.kind === "exit" ? effect.exitLabel ?? effect.label : effect.label;
}

let animationCounter = 0;

export function createAnimationId(): string {
  animationCounter += 1;
  return "anim-" + Date.now().toString(36) + animationCounter.toString(36);
}

// A new animation for a box with PowerPoint's defaults: on Next, half a second.
export function newAnimation(boxId: string, kind: EffectKind, effectId: string): SlideAnimation {
  const effect = effectById(effectId);
  return {
    id: createAnimationId(), boxId, kind, effect: effectId, start: "click", durationMs: effectId === "appear" ? 0 : 500, delayMs: 0,
    ...(effect?.directions ? { direction: effect.directions[0].id } : {}),
    ...(effect?.defaultSequence ? { sequence: effect.defaultSequence, gapMs: LETTER_GAP_MS } : {}),
    ...effectDefaults(effectId),
  };
}

// The size, turn or color a new Grow/Shrink, Spin, Transparency or Font Color starts with.
function effectDefaults(effectId: string): Partial<SlideAnimation> {
  if (AMOUNT_OPTIONS[effectId]) return { amount: AMOUNT_OPTIONS[effectId].fallback };
  if (effectId === "fontColor") return { color: DEFAULT_FONT_COLOR };
  return {};
}

// Swaps an animation's effect, keeping its timing; a direction the new effect lacks falls back to its first.
export function withEffect(animation: SlideAnimation, kind: EffectKind, effectId: string): SlideAnimation {
  const effect = effectById(effectId);
  const changed: SlideAnimation = { ...animation, kind, effect: effectId };
  if (!effect?.directions) delete changed.direction;
  else if (!effect.directions.some((direction) => direction.id === animation.direction)) changed.direction = effect.directions[0].id;
  if (effectId === "appear") changed.durationMs = 0;
  else if (animation.effect === "appear" && animation.durationMs === 0) changed.durationMs = 500;
  if (effect?.defaultSequence && !animation.sequence) changed.sequence = effect.defaultSequence;
  if (effectId !== animation.effect) {
    delete changed.amount;
    if (!isLastingEffect(changed)) delete changed.lasting;
    if (effectId === "fontColor" || animation.effect === "fontColor") delete changed.color;
    Object.assign(changed, effectDefaults(effectId));
  }
  return changed;
}

const LEGACY_EFFECTS: Record<TextAnimation, { effect: string; direction?: string }> = {
  fade: { effect: "fade" }, rise: { effect: "float", direction: "up" }, drop: { effect: "float", direction: "down" },
  zoom: { effect: "zoom" }, wipe: { effect: "wipe", direction: "left" },
};

function blankAnimation(boxId: string, blankIndex: number, id = createAnimationId()): SlideAnimation {
  return { id, boxId, kind: "blank", effect: "fill", start: "click", durationMs: 500, delayMs: 0, blankIndex };
}

// The slide's animations, or the older per-box entrance and blanks read in the same order they used to play.
export function animationsOf(slide: { textBoxes?: SlideTextBox[]; animations?: SlideAnimation[] }): SlideAnimation[] {
  if (slide.animations) return slide.animations;
  const withSlide: SlideAnimation[] = [];
  const onNext: SlideAnimation[] = [];
  for (const box of inReadingOrder(slide.textBoxes ?? [])) {
    if (box.animation || box.appearOnNext) {
      const legacy = box.animation ? LEGACY_EFFECTS[box.animation] : { effect: "appear" };
      (box.appearOnNext ? onNext : withSlide).push({
        id: "legacy-" + box.id, boxId: box.id, kind: "entrance", effect: legacy.effect,
        ...(legacy.direction ? { direction: legacy.direction } : {}),
        start: box.appearOnNext ? "click" : "with", durationMs: box.animation ? 700 : 0, delayMs: 0,
      });
    }
    textPieces(box.text).forEach((piece) => {
      if (piece.blankIndex !== null) onNext.push(blankAnimation(box.id, piece.blankIndex, "legacy-" + box.id + "-blank-" + piece.blankIndex));
    });
  }
  return [...withSlide, ...onNext];
}

// Keeps one fill-in animation per [[word]]: adds new blanks after the box's last animation and drops ones that are gone.
export function syncBlankAnimations(boxes: SlideTextBox[], animations: SlideAnimation[]): SlideAnimation[] {
  const blankCounts = new Map(boxes.map((box) => [box.id, textPieces(box.text).filter((piece) => piece.blankIndex !== null).length]));
  const seen = new Set<string>();
  let changed = false;
  const kept = animations.filter((animation) => {
    if (!blankCounts.has(animation.boxId)) { changed = true; return false; }
    if (animation.kind !== "blank") return true;
    const key = animation.boxId + ":" + animation.blankIndex;
    const keep = (animation.blankIndex ?? -1) < (blankCounts.get(animation.boxId) ?? 0) && !seen.has(key);
    seen.add(key);
    if (!keep) changed = true;
    return keep;
  });
  for (const box of boxes) {
    for (let blankIndex = 0; blankIndex < (blankCounts.get(box.id) ?? 0); blankIndex += 1) {
      if (seen.has(box.id + ":" + blankIndex)) continue;
      const lastIndex = kept.findLastIndex((animation) => animation.boxId === box.id);
      kept.splice(lastIndex === -1 ? kept.length : lastIndex + 1, 0, blankAnimation(box.id, blankIndex));
      changed = true;
    }
  }
  return changed ? kept : animations;
}

// ---- Text split into lines, words and letters ----

// textStart is where the part's first letter is in the box's text, counting the [[ ]] of blanks.
export type TextPart = { text: string; blankIndex: number | null; letterStart: number; textStart: number };
export type TextToken = { space: boolean; wordIndex: number; parts: TextPart[] };
export type TextLayout = { lines: TextToken[][]; wordCount: number; letterCount: number };

// Splits a box's text into lines of words and spaces, numbering words and letters across the whole box.
export function textLayout(text: string): TextLayout {
  const lines: TextToken[][] = [[]];
  let wordCount = 0;
  let letterCount = 0;
  for (const piece of textPieces(text)) {
    let part: TextPart | null = null;
    let textIndex = piece.start;
    for (const character of Array.from(piece.text)) {
      const characterStart = textIndex;
      textIndex += character.length;
      if (character === "\n") {
        lines.push([]);
        part = null;
        continue;
      }
      const line = lines[lines.length - 1];
      const isSpace = /\s/.test(character);
      let token = line[line.length - 1];
      if (!token || token.space !== isSpace) {
        token = { space: isSpace, wordIndex: isSpace ? -1 : wordCount, parts: [] };
        if (!isSpace) wordCount += 1;
        line.push(token);
        part = null;
      }
      if (!part || token.parts[token.parts.length - 1] !== part) {
        part = { text: "", blankIndex: piece.blankIndex, letterStart: letterCount, textStart: characterStart };
        token.parts.push(part);
      }
      part.text += character;
      if (!isSpace) letterCount += 1;
    }
  }
  return { lines, wordCount, letterCount };
}

// ---- Timeline ----

export type TimelineLevel = "box" | "line" | "word" | "letter";

export type TimelineEntry = {
  animation: SlideAnimation;
  key: string;
  // The Next press it plays on; 0 plays as the slide appears.
  step: number;
  level: TimelineLevel;
  // Set when the entry is one line of a "by line, each on Next" animation.
  lineIndex?: number;
  // The lines, words or letters a highlighted range covers, in play order; unset means all of them.
  unitIndexes?: number[];
  beginMs: number;
  gapMs: number;
  durationMs: number;
  iterations: number | "infinite";
  endMs: number;
};

export type Timeline = { steps: number; entries: TimelineEntry[] };

function levelOf(sequence: AnimationSequence | undefined): TimelineLevel {
  if (sequence === "word") return "word";
  if (sequence === "letter") return "letter";
  if (sequence === "allAtOnce" || sequence === "lineAuto" || sequence === "lineClick") return "line";
  return "box";
}

function unitCount(level: TimelineLevel, layout: TextLayout): number {
  if (level === "line") return layout.lines.length;
  if (level === "word") return layout.wordCount;
  if (level === "letter") return layout.letterCount;
  return 1;
}

function gapOf(animation: SlideAnimation): number {
  if (animation.sequence === "allAtOnce") return 0;
  return animation.gapMs ?? (animation.sequence === "letter" ? LETTER_GAP_MS : DEFAULT_GAP_MS);
}

type TextSpan = { start: number; end: number };
const overlaps = (span: TextSpan, range: TextSpan) => span.start < range.end && span.end > range.start;

// Where each line, word and letter of a box sits in its text; spaces are left out of lines.
function spansOf(layout: TextLayout) {
  const words: TextSpan[] = [];
  const letters: TextSpan[] = [];
  const lines = layout.lines.map((line) => {
    let lineSpan: TextSpan | null = null;
    for (const token of line) {
      if (token.space) continue;
      const first = token.parts[0];
      const last = token.parts[token.parts.length - 1];
      const wordSpan = { start: first.textStart, end: last.textStart + last.text.length };
      words[token.wordIndex] = wordSpan;
      lineSpan = lineSpan ? { start: lineSpan.start, end: wordSpan.end } : wordSpan;
      for (const part of token.parts) {
        let offset = part.textStart;
        Array.from(part.text).forEach((character, characterIndex) => {
          letters[part.letterStart + characterIndex] = { start: offset, end: offset + character.length };
          offset += character.length;
        });
      }
    }
    return lineSpan;
  });
  return { lines, words, letters };
}

// The pieces a highlighted range animates: whole lines when it covers them, else the words it touches (letters By Letter).
export function rangeTargets(layout: TextLayout, range: TextSpan, sequence: AnimationSequence | undefined): { level: TimelineLevel; indexes: number[] } {
  const spans = spansOf(layout);
  const indexesIn = (list: (TextSpan | null | undefined)[]) => list.flatMap((span, index) => (span && overlaps(span, range) ? [index] : []));
  if (sequence === "letter") return { level: "letter", indexes: indexesIn(spans.letters) };
  const lines = indexesIn(spans.lines);
  const wholeLines = lines.length > 0 && lines.every((lineIndex) => {
    const span = spans.lines[lineIndex];
    return !!span && range.start <= span.start && range.end >= span.end;
  });
  if (sequence !== "word" && wholeLines) return { level: "line", indexes: lines };
  return { level: "word", indexes: indexesIn(spans.words) };
}

// Numbers each animation's Next press and works out when it starts within that press, like PowerPoint's timeline.
export function buildTimeline(boxes: SlideTextBox[], animations: SlideAnimation[]): Timeline {
  const layouts = new Map(boxes.map((box) => [box.id, textLayout(box.text)]));
  const entries: TimelineEntry[] = [];
  let step = 0;
  let previousBegin = 0;
  let previousEnd = 0;
  const place = (
    animation: SlideAnimation, start: AnimationStart, key: string, level: TimelineLevel, units: number, lineIndex?: number, unitIndexes?: number[],
  ) => {
    if (start === "click") {
      step += 1;
      previousBegin = 0;
      previousEnd = 0;
    }
    const base = start === "after" ? previousEnd : start === "with" ? previousBegin : 0;
    const beginMs = base + Math.max(0, animation.delayMs);
    const together = unitIndexes && (animation.sequence ?? "object") === "object";
    const gapMs = lineIndex === undefined && !together ? gapOf(animation) : 0;
    const durationMs = Math.max(0, animation.durationMs);
    const iterations = animation.repeat === "untilNext" ? "infinite" : Math.max(1, Math.round(animation.repeat ?? 1));
    const endMs = beginMs + Math.max(0, units - 1) * gapMs + durationMs * (iterations === "infinite" ? 1 : iterations);
    entries.push({ animation, key, step, level, lineIndex, ...(unitIndexes ? { unitIndexes } : {}), beginMs, gapMs, durationMs, iterations, endMs });
    previousBegin = beginMs;
    previousEnd = endMs;
  };
  for (const animation of animations) {
    const layout = layouts.get(animation.boxId);
    if (!layout) continue;
    if (animation.kind === "blank") {
      place(animation, animation.start, animation.id, "box", 1);
      continue;
    }
    if (animation.range) {
      const targets = rangeTargets(layout, animation.range, animation.sequence);
      if (targets.indexes.length === 0) continue;
      if (animation.sequence === "lineClick" && targets.level === "line") {
        targets.indexes.forEach((lineIndex, position) => {
          place(animation, position === 0 ? animation.start : "click", animation.id + ":" + lineIndex, "line", 1, lineIndex);
        });
        continue;
      }
      place(animation, animation.start, animation.id, targets.level, targets.indexes.length, undefined, targets.indexes);
      continue;
    }
    const level = levelOf(animation.sequence);
    if (animation.sequence === "lineClick") {
      layout.lines.forEach((_line, lineIndex) => {
        place(animation, lineIndex === 0 ? animation.start : "click", animation.id + ":" + lineIndex, "line", 1, lineIndex);
      });
      continue;
    }
    place(animation, animation.start, animation.id, level, unitCount(level, layout));
  }
  return { steps: step, entries };
}

export function revealStepCount(slide: { textBoxes?: SlideTextBox[]; animations?: SlideAnimation[] } | undefined): number {
  if (!slide?.textBoxes || slide.textBoxes.length === 0) return 0;
  return buildTimeline(slide.textBoxes, animationsOf(slide)).steps;
}

// ---- What each piece of a box looks like at a step ----

// How a lasting emphasis leaves an element, as CSS: its turn and size (the rotate and scale properties, so other effects'
// transforms add to them), how see-through it is and its text color.
export type LastingLook = { rotate?: string; scale?: string; opacity?: number; color?: string };

// to: where a lasting emphasis playing now ends up.
export type PlayingEntry = { entry: TimelineEntry; beginMs: number; hideAfter?: boolean; to?: LastingLook };
// textColor: the color its text is shown in (dimmed, or a Font Color emphasis); recolor: its text follows that color, even mid-change.
export type ElementState = { hidden: boolean; textColor?: string; recolor?: boolean; look?: LastingLook; playing: PlayingEntry[] };

const VISIBLE: ElementState = { hidden: false, playing: [] };

type Targeted = { entry: TimelineEntry; beginMs: number };

type Change = { scaleX: number; scaleY: number; turn: number; opacity: number; color?: string };

const UNCHANGED: Change = { scaleX: 1, scaleY: 1, turn: 0, opacity: 1 };

// Adds one lasting emphasis to what the ones before it did: sizes multiply, turns add up, transparency and color replace.
function changedBy(change: Change, animation: SlideAnimation): Change {
  const amount = amountOf(animation);
  if (animation.effect === "growShrink") {
    const factor = amount / 100;
    return {
      ...change,
      scaleX: animation.direction === "vertical" ? change.scaleX : change.scaleX * factor,
      scaleY: animation.direction === "horizontal" ? change.scaleY : change.scaleY * factor,
    };
  }
  if (animation.effect === "spin") return { ...change, turn: change.turn + (animation.direction === "counterclockwise" ? -amount : amount) };
  if (animation.effect === "transparency") return { ...change, opacity: 1 - amount / 100 };
  if (animation.effect === "fontColor") return { ...change, color: animation.color ?? DEFAULT_FONT_COLOR };
  return change;
}

const round = (value: number) => Math.round(value * 10000) / 10000;

const turnCss = (change: Change) => round(change.turn) + "deg";
const scaleCss = (change: Change) => round(change.scaleX) + " " + round(change.scaleY);

function lookOf(change: Change): LastingLook {
  return {
    ...(change.turn !== 0 ? { rotate: turnCss(change) } : {}),
    ...(change.scaleX !== 1 || change.scaleY !== 1 ? { scale: scaleCss(change) } : {}),
    ...(change.opacity !== 1 ? { opacity: round(change.opacity) } : {}),
    ...(change.color ? { color: change.color } : {}),
  };
}

// Where one lasting emphasis takes its own property.
function targetOf(change: Change, effect: string): LastingLook {
  if (effect === "spin") return { rotate: turnCss(change) };
  if (effect === "growShrink") return { scale: scaleCss(change) };
  if (effect === "transparency") return { opacity: round(change.opacity) };
  return { color: change.color ?? DEFAULT_FONT_COLOR };
}

// Applies every animation up to this step to one box, line, word or letter; only this step's ones play.
function elementState(targeted: Targeted[], step: number, play: boolean): ElementState {
  if (targeted.length === 0) return VISIBLE;
  const firstShowOrHide = targeted.find(({ entry }) => entry.animation.kind === "entrance" || entry.animation.kind === "exit");
  let hidden = firstShowOrHide?.entry.animation.kind === "entrance";
  let dimColor: string | undefined;
  let leavingNow = false;
  // What lasting emphasis shows now, and what it will show once this step's ones finish.
  let shown = UNCHANGED;
  let ending = UNCHANGED;
  let recoloring = false;
  const playing: PlayingEntry[] = [];
  for (const { entry, beginMs } of targeted) {
    if (entry.step > step) break;
    const now = entry.step === step && play;
    const { kind, after } = entry.animation;
    if (kind === "entrance") { hidden = false; dimColor = undefined; leavingNow = false; }
    if (kind === "exit") { hidden = true; leavingNow = now; }
    if (isLastingEffect(entry.animation)) {
      const lasting = entry.animation.lasting;
      const keeps = entry.step === step ? lasting !== "rewind" : !lasting;
      if (now) {
        const target = changedBy(ending, entry.animation);
        playing.push({ entry, beginMs, to: targetOf(target, entry.animation.effect) });
        if (keeps) ending = target;
        if (entry.animation.effect === "fontColor") recoloring = true;
      } else if (keeps) {
        shown = changedBy(shown, entry.animation);
        ending = changedBy(ending, entry.animation);
      }
    } else if (now) playing.push({ entry, beginMs });
    if (after === "hide" && kind !== "exit") {
      hidden = true;
      if (now) { leavingNow = true; playing.push({ entry, beginMs, hideAfter: true }); }
    }
    if (entry.step < step && after === "hideNext") hidden = true;
    if (entry.step < step && after === "dim") dimColor = entry.animation.dimColor ?? DEFAULT_DIM_COLOR;
  }
  const { color, ...look } = lookOf(shown);
  const textColor = dimColor ?? color;
  return {
    hidden: hidden && !leavingNow, playing,
    ...(textColor ? { textColor } : {}),
    ...(textColor || recoloring ? { recolor: true } : {}),
    ...(Object.keys(look).length > 0 ? { look } : {}),
  };
}

// When a box's video should play: not while the box is hidden, from when its entrance starts, until its exit ends.
export type MediaSchedule = { shown: boolean; startsInMs: number; stopsInMs: number | null };

export function mediaScheduleOf(state: ElementState | undefined): MediaSchedule {
  if (!state) return { shown: true, startsInMs: 0, stopsInMs: null };
  if (state.hidden) return { shown: false, startsInMs: 0, stopsInMs: null };
  const entrances = state.playing.filter(({ entry, hideAfter }) => !hideAfter && entry.animation.kind === "entrance");
  const leaving = state.playing.filter(({ entry, hideAfter }) => hideAfter || entry.animation.kind === "exit");
  const startsInMs = entrances.length > 0 ? Math.max(0, Math.min(...entrances.map(({ beginMs }) => beginMs))) : 0;
  const stopsInMs = leaving.length > 0
    ? Math.max(0, Math.min(...leaving.map(({ entry, beginMs }) => beginMs + (entry.endMs - entry.beginMs)))) : null;
  return { shown: true, startsInMs, stopsInMs };
}

export type BoxState = {
  box: ElementState;
  lines: ElementState[];
  words: ElementState[];
  letters: ElementState[];
  // Each [[word]]'s state: filled yet, and whether it fills in on this step.
  blanks: { filled: boolean; playing: PlayingEntry | null }[];
  layout: TextLayout;
  splitWords: boolean;
  splitLetters: boolean;
};

// Works out how every box, line, word, letter and blank looks once Next has been pressed `step` times.
export function boxStatesAt(boxes: SlideTextBox[], timeline: Timeline, step: number, play: boolean): Map<string, BoxState> {
  const states = new Map<string, BoxState>();
  for (const box of boxes) {
    const layout = textLayout(box.text);
    const own = timeline.entries.filter((entry) => entry.animation.boxId === box.id);
    const targetsFor = (level: TimelineLevel, unitIndex: number): Targeted[] => own.flatMap((entry) => {
      if (entry.animation.kind === "blank" || entry.level !== level) return [];
      if (entry.lineIndex !== undefined) return entry.lineIndex === unitIndex ? [{ entry, beginMs: entry.beginMs }] : [];
      if (entry.unitIndexes) {
        const position = entry.unitIndexes.indexOf(unitIndex);
        return position === -1 ? [] : [{ entry, beginMs: entry.beginMs + position * entry.gapMs }];
      }
      return [{ entry, beginMs: entry.beginMs + (level === "box" ? 0 : unitIndex * entry.gapMs) }];
    });
    const blankCount = new Set(layout.lines.flat().flatMap((token) => token.parts).flatMap((part) => (part.blankIndex === null ? [] : [part.blankIndex]))).size;
    states.set(box.id, {
      box: elementState(targetsFor("box", 0), step, play),
      lines: layout.lines.map((_line, lineIndex) => elementState(targetsFor("line", lineIndex), step, play)),
      words: Array.from({ length: layout.wordCount }, (_word, wordIndex) => elementState(targetsFor("word", wordIndex), step, play)),
      letters: Array.from({ length: layout.letterCount }, (_letter, letterIndex) => elementState(targetsFor("letter", letterIndex), step, play)),
      blanks: Array.from({ length: blankCount }, (_blank, blankIndex) => {
        const entry = own.find((candidate) => candidate.animation.kind === "blank" && candidate.animation.blankIndex === blankIndex);
        if (!entry) return { filled: true, playing: null };
        return { filled: entry.step <= step, playing: entry.step === step && play ? { entry, beginMs: entry.beginMs } : null };
      }),
      layout,
      splitWords: own.some((entry) => entry.level === "word" || entry.level === "letter"),
      splitLetters: own.some((entry) => entry.level === "letter"),
    });
  }
  return states;
}

// ---- CSS for a playing animation ----

const SMOOTH = "cubic-bezier(.2,.7,.2,1)";
const MOVE_OFFSETS: Record<string, [string, string]> = {
  bottom: ["0px", "110cqh"], top: ["0px", "-110cqh"], left: ["-110cqw", "0px"], right: ["110cqw", "0px"],
  bottomLeft: ["-110cqw", "110cqh"], bottomRight: ["110cqw", "110cqh"], topLeft: ["-110cqw", "-110cqh"], topRight: ["110cqw", "-110cqh"],
};

const PROGRESS = "var(--lumen-anim-p)";
const UNREVEALED = "calc((1 - " + PROGRESS + ") * 100%)";
const scaled = (percent: number) => "calc(" + PROGRESS + " * " + percent + "%)";

// The mask or clip that a wipe-style effect draws as --lumen-anim-p runs from 0 to 1.
function revealStyle(effect: string, direction: string | undefined): Record<string, string> {
  const mask = (image: string) => ({ maskImage: image, WebkitMaskImage: image });
  if (effect === "wipe") {
    const toward = { left: "to right", right: "to left", top: "to bottom", bottom: "to top" }[direction ?? "left"] ?? "to right";
    return mask("linear-gradient(" + toward + ", #000 calc(" + PROGRESS + " * 120% - 20%), transparent " + scaled(120) + ")");
  }
  if (effect === "split") {
    const toward = direction?.startsWith("horizontal") ? "to bottom" : "to right";
    const near = "calc(50% - " + PROGRESS + " * 50%)";
    const far = "calc(50% + " + PROGRESS + " * 50%)";
    return direction?.endsWith("In")
      ? mask("linear-gradient(" + toward + ", #000 " + scaled(50) + ", transparent " + scaled(50) + ", transparent calc(100% - " + PROGRESS + " * 50%), #000 calc(100% - " + PROGRESS + " * 50%))")
      : mask("linear-gradient(" + toward + ", transparent " + near + ", #000 " + near + ", #000 " + far + ", transparent " + far + ")");
  }
  if (effect === "shape") {
    if (direction === "circleIn") return mask("radial-gradient(circle farthest-corner, transparent " + UNREVEALED + ", #000 " + UNREVEALED + ")");
    if (direction === "boxOut") return { clipPath: "inset(calc((1 - " + PROGRESS + ") * 50%))" };
    if (direction === "boxIn") {
      const strip = (toward: string) => "linear-gradient(" + toward + ", #000 " + scaled(50) + ", transparent " + scaled(50) + ")";
      return mask(["to right", "to left", "to bottom", "to top"].map(strip).join(", "));
    }
    if (direction === "diamondOut" || direction === "diamondIn") {
      const reach = direction === "diamondOut" ? PROGRESS + " * 100%" : "(1 - " + PROGRESS + ") * 100%";
      const points = "50% calc(50% - " + reach + "), calc(50% + " + reach + ") 50%, 50% calc(50% + " + reach + "), calc(50% - " + reach + ") 50%";
      return { clipPath: direction === "diamondOut" ? "polygon(" + points + ")" : "polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, " + points + ", 50% calc(50% - " + reach + "))" };
    }
    return mask("radial-gradient(circle farthest-corner, #000 " + scaled(100) + ", transparent " + scaled(100) + ")");
  }
  if (effect === "wheel") {
    const spokes = Math.max(1, Number(direction) || 1);
    const slice = "calc(360deg / " + spokes + ")";
    const filled = "calc(" + PROGRESS + " * 360deg / " + spokes + ")";
    return mask("repeating-conic-gradient(#000 0deg " + filled + ", transparent " + filled + " " + slice + ")");
  }
  const toward = direction === "vertical" ? "to right" : "to bottom";
  const bars = (period: number) => "repeating-linear-gradient(" + toward + ", #000 0 calc(" + PROGRESS + " * " + period + "%), transparent calc(" + PROGRESS + " * " + period + "%) " + period + "%)";
  return mask(bars(3) + ", " + bars(7));
}

export type AnimationCss = { animation: string; style: Record<string, string> };

// The CSS animation for one playing entry, plus the variables and mask its keyframes read.
export function animationCss(playing: PlayingEntry): AnimationCss {
  const { entry, beginMs, hideAfter, to } = playing;
  const { animation } = entry;
  if (hideAfter) return { animation: "lumenAnimAppear 1ms linear " + Math.round(entry.endMs - entry.beginMs + beginMs) + "ms 1 reverse forwards", style: {} };
  // A lasting change holds its end; one that rewinds goes back once it has played.
  const fill = to && animation.lasting === "rewind" ? "backwards" : "both";
  const timing = (name: string, easing: string, durationMs = entry.durationMs) => [
    name, Math.max(1, Math.round(durationMs)) + "ms", easing, Math.round(beginMs) + "ms", entry.iterations,
    animation.kind === "exit" ? "reverse" : "normal", fill,
  ].join(" ");
  if (animation.kind === "blank") return { animation: timing("lumenBlankFill", "ease-out"), style: {} };
  if (to) {
    if (to.rotate) return { animation: timing("lumenAnimRotateTo", "ease-in-out"), style: { "--lumen-anim-rotate": to.rotate } };
    if (to.scale) return { animation: timing("lumenAnimScaleTo", "ease-in-out"), style: { "--lumen-anim-scale": to.scale } };
    if (to.opacity !== undefined) return { animation: timing("lumenAnimOpacityTo", "ease-in-out"), style: { "--lumen-anim-opacity": String(to.opacity) } };
    return { animation: timing("lumenAnimColorTo", "ease-in-out"), style: { "--lumen-anim-text-color": to.color ?? DEFAULT_FONT_COLOR } };
  }
  const direction = animation.direction;
  switch (animation.effect) {
    case "appear": return { animation: timing("lumenAnimAppear", "linear", 1), style: {} };
    case "fade": return { animation: timing("lumenAnimFade", "ease-out"), style: {} };
    case "fly": case "float": {
      const [offsetX, offsetY] = animation.effect === "fly"
        ? MOVE_OFFSETS[direction ?? "bottom"] ?? MOVE_OFFSETS.bottom
        : ["0px", direction === "down" ? "-8cqh" : "8cqh"];
      return {
        animation: timing(animation.effect === "fly" ? "lumenAnimFly" : "lumenAnimFloat", SMOOTH),
        style: { "--lumen-anim-x": offsetX, "--lumen-anim-y": offsetY },
      };
    }
    case "wipe": case "split": case "shape": case "wheel": case "bars":
      return { animation: timing("lumenAnimReveal", animation.effect === "wipe" || animation.effect === "split" ? "ease-in-out" : "linear"), style: revealStyle(animation.effect, direction) };
    case "growTurn": return { animation: timing("lumenAnimGrowTurn", SMOOTH), style: {} };
    case "zoom": return { animation: timing("lumenAnimZoom", SMOOTH), style: {} };
    case "swivel": return { animation: timing("lumenAnimSwivel", "ease-out"), style: {} };
    case "bounce": return { animation: timing("lumenAnimBounce", "linear"), style: {} };
    case "pulse": return { animation: timing("lumenAnimPulse", "ease-in-out"), style: {} };
    case "colorPulse": return { animation: timing("lumenAnimColorPulse", "ease-in-out"), style: { "--lumen-anim-color": animation.color ?? DEFAULT_PULSE_COLOR } };
    case "teeter": return { animation: timing("lumenAnimTeeter", "ease-in-out"), style: {} };
    case "boldFlash": return { animation: timing("lumenAnimBoldFlash", "ease-in-out"), style: {} };
    case "wave": return { animation: timing("lumenAnimWave", "ease-in-out"), style: {} };
    default: return { animation: timing("lumenAnimFade", "ease-out"), style: {} };
  }
}

// Joins every animation playing on one element into a single style.
export function playingStyle(playing: PlayingEntry[]): Record<string, string> {
  if (playing.length === 0) return {};
  const pieces = playing.map(animationCss);
  return Object.assign({}, ...pieces.map((piece) => piece.style), { animation: pieces.map((piece) => piece.animation).join(", ") });
}

// True when a playing animation moves the element, so its box must not clip it.
export function movesOutside(playing: PlayingEntry[]): boolean {
  return playing.some(({ entry }) => ["fly", "float", "bounce", "growTurn", "zoom", "swivel", "growShrink", "spin"].includes(entry.animation.effect));
}

// ---- Lineup files ----

const MAX_DURATION_MS = 20000;
const MAX_DELAY_MS = 60000;
const MAX_GAP_MS = 5000;
const SEQUENCES = SEQUENCE_OPTIONS.map((option) => option.id);
const STARTS = START_OPTIONS.map((option) => option.id);
const AFTERS: AnimationAfter[] = ["hide", "hideNext", "dim"];
const LASTINGS: AnimationLasting[] = ["untilNext", "rewind"];
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function clampMs(value: unknown, fallback: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : fallback;
}

// Keeps only well-formed animations on boxes that exist, for slides read from a lineup file.
export function cleanAnimations(value: unknown, boxIds: string[]): SlideAnimation[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): SlideAnimation[] => {
    const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const id = typeof record.id === "string" && /^[\w:.-]{1,80}$/.test(record.id) ? record.id : null;
    const boxId = typeof record.boxId === "string" && boxIds.includes(record.boxId) ? record.boxId : null;
    const kind = record.kind;
    if (!id || !boxId) return [];
    const start = STARTS.includes(record.start as AnimationStart) ? (record.start as AnimationStart) : "click";
    const timing = { start, durationMs: clampMs(record.durationMs, 500, MAX_DURATION_MS), delayMs: clampMs(record.delayMs, 0, MAX_DELAY_MS) };
    if (kind === "blank") {
      const blankIndex = typeof record.blankIndex === "number" && Number.isInteger(record.blankIndex) && record.blankIndex >= 0 ? record.blankIndex : null;
      return blankIndex === null ? [] : [{ id, boxId, kind, effect: "fill", ...timing, blankIndex }];
    }
    if (kind !== "entrance" && kind !== "exit" && kind !== "emphasis") return [];
    const effect = typeof record.effect === "string" ? effectById(record.effect) : undefined;
    if (!effect || !effect.kinds.includes(kind)) return [];
    const direction = effect.directions?.some((option) => option.id === record.direction) ? (record.direction as string) : effect.directions?.[0].id;
    const amountOptions = AMOUNT_OPTIONS[effect.id];
    const amount = !amountOptions ? undefined
      : typeof record.amount === "number" && Number.isFinite(record.amount) ? Math.min(amountOptions.max, Math.max(amountOptions.min, record.amount))
        : effect.id === "growShrink" ? LEGACY_SIZES[record.direction as string] : undefined;
    const repeat = record.repeat === "untilNext" ? "untilNext"
      : typeof record.repeat === "number" && Number.isInteger(record.repeat) && record.repeat >= 2 && record.repeat <= 10 ? record.repeat : undefined;
    return [{
      id, boxId, kind, effect: effect.id, ...timing,
      ...(direction ? { direction } : {}),
      ...(SEQUENCES.includes(record.sequence as AnimationSequence) ? { sequence: record.sequence as AnimationSequence } : {}),
      ...(record.gapMs !== undefined ? { gapMs: clampMs(record.gapMs, DEFAULT_GAP_MS, MAX_GAP_MS) } : {}),
      ...(repeat ? { repeat } : {}),
      ...(AFTERS.includes(record.after as AnimationAfter) ? { after: record.after as AnimationAfter } : {}),
      ...(typeof record.dimColor === "string" && COLOR_PATTERN.test(record.dimColor) ? { dimColor: record.dimColor } : {}),
      ...(typeof record.color === "string" && COLOR_PATTERN.test(record.color) ? { color: record.color } : {}),
      ...(amount !== undefined ? { amount } : {}),
      ...(isLastingEffect({ kind, effect: effect.id }) && LASTINGS.includes(record.lasting as AnimationLasting) ? { lasting: record.lasting as AnimationLasting } : {}),
      ...cleanRange(record.range),
    }];
  });
}

function cleanRange(value: unknown): { range?: { start: number; end: number } } {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  const start = record?.start;
  const end = record?.end;
  if (!Number.isInteger(start) || !Number.isInteger(end) || (start as number) < 0 || (end as number) <= (start as number)) return {};
  return { range: { start: start as number, end: end as number } };
}

// ---- Highlighted ranges follow their text ----

// Moves an offset past an edit that replaced [editStart, oldEditEnd) with text ending at newEditEnd.
// Text typed right at either edge of a range stays outside it.
function shiftOffset(offset: number, editStart: number, oldEditEnd: number, newEditEnd: number, isEnd: boolean): number {
  if (offset === editStart && oldEditEnd === editStart) return isEnd ? offset : newEditEnd;
  if (offset <= editStart) return offset;
  if (offset >= oldEditEnd) return offset + newEditEnd - oldEditEnd;
  return isEnd ? newEditEnd : editStart;
}

// Keeps each range animation on the same words after its box's text is edited; one whose words are gone is dropped.
export function shiftAnimationRanges(animations: SlideAnimation[], before: SlideTextBox[], after: SlideTextBox[]): SlideAnimation[] {
  const oldTexts = new Map(before.map((box) => [box.id, box.text]));
  const newTexts = new Map(after.map((box) => [box.id, box.text]));
  let changed = false;
  const shifted = animations.flatMap((animation) => {
    const oldText = oldTexts.get(animation.boxId);
    const newText = newTexts.get(animation.boxId);
    if (!animation.range || oldText === undefined || newText === undefined || oldText === newText) return [animation];
    let prefix = 0;
    while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix += 1;
    let suffix = 0;
    while (suffix < oldText.length - prefix && suffix < newText.length - prefix
      && oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]) suffix += 1;
    const oldEditEnd = oldText.length - suffix;
    const newEditEnd = newText.length - suffix;
    const start = shiftOffset(animation.range.start, prefix, oldEditEnd, newEditEnd, false);
    const end = shiftOffset(animation.range.end, prefix, oldEditEnd, newEditEnd, true);
    changed = true;
    return newText.slice(start, end).trim() ? [{ ...animation, range: { start, end } }] : [];
  });
  return changed ? shifted : animations;
}

// A copy of a slide whose boxes and animations get new ids, so it can sit beside the original.
export function freshCopyOf(section: Section): Section {
  if (!section.textBoxes) return { ...section };
  const textBoxes = section.textBoxes.map((box) => ({ ...box, id: createTextBoxId() }));
  const boxIds = new Map(section.textBoxes.map((box, boxIndex) => [box.id, textBoxes[boxIndex].id]));
  const animations = animationsOf(section).map((animation) => ({
    ...animation, id: createAnimationId(), boxId: boxIds.get(animation.boxId) ?? animation.boxId,
  }));
  return { ...section, textBoxes, animations };
}
