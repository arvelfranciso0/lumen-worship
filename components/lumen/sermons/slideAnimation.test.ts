import { test } from "node:test";
import assert from "node:assert/strict";
import type { SlideAnimation } from "../data";
import { newTextBox } from "./slideDesign.ts";
import {
  amountOf, animationCss, animationsOf, boxStatesAt, buildTimeline, cleanAnimations, mediaScheduleOf, newAnimation, rangeTargets,
  revealStepCount, shiftAnimationRanges, syncBlankAnimations, textLayout, withEffect,
} from "./slideAnimation.ts";

const animation = (overrides: Partial<SlideAnimation> & Pick<SlideAnimation, "id" | "boxId">): SlideAnimation => ({
  kind: "entrance", effect: "fade", start: "click", durationMs: 500, delayMs: 0, ...overrides,
});

test("older slides keep their order: waiting boxes and blanks top to bottom", () => {
  const title = newTextBox({ id: "title", text: "God's love is [[steady]]", y: 5 });
  const point = newTextBox({ id: "point", text: "It [[holds]] us [[fast]]", y: 50, appearOnNext: true, animation: "rise" });
  const footer = newTextBox({ id: "footer", text: "Romans 8", y: 90, animation: "fade" });
  const boxes = [footer, point, title];
  const timeline = buildTimeline(boxes, animationsOf({ textBoxes: boxes }));
  assert.equal(timeline.steps, 4);
  const stepOf = (id: string) => timeline.entries.find((entry) => entry.animation.id === id)?.step;
  assert.equal(stepOf("legacy-title-blank-0"), 1);
  assert.equal(stepOf("legacy-point"), 2);
  assert.equal(stepOf("legacy-point-blank-1"), 4);
  assert.equal(stepOf("legacy-footer"), 0);
  assert.equal(timeline.entries.find((entry) => entry.animation.id === "legacy-point")?.animation.effect, "float");
  assert.equal(revealStepCount({ textBoxes: [newTextBox({ text: "Plain" })] }), 0);
  assert.equal(revealStepCount(undefined), 0);
});

test("with previous starts together, after previous waits for it, and delays add on", () => {
  const boxes = [newTextBox({ id: "a" }), newTextBox({ id: "b" })];
  const timeline = buildTimeline(boxes, [
    animation({ id: "auto", boxId: "a", start: "with", durationMs: 400 }),
    animation({ id: "first", boxId: "a", durationMs: 600 }),
    animation({ id: "together", boxId: "b", start: "with", delayMs: 200 }),
    animation({ id: "then", boxId: "b", start: "after", durationMs: 300 }),
  ]);
  const byId = Object.fromEntries(timeline.entries.map((entry) => [entry.animation.id, entry]));
  assert.equal(timeline.steps, 1);
  assert.equal(byId.auto.step, 0);
  assert.deepEqual([byId.first.step, byId.first.beginMs], [1, 0]);
  assert.deepEqual([byId.together.beginMs, byId.together.endMs], [200, 700]);
  assert.deepEqual([byId.then.beginMs, byId.then.endMs], [700, 1000]);
});

test("by line, each on Next, gives every line its own press", () => {
  const box = newTextBox({ id: "points", text: "Faith\nHope\nLove" });
  const timeline = buildTimeline([box], [animation({ id: "lines", boxId: "points", sequence: "lineClick" })]);
  assert.equal(timeline.steps, 3);
  const atStepOne = boxStatesAt([box], timeline, 1, false).get("points")!;
  assert.deepEqual(atStepOne.lines.map((line) => line.hidden), [false, true, true]);
  assert.equal(atStepOne.box.hidden, false);
});

test("words come in one after another with the gap between them", () => {
  const box = newTextBox({ id: "words", text: "Saved by [[grace]]" });
  const timeline = buildTimeline([box], [animation({ id: "byWord", boxId: "words", sequence: "word", gapMs: 100, durationMs: 400 })]);
  const words = boxStatesAt([box], timeline, 1, true).get("words")!.words;
  assert.deepEqual(words.map((word) => word.playing[0].beginMs), [0, 100, 200]);
  assert.equal(timeline.entries.find((entry) => entry.animation.id === "byWord")?.endMs, 600);
});

