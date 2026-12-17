const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { createRemoteServer } = require("./remoteServer.js");

const SCREEN = { id: "abc123", key: "0123456789abcdef0123456789abcdef", name: "Band", background: "#000000", elements: [] };

function makeServer() {
  const sent = [];
  const operatorWindow = { isDestroyed: () => false, webContents: { send: (channel, payload) => sent.push({ channel, payload }) } };
  return { server: createRemoteServer({ getOperatorWindow: () => operatorWindow }), sent };
}

// Sends a raw request line and resolves with the response's status line.
function rawRequest(port, requestLine) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => socket.write(requestLine + "\r\nHost: x\r\nConnection: close\r\n\r\n"));
    socket.once("data", (chunk) => { resolve(String(chunk).split("\r\n")[0]); socket.destroy(); });
    socket.once("error", reject);
  });
}

test("a malformed request URL is refused instead of throwing", async () => {
  const { server } = makeServer();
  server.setStageScreens([SCREEN]);
  const { port } = new URL(await server.stageLocalUrl(SCREEN.id));
  try {
    assert.match(await rawRequest(Number(port), "GET // HTTP/1.1"), /400/);
    assert.match(await rawRequest(Number(port), "GET /stage HTTP/1.1"), /200/);
  } finally {
    await server.shutdown();
  }
});

test("a livestream source starts the local server on a fixed port, with an address for OBS", async () => {
  const { server } = makeServer();
  try {
    server.setStageScreens([{ ...SCREEN, kind: "overlay" }]);
    const url = new URL(await server.stageLocalUrl(SCREEN.id));
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/slide");
    assert.equal(url.searchParams.get("id"), SCREEN.id);
    // Another program may hold the fixed ports; then any free port is used.
    assert.ok(Number(url.port) > 0);
    assert.match(await rawRequest(Number(url.port), "GET /stage?overlay HTTP/1.1"), /200/);
  } finally {
    await server.shutdown();
  }
});

// A server whose livestream source serves media from a temporary folder, with a file just outside it.
function makeSlideServer() {
  const parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-slide-"));
  const mediaDir = path.join(parentDir, "backgrounds");
  fs.mkdirSync(mediaDir);
  fs.writeFileSync(path.join(mediaDir, "clip one.mp4"), "0123456789");
  fs.writeFileSync(path.join(parentDir, "secret.txt"), "private");
  const operatorWindow = { isDestroyed: () => false, webContents: { send: () => {} } };
  const server = createRemoteServer({
    getOperatorWindow: () => operatorWindow, mediaDir,
    resolveAppUrl: async (query) => "http://localhost:3000/?" + query,
  });
  server.setStageScreens([{ ...SCREEN, kind: "overlay" }]);
  const cleanUp = async () => {
    await server.shutdown();
    fs.rmSync(parentDir, { recursive: true, force: true });
  };
  return { server, cleanUp };
}

test("a livestream source's address on this computer sends OBS on to Lumen's own page, with its key and the local port", async () => {
  const { server, cleanUp } = makeSlideServer();
  try {
    const url = new URL(await server.stageLocalUrl(SCREEN.id));
    assert.equal(url.pathname, "/slide");
    assert.equal(url.searchParams.get("key"), SCREEN.key);
    const redirect = await fetch(url, { redirect: "manual" });
    assert.equal(redirect.status, 302);
    const target = new URL(redirect.headers.get("location"));
    assert.equal(target.origin, "http://localhost:3000");
    assert.deepEqual(
      [target.searchParams.get("slide"), target.searchParams.get("id"), target.searchParams.get("key"), target.searchParams.get("port")],
      ["1", SCREEN.id, SCREEN.key, url.port],
    );
    url.searchParams.set("key", "f".repeat(32));
    assert.equal((await fetch(url, { redirect: "manual" })).status, 401);
  } finally {
    await cleanUp();
  }
});

