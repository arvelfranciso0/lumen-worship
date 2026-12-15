const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createStageHub, isLoopbackOrigin, sanitizeScreens } = require("./stageScreens.js");

const KEY = "0123456789abcdef0123456789abcdef";
const screen = (overrides = {}) => ({
  id: "abc123", key: KEY, name: "Band", background: "#000000",
  elements: [
    { kind: "currentLyrics", x: 3, y: 10, w: 94, h: 50, fontSize: 9, align: "left", color: "#ffffff", chords: true },
    { kind: "message", x: 51, y: 79, w: 46, h: 10, fontSize: 5, align: "center", color: "#f87171" },
  ],
  ...overrides,
});

// A fake SSE response that records the events written to it.
function fakeResponse() {
  const response = new EventEmitter();
  response.events = [];
  response.ended = false;
  response.writeHead = (status) => { response.status = status; };
  response.write = () => {};
  response.end = (body) => { response.ended = true; response.body = body; };
  return response;
}

function makeHub(mediaOrigin = () => null) {
  return createStageHub({
    pageHeaders: {},
    sendJson: (response, status, body) => { response.writeHead(status); response.end(JSON.stringify(body)); },
    writeEvent: (client, eventName, data) => client.events.push({ eventName, data }),
    onClientsChanged: () => {},
    mediaOrigin,
  });
}

const eventsUrl = (id, key) => new URL(`http://x/stage/events?id=${id}&key=${key}`);

test("sanitizing drops bad screens, unknown pieces and duplicate pieces, and clamps numbers", () => {
  const [clean, ...rest] = sanitizeScreens([
    screen({
      name: "  ", background: "red",
      elements: [
        { kind: "clock", x: -5, y: 200, w: 0, h: 10, fontSize: 99, align: "middle", color: "javascript:" },
        { kind: "clock", x: 1, y: 1, w: 10, h: 10 },
        { kind: "script", x: 1, y: 1, w: 10, h: 10 },
      ],
    }),
    screen({ id: "NOT-HEX" }),
    screen({ id: "def456", key: "short" }),
  ]);
  assert.equal(rest.length, 0);
  assert.equal(clean.name, "Stage screen");
  assert.equal(clean.background, "#000000");
  assert.deepEqual(clean.elements, [
    { kind: "clock", x: 0, y: 100, w: 1, h: 10, fontSize: 30, align: "left", color: "#ffffff", chords: false },
  ]);
});

test("a stage page needs the right key and gets the layout and last state", () => {
  const hub = makeHub();
  hub.setScreens([screen()]);
  hub.pushState({ message: "hello" });

  const refused = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", "f".repeat(32)), "/stage/events", refused);
  assert.equal(refused.status, 401);

  const client = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", client);
  assert.equal(client.status, 200);
  assert.deepEqual(client.events.map((event) => event.eventName), ["layout", "state"]);
  assert.equal(client.events[0].data.name, "Band");
  assert.equal(hub.connectedCounts().abc123, 1);

  hub.pushState({ message: "again" });
  assert.equal(client.events.at(-1).eventName, "state");
  assert.equal(client.events.at(-1).data.message, "again");
  assert.ok(Math.abs(client.events.at(-1).data.serverNow - Date.now()) < 1000);
});

test("layout edits reach open pages; deleting or re-keying a screen closes them", () => {
  const hub = makeHub();
  hub.setScreens([screen()]);
  const client = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", client);

  hub.setScreens([screen({ name: "Renamed" })]);
  assert.equal(client.events.at(-1).data.name, "Renamed");

  hub.setScreens([screen({ key: "f".repeat(32) })]);
  assert.deepEqual(client.events.at(-1), { eventName: "ended", data: { reason: "removed" } });
  assert.equal(client.ended, true);
  assert.equal(hub.connectedCounts().abc123, 0);
});

