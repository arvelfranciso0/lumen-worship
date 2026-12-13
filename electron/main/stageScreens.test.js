const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createStageHub, sanitizeScreens } = require("./stageScreens.js");

const KEY = "0123456789abcdef0123456789abcdef";
const screen = (overrides = {}) => ({
  id: "abc123", key: KEY, name: "Band", background: "#000000",
  elements: [{ kind: "currentLyrics", x: 3, y: 10, w: 94, h: 50, fontSize: 9, align: "left", color: "#ffffff", chords: true }],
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

function makeHub() {
  return createStageHub({
    pageHeaders: {},
    sendJson: (response, status, body) => { response.writeHead(status); response.end(JSON.stringify(body)); },
    writeEvent: (client, eventName, data) => client.events.push({ eventName, data }),
    onClientsChanged: () => {},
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