test("a box waits hidden for its entrance and is gone after its exit", () => {
  const box = newTextBox({ id: "point" });
  const timeline = buildTimeline([box], [
    animation({ id: "in", boxId: "point" }),
    animation({ id: "out", boxId: "point", kind: "exit", effect: "fly", direction: "left" }),
  ]);
  const at = (step: number, play: boolean) => boxStatesAt([box], timeline, step, play).get("point")!.box;
  assert.equal(at(0, true).hidden, true);
  assert.equal(at(1, true).hidden, false);
  assert.equal(at(1, true).playing[0].entry.animation.id, "in");
  assert.equal(at(2, true).hidden, false, "stays drawn while it flies out");
  assert.equal(at(2, false).hidden, true);
  assert.match(animationCss(at(2, true).playing[0]).animation, /lumenAnimFly .* reverse both/);
});

test("hide and dim on the next Next apply one press later", () => {
  const boxes = [newTextBox({ id: "hide" }), newTextBox({ id: "dim" })];
  const timeline = buildTimeline(boxes, [
    animation({ id: "a", boxId: "hide", after: "hideNext" }),
    animation({ id: "b", boxId: "dim", after: "dim", dimColor: "#555555" }),
    animation({ id: "c", boxId: "dim", kind: "emphasis", effect: "pulse" }),
  ]);
  const states = (step: number) => boxStatesAt(boxes, timeline, step, false);
  assert.equal(states(1).get("hide")!.box.hidden, false);
  assert.equal(states(3).get("hide")!.box.hidden, true);
  assert.equal(states(2).get("dim")!.box.textColor, undefined);
  assert.equal(states(3).get("dim")!.box.textColor, "#555555");
});

test("each [[word]] keeps exactly one fill-in animation", () => {
  const box = newTextBox({ id: "box", text: "By [[grace]]" });
  const entrance = animation({ id: "in", boxId: "box" });
  const synced = syncBlankAnimations([box], [entrance]);
  assert.deepEqual(synced.map((item) => item.kind), ["entrance", "blank"]);
  assert.equal(syncBlankAnimations([box], synced), synced, "unchanged when nothing changed");
  const moreBlanks = syncBlankAnimations([{ ...box, text: "By [[grace]] through [[faith]]" }], synced);
  assert.deepEqual(moreBlanks.map((item) => item.blankIndex ?? null), [null, 0, 1]);
  assert.deepEqual(syncBlankAnimations([{ ...box, text: "By grace" }], moreBlanks).map((item) => item.id), ["in"]);
  assert.deepEqual(syncBlankAnimations([], moreBlanks), []);
});

test("words and letters are numbered across lines, blanks included", () => {
  const layout = textLayout("Saved by\n[[grace]] alone");
  assert.equal(layout.lines.length, 2);
  assert.equal(layout.wordCount, 4);
  assert.equal(layout.letterCount, 17);
  const grace = layout.lines[1][0];
  assert.deepEqual([grace.wordIndex, grace.parts[0].blankIndex, grace.parts[0].letterStart], [2, 0, 7]);
});

test("animations from a file keep only known effects on boxes that exist", () => {
  const cleaned = cleanAnimations([
    { id: "ok", boxId: "box", kind: "entrance", effect: "fly", direction: "nowhere", start: "after", durationMs: 99999, delayMs: -5, sequence: "letter" },
    { id: "bad-effect", boxId: "box", kind: "entrance", effect: "explode" },
    { id: "exit-only-entrance", boxId: "box", kind: "emphasis", effect: "fly" },
    { id: "lost", boxId: "gone", kind: "entrance", effect: "fade" },
    { id: "blank", boxId: "box", kind: "blank", blankIndex: 0, repeat: 3 },
    "nonsense",
  ], ["box"]);
  assert.deepEqual(cleaned.map((item) => item.id), ["ok", "blank"]);
  assert.deepEqual(
    [cleaned[0].direction, cleaned[0].start, cleaned[0].durationMs, cleaned[0].delayMs, cleaned[0].sequence],
    ["bottom", "after", 20000, 0, "letter"],
  );
  assert.equal(cleanAnimations("nope", ["box"]).length, 0);
});

