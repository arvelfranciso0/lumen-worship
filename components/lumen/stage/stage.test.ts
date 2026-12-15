import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSlideSourceScreen, createStageScreen, defaultElement, moveSlideFrame, resizeSlideFrame, slideFrameStyle, moveElement, OVERLAY_ELEMENT_KINDS, OVERLAY_PRESETS, overlayContentOf, resizeElement, STAGE_PRESETS,
} from "./stageLayout.ts";
import { buildStageState, nextEntryTitle, toStageSlide } from "./stageSnapshot.ts";
import { chordPieces } from "./chordPieces.ts";
import { obsSceneFor } from "./obsScenes.ts";

test("moving keeps the box on the canvas", () => {
  const element = { ...defaultElement("clock"), x: 70, y: 5, w: 22, h: 8 };
  assert.deepEqual([moveElement(element, 50, -20).x, moveElement(element, 50, -20).y], [78, 0]);
  assert.deepEqual([moveElement(element, -3.24, 2).x, moveElement(element, -3.24, 2).y], [66.8, 7]);
});

test("resizing keeps a minimum size and stays on the canvas", () => {
  const element = { ...defaultElement("clock"), x: 70, y: 90, w: 22, h: 8 };
  assert.deepEqual([resizeElement(element, -40, -40).w, resizeElement(element, -40, -40).h], [4, 4]);
  assert.deepEqual([resizeElement(element, 40, 40).w, resizeElement(element, 40, 40).h], [30, 10]);
});

test("every preset fits on the canvas and uses each piece once", () => {
  for (const preset of STAGE_PRESETS) {
    const elements = preset.elements();
    assert.equal(new Set(elements.map((element) => element.kind)).size, elements.length, preset.id);
    for (const element of elements) {
      assert.ok(element.x >= 0 && element.y >= 0 && element.x + element.w <= 100 && element.y + element.h <= 100, preset.id + " " + element.kind);
    }
  }
});

test("new screens get distinct ids and long keys", () => {
  const first = createStageScreen("Band");
  const second = createStageScreen("Band");
  assert.notEqual(first.id, second.id);
  assert.match(first.key, /^[0-9a-f]{32}$/);
});

test("stage state transposes chords and key, and carries notes and message", () => {
  const state = buildStageState({
    current: { label: "Verse 1", lines: ["Amazing grace"], lineChords: [[{ at: 0, chord: "G" }]], slideNumber: 1, caption: "", note: " Soft " },
    next: { label: "Chorus", lines: ["My chains"], slideNumber: 2, caption: "" },
    semitones: 2, songTitle: "Amazing Grace", songKey: "G", nextSong: "Goodness of God", message: "  Repeat ",
  });
  assert.deepEqual(state.current, { label: "Verse 1", lines: [{ text: "Amazing grace", chords: [{ at: 0, chord: "A" }] }] });
  assert.deepEqual(state.next, { label: "Chorus", lines: [{ text: "My chains", chords: [] }] });
  assert.equal(state.songKey, "A");
  assert.equal(state.notes, "Soft");
  assert.equal(state.message, "Repeat");
});

test("next song is the entry after the live one", () => {
  const entries = [{ id: "a", songId: "s1" }, { id: "b", songId: "s2" }, { id: "c", songId: "item:c", item: { type: "standby" as const, name: "Offering" } }];
  const titles: Record<string, string> = { s1: "One", s2: "Two" };
  const titleOf = (songId: string) => titles[songId];
  assert.equal(nextEntryTitle(entries, "a", titleOf), "Two");
  assert.equal(nextEntryTitle(entries, "b", titleOf), "Offering");
  assert.equal(nextEntryTitle(entries, "c", titleOf), "");
  assert.equal(nextEntryTitle(entries, null, titleOf), "");
});

test("chord pieces put each chord over its word and keep spaces breakable", () => {
  const word = (chord: string, text: string) => ({ kind: "word", chord, text });
  const space = { kind: "space" };
  assert.deepEqual(chordPieces("Amazing grace", [{ at: 0, chord: "G" }, { at: 8, chord: "C" }]), [
    word("G", "Amazing"), space, word("C", "grace"),
  ]);
  assert.deepEqual(chordPieces("Amazing grace", [{ at: 3, chord: "D" }]), [word("", "Ama"), word("D", "zing"), space, word("", "grace")]);
  assert.deepEqual(chordPieces("Hi there", [{ at: 2, chord: "Em" }]), [word("", "Hi"), word("Em", ""), space, word("", "there")]);
  assert.deepEqual(chordPieces("", [{ at: 0, chord: "G" }, { at: 3, chord: "D" }]), [word("G", ""), word("D", "")]);
  assert.deepEqual(chordPieces("No chords here", []), [word("", "No"), space, word("", "chords"), space, word("", "here")]);
});

