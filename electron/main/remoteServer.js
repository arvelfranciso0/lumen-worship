// Local-network server for the phone remote: one QR pairing per device, each with its own permissions.

const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const QRCode = require("qrcode");
const {
  sanitizePermissions, cleanCommandArgs, cleanQueryParams, checkCommand, checkQuery, cleanSongSubmission, cleanInk,
  isPrivateAddress, pickLanAddresses, secretsMatch, createSecret,
} = require("./remoteAccess.js");
const { createScreenControl } = require("./screenControl.js");
const { createStageHub } = require("./stageScreens.js");
const { cleanSdp, withLanAddress } = require("./streamSdp.js");
const { mediaContentType, parseByteRange } = require("./byteRange.js");
const { cleanVideoCommand } = require("./videoControl.js");
const { resolveWithinDir } = require("../fsSecurity.js");

const MAX_QUEUE_DESCRIPTION_LENGTH = 120;

const FIRST_PORT = 4848;
const LAST_PORT = 4858;
// The loopback server tries these first, so a livestream overlay's address stays the same in OBS.
const FIRST_LOCAL_PORT = 4870;
const LAST_LOCAL_PORT = 4879;
const MAX_BODY_BYTES = 2048;
const MAX_SONG_BODY_BYTES = 96 * 1024;
const MAX_INK_BODY_BYTES = 700 * 1024;
const MAX_STREAM_BODY_BYTES = 32 * 1024;
// When to photograph the audience screen after it changes: once it has drawn, and again after a slow transition.
const FIRST_CAPTURE_MS = 80;
const CAPTURE_EVERY_MS = 300;
// While a slide's video plays, the phones' picture keeps updating at this pace instead of settling.
const VIDEO_CAPTURE_EVERY_MS = 1000;
// Phones move a playing video's time along themselves, so reports go out only this often or on a jump.
const VIDEO_EVENT_EVERY_MS = 2000;
const VIDEO_DRIFT_SECONDS = 0.75;
// Pictures keep coming while the screen changes (transitions, animations), for at least the first and at most the second.
const MIN_CAPTURE_RUN_MS = 1500;
const MAX_CAPTURE_RUN_MS = 8000;
const MAX_INBOX_SONGS = 50;
const MAX_SONGS_PER_MINUTE = 10;
const MAX_SUBMISSIONS_SHOWN = 20;
const HEARTBEAT_MS = 15000;
const QUERY_TIMEOUT_MS = 5000;
// Lists a phone may be waiting for at once.
const MAX_QUERIES_IN_FLIGHT = 6;
// Sockets the Wi-Fi server keeps open: every phone's and stage screen's streams, with room to spare.
const MAX_CONNECTIONS = 320;
const HEADERS_TIMEOUT_MS = 10000;
const REQUEST_TIMEOUT_MS = 30000;
const MAX_PAIRINGS = 20;
const MAX_CLIENTS_PER_PAIRING = 3;

const PAGE_DIR = path.join(__dirname, "..", "remote");
const PAGE_FILES = {
  "/remote": { file: "index.html", type: "text/html; charset=utf-8" },
  "/remote/remote.js": { file: "remote.js", type: "text/javascript; charset=utf-8" },
  "/remote/remote.css": { file: "remote.css", type: "text/css; charset=utf-8" },
};

const PAGE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'",
};

// Short device name from the phone's User-Agent.
function describeDevice(userAgent) {
  const agent = String(userAgent || "");
  if (/iPhone/i.test(agent)) return "iPhone";
  if (/iPad/i.test(agent)) return "iPad";
  if (/Android/i.test(agent)) return /Mobile/i.test(agent) ? "Android phone" : "Android tablet";
  if (/Windows/i.test(agent)) return "Windows browser";
  if (/Macintosh/i.test(agent)) return "Mac browser";
  return "Browser";
}

function sendJson(response, status, body) {
  response.writeHead(status, { ...PAGE_HEADERS, "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

// Reads a JSON request body up to maxBytes; resolves null when it is too large or malformed.
function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve) => {
    // Only JSON posts are read, which a page on another site can't send without asking first.
    if (!/^application\/json\b/i.test(String(request.headers["content-type"] ?? ""))) {
      resolve(null);
      request.resume();
      return;
    }
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        resolve(null);
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { resolve(null); }
    });
    request.on("error", () => resolve(null));
  });
}

// Parses a request's URL; null when it is malformed.
function parseRequestUrl(request) {
  try { return new URL(request.url || "/", "http://lumen.local"); } catch { return null; }
}

