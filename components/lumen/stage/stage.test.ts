import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createOverlayScreen, createStageScreen, defaultElement, migrateStageScreens, moveSlideFrame, resizeSlideFrame, slideFrameStyle, moveElement, OVERLAY_ELEMENT_KINDS, OVERLAY_PRESETS, overlayContentOf, resizeElement, STAGE_PRESETS,
} from "./stageLayout.ts";
import { buildStageState, nextEntryTitle } from "./stageSnapshot.ts";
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
    for (const content of ["song", "bible"] as const) {
      const shown = elements.filter((element) => [null, content as string].includes(overlayContentOf(element.kind)));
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

test("a livestream source asks OBS for the sermon scene during a sermon, the other otherwise, and nothing before Present", () => {
  const settings = { ...createOverlayScreen("Livestream").slide!, scenes: { enabled: true, sermon: "Sermon", other: " " } };
  assert.equal(obsSceneFor(settings, "sermon", true), "Sermon");
  assert.equal(obsSceneFor(settings, "song", true), null, "a blank scene name switches nothing");
  assert.equal(obsSceneFor({ ...settings, scenes: { ...settings.scenes, other: "Worship" } }, "bible", true), "Worship");
  assert.equal(obsSceneFor(settings, "sermon", false), null);
  assert.equal(obsSceneFor(createOverlayScreen("Livestream").slide!, "sermon", true), null, "off by default");
});

test("a livestream source's slide frame moves and resizes on the stream, snapping to its edges and middle", () => {
  const rightHalf = createOverlayScreen("Livestream").slide!.frame;
  assert.deepEqual(rightHalf, { x: 50, y: 25, w: 50 });
  assert.deepEqual(moveSlideFrame(rightHalf, -30, 0), { x: 20, y: 25, w: 50 });
  assert.deepEqual(moveSlideFrame(rightHalf, -48.5, 1.5), { x: 0, y: 25, w: 50 }, "snaps to the left edge and the middle");
  assert.deepEqual(moveSlideFrame(rightHalf, 20, 80), { x: 50, y: 50, w: 50 }, "stays on the stream");
  assert.deepEqual(resizeSlideFrame({ x: 0, y: 0, w: 40 }, 9, 0), { x: 0, y: 0, w: 50 }, "snaps to half size");
  assert.deepEqual(resizeSlideFrame(rightHalf, 40, 0), rightHalf, "never grows past the stream's edge");
  assert.equal(resizeSlideFrame({ x: 0, y: 0, w: 40 }, -60, 0).w, 15);
  assert.equal(slideFrameStyle({ x: 0, y: 0, w: 100 }), undefined);
  assert.equal(slideFrameStyle(rightHalf)?.transform, "translate(50%, 25%) scale(0.5)");
});

test("an older full-slide source becomes a livestream source with no word pieces, keeping its slide settings", () => {
  const frame = { x: 0, y: 10, w: 60 };
  const legacy = { ...createStageScreen("Old slide"), kind: "slide", slide: { ...createOverlayScreen("x").slide!, frame } };
  const [migrated, stage] = migrateStageScreens([legacy as never, createStageScreen("Band")]);
  assert.equal(migrated.kind, "overlay");
  assert.deepEqual(migrated.elements, []);
  assert.deepEqual(migrated.slide?.frame, frame);
  assert.ok(migrated.overlay, "gets overlay settings for its words");
  assert.equal(stage.kind, undefined);
});

test("a livestream source loses its old sermon word pieces and an unknown slide setting", () => {
  const source = createOverlayScreen("Livestream");
  const older = {
    ...source,
    elements: [...source.elements, { ...source.elements[0], kind: "sermonText" }, { ...source.elements[0], kind: "sermonTitle" }],
    slide: { ...source.slide!, content: "all" },
  };
  const [migrated] = migrateStageScreens([older as never]);
  assert.deepEqual(migrated.elements.map((element) => element.kind), source.elements.map((element) => element.kind));
  assert.equal(migrated.slide?.content, "sermons");
  assert.equal(migrateStageScreens([source])[0], source, "an up-to-date source is kept as it is");
});

test("a box or the slide resizes from any corner, keeping the opposite corner still", () => {
  const element = { ...defaultElement("clock"), x: 20, y: 20, w: 30, h: 20 };
  assert.deepEqual(pick(resizeElement(element, -10, -5, "topLeft")), { x: 10, y: 15, w: 40, h: 25 });
  assert.deepEqual(pick(resizeElement(element, 10, -5, "topRight")), { x: 20, y: 15, w: 40, h: 25 });
  assert.deepEqual(pick(resizeElement(element, -50, 5, "bottomLeft")), { x: 0, y: 20, w: 50, h: 25 }, "stays on the canvas");
  assert.deepEqual(pick(resizeElement(element, 40, 0, "topLeft")), { x: 46, y: 20, w: 4, h: 20 }, "keeps its smallest size");

  const frame = { x: 40, y: 20, w: 40 };
  assert.deepEqual(resizeSlideFrame(frame, -10, 0, "topLeft"), { x: 30, y: 10, w: 50 }, "grows up and left, snapping to half size");
  assert.deepEqual(resizeSlideFrame(frame, 0, 15, "bottomLeft"), { x: 25, y: 20, w: 55 });
  assert.deepEqual(resizeSlideFrame(frame, -60, 0, "topLeft"), { x: 20, y: 0, w: 60 }, "never grows past the stream's edge");
});

function pick({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return { x, y, w, h };
}