test("stopping Wi-Fi closes only network pages; windows on this computer are not counted as devices", () => {
  const hub = makeHub();
  hub.setScreens([screen()]);
  const localClient = fakeResponse();
  const networkClient = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", localClient, { local: true });
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", networkClient);
  assert.equal(hub.connectedCounts().abc123, 1);

  hub.closeAll("stopped", { networkOnly: true });
  assert.equal(networkClient.ended, true);
  assert.equal(localClient.ended, false);
  hub.pushState({ message: "still here" });
  assert.equal(localClient.events.at(-1).eventName, "state");
  assert.equal(localClient.events.at(-1).data.message, "still here");

  hub.closeAll("stopped");
  assert.equal(localClient.ended, true);
});

test("only GET stage routes are handled", () => {
  const hub = makeHub();
  assert.equal(hub.handleRequest({ method: "POST" }, eventsUrl("a", "b"), "/stage/events", fakeResponse()), false);
  assert.equal(hub.handleRequest({ method: "GET" }, new URL("http://x/stage/other"), "/stage/other", fakeResponse()), false);
});

test("only pages whose layout changed are told, and only list changes are announced", () => {
  let announcements = 0;
  const hub = createStageHub({
    pageHeaders: {}, sendJson: () => {},
    writeEvent: (client, eventName, data) => client.events.push({ eventName, data }),
    onClientsChanged: () => { announcements += 1; },
  });
  const second = screen({ id: "def456", name: "Choir" });
  hub.setScreens([screen(), second]);
  const firstPage = fakeResponse();
  const secondPage = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", firstPage);
  hub.handleRequest({ method: "GET" }, eventsUrl("def456", KEY), "/stage/events", secondPage);
  firstPage.events.length = 0;
  secondPage.events.length = 0;
  announcements = 0;

  hub.setScreens([screen({ background: "#112233" }), second]);
  assert.deepEqual(firstPage.events.map((entry) => entry.eventName), ["layout"]);
  assert.equal(secondPage.events.length, 0);
  assert.equal(announcements, 0);

  hub.setScreens([second]);
  assert.equal(announcements, 1);
});

test("one page over the limit replaces the oldest, which is told why", () => {
  const hub = makeHub();
  hub.setScreens([screen()]);
  const open = () => {
    const client = fakeResponse();
    hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", client);
    return client;
  };
  const clients = Array.from({ length: 24 }, open);
  assert.equal(clients.some((client) => client.ended), false);

  const extra = open();
  assert.equal(clients[0].ended, true);
  assert.deepEqual(clients[0].events.at(-1), { eventName: "ended", data: { reason: "replaced" } });
  assert.equal(clients.slice(1).some((client) => client.ended), false);
  assert.equal(extra.ended, false);
  assert.equal(hub.connectedCounts().abc123, 24);
});

test("a screen is sent only what its pieces show", () => {
  const hub = makeHub();
  const lyricsOnly = [{ kind: "currentLyrics", x: 3, y: 10, w: 94, h: 50, fontSize: 9, align: "left", color: "#ffffff", chords: false }];
  hub.setScreens([screen({ elements: lyricsOnly })]);
  const line = { text: "Amazing grace", chords: [{ at: 0, chord: "G" }] };
  const full = {
    current: { label: "Verse 1", lines: [line] }, next: { label: "Chorus", lines: [line] },
    songTitle: "Amazing Grace", songKey: "G", nextSong: "Next", notes: "Drums build", message: "Repeat", timer: { endsAt: null, remainingMs: 0 },
  };
  hub.pushState(full);
  const client = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", client);
  const sent = client.events.at(-1).data;
  assert.deepEqual(sent.current, { label: "Verse 1", lines: [{ text: "Amazing grace", chords: [] }] });
  assert.equal(sent.next, null);
  assert.deepEqual([sent.songTitle, sent.songKey, sent.nextSong, sent.notes, sent.message], ["", "", "", "", ""]);
  assert.deepEqual(sent.timer, full.timer);

  const everything = ["currentLyrics", "nextLyrics", "songInfo", "nextSong", "notes", "message"]
    .map((kind) => ({ kind, x: 1, y: 1, w: 10, h: 10, fontSize: 4, align: "left", color: "#ffffff", chords: true }));
  hub.setScreens([screen({ elements: everything })]);
  const { serverNow, ...resent } = client.events.at(-1).data;
  assert.equal(client.events.at(-1).eventName, "state");
  assert.equal(typeof serverNow, "number");
  assert.deepEqual(resent, full);
});