test("a highlighted range animates only its lines or words", () => {
  const text = "kakxa\najxakxa\nxa";
  const layout = textLayout(text);
  assert.deepEqual(rangeTargets(layout, { start: 0, end: 5 }, undefined), { level: "line", indexes: [0] });
  assert.deepEqual(rangeTargets(layout, { start: 6, end: 9 }, undefined), { level: "word", indexes: [1] });
  assert.deepEqual(rangeTargets(layout, { start: 0, end: 13 }, "word"), { level: "word", indexes: [0, 1] });
  assert.deepEqual(rangeTargets(layout, { start: 6, end: 8 }, "letter").indexes, [5, 6]);

  const box = newTextBox({ id: "list", text });
  const timeline = buildTimeline([box], [animation({ id: "first", boxId: "list", range: { start: 0, end: 5 } })]);
  assert.equal(timeline.steps, 1);
  const before = boxStatesAt([box], timeline, 0, false).get("list");
  assert.deepEqual(before?.lines.map((line) => line.hidden), [true, false, false]);
  assert.equal(before?.box.hidden, false);
  const after = boxStatesAt([box], timeline, 1, true).get("list");
  assert.equal(after?.lines[0].hidden, false);
  assert.equal(after?.lines[0].playing.length, 1);
});

test("ranges follow edits and drop when their words are deleted", () => {
  const before = [newTextBox({ id: "list", text: "kakxa\najxakxa" })];
  const ranged = [animation({ id: "second", boxId: "list", range: { start: 6, end: 13 } })];
  const typedAbove = shiftAnimationRanges(ranged, before, [{ ...before[0], text: "new kakxa\najxakxa" }]);
  assert.deepEqual(typedAbove[0].range, { start: 10, end: 17 });
  const typedBefore = [{ ...before[0], text: "kakxa\n!ajxakxa" }];
  const atStart = shiftAnimationRanges(ranged, before, typedBefore);
  assert.deepEqual(atStart[0].range, { start: 7, end: 14 });
  const atEnd = shiftAnimationRanges(atStart, typedBefore, [{ ...before[0], text: "kakxa\n!ajxakxa!" }]);
  assert.deepEqual(atEnd[0].range, { start: 7, end: 14 });
  assert.equal(shiftAnimationRanges(ranged, before, [{ ...before[0], text: "kakxa\n" }]).length, 0);
  assert.equal(cleanAnimations([{ ...ranged[0], range: { start: 6, end: 13 } }], ["list"])[0].range?.end, 13);
  assert.equal(cleanAnimations([{ ...ranged[0], range: { start: 9, end: 2 } }], ["list"])[0].range, undefined);
});

test("a video box waits for its entrance and stops when it leaves", () => {
  const box = newTextBox({ id: "clip" });
  const timeline = buildTimeline([box], [
    animation({ id: "in", boxId: "clip", delayMs: 300, durationMs: 500 }),
    animation({ id: "out", boxId: "clip", kind: "exit", durationMs: 400 }),
  ]);
  const at = (step: number, play: boolean) => mediaScheduleOf(boxStatesAt([box], timeline, step, play).get("clip")!.box);
  assert.deepEqual(at(0, true), { shown: false, startsInMs: 0, stopsInMs: null });
  assert.deepEqual(at(1, true), { shown: true, startsInMs: 300, stopsInMs: null });
  assert.deepEqual(at(1, false), { shown: true, startsInMs: 0, stopsInMs: null });
  assert.deepEqual(at(2, true), { shown: true, startsInMs: 0, stopsInMs: 400 });
  assert.deepEqual(at(2, false), { shown: false, startsInMs: 0, stopsInMs: null });
  assert.deepEqual(mediaScheduleOf(undefined), { shown: true, startsInMs: 0, stopsInMs: null });
});

test("a video box with no animation plays at once", () => {
  const box = newTextBox({ id: "clip" });
  const timeline = buildTimeline([box], []);
  assert.deepEqual(mediaScheduleOf(boxStatesAt([box], timeline, 0, true).get("clip")!.box), { shown: true, startsInMs: 0, stopsInMs: null });
});