test("a livestream source's media needs its key, plays in byte ranges and stays inside the media folder", async () => {
  const { server, cleanUp } = makeSlideServer();
  try {
    const { origin } = new URL(await server.stageLocalUrl(SCREEN.id));
    const query = "?id=" + SCREEN.id + "&key=" + SCREEN.key;
    const whole = await fetch(origin + "/media/clip%20one.mp4" + query);
    assert.equal(whole.status, 200);
    assert.equal(whole.headers.get("content-type"), "video/mp4");
    assert.equal(whole.headers.get("access-control-allow-origin"), "*");
    assert.equal(await whole.text(), "0123456789");
    const part = await fetch(origin + "/media/clip%20one.mp4" + query, { headers: { Range: "bytes=2-4" } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-range"), "bytes 2-4/10");
    assert.equal(await part.text(), "234");

    assert.equal((await fetch(origin + "/media/clip%20one.mp4?id=" + SCREEN.id + "&key=" + "f".repeat(32))).status, 403);
    assert.equal((await fetch(origin + "/media/%2E%2E%2Fsecret.txt" + query)).status, 403);
    assert.equal((await fetch(origin + "/media/missing.mp4" + query)).status, 404);
  } finally {
    await cleanUp();
  }
});

test("status changes made together reach the operator as one up-to-date message", async () => {
  const { server, sent } = makeServer();
  server.setStageScreens([SCREEN]);
  server.setStageScreens([SCREEN, { ...SCREEN, id: "def456" }]);
  await server.setAddress(null);
  const statuses = sent.filter((entry) => entry.channel === "remote:status");
  assert.equal(statuses.length, 1);
  assert.deepEqual(statuses[0].payload.stageScreens.map((entry) => entry.id), ["abc123", "def456"]);
});

// Starts the Wi-Fi server with one claimed phone and returns what a phone needs to call it.
async function startWithPhone(permissions, extra = {}) {
  const sent = [];
  const inks = [];
  const operatorWindow = { isDestroyed: () => false, webContents: { send: (channel, payload) => sent.push({ channel, payload }) } };
  const server = createRemoteServer({ getOperatorWindow: () => operatorWindow, sendInk: (ink) => inks.push(ink), ...extra });
  const status = await server.start();
  const pairing = await server.createPairing({ label: "Pastor", permissions });
  const key = pairing.url ? new URL(pairing.url).hash.slice(1) : null;
  const base = "http://127.0.0.1:" + status.port;
  // Sends the key and token as headers too, as the phone page does.
  const post = async (path, body, { withHeaders = true } = {}) => {
    const headers = { "Content-Type": "application/json" };
    if (withHeaders && body.key) headers["X-Lumen-Key"] = body.key;
    if (withHeaders && body.token) headers["X-Lumen-Token"] = body.token;
    const response = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  const operatorEvent = { sender: operatorWindow.webContents };
  return { server, key, post, inks, operatorEvent, base };
}

test("a phone with Draw puts its pen on the slide on screen, and the drawing goes when the slide changes", async (context) => {
  const phone = await startWithPhone(["slides", "screen", "draw"]);
  try {
    if (!phone.key) return context.skip("no network address to pair on");
    const { token } = (await phone.post("/remote/claim", { key: phone.key })).body;
    phone.server.pushState(phone.operatorEvent, { slideKey: "songs|sermon-a|0", current: null, next: null });
    const stroke = { color: "#ef4444", width: 6, points: [0, 0, 5000, 5000] };
    const stale = await phone.post("/remote/ink", { key: phone.key, token, ink: { slideKey: "songs|sermon-a|1", strokes: [stroke] } });
    assert.equal(stale.status, 409);
    const drawn = await phone.post("/remote/ink", { key: phone.key, token, ink: { slideKey: "songs|sermon-a|0", strokes: [stroke] } });
    assert.equal(drawn.status, 200);
    assert.deepEqual(phone.inks.at(-1).strokes, [stroke]);
    const badColor = await phone.post("/remote/ink", { key: phone.key, token, ink: { slideKey: "songs|sermon-a|0", strokes: [{ ...stroke, color: "red" }] } });
    assert.equal(badColor.status, 400);
    phone.server.pushState(phone.operatorEvent, { slideKey: "songs|sermon-a|1", current: null, next: null });
    assert.deepEqual(phone.inks.at(-1), { slideKey: "songs|sermon-a|0", strokes: [] });
  } finally {
    await phone.server.shutdown();
  }
});

test("a large post without the pairing's key and token in its headers is refused before its body is read", async (context) => {
  const phone = await startWithPhone(["slides", "screen", "draw"]);
  try {
    if (!phone.key) return context.skip("no network address to pair on");
    const { token } = (await phone.post("/remote/claim", { key: phone.key })).body;
    phone.server.pushState(phone.operatorEvent, { slideKey: "k", current: null, next: null });
    const refused = await phone.post("/remote/ink", { key: phone.key, token, ink: { slideKey: "k", strokes: [] } }, { withHeaders: false });
    assert.equal(refused.status, 401);
    assert.equal(phone.inks.length, 0);
  } finally {
    await phone.server.shutdown();
  }
});

test("a phone without Draw can't draw", async (context) => {
  const phone = await startWithPhone(["slides", "screen"]);
  try {
    if (!phone.key) return context.skip("no network address to pair on");
    const { token } = (await phone.post("/remote/claim", { key: phone.key })).body;
    phone.server.pushState(phone.operatorEvent, { slideKey: "k", current: null, next: null });
    const refused = await phone.post("/remote/ink", { key: phone.key, token, ink: { slideKey: "k", strokes: [] } });
    assert.equal(refused.status, 403);
    assert.equal(phone.inks.length, 0);
  } finally {
    await phone.server.shutdown();
  }
});

// Reads SSE events from a phone's stream until one named eventName arrives.
async function firstEvent(url, eventName) {
  const controller = new AbortController();
  const response = await fetch(url, { signal: controller.signal });
  const reader = response.body.getReader();
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return null;
      text += Buffer.from(value).toString();
      const match = text.match(new RegExp("event: " + eventName + "\\ndata: (.*)\\n"));
      if (match) return JSON.parse(match[1]);
    }
  } finally {
    controller.abort();
  }
}

test("speaker notes reach only phones allowed to see them", async (context) => {
  for (const [permissions, expected] of [[["slides", "screen", "notes"], "Tell the story"], [["slides", "screen"], undefined]]) {
    const phone = await startWithPhone(permissions);
    try {
      if (!phone.key) return context.skip("no network address to pair on");
      const { token } = (await phone.post("/remote/claim", { key: phone.key })).body;
      phone.server.pushState(phone.operatorEvent, { slideKey: "k", current: { label: "1", lines: [], note: "Tell the story" }, next: null });
      const state = await firstEvent(phone.base + "/remote/events?key=" + phone.key + "&token=" + token, "state");
      assert.equal(state.current.note, expected);
    } finally {
      await phone.server.shutdown();
    }
  }
});