const overlayScreen = (overrides = {}) => screen({
  id: "0e0e0e", kind: "overlay", name: "Livestream",
  overlay: { font: "serif", shadow: true, outline: true, fadeMs: 300 },
  elements: [
    { kind: "currentLyrics", x: 8, y: 76, w: 84, h: 18, fontSize: 5.5, align: "center", color: "#ffffff", chords: true, box: { color: "#000000", opacity: 0.6 } },
    { kind: "songInfo", x: 8, y: 70, w: 40, h: 5, fontSize: 3, align: "left", color: "#ffffff", box: { color: "red", opacity: 1 } },
    { kind: "notes", x: 3, y: 80, w: 46, h: 8, fontSize: 3.5, align: "left", color: "#60a5fa" },
    { kind: "verse", x: 8, y: 76, w: 84, h: 18, fontSize: 5, align: "center", color: "#ffffff" },
  ],
  ...overrides,
});

const LIVE = {
  current: { label: "Verse 1", lines: [{ text: "Amazing grace", chords: [{ at: 0, chord: "G" }] }] },
  next: { label: "Chorus", lines: [] },
  songTitle: "Amazing Grace", songKey: "G", nextSong: "Next", notes: "Drums build", message: "Repeat",
  timer: { endsAt: null, remainingMs: 0 }, hidden: false, contentKind: "song",
};

function openOverlay(hub, state, overrides) {
  hub.setScreens([overlayScreen(overrides)]);
  hub.pushState(state);
  const client = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("0e0e0e", KEY), "/stage/events", client, { local: true });
  return client;
}

test("an overlay keeps only stream-safe pieces, without chords, and its settings", () => {
  const [clean] = sanitizeScreens([overlayScreen({ overlay: { font: "comic", fadeMs: 99999 } })]);
  assert.equal(clean.kind, "overlay");
  assert.deepEqual(clean.overlay, { font: "sans", shadow: true, outline: false, fadeMs: 2000 });
  assert.deepEqual(clean.elements.map((element) => element.kind), ["currentLyrics", "songInfo", "verse"]);
  assert.equal(clean.elements[0].chords, false);
  assert.deepEqual(clean.elements[0].box, { color: "#000000", opacity: 0.6 });
  assert.equal("box" in clean.elements[1], false);
  assert.equal(sanitizeScreens([screen()])[0].kind, undefined);
  const stage = sanitizeScreens([screen({ elements: [{ kind: "verse", x: 1, y: 1, w: 10, h: 10 }] })])[0];
  assert.deepEqual(stage.elements, []);
});

test("an overlay is sent the words and title only, and nothing while hidden or blanked", () => {
  const sent = openOverlay(makeHub(), LIVE).events;
  assert.equal(sent[0].data.kind, "overlay");
  assert.deepEqual(sent.at(-1).data, {
    current: { label: "Verse 1", lines: [{ text: "Amazing grace", chords: [] }] }, songTitle: "Amazing Grace", contentKind: "song", hidden: false,
  });

  const verse = { ...LIVE, contentKind: "bible", songTitle: "John 3:16" };
  assert.equal(openOverlay(makeHub(), verse).events.at(-1).data.contentKind, "bible");
  assert.equal(openOverlay(makeHub(), verse).events.at(-1).data.songTitle, "", "no reference piece");
  const withoutVerse = openOverlay(makeHub(), verse, { elements: overlayScreen().elements.filter((element) => element.kind !== "verse") });
  assert.equal(withoutVerse.events.at(-1).data.current, null);

  const empty = { current: null, songTitle: "", contentKind: "song", hidden: true };
  assert.deepEqual(openOverlay(makeHub(), { ...LIVE, hidden: true }).events.at(-1).data, empty);
  assert.deepEqual(openOverlay(makeHub(), LIVE, { blanked: true }).events.at(-1).data, empty);
  const sermonWithoutPieces = openOverlay(makeHub(), { ...LIVE, contentKind: "sermon" }).events.at(-1).data;
  assert.deepEqual([sermonWithoutPieces.current, sermonWithoutPieces.songTitle], [null, ""]);
});