test("Grow/Shrink and Spin keep their change after playing, also going back", () => {
  const boxes = [newTextBox({ id: "box" })];
  const timeline = buildTimeline(boxes, [
    animation({ id: "grow", boxId: "box", kind: "emphasis", effect: "growShrink", direction: "both", amount: 150 }),
    animation({ id: "spin", boxId: "box", kind: "emphasis", effect: "spin", direction: "counterclockwise", amount: 90 }),
  ]);
  const at = (step: number, play: boolean) => boxStatesAt(boxes, timeline, step, play).get("box")!.box;
  assert.equal(at(0, false).look, undefined);
  const growing = at(1, true);
  assert.equal(growing.look, undefined, "grows from its own size");
  assert.deepEqual(growing.playing[0].to, { scale: "1.5 1.5" });
  assert.match(animationCss(growing.playing[0]).animation, /lumenAnimScaleTo .* normal both/);
  assert.deepEqual(at(1, false).look, { scale: "1.5 1.5" }, "Previous back to it shows it grown");
  const spinning = at(2, true);
  assert.deepEqual(spinning.look, { scale: "1.5 1.5" });
  assert.deepEqual(spinning.playing[0].to, { rotate: "-90deg" });
  assert.deepEqual(at(2, false).look, { rotate: "-90deg", scale: "1.5 1.5" });
});

test("a lasting emphasis can last until the next Next or rewind when done", () => {
  const boxes = [newTextBox({ id: "box" })];
  const timeline = buildTimeline(boxes, [
    animation({ id: "fade", boxId: "box", kind: "emphasis", effect: "transparency", amount: 75, lasting: "untilNext" }),
    animation({ id: "grow", boxId: "box", kind: "emphasis", effect: "growShrink", direction: "horizontal", amount: 200, lasting: "rewind" }),
  ]);
  const at = (step: number, play: boolean) => boxStatesAt(boxes, timeline, step, play).get("box")!.box;
  assert.deepEqual(at(1, false).look, { opacity: 0.25 });
  assert.equal(at(2, false).look, undefined, "its change ends on the next Next");
  const rewinding = at(2, true);
  assert.deepEqual(rewinding.playing[0].to, { scale: "2 1" });
  assert.match(animationCss(rewinding.playing[0]).animation, /lumenAnimScaleTo .* backwards$/);
});

test("Font Color recolors the text from then on", () => {
  const boxes = [newTextBox({ id: "box" })];
  const timeline = buildTimeline(boxes, [animation({ id: "color", boxId: "box", kind: "emphasis", effect: "fontColor", color: "#00ff00" })]);
  const playing = boxStatesAt(boxes, timeline, 1, true).get("box")!.box;
  assert.equal(playing.textColor, undefined);
  assert.equal(playing.recolor, true, "its runs follow the changing color");
  assert.match(animationCss(playing.playing[0]).animation, /lumenAnimColorTo/);
  const after = boxStatesAt(boxes, timeline, 1, false).get("box")!.box;
  assert.equal(after.textColor, "#00ff00");
});

test("emphasis amounts: defaults, older Grow/Shrink directions and switching effects", () => {
  assert.equal(newAnimation("box", "emphasis", "growShrink").amount, 150);
  assert.equal(newAnimation("box", "emphasis", "spin").amount, 360);
  assert.equal(newAnimation("box", "emphasis", "fontColor").color, "#ff5a5f");
  assert.equal(amountOf({ effect: "growShrink", direction: "shrink" }), 80);
  assert.equal(amountOf({ effect: "spin", amount: 5000 }), 1440);
  const spin = withEffect({ ...newAnimation("box", "emphasis", "growShrink"), amount: 400, lasting: "rewind" }, "emphasis", "spin");
  assert.equal(spin.amount, 360);
  assert.equal(spin.lasting, "rewind");
  assert.equal(withEffect(spin, "emphasis", "pulse").lasting, undefined);
  const cleaned = cleanAnimations([
    { id: "a", boxId: "box", kind: "emphasis", effect: "growShrink", direction: "grow", start: "click", durationMs: 500, delayMs: 0, lasting: "rewind" },
    { id: "b", boxId: "box", kind: "emphasis", effect: "pulse", start: "click", durationMs: 500, delayMs: 0, amount: 50, lasting: "untilNext" },
  ], ["box"]);
  assert.equal(cleaned[0].direction, "both");
  assert.equal(cleaned[0].amount, 125);
  assert.equal(cleaned[0].lasting, "rewind");
  assert.equal(cleaned[1].amount, undefined);
  assert.equal(cleaned[1].lasting, undefined);
});