// captureOutput resolves a JPEG of the audience screen (null when it isn't open); sendInk draws a phone's pen on it;
// requestStream answers a phone's offer for the screen as live video and stopStream ends it.
// resolveAppUrl gives the address of Lumen's own app for a query (full-slide sources open it); mediaDir holds uploaded media.
function createRemoteServer({
  getOperatorWindow, captureOutput = async () => null, sendInk = () => {}, requestStream = async () => null, stopStream = () => {},
  resolveAppUrl = async () => null, mediaDir = null,
}) {
  let server = null;
  let port = null;
  let selectedAddress = null;
  let lastState = null;
  let lastVideoStatus = null;
  let sentVideoStatus = null;
  let sentVideoAt = 0;
  // The slide the audience output has a drawing on, if any.
  let inkSlideKey = null;
  let heartbeatTimer = null;
  let nextRequestId = 1;
  const pendingQueries = new Map();
  // Queries each pairing is waiting on, by pairing id.
  const queriesInFlight = new Map();
  // submissionId → song a phone sent, waiting for the operator to accept or reject.
  const inbox = new Map();
  // pairingId → { id, key, label, permissions, sessionToken, deviceName, clients, qrDataUrl, qrForUrl }
  const pairings = new Map();
  const control = createScreenControl();
  const stage = createStageHub({
    pageHeaders: PAGE_HEADERS, sendJson, writeEvent, onClientsChanged: () => broadcastStatus(),
    mediaOrigin: () => (localServer ? "http://127.0.0.1:" + localServer.address().port : null),
  });
  // screenId → { forUrl, dataUrl }
  const stageQrCodes = new Map();
  // Loopback-only server for stage windows on this computer, independent of Wi-Fi sharing.
  let localServer = null;
  let localStarting = null;
  let localHeartbeatTimer = null;
  // The status send waiting to go out, and the most recent one.
  let pendingBroadcast = null;
  let lastBroadcast = Promise.resolve();
  // The latest picture of the audience screen for presenter views; stale when nobody was watching as it changed.
  let screenShot = { version: 0, image: null };
  let screenStale = true;
  // Pairings watching the screen as live video, which need no pictures meanwhile.
  const streamingPairings = new Set();
  let screenTimer = null;
  let captureRun = 0;

  function sendToOperator(channel, payload) {
    const operatorWindow = getOperatorWindow();
    if (operatorWindow && !operatorWindow.isDestroyed()) operatorWindow.webContents.send(channel, payload);
  }

  function lanAddresses() {
    return pickLanAddresses(os.networkInterfaces());
  }

  function currentAddress(addresses) {
    if (selectedAddress && addresses.some((entry) => entry.address === selectedAddress)) return selectedAddress;
    return addresses[0]?.address ?? null;
  }

  function pairingUrl(pairing, address) {
    if (!address || !port) return null;
    return `http://${address}:${port}/remote#${pairing.key}`;
  }

  async function describePairing(pairing, address) {
    const url = pairingUrl(pairing, address);
    if (url && pairing.qrForUrl !== url) {
      pairing.qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 280, errorCorrectionLevel: "M" });
      pairing.qrForUrl = url;
    }
    return {
      id: pairing.id,
      label: pairing.label,
      permissions: pairing.permissions,
      url,
      qrDataUrl: url ? pairing.qrDataUrl : null,
      claimed: !!pairing.sessionToken,
      paused: pairing.paused,
      connected: pairing.clients.size > 0,
      deviceName: pairing.deviceName,
    };
  }

  // A livestream overlay's address says so, so its page is transparent before it hears from Lumen.
  function stagePath(screen) {
    return `/stage${screen.kind === "overlay" ? "?overlay" : ""}#${screen.id}.${screen.key}`;
  }

  function stageUrl(screen, address) {
    return address && port ? `http://${address}:${port}${stagePath(screen)}` : null;
  }

  // On this computer an overlay opens Lumen's own page, which also shows the full slide; other computers get the words only.
  function localStagePath(screen) {
    return screen.kind === "overlay" ? `/slide?id=${screen.id}&key=${screen.key}` : stagePath(screen);
  }

  async function describeStageScreen(screenId, counts, address) {
    const screen = stage.getScreen(screenId);
    const url = stageUrl(screen, address);
    let cached = stageQrCodes.get(screenId);
    if (url && cached?.forUrl !== url) {
      cached = { forUrl: url, dataUrl: await QRCode.toDataURL(url, { margin: 1, width: 280, errorCorrectionLevel: "M" }) };
      stageQrCodes.set(screenId, cached);
    }
    return { id: screenId, url, qrDataUrl: url ? cached.dataUrl : null, connected: counts[screenId] ?? 0 };
  }

  async function getStatus() {
    const counts = stage.connectedCounts();
    const addresses = lanAddresses();
    const address = currentAddress(addresses);
    return {
      running: !!server,
      port,
      address,
      addresses,
      pairings: await Promise.all([...pairings.values()].map((pairing) => describePairing(pairing, address))),
      inbox: [...inbox.values()].map(({ id, title, artist, lyrics, fromLabel, deviceName, submittedAt }) => ({
        id, title, artist, lyrics, fromLabel, deviceName, submittedAt,
      })),
      control: controlStatus(),
      stageScreens: await Promise.all(stage.screenIds().map((screenId) => describeStageScreen(screenId, counts, address))),
    };
  }

  const labelOfPairing = (pairingId) => pairings.get(pairingId)?.label ?? "A phone that left";

  // What one phone sees about screen control: who has it, Up next, and take-over requests.
  function controlPayloadFor(pairing) {
    const owner = control.getOwner();
    const request = control.getRequest();
    const youControl = control.isPhoneOwner(pairing.id);
    return {
      owner: owner === null ? null : { label: labelOfPairing(owner.pairingId), isYou: youControl },
      idleReleaseMinutes: control.idleReleaseMinutes,
      upNext: control.getUpNext().map((item) => ({
        id: item.id, description: item.description, fromLabel: labelOfPairing(item.pairingId), mine: item.pairingId === pairing.id,
      })),
      incomingRequest: youControl && request ? { fromLabel: labelOfPairing(request.pairingId) } : null,
      requestPending: request?.pairingId === pairing.id,
    };
  }

  function controlStatus() {
    const owner = control.getOwner();
    const request = control.getRequest();
    return {
      owner: owner === null ? null : { kind: "phone", pairingId: owner.pairingId, label: labelOfPairing(owner.pairingId) },
      upNext: control.getUpNext().map((item) => ({
        id: item.id, description: item.description, fromLabel: labelOfPairing(item.pairingId), queuedAt: item.queuedAt,
      })),
      request: request ? { pairingId: request.pairingId, label: labelOfPairing(request.pairingId) } : null,
      idleReleaseMinutes: control.idleReleaseMinutes,
    };
  }

  function sendControl(pairing) {
    for (const client of pairing.clients) writeEvent(client, "control", controlPayloadFor(pairing));
  }

  // Tells every phone and the operator that screen control or Up next changed.
  function controlChanged() {
    for (const pairing of pairings.values()) sendControl(pairing);
    broadcastStatus();
  }

  // Sends a queued item live and hands the screen to the phone that queued it.
  function takeQueued(itemId) {
    const item = control.removeQueued(itemId);
    if (!item) return false;
    const fromPairing = pairings.get(item.pairingId);
    // An item whose sender has since lost the permission is dropped, not played.
    if (!fromPairing || checkCommand(item.command, fromPairing.permissions, item.args) !== "ok") return false;
    sendToOperator("remote:command", { command: item.command, args: item.args });
    if (fromPairing?.sessionToken && !fromPairing.paused) control.giveTo(item.pairingId);
    else control.releaseScreen();
    return true;
  }

  // Sends the status to the operator; calls made together share one send, and sends stay in order.
  function broadcastStatus() {
    if (!pendingBroadcast) {
      pendingBroadcast = lastBroadcast.then(() => new Promise(setImmediate)).then(async () => {
        pendingBroadcast = null;
        sendToOperator("remote:status", await getStatus());
      });
      lastBroadcast = pendingBroadcast.catch(() => {});
    }
    return pendingBroadcast;
  }

  function writeEvent(client, eventName, data) {
    client.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  // Ends every open stream for a pairing, telling the phone why.
  function closeClients(pairing, reason) {
    for (const client of pairing.clients) {
      writeEvent(client, "ended", { reason });
      client.end();
    }
    pairing.clients.clear();
    stopStream(pairing.id);
    streamingPairings.delete(pairing.id);
  }

  function accessPayload(pairing) {
    return { label: pairing.label, permissions: pairing.permissions, paused: pairing.paused };
  }

  function sendSubmissions(pairing) {
    for (const client of pairing.clients) writeEvent(client, "submissions", pairing.submissions);
  }

  function sendAccess(pairing) {
    for (const client of pairing.clients) writeEvent(client, "access", accessPayload(pairing));
  }

  function findPairingByKey(key) {
    for (const pairing of pairings.values()) {
      if (secretsMatch(key, pairing.key)) return pairing;
    }
    return null;
  }

  // Resolves the pairing for a request carrying both its key and session token.
  function authenticate(key, token) {
    const pairing = findPairingByKey(key);
    if (!pairing) return { error: "invalid", status: 401 };
    if (!pairing.sessionToken || !secretsMatch(token, pairing.sessionToken)) return { error: "session", status: 401 };
    return { pairing };
  }

  // Checks the key and token sent as headers before a large body is read, so strangers can't make Lumen read it.
  function refuseUnpaired(request, response) {
    const auth = authenticate(request.headers["x-lumen-key"], request.headers["x-lumen-token"]);
    if (!auth.error) return false;
    request.resume();
    sendJson(response, auth.status, { error: auth.error });
    return true;
  }

  function queryOperator(kind, params) {
    return new Promise((resolve, reject) => {
      const requestId = nextRequestId++;
      const timer = setTimeout(() => {
        pendingQueries.delete(requestId);
        reject(new Error("timeout"));
      }, QUERY_TIMEOUT_MS);
      pendingQueries.set(requestId, { resolve, timer });
      sendToOperator("remote:query", { requestId, kind, params });
    });
  }

  function servePage(pathname, response) {
    const page = PAGE_FILES[pathname];
    fs.readFile(path.join(PAGE_DIR, page.file), (error, data) => {
      if (error) {
        response.writeHead(500, PAGE_HEADERS);
        response.end();
        return;
      }
      response.writeHead(200, { ...PAGE_HEADERS, "Content-Type": page.type });
      response.end(data);
    });
  }

  async function handleClaim(request, response) {
    const body = await readJsonBody(request);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const pairing = findPairingByKey(body.key);
    if (!pairing) return sendJson(response, 401, { error: "invalid" });
    if (pairing.sessionToken && !secretsMatch(body.token, pairing.sessionToken)) {
      return sendJson(response, 409, { error: "in-use" });
    }
    if (!pairing.sessionToken) {
      pairing.sessionToken = createSecret();
      pairing.deviceName = describeDevice(request.headers["user-agent"]);
      pairing.submissions = [];
    }
    sendJson(response, 200, { token: pairing.sessionToken, ...accessPayload(pairing) });
    broadcastStatus();
  }

  function handleEvents(url, response) {
    const auth = authenticate(url.searchParams.get("key"), url.searchParams.get("token"));
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    const { pairing } = auth;
    if (pairing.clients.size >= MAX_CLIENTS_PER_PAIRING) {
      const oldest = pairing.clients.values().next().value;
      pairing.clients.delete(oldest);
      // Tells the replaced tab why, so it doesn't reconnect and push out another one.
      writeEvent(oldest, "ended", { reason: "replaced" });
      oldest.end();
    }
    response.writeHead(200, {
      ...PAGE_HEADERS,
      "Content-Type": "text/event-stream; charset=utf-8",
      Connection: "keep-alive",
    });
    response.write("retry: 2000\n\n");
    pairing.clients.add(response);
    writeEvent(response, "access", accessPayload(pairing));
    writeEvent(response, "submissions", pairing.submissions);
    writeEvent(response, "control", controlPayloadFor(pairing));
    if (lastState) writeEvent(response, "state", stateFor(pairing, lastState));
    if (lastVideoStatus) writeEvent(response, "video", lastVideoStatus);
    writeEvent(response, "screen", screenPayload());
    if (screenStale) refreshScreen();
    response.on("close", () => {
      pairing.clients.delete(response);
      broadcastStatus();
    });
    broadcastStatus();
  }

  async function handleCommand(request, response) {
    const body = await readJsonBody(request);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    if (auth.pairing.paused) return sendJson(response, 423, { error: "paused" });
    const verdict = checkCommand(body.command, auth.pairing.permissions, body.args);
    if (verdict === "unknown") return sendJson(response, 400, { error: "unknown-command" });
    if (verdict === "forbidden") return sendJson(response, 403, { error: "forbidden" });
    const args = cleanCommandArgs(body.command, body.args);
    if (!args) return sendJson(response, 400, { error: "bad-arguments" });
    const ownerBefore = JSON.stringify(control.getOwner());
    if (!control.claimFor(auth.pairing.id)) {
      const owner = control.getOwner();
      const ownerLabel = owner ? labelOfPairing(owner.pairingId) : "another phone";
      return sendJson(response, 409, { error: "not-in-control", ownerLabel, queueable: control.canQueue(body.command) });
    }
    sendToOperator("remote:command", { command: body.command, args });
    sendJson(response, 200, { ok: true });
    if (JSON.stringify(control.getOwner()) !== ownerBefore) controlChanged();
  }

  // Adds a play command to Up next instead of interrupting the phone that controls the screen.
  async function handleQueue(request, response) {
    const body = await readJsonBody(request);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    if (auth.pairing.paused) return sendJson(response, 423, { error: "paused" });
    const verdict = checkCommand(body.command, auth.pairing.permissions, body.args);
    if (verdict === "unknown") return sendJson(response, 400, { error: "unknown-command" });
    if (verdict === "forbidden") return sendJson(response, 403, { error: "forbidden" });
    const args = cleanCommandArgs(body.command, body.args);
    if (!args) return sendJson(response, 400, { error: "bad-arguments" });
    const description = typeof body.description === "string"
      ? body.description.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_QUEUE_DESCRIPTION_LENGTH)
      : "";
    const item = control.enqueue(auth.pairing.id, body.command, args, description || body.command);
    if (!item) return sendJson(response, 400, { error: "not-queueable" });
    sendJson(response, 200, { ok: true });
    controlChanged();
  }

  // Phone-side control actions: Done, Ask to take over, answer a request, Take or remove an Up next item.
  async function handleControl(request, response) {
    const body = await readJsonBody(request);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    const { pairing } = auth;
    if (pairing.paused && body.action !== "release") return sendJson(response, 423, { error: "paused" });
    const youControl = control.isPhoneOwner(pairing.id);
    let result = "ok";
    switch (body.action) {
      case "release":
        control.releaseBy(pairing.id);
        break;
      case "request":
        result = control.requestControl(pairing.id);
        break;
      case "answer":
        if (!youControl) return sendJson(response, 403, { error: "not-in-control" });
        control.answerRequest(body.allow === true);
        break;
      case "take":
        if (!youControl) return sendJson(response, 403, { error: "not-in-control" });
        if (!takeQueued(body.itemId)) {
          controlChanged();
          return sendJson(response, 404, { error: "gone" });
        }
        break;
      case "dismiss": {
        const item = control.getUpNext().find((entry) => entry.id === body.itemId);
        if (!item) return sendJson(response, 404, { error: "gone" });
        if (!youControl && item.pairingId !== pairing.id) return sendJson(response, 403, { error: "not-in-control" });
        control.removeQueued(item.id);
        break;
      }
      default:
        return sendJson(response, 400, { error: "unknown-action" });
    }
    sendJson(response, 200, { ok: true, result });
    controlChanged();
  }

  // Laptop-side control actions: answer take-over requests and act on Up next.
  async function operatorControl(action, itemId, allow) {
    switch (action) {
      case "answer": control.answerRequest(allow === true); break;
      case "take": takeQueued(itemId); break;
      case "dismiss": control.removeQueued(itemId); break;
      default: return getStatus();
    }
    controlChanged();
    return getStatus();
  }

  async function handleQuery(request, response) {
    const body = await readJsonBody(request);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    if (auth.pairing.paused) return sendJson(response, 423, { error: "paused" });
    const verdict = checkQuery(body.kind, auth.pairing.permissions, body.params);
    if (verdict === "unknown") return sendJson(response, 400, { error: "unknown-query" });
    if (verdict === "forbidden") return sendJson(response, 403, { error: "forbidden" });
    const params = cleanQueryParams(body.kind, body.params);
    if (!params) return sendJson(response, 400, { error: "bad-arguments" });
    const pairingId = auth.pairing.id;
    const waiting = queriesInFlight.get(pairingId) ?? 0;
    if (waiting >= MAX_QUERIES_IN_FLIGHT) return sendJson(response, 429, { error: "too-many" });
    queriesInFlight.set(pairingId, waiting + 1);
    try {
      sendJson(response, 200, { result: await queryOperator(body.kind, params) });
    } catch {
      sendJson(response, 504, { error: "timeout" });
    } finally {
      const left = (queriesInFlight.get(pairingId) ?? 1) - 1;
      if (left > 0) queriesInFlight.set(pairingId, left); else queriesInFlight.delete(pairingId);
    }
  }

  async function handleLogout(request, response) {
    const body = await readJsonBody(request);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    // A paused phone can't log out and back in to unlock itself; only the operator ends a pause.
    if (auth.pairing.paused) return sendJson(response, 423, { error: "paused" });
    auth.pairing.sessionToken = null;
    auth.pairing.deviceName = null;
    closeClients(auth.pairing, "logged-out");
    if (control.forgetPhone(auth.pairing.id)) controlChanged();
    sendJson(response, 200, { ok: true });
    broadcastStatus();
  }

  // Puts a phone's song in the operator's Inbox; it is only added to the library once accepted.
  async function handleSubmitSong(request, response) {
    if (refuseUnpaired(request, response)) return;
    const body = await readJsonBody(request, MAX_SONG_BODY_BYTES);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    const { pairing } = auth;
    if (pairing.paused) return sendJson(response, 423, { error: "paused" });
    if (!pairing.permissions.includes("addSongs")) return sendJson(response, 403, { error: "forbidden" });
    const song = cleanSongSubmission(body.song);
    if (!song) return sendJson(response, 400, { error: "bad-song" });
    const now = Date.now();
    pairing.recentSubmissions = pairing.recentSubmissions.filter((time) => now - time < 60000);
    if (pairing.recentSubmissions.length >= MAX_SONGS_PER_MINUTE) return sendJson(response, 429, { error: "too-many" });
    if (inbox.size >= MAX_INBOX_SONGS) return sendJson(response, 507, { error: "inbox-full" });

    const submission = {
      id: createSecret().slice(0, 12), pairingId: pairing.id, fromLabel: pairing.label, deviceName: pairing.deviceName,
      submittedAt: now, ...song,
    };
    inbox.set(submission.id, submission);
    pairing.recentSubmissions.push(now);
    pairing.submissions = [{ id: submission.id, title: song.title, status: "pending" }, ...pairing.submissions].slice(0, MAX_SUBMISSIONS_SHOWN);
    sendSubmissions(pairing);
    sendJson(response, 200, { ok: true });
    broadcastStatus();
  }

  // Removes a song from the Inbox and tells the phone that sent it whether it was accepted.
  async function resolveSubmission(submissionId, accepted) {
    const submission = inbox.get(submissionId);
    if (submission) {
      inbox.delete(submissionId);
      const pairing = pairings.get(submission.pairingId);
      if (pairing) {
        pairing.submissions = pairing.submissions.map((entry) => (
          entry.id === submissionId ? { ...entry, status: accepted === true ? "accepted" : "rejected" } : entry
        ));
        sendSubmissions(pairing);
      }
    }
    await broadcastStatus();
    return getStatus();
  }

  // Answers a request that a route failed on, so the phone isn't left waiting.
  function handleRequest(request, response) {
    Promise.resolve().then(() => routeRequest(request, response)).catch((error) => {
      console.error("Phone remote request failed:", error);
      if (response.headersSent) response.end();
      else sendJson(response, 500, { error: "server-error" });
    });
  }

  function routeRequest(request, response) {
    if (!isPrivateAddress(request.socket.remoteAddress)) {
      response.writeHead(403);
      response.end();
      return;
    }
    const url = parseRequestUrl(request);
    if (!url) return sendJson(response, 400, { error: "bad-request" });
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "GET" && PAGE_FILES[pathname]) return servePage(pathname, response);
    if (request.method === "GET" && pathname === "/remote/events") return handleEvents(url, response);
    if (request.method === "POST" && pathname === "/remote/claim") return handleClaim(request, response);
    if (request.method === "POST" && pathname === "/remote/command") return handleCommand(request, response);
    if (request.method === "POST" && pathname === "/remote/query") return handleQuery(request, response);
    if (request.method === "POST" && pathname === "/remote/logout") return handleLogout(request, response);
    if (request.method === "POST" && pathname === "/remote/submitSong") return handleSubmitSong(request, response);
    if (request.method === "POST" && pathname === "/remote/queue") return handleQueue(request, response);
    if (request.method === "POST" && pathname === "/remote/control") return handleControl(request, response);
    if (request.method === "GET" && pathname === "/remote/screen") return handleScreen(url, response);
    if (request.method === "POST" && pathname === "/remote/ink") return handleInk(request, response);
    if (request.method === "POST" && pathname === "/remote/stream") return handleStream(request, response);
    if ((pathname === "/stage" || pathname.startsWith("/stage/")) && stage.handleRequest(request, url, pathname, response)) return;
    response.writeHead(404, PAGE_HEADERS);
    response.end();
  }

  // A full-slide source's stable address: sends OBS on to Lumen's own app, which draws the slide.
  async function redirectToSlidePage(url, response) {
    const screenId = url.searchParams.get("id") || "";
    const key = url.searchParams.get("key") || "";
    if (!stage.slideKeyMatches(screenId, key)) return sendJson(response, 401, { error: "invalid" });
    const query = new URLSearchParams({ slide: "1", id: screenId, key, port: String(localServer.address().port) });
    const target = await resolveAppUrl(query.toString()).catch(() => null);
    if (!target) return sendJson(response, 503, { error: "unavailable" });
    response.writeHead(302, { ...PAGE_HEADERS, Location: target });
    response.end();
  }

  // An uploaded picture or video for a full-slide source, with byte ranges so videos can seek and loop.
  async function serveSlideMedia(request, url, pathname, response) {
    if (!mediaDir || !stage.slideKeyMatches(url.searchParams.get("id"), url.searchParams.get("key"))) {
      return sendJson(response, 403, { error: "forbidden" });
    }
    let fileName;
    try { fileName = decodeURIComponent(pathname.slice("/media/".length)); } catch { return sendJson(response, 400, { error: "bad-request" }); }
    const resolvedPath = fileName ? resolveWithinDir(mediaDir, fileName) : null;
    if (!resolvedPath) return sendJson(response, 403, { error: "forbidden" });
    let size;
    try {
      const stats = await fs.promises.stat(resolvedPath);
      if (!stats.isFile()) return sendJson(response, 404, { error: "not-found" });
      size = stats.size;
    } catch {
      return sendJson(response, 404, { error: "not-found" });
    }
    const headers = { "Content-Type": mediaContentType(fileName), "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" };
    const range = parseByteRange(request.headers.range, size);
    if (range === "invalid") {
      response.writeHead(416, { ...headers, "Content-Range": "bytes */" + size });
      return response.end();
    }
    const { start, end } = range ?? { start: 0, end: size - 1 };
    response.writeHead(range ? 206 : 200, {
      ...headers, "Content-Length": String(size === 0 ? 0 : end - start + 1),
      ...(range ? { "Content-Range": "bytes " + start + "-" + end + "/" + size } : {}),
    });
    if (size === 0) return response.end();
    fs.createReadStream(resolvedPath, { start, end }).on("error", () => response.destroy()).pipe(response);
  }

  function handleLocalRequest(request, response) {
    const url = parseRequestUrl(request);
    if (!url) return sendJson(response, 400, { error: "bad-request" });
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "GET" && pathname === "/slide") return redirectToSlidePage(url, response);
    if (request.method === "GET" && pathname.startsWith("/media/")) return serveSlideMedia(request, url, pathname, response);
    if ((pathname === "/stage" || pathname.startsWith("/stage/")) && stage.handleRequest(request, url, pathname, response, { local: true })) return;
    response.writeHead(404, PAGE_HEADERS);
    response.end();
  }

  function listenLocally(candidatePort) {
    return new Promise((resolve, reject) => {
      const candidate = http.createServer(handleLocalRequest);
      candidate.once("error", reject);
      candidate.listen(candidatePort, "127.0.0.1", () => resolve(candidate));
    });
  }

  // Starts the loopback stage server the first time a window or overlay needs it, on a fixed port when one is free.
  function ensureLocalServer() {
    if (localServer) return Promise.resolve(localServer);
    if (!localStarting) {
      localStarting = (async () => {
        for (let candidatePort = FIRST_LOCAL_PORT; candidatePort <= LAST_LOCAL_PORT + 1; candidatePort++) {
          try {
            // Past the fixed range, any free port.
            const candidate = await listenLocally(candidatePort > LAST_LOCAL_PORT ? 0 : candidatePort);
            localServer = candidate;
            localHeartbeatTimer = setInterval(() => stage.ping(), HEARTBEAT_MS);
            return candidate;
          } catch (error) {
            if (error.code !== "EADDRINUSE" || candidatePort > LAST_LOCAL_PORT) {
              localStarting = null;
              throw error;
            }
          }
        }
        throw new Error("No free local port");
      })();
    }
    return localStarting;
  }

  function closeLocalServer() {
    if (localHeartbeatTimer) clearInterval(localHeartbeatTimer);
    localHeartbeatTimer = null;
    if (localServer) {
      localServer.closeAllConnections?.();
      localServer.close();
    }
    localServer = null;
    localStarting = null;
  }

  function listenOn(candidatePort) {
    return new Promise((resolve, reject) => {
      const candidate = http.createServer(handleRequest);
      candidate.maxConnections = MAX_CONNECTIONS;
      candidate.headersTimeout = HEADERS_TIMEOUT_MS;
      candidate.requestTimeout = REQUEST_TIMEOUT_MS;
      candidate.once("error", reject);
      candidate.listen(candidatePort, "0.0.0.0", () => resolve(candidate));
    });
  }

  async function start() {
    if (server) return getStatus();
    for (let candidatePort = FIRST_PORT; candidatePort <= LAST_PORT; candidatePort++) {
      try {
        server = await listenOn(candidatePort);
        port = candidatePort;
        break;
      } catch (error) {
        if (error.code !== "EADDRINUSE") throw error;
      }
    }
    if (!server) throw new Error("No free port between " + FIRST_PORT + " and " + LAST_PORT);
    // Keeps idle phone connections alive through routers that drop quiet sockets.
    heartbeatTimer = setInterval(() => {
      for (const pairing of pairings.values()) {
        for (const client of pairing.clients) client.write(": ping\n\n");
      }
      stage.ping();
      if (control.expireIfIdle()) controlChanged();
    }, HEARTBEAT_MS);
    await broadcastStatus();
    return getStatus();
  }

  // Stops Wi-Fi sharing and forgets every pairing; stage windows on this computer stay open.
  async function stop() {
    for (const pairing of pairings.values()) closeClients(pairing, "stopped");
    stage.closeAll("stopped", { networkOnly: true });
    pairings.clear();
    inbox.clear();
    control.reset();
    for (const pending of pendingQueries.values()) clearTimeout(pending.timer);
    pendingQueries.clear();
    clearTimeout(screenTimer);
    captureRun += 1;
    screenShot = { version: 0, image: null };
    screenStale = true;
    if (inkSlideKey) sendInk({ slideKey: inkSlideKey, strokes: [] });
    inkSlideKey = null;
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    if (server) {
      server.closeAllConnections?.();
      server.close();
    }
    server = null;
    port = null;
    await broadcastStatus();
    return getStatus();
  }

  async function createPairing({ label, permissions }) {
    if (!server) throw new Error("The phone remote is off.");
    if (pairings.size >= MAX_PAIRINGS) throw new Error("Too many QR codes. Delete one first.");
    const pairing = {
      id: createSecret().slice(0, 12),
      key: createSecret(),
      label: String(label || "").trim().slice(0, 40) || "Phone " + (pairings.size + 1),
      permissions: sanitizePermissions(permissions),
      sessionToken: null,
      deviceName: null,
      paused: false,
      submissions: [],
      recentSubmissions: [],
      clients: new Set(),
      qrDataUrl: null,
      qrForUrl: null,
    };
    pairings.set(pairing.id, pairing);
    await broadcastStatus();
    return describePairing(pairing, currentAddress(lanAddresses()));
  }

  async function updatePairing(pairingId, { label, permissions }) {
    const pairing = pairings.get(pairingId);
    if (!pairing) return getStatus();
    if (typeof label === "string") pairing.label = label.trim().slice(0, 40) || pairing.label;
    if (permissions) {
      pairing.permissions = sanitizePermissions(permissions);
      // Drops what this phone queued and may no longer play.
      const disallowed = control.getUpNext().filter((item) => item.pairingId === pairing.id && checkCommand(item.command, pairing.permissions, item.args) !== "ok");
      for (const item of disallowed) control.removeQueued(item.id);
      if (disallowed.length > 0) controlChanged();
    }
    sendAccess(pairing);
    // Notes appear or disappear straight away when that permission changes.
    if (lastState) for (const client of pairing.clients) writeEvent(client, "state", stateFor(pairing, lastState));
    await broadcastStatus();
    return getStatus();
  }

  // Locks or unlocks a phone's controls without logging it out.
  async function setPaused(pairingId, paused) {
    const pairing = pairings.get(pairingId);
    if (pairing) {
      pairing.paused = paused === true;
      if (pairing.paused && control.forgetPhone(pairing.id)) controlChanged();
      sendAccess(pairing);
    }
    await broadcastStatus();
    return getStatus();
  }

  // Logs the phone out; the QR code can be scanned again.
  async function disconnectPairing(pairingId) {
    const pairing = pairings.get(pairingId);
    if (pairing) {
      pairing.sessionToken = null;
      pairing.deviceName = null;
      pairing.paused = false;
      closeClients(pairing, "disconnected");
      if (control.forgetPhone(pairing.id)) controlChanged();
    }
    await broadcastStatus();
    return getStatus();
  }

  // Revokes the QR code for good.
  async function deletePairing(pairingId) {
    const pairing = pairings.get(pairingId);
    if (pairing) {
      closeClients(pairing, "deleted");
      const controlAffected = control.forgetPhone(pairing.id, { dropQueued: true });
      pairings.delete(pairingId);
      if (controlAffected) controlChanged();
    }
    await broadcastStatus();
    return getStatus();
  }

  async function setAddress(address) {
    selectedAddress = typeof address === "string" ? address : null;
    await broadcastStatus();
    return getStatus();
  }

  function isFromOperator(event) {
    const operatorWindow = getOperatorWindow();
    return !!operatorWindow && event.sender === operatorWindow.webContents;
  }

  // The live state as one phone may see it: speaker notes only with the notes permission.
  function stateFor(pairing, payload) {
    if (pairing.permissions.includes("notes") || !payload || typeof payload !== "object") return payload;
    const withoutNote = (slide) => (slide && typeof slide === "object" ? { ...slide, note: undefined } : slide);
    return { ...payload, current: withoutNote(payload.current), next: withoutNote(payload.next) };
  }

  // Relays the operator's live state to every connected phone, and photographs the screen once it has changed.
  function pushState(event, payload) {
    if (!isFromOperator(event)) return;
    lastState = payload;
    if (inkSlideKey && payload?.slideKey !== inkSlideKey) {
      sendInk({ slideKey: inkSlideKey, strokes: [] });
      inkSlideKey = null;
    }
    for (const pairing of pairings.values()) {
      for (const client of pairing.clients) writeEvent(client, "state", stateFor(pairing, payload));
    }
    refreshScreen();
  }

  // True while the slide on screen has a video that's playing.
  function videoPlaying() {
    return !!lastState?.hasVideo && lastVideoStatus?.slideKey === lastState.slideKey && lastVideoStatus.videos.some((video) => video.playing);
  }

  // Passes the audience screen's video report to every phone, for its Live tab's play bars.
  function pushVideoStatus(status) {
    const wasPlaying = videoPlaying();
    lastVideoStatus = status;
    // A video that starts playing again keeps the phones' picture moving.
    if (!wasPlaying && videoPlaying()) refreshScreen();
    const now = Date.now();
    if (!videoStatusNews(status, now)) return;
    sentVideoStatus = status;
    sentVideoAt = now;
    for (const pairing of pairings.values()) {
      for (const client of pairing.clients) writeEvent(client, "video", status);
    }
  }

  // True when the phones' own estimate of the video would be wrong or stale without this report.
  function videoStatusNews(status, now) {
    const sent = sentVideoStatus;
    if (!sent || status.slideKey !== sent.slideKey || status.videos.length !== sent.videos.length) return true;
    if (now - sentVideoAt >= VIDEO_EVENT_EVERY_MS) return true;
    const elapsed = (now - sentVideoAt) / 1000;
    return status.videos.some((video, videoIndex) => {
      const before = sent.videos[videoIndex];
      if (video.id !== before.id || video.playing !== before.playing || video.muted !== before.muted || video.duration !== before.duration) return true;
      if (["left", "top", "width", "height"].some((side) => Math.abs(video.area[side] - before.area[side]) > 0.002)) return true;
      const expected = before.time + (before.playing ? elapsed : 0);
      return Math.abs(video.time - expected) > (before.playing ? VIDEO_DRIFT_SECONDS : 0.05);
    });
  }

  // True when some phone still looks at pictures of the screen rather than its live video.
  function phonesNeedPictures() {
    for (const pairing of pairings.values()) if (pairing.clients.size > 0 && !streamingPairings.has(pairing.id)) return true;
    return false;
  }

  // Drops the last picture once no sermon is presented, so phones can't keep fetching it.
  function forgetScreen() {
    if (!screenShot.image) return;
    screenShot = { version: screenShot.version + 1, image: null };
    for (const pairing of pairings.values()) {
      for (const client of pairing.clients) writeEvent(client, "screen", screenPayload());
    }
  }

  function screenPayload() {
    return { version: screenShot.version, available: !!screenShot.image };
  }

  // Takes one picture; true when it differs from the last one, which the phones are then told about.
  async function captureScreen() {
    let image = null;
    try { image = await captureOutput(); } catch { image = null; }
    if (image === screenShot.image || (image && screenShot.image && image.equals(screenShot.image))) return false;
    screenShot = { version: screenShot.version + 1, image };
    for (const pairing of pairings.values()) {
      for (const client of pairing.clients) writeEvent(client, "screen", screenPayload());
    }
    return true;
  }

  // Takes new pictures of the audience screen for the phones until it settles, or waits until one connects.
  function refreshScreen() {
    clearTimeout(screenTimer);
    captureRun += 1;
    if (!lastState?.isSermon || lastState.presenting === false) forgetScreen();
    if (!phonesNeedPictures() || !lastState?.isSermon) {
      screenStale = true;
      return;
    }
    screenStale = false;
    const run = captureRun;
    const startedAt = Date.now();
    let unchangedCount = 0;
    const captureStep = async () => {
      const changed = await captureScreen();
      if (run !== captureRun) return;
      if (!phonesNeedPictures()) {
        screenStale = true;
        return;
      }
      if (videoPlaying()) {
        screenTimer = setTimeout(captureStep, VIDEO_CAPTURE_EVERY_MS);
        return;
      }
      unchangedCount = changed ? 0 : unchangedCount + 1;
      const elapsed = Date.now() - startedAt;
      if (elapsed >= MAX_CAPTURE_RUN_MS || (elapsed >= MIN_CAPTURE_RUN_MS && unchangedCount >= 2)) return;
      // A screen still changing after the transitions have had time to end is moving on its own, so it's taken less often.
      screenTimer = setTimeout(captureStep, elapsed >= MIN_CAPTURE_RUN_MS ? VIDEO_CAPTURE_EVERY_MS : CAPTURE_EVERY_MS);
    };
    screenTimer = setTimeout(captureStep, FIRST_CAPTURE_MS);
  }

  function handleScreen(url, response) {
    const auth = authenticate(url.searchParams.get("key"), url.searchParams.get("token"));
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    if (!screenShot.image) return sendJson(response, 404, { error: "no-screen" });
    response.writeHead(200, { ...PAGE_HEADERS, "Content-Type": "image/jpeg", "Content-Length": screenShot.image.length });
    response.end(screenShot.image);
  }

  // A phone asks for the audience screen as live video (a WebRTC offer), or says it stopped watching.
  async function handleStream(request, response) {
    if (refuseUnpaired(request, response)) return;
    const body = await readJsonBody(request, MAX_STREAM_BODY_BYTES);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    if (body.stop === true) {
      stopStream(auth.pairing.id);
      sendJson(response, 200, { ok: true });
      // That phone is back on pictures, which were not taken while it watched the video.
      if (streamingPairings.delete(auth.pairing.id)) refreshScreen();
      return;
    }
    const offer = cleanSdp(body.offer);
    if (!offer) return sendJson(response, 400, { error: "bad-arguments" });
    if (!lastState?.isSermon || lastState.presenting === false) return sendJson(response, 409, { error: "no-screen" });
    const sessionToken = auth.pairing.sessionToken;
    let answer = null;
    try { answer = await requestStream(auth.pairing.id, offer); } catch { answer = null; }
    if (auth.pairing.sessionToken !== sessionToken) {
      stopStream(auth.pairing.id);
      return sendJson(response, 401, { error: "session" });
    }
    if (!answer) return sendJson(response, 503, { error: "no-stream" });
    streamingPairings.add(auth.pairing.id);
    sendJson(response, 200, { answer: withLanAddress(answer, request.socket.localAddress) });
  }

  // A phone's pen drawing for the slide on screen; drawing changes the screen, so it needs control of it.
  async function handleInk(request, response) {
    if (refuseUnpaired(request, response)) return;
    const body = await readJsonBody(request, MAX_INK_BODY_BYTES);
    if (!body) return sendJson(response, 400, { error: "bad-request" });
    const auth = authenticate(body.key, body.token);
    if (auth.error) return sendJson(response, auth.status, { error: auth.error });
    if (auth.pairing.paused) return sendJson(response, 423, { error: "paused" });
    if (!auth.pairing.permissions.includes("draw")) return sendJson(response, 403, { error: "forbidden" });
    const ink = cleanInk(body.ink);
    if (!ink) return sendJson(response, 400, { error: "bad-arguments" });
    if (ink.slideKey !== lastState?.slideKey) return sendJson(response, 409, { error: "slide-changed" });
    const ownerBefore = JSON.stringify(control.getOwner());
    if (!control.claimFor(auth.pairing.id)) {
      const owner = control.getOwner();
      return sendJson(response, 409, { error: "not-in-control", ownerLabel: owner ? labelOfPairing(owner.pairingId) : "another phone" });
    }
    sendInk(ink);
    inkSlideKey = ink.strokes.length > 0 ? ink.slideKey : null;
    sendJson(response, 200, { ok: true });
    refreshScreen();
    if (JSON.stringify(control.getOwner()) !== ownerBefore) controlChanged();
  }

  // Stage screen layouts come from the operator's saved prefs; a livestream overlay keeps the local server up for OBS.
  function setStageScreens(screens) {
    stage.setScreens(screens);
    if (stage.hasObsSources()) ensureLocalServer().catch(() => {});
  }

  function pushStageState(event, payload) {
    if (!isFromOperator(event)) return;
    stage.pushState(payload);
  }

  // The audience output's state, for full-slide sources in OBS.
  function pushSlideState(event, payload) {
    if (!isFromOperator(event) || !payload || typeof payload !== "object") return;
    stage.pushOutput(payload);
  }

  // The operator's video play bar, so videos on full-slide sources keep in step.
  function pushSlideVideo(event, command) {
    if (!isFromOperator(event)) return;
    const clean = cleanVideoCommand(command);
    if (clean) stage.pushVideo(clean);
  }

  // Loopback address of a stage screen, for a window or OBS on this computer.
  async function stageLocalUrl(screenId) {
    const screen = stage.getScreen(screenId);
    if (!screen) return null;
    const { port: localPort } = (await ensureLocalServer()).address();
    return `http://127.0.0.1:${localPort}${localStagePath(screen)}`;
  }

  // Stops Wi-Fi sharing and the local stage server, for when Lumen closes.
  async function shutdown() {
    closeLocalServer();
    return stop();
  }

  function handleQueryResult(event, { requestId, result } = {}) {
    if (!isFromOperator(event)) return;
    const pending = pendingQueries.get(requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingQueries.delete(requestId);
    pending.resolve(result ?? null);
  }

  return {
    start, stop, getStatus, createPairing, updatePairing, setPaused, disconnectPairing, deletePairing, setAddress,
    resolveSubmission, operatorControl, setStageScreens, pushStageState, pushSlideState, pushSlideVideo, stageLocalUrl, shutdown,
    pushState, pushVideoStatus, handleQueryResult, refreshScreen, isRunning: () => !!server,
  };
}

module.exports = { createRemoteServer, describeDevice };