test("OBS on this computer counts as connected to an overlay", () => {
  const hub = makeHub();
  openOverlay(hub, LIVE);
  assert.equal(hub.connectedCounts()["0e0e0e"], 1);
  assert.equal(hub.hasObsSources(), true);
  hub.setScreens([screen()]);
  assert.equal(hub.hasObsSources(), false);
});

test("sermon words go to the sermon pieces, keeping the slide's colors only where the piece asks for them", () => {
  const coloredLine = { text: "Grace wins", chords: [], spans: [{ text: "Grace ", color: "#facc15" }, { text: "wins", color: "#fff" }] };
  const sermon = { ...LIVE, contentKind: "sermon", songTitle: "Sunday", current: { label: "1", lines: [coloredLine] } };
  const sermonPieces = (slideColors) => [
    { kind: "sermonText", x: 8, y: 76, w: 84, h: 18, fontSize: 5, align: "center", color: "#ffffff", slideColors },
    { kind: "sermonTitle", x: 8, y: 70, w: 40, h: 5, fontSize: 3, align: "left", color: "#ffffff" },
  ];

  const kept = openOverlay(makeHub(), sermon, { elements: sermonPieces(true) }).events.at(-1).data;
  assert.equal(kept.contentKind, "sermon");
  assert.equal(kept.songTitle, "Sunday");
  assert.deepEqual(kept.current.lines, [coloredLine]);

  const plain = openOverlay(makeHub(), sermon, { elements: sermonPieces(false) }).events.at(-1).data;
  assert.deepEqual(plain.current.lines, [{ text: "Grace wins", chords: [] }]);

  const badColor = { ...sermon, current: { label: "1", lines: [{ ...coloredLine, spans: [{ text: "Grace wins", color: "red;x" }] }] } };
  assert.equal(openOverlay(makeHub(), badColor, { elements: sermonPieces(true) }).events.at(-1).data.current.lines[0].spans, undefined);

  const [stage] = sanitizeScreens([screen({ elements: [{ kind: "currentLyrics", x: 1, y: 1, w: 10, h: 10, slideColors: true }] })]);
  assert.equal("slideColors" in stage.elements[0], false);
  const hub = makeHub();
  hub.setScreens([screen()]);
  hub.pushState(sermon);
  const stagePage = fakeResponse();
  hub.handleRequest({ method: "GET" }, eventsUrl("abc123", KEY), "/stage/events", stagePage);
  assert.equal(stagePage.events.at(-1).data.current.lines[0].spans, undefined);
});

const slideScreen = (overrides = {}) => ({ kind: "slide", id: "5e5e5e", key: KEY, name: "Slide", background: "#000000", elements: [], ...overrides });
const OUTPUT = {
  slideKey: "sermon-1", look: { id: "bg", url: "lumen-media://local/hill.mp4" },
  imageUrls: { pic: { url: "lumen-media://local/photo%201.png", video: false } },
};
const ORIGIN = "http://127.0.0.1:4870";

function openSlide(hub, state, overrides, headers = { origin: "http://localhost:3000" }) {
  hub.setScreens([slideScreen(overrides)]);
  hub.pushState(state);
  hub.pushOutput(OUTPUT);
  const client = fakeResponse();
  client.writeHead = (status, responseHeaders) => { client.status = status; client.headers = responseHeaders; };
  hub.handleRequest({ method: "GET", headers }, eventsUrl("5e5e5e", KEY), "/stage/events", client, { local: true });
  return client;
}

const slideEvents = (client) => client.events.filter((event) => event.eventName === "slide").map((event) => event.data);