test("no piece covers another in the ready-made layouts", () => {
  for (const preset of STAGE_PRESETS) {
    const elements = preset.elements();
    if (preset.id === "band") elements.push(defaultElement("notes"));
    elements.forEach((first, firstIndex) => {
      for (const second of elements.slice(firstIndex + 1)) {
        const overlaps = first.x < second.x + second.w && second.x < first.x + first.w
          && first.y < second.y + second.h && second.y < first.y + first.h;
        assert.equal(overlaps, false, `${preset.label}: ${first.kind} and ${second.kind}`);
      }
    });
  }
});

test("overlay layouts keep song pieces apart and Bible pieces apart, and never use team pieces", () => {
  for (const preset of OVERLAY_PRESETS) {
    const elements = preset.elements();
    for (const content of ["song", "bible", "sermon"] as const) {
      const shown = elements.filter((element) => [null, content].includes(overlayContentOf(element.kind)));
      shown.forEach((first, firstIndex) => {
        for (const second of shown.slice(firstIndex + 1)) {
          const overlaps = first.x < second.x + second.w && second.x < first.x + first.w
            && first.y < second.y + second.h && second.y < first.y + first.h;
          assert.equal(overlaps, false, `${preset.label}: ${first.kind} and ${second.kind}`);
        }
      });
    }
    assert.ok(elements.every((element) => OVERLAY_ELEMENT_KINDS.includes(element.kind) && !element.chords), preset.id);
  }
});

test("a designed slide's lines carry each word's color from its box and runs, without blank marks", () => {
  const boxes = [
    { id: "b", text: "Point two", x: 5, y: 60, w: 90, h: 10, fontSize: 5, align: "center" as const, color: "#ffffff" },
    {
      id: "a", text: "Grace [[wins]]\nAlways", x: 5, y: 10, w: 90, h: 20, fontSize: 8, align: "center" as const, color: "#ffffff",
      runs: [{ start: 0, end: 5, color: "#facc15" }],
    },
  ];
  const slide = { label: "1", lines: ["Grace wins", "Always", "Point two"], slideNumber: 1, caption: "", textBoxes: boxes };
  assert.deepEqual(toStageSlide(slide, 0)?.lines.map((line) => line.spans), [
    [{ text: "Grace", color: "#facc15" }, { text: " wins", color: "#ffffff" }],
    [{ text: "Always", color: "#ffffff" }],
    [{ text: "Point two", color: "#ffffff" }],
  ]);
  const mismatched = toStageSlide({ ...slide, lines: ["Something else"] }, 0);
  assert.equal(mismatched?.lines[0].spans, undefined);
});

test("a full-slide source asks OBS for the sermon scene during a sermon, the other otherwise, and nothing before Present", () => {
  const settings = { ...createSlideSourceScreen("Slide").slide!, scenes: { enabled: true, sermon: "Sermon", other: " " } };
  assert.equal(obsSceneFor(settings, "sermon", true), "Sermon");
  assert.equal(obsSceneFor(settings, "song", true), null, "a blank scene name switches nothing");
  assert.equal(obsSceneFor({ ...settings, scenes: { ...settings.scenes, other: "Worship" } }, "bible", true), "Worship");
  assert.equal(obsSceneFor(settings, "sermon", false), null);
  assert.equal(obsSceneFor(createSlideSourceScreen("Slide").slide!, "sermon", true), null, "off by default");
});

test("a full-slide source's frame moves and resizes on the stream, snapping to its edges and middle", () => {
  const rightHalf = createSlideSourceScreen("Slide").slide!.frame;
  assert.deepEqual(rightHalf, { x: 50, y: 25, w: 50 });
  assert.deepEqual(moveSlideFrame(rightHalf, -30, 0), { x: 20, y: 25, w: 50 });
  assert.deepEqual(moveSlideFrame(rightHalf, -48.5, 1.5), { x: 0, y: 25, w: 50 }, "snaps to the left edge and the middle");
  assert.deepEqual(moveSlideFrame(rightHalf, 20, 80), { x: 50, y: 50, w: 50 }, "stays on the stream");
  assert.deepEqual(resizeSlideFrame({ x: 0, y: 0, w: 40 }, 9), { x: 0, y: 0, w: 50 }, "snaps to half size");
  assert.deepEqual(resizeSlideFrame(rightHalf, 40), rightHalf, "never grows past the stream's edge");
  assert.equal(resizeSlideFrame({ x: 0, y: 0, w: 40 }, -60).w, 15);
  assert.equal(slideFrameStyle({ x: 0, y: 0, w: 100 }), undefined);
  assert.equal(slideFrameStyle(rightHalf)?.transform, "translate(50%, 25%) scale(0.5)");
});