test("a full-slide source keeps its settings, with defaults, trimmed scene names and no pieces", () => {
  const [clean] = sanitizeScreens([slideScreen({
    elements: [{ kind: "clock", x: 1, y: 1, w: 10, h: 10 }],
    slide: { content: "everything", background: false, sound: "yes", scenes: { enabled: true, sermon: "  Preaching  ", other: "x".repeat(80) } },
  })]);
  assert.equal(clean.kind, "slide");
  assert.deepEqual(clean.elements, []);
  assert.deepEqual(clean.slide, {
    content: "sermons", frame: { x: 50, y: 25, w: 50 }, background: false, sound: false, scenes: { enabled: true, sermon: "Preaching", other: "x".repeat(60) },
  });
  assert.deepEqual(sanitizeScreens([slideScreen()])[0].slide.scenes, { enabled: false, sermon: "Sermon", other: "Worship" });
  assert.deepEqual(sanitizeScreens([slideScreen({ slide: { frame: { x: 0, y: 30, w: 40 } } })])[0].slide.frame, { x: 0, y: 30, w: 40 });
  assert.deepEqual(sanitizeScreens([slideScreen({ slide: { frame: { x: 90, y: -5, w: 5 } } })])[0].slide.frame, { x: 85, y: 0, w: 15 });
});

test("a full-slide source gets the slide with its media served by Lumen, only while a sermon is presented", () => {
  const sermon = { ...LIVE, contentKind: "sermon", presenting: true };
  const [shown] = slideEvents(openSlide(makeHub(() => ORIGIN), sermon));
  const query = "?id=5e5e5e&key=" + KEY;
  assert.equal(shown.output.look.url, ORIGIN + "/media/hill.mp4" + query);
  assert.equal(shown.output.imageUrls.pic.url, ORIGIN + "/media/photo%201.png" + query);
  assert.deepEqual([shown.contentKind, shown.presenting], ["sermon", true]);

  assert.equal(slideEvents(openSlide(makeHub(() => ORIGIN), { ...sermon, contentKind: "song" }))[0].output, null, "sermons only");
  const everySlide = openSlide(makeHub(() => ORIGIN), { ...sermon, contentKind: "song" }, { slide: { content: "all" } });
  assert.notEqual(slideEvents(everySlide)[0].output, null);
  assert.equal(slideEvents(openSlide(makeHub(() => ORIGIN), { ...sermon, presenting: false }))[0].output, null);
  assert.equal(slideEvents(openSlide(makeHub(() => ORIGIN), { ...sermon, hidden: true }))[0].output, null, "Blank or Black");
  assert.equal(slideEvents(openSlide(makeHub(() => ORIGIN), sermon, { blanked: true }))[0].output, null, "hidden from the stream");
  assert.equal(slideEvents(openSlide(makeHub(), sermon))[0].output, null, "no local server yet");
});

test("a full-slide source is told of new slides once, and of the operator's video commands", () => {
  const hub = makeHub(() => ORIGIN);
  const client = openSlide(hub, { ...LIVE, contentKind: "sermon", presenting: true });
  hub.pushOutput(OUTPUT);
  assert.equal(slideEvents(client).length, 1, "the same slide is not sent again");
  hub.pushOutput({ ...OUTPUT, slideKey: "sermon-2" });
  assert.equal(slideEvents(client).at(-1).output.slideKey, "sermon-2");
  hub.pushVideo({ action: "pause" });
  assert.deepEqual(client.events.at(-1), { eventName: "video", data: { action: "pause" } });
});

test("a full-slide source is for this computer only, and its stream allows only Lumen's own pages", () => {
  const hub = makeHub(() => ORIGIN);
  hub.setScreens([slideScreen()]);
  const fromNetwork = fakeResponse();
  hub.handleRequest({ method: "GET", headers: {} }, eventsUrl("5e5e5e", KEY), "/stage/events", fromNetwork);
  assert.equal(fromNetwork.status, 401);

  assert.equal(openSlide(makeHub(), LIVE).headers["Access-Control-Allow-Origin"], "http://localhost:3000");
  assert.equal(openSlide(makeHub(), LIVE, {}, { origin: "http://evil.example" }).headers["Access-Control-Allow-Origin"], undefined);
  assert.equal(isLoopbackOrigin("http://127.0.0.1:51234"), true);
  assert.equal(isLoopbackOrigin("http://127.0.0.1.evil.example"), false);

  assert.equal(hub.slideKeyMatches("5e5e5e", KEY), true);
  assert.equal(hub.slideKeyMatches("5e5e5e", "f".repeat(32)), false);
  hub.setScreens([screen()]);
  assert.equal(hub.slideKeyMatches("abc123", KEY), false, "stage screen keys open no media");
});
