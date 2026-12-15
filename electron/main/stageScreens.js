// Stage screens: read-only displays for the worship team, opened in any browser on the same Wi-Fi.

const fs = require("node:fs");
const path = require("node:path");
const { secretsMatch } = require("./remoteAccess.js");

const PAGE_DIR = path.join(__dirname, "..", "stage");
const STAGE_FILES = {
  "/stage": { file: "index.html", type: "text/html; charset=utf-8" },
  "/stage/stage.js": { file: "stage.js", type: "text/javascript; charset=utf-8" },
  "/stage/stage.css": { file: "stage.css", type: "text/css; charset=utf-8" },
};

const MAX_SCREENS = 8;
const MAX_CLIENTS_PER_SCREEN = 24;
const ELEMENT_KINDS = new Set([
  "currentLyrics", "nextLyrics", "section", "nextSection", "songInfo", "nextSong", "clock", "timer", "message", "notes",
  "verse", "reference", "sermonText", "sermonTitle",
]);
// Livestream overlays show only stream-safe pieces: never chords, notes or messages to the team.
// Songs, Bible verses and sermons each show in their own words and title pieces; only overlays have the Bible and sermon ones.
const OVERLAY_KINDS = new Set(["currentLyrics", "section", "songInfo", "verse", "reference", "sermonText", "sermonTitle"]);
const OVERLAY_ONLY_KINDS = new Set(["verse", "reference", "sermonText", "sermonTitle"]);
const PIECES_FOR = {
  song: { words: "currentLyrics", title: "songInfo" },
  bible: { words: "verse", title: "reference" },
  sermon: { words: "sermonText", title: "sermonTitle" },
};
// What a full-slide source for OBS shows, and the OBS scenes it switches between.
const SLIDE_CONTENT = new Set(["sermons", "all"]);
const SCENE_NAME_LENGTH = 60;
// Lumen's own media links, rewritten for OBS, which can't open them.
const MEDIA_LINK_PATTERN = /lumen-media:\/\/local\/([^"?#\\]+)/g;
// A color a slide's words may carry to an overlay.
const SPAN_COLOR_PATTERN = /^#[0-9a-f]{3,8}$/i;
const OVERLAY_FONTS = new Set(["sans", "serif", "rounded", "condensed"]);
const ALIGNS = new Set(["left", "center", "right"]);
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

const clampNumber = (value, min, max, fallback) => (
  typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback
);

function sanitizeBox(input) {
  if (!input || typeof input !== "object" || typeof input.color !== "string" || !COLOR_PATTERN.test(input.color)) return null;
  return { color: input.color, opacity: clampNumber(input.opacity, 0, 1, 0.6) };
}

function sanitizeOverlay(input) {
  const overlay = input && typeof input === "object" ? input : {};
  return {
    font: OVERLAY_FONTS.has(overlay.font) ? overlay.font : "sans",
    shadow: overlay.shadow !== false,
    outline: overlay.outline === true,
    fadeMs: Math.round(clampNumber(overlay.fadeMs, 0, 2000, 300)),
  };
}

function sanitizeElement(input, isOverlay) {
  if (!input || typeof input !== "object" || !ELEMENT_KINDS.has(input.kind)) return null;
  if (isOverlay ? !OVERLAY_KINDS.has(input.kind) : OVERLAY_ONLY_KINDS.has(input.kind)) return null;
  const box = isOverlay ? sanitizeBox(input.box) : null;
  return {
    kind: input.kind,
    x: clampNumber(input.x, 0, 100, 0),
    y: clampNumber(input.y, 0, 100, 0),
    w: clampNumber(input.w, 1, 100, 20),
    h: clampNumber(input.h, 1, 100, 10),
    fontSize: clampNumber(input.fontSize, 1, 30, 5),
    align: ALIGNS.has(input.align) ? input.align : "left",
    color: typeof input.color === "string" && COLOR_PATTERN.test(input.color) ? input.color : "#ffffff",
    chords: !isOverlay && input.chords === true,
    ...(box ? { box } : {}),
    ...(isOverlay && input.kind === "sermonText" && input.slideColors === true ? { slideColors: true } : {}),
  };
}

function sanitizeSceneName(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, SCENE_NAME_LENGTH) : fallback;
}

// Where the slide sits on the stream, in percent; it keeps its shape, so it is w tall too.
function sanitizeSlideFrame(input) {
  const frame = input && typeof input === "object" ? input : {};
  if (![frame.x, frame.y, frame.w].every(Number.isFinite)) return { x: 50, y: 25, w: 50 };
  const width = clampNumber(frame.w, 15, 100, 50);
  return { x: clampNumber(frame.x, 0, 100 - width, 0), y: clampNumber(frame.y, 0, 100 - width, 0), w: width };
}

function sanitizeSlide(input) {
  const slide = input && typeof input === "object" ? input : {};
  const scenes = slide.scenes && typeof slide.scenes === "object" ? slide.scenes : {};
  return {
    content: SLIDE_CONTENT.has(slide.content) ? slide.content : "sermons",
    frame: sanitizeSlideFrame(slide.frame),
    background: slide.background !== false,
    sound: slide.sound === true,
    scenes: {
      enabled: scenes.enabled === true,
      sermon: sanitizeSceneName(scenes.sermon, "Sermon"),
      other: sanitizeSceneName(scenes.other, "Worship"),
    },
  };
}

// Keeps only well-formed screens with hex ids and keys, one element per kind.
function sanitizeScreens(input) {
  if (!Array.isArray(input)) return [];
  const screens = [];
  for (const candidate of input.slice(0, MAX_SCREENS)) {
    if (!candidate || typeof candidate !== "object") continue;
    if (typeof candidate.id !== "string" || !/^[0-9a-f]{6,32}$/.test(candidate.id)) continue;
    if (typeof candidate.key !== "string" || !/^[0-9a-f]{32}$/.test(candidate.key)) continue;
    const isOverlay = candidate.kind === "overlay";
    const isSlide = candidate.kind === "slide";
    const seenKinds = new Set();
    const elements = [];
    for (const element of isSlide || !Array.isArray(candidate.elements) ? [] : candidate.elements) {
      const clean = sanitizeElement(element, isOverlay);
      if (!clean || seenKinds.has(clean.kind)) continue;
      seenKinds.add(clean.kind);
      elements.push(clean);
    }
    const screen = {
      id: candidate.id,
      key: candidate.key,
      name: String(candidate.name || "").trim().slice(0, 40) || (isOverlay ? "Livestream overlay" : isSlide ? "Livestream slide" : "Stage screen"),
      background: typeof candidate.background === "string" && COLOR_PATTERN.test(candidate.background) ? candidate.background : "#000000",
      blanked: candidate.blanked === true,
      elements,
    };
    if (isOverlay) Object.assign(screen, { kind: "overlay", overlay: sanitizeOverlay(candidate.overlay) });
    if (isSlide) Object.assign(screen, { kind: "slide", slide: sanitizeSlide(candidate.slide) });
    screens.push(screen);
  }
  return screens;
}

// The colored spans of a line, when the piece keeps the slide's colors and they're well formed.
function spansFor(line, lyricsPiece) {
  if (!lyricsPiece?.slideColors || !Array.isArray(line.spans)) return null;
  const spans = line.spans.filter((span) => typeof span?.text === "string" && SPAN_COLOR_PATTERN.test(span?.color));
  return spans.length === line.spans.length ? spans.map((span) => ({ text: span.text, color: span.color })) : null;
}

// A slide for one screen: nothing when no piece shows it, no chords unless its lyrics piece shows them, colors only where kept.
function slideForScreen(slide, lyricsPiece, sectionShown) {
  if (!slide || (!lyricsPiece && !sectionShown)) return null;
  if (!Array.isArray(slide.lines)) return slide;
  return {
    ...slide,
    lines: slide.lines.map((line) => {
      const spans = spansFor(line, lyricsPiece);
      return { text: line.text, chords: lyricsPiece?.chords ? line.chords : [], ...(spans ? { spans } : {}) };
    }),
  };
}

// An overlay's state: the words on screen and their title, for the song or Bible pieces; empty while the screen is cleared.
function overlayPayload(state, screen) {
  const pieces = new Map(screen.elements.map((element) => [element.kind, element]));
  const hidden = state.hidden === true || !!screen.blanked;
  const contentKind = PIECES_FOR[state.contentKind] ? state.contentKind : "song";
  const { words, title } = PIECES_FOR[contentKind];
  return {
    current: hidden ? null : slideForScreen(state.current, pieces.get(words), pieces.has("section")),
    songTitle: !hidden && pieces.has(title) ? state.songTitle : "",
    contentKind,
    hidden,
  };
}

// The state for one screen, holding only what its pieces show, plus this computer's time for pages whose clock is off.
function statePayload(state, screen) {
  if (screen.kind === "overlay") return overlayPayload(state, screen);
  const pieces = new Map(screen.elements.map((element) => [element.kind, element]));
  return {
    ...state,
    current: slideForScreen(state.current, pieces.get("currentLyrics"), pieces.has("section")),
    next: slideForScreen(state.next, pieces.get("nextLyrics"), pieces.has("nextSection")),
    songTitle: pieces.has("songInfo") ? state.songTitle : "",
    songKey: pieces.has("songInfo") ? state.songKey : "",
    nextSong: pieces.has("nextSong") ? state.nextSong : "",
    notes: pieces.has("notes") ? state.notes : "",
    message: pieces.has("message") ? state.message : "",
    serverNow: Date.now(),
  };
}

// The live slide for a full-slide source, with media links it can open; null before Present, while hidden, or when not its content.
function slidePayload(screen, state, output, mediaOrigin) {
  const presenting = state?.presenting === true;
  const contentKind = PIECES_FOR[state?.contentKind] ? state.contentKind : "song";
  const shows = presenting && state.hidden !== true && !screen.blanked && !!output && !!mediaOrigin
    && (screen.slide.content === "all" || contentKind === "sermon");
  if (!shows) return { output: null, contentKind, presenting };
  const query = "?id=" + screen.id + "&key=" + screen.key;
  const linked = JSON.stringify(output).replace(MEDIA_LINK_PATTERN, (_link, file) => mediaOrigin + "/media/" + file + query);
  return { output: JSON.parse(linked), contentKind, presenting };
}

function layoutPayload(screen) {
  if (screen.kind === "overlay") return { kind: "overlay", name: screen.name, overlay: screen.overlay, elements: screen.elements };
  if (screen.kind === "slide") return { kind: "slide", name: screen.name, slide: screen.slide };
  return { name: screen.name, background: screen.background, blanked: screen.blanked, elements: screen.elements };
}

// Pages from this computer's Lumen app: its dev server or its static server.
function isLoopbackOrigin(origin) {
  return typeof origin === "string" && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
}

// mediaOrigin gives the local address OBS opens media from, or null before that server runs.
function createStageHub({ pageHeaders, sendJson, writeEvent, onClientsChanged, mediaOrigin = () => null }) {
  // screenId → { screen, clients, lastSlide }
  const entries = new Map();
  let lastState = null;
  // The audience output's last state, for full-slide sources.
  let lastOutput = null;

  // Sends a full-slide source its slide, unless it already has this one.
  function sendSlide(entry, client) {
    const payload = JSON.stringify(slidePayload(entry.screen, lastState, lastOutput, mediaOrigin()));
    if (!client && payload === entry.lastSlide) return;
    entry.lastSlide = payload;
    for (const target of client ? [client] : entry.clients) writeEvent(target, "slide", JSON.parse(payload));
  }

  // Sends each client its own kind of update.
  function sendUpdate(entry, client) {
    if (entry.screen.kind === "slide") sendSlide(entry, client);
    else if (lastState) writeEvent(client, "state", statePayload(lastState, entry.screen));
  }

  function endClients(entry, reason) {
    for (const client of entry.clients) {
      writeEvent(client, "ended", { reason });
      client.end();
    }
    entry.clients.clear();
  }

  // Replaces the screen list; pages whose layout changed get the new one, removed screens are closed.
  function setScreens(input) {
    let listChanged = false;
    const screens = sanitizeScreens(input);
    const nextIds = new Set(screens.map((screen) => screen.id));
    for (const [screenId, entry] of entries) {
      const replacement = screens.find((screen) => screen.id === screenId);
      if (!nextIds.has(screenId) || replacement.key !== entry.screen.key) {
        endClients(entry, "removed");
        entries.delete(screenId);
        listChanged = true;
      }
    }
    for (const screen of screens) {
      const entry = entries.get(screen.id);
      if (entry) {
        const layoutChanged = JSON.stringify(entry.screen) !== JSON.stringify(screen);
        entry.screen = screen;
        if (!layoutChanged) continue;
        entry.lastSlide = null;
        for (const client of entry.clients) {
          writeEvent(client, "layout", layoutPayload(screen));
          sendUpdate(entry, client);
        }
      } else {
        entries.set(screen.id, { screen, clients: new Set(), lastSlide: null });
        listChanged = true;
      }
    }
    if (listChanged) onClientsChanged();
  }

  function pushState(state) {
    lastState = state;
    for (const entry of entries.values()) {
      if (entry.screen.kind === "slide") sendSlide(entry);
      else for (const client of entry.clients) writeEvent(client, "state", statePayload(state, entry.screen));
    }
  }

  // The audience output's state, for full-slide sources.
  function pushOutput(output) {
    lastOutput = output;
    for (const entry of entries.values()) if (entry.screen.kind === "slide") sendSlide(entry);
  }

  // The operator's play, pause and seek, so a full-slide source's videos keep in step.
  function pushVideo(command) {
    for (const entry of entries.values()) {
      if (entry.screen.kind !== "slide") continue;
      for (const client of entry.clients) writeEvent(client, "video", command);
    }
  }

  // Whether a request carries the key of a full-slide source, which may then open media.
  function slideKeyMatches(screenId, key) {
    const entry = entries.get(screenId || "");
    return !!entry && entry.screen.kind === "slide" && secretsMatch(key, entry.screen.key);
  }

  function serveFile(pathname, response) {
    const page = STAGE_FILES[pathname];
    fs.readFile(path.join(PAGE_DIR, page.file), (error, data) => {
      if (error) {
        response.writeHead(500, pageHeaders);
        response.end();
        return;
      }
      response.writeHead(200, { ...pageHeaders, "Content-Type": page.type });
      response.end(data);
    });
  }

  function handleEvents(request, url, response, local) {
    const entry = entries.get(url.searchParams.get("id") || "");
    // A full-slide source is for OBS on this computer only.
    if (!entry || !secretsMatch(url.searchParams.get("key"), entry.screen.key) || (entry.screen.kind === "slide" && !local)) {
      return sendJson(response, 401, { error: "invalid" });
    }
    if (entry.clients.size >= MAX_CLIENTS_PER_SCREEN) {
      const oldest = entry.clients.values().next().value;
      entry.clients.delete(oldest);
      // Tells the replaced page why, so it doesn't reconnect and push out another one.
      writeEvent(oldest, "ended", { reason: "replaced" });
      oldest.end();
    }
    // The full-slide page is served by Lumen's app on another local port, so it reads this stream across origins.
    const origin = request.headers?.origin;
    const corsHeaders = entry.screen.kind === "slide" && isLoopbackOrigin(origin) ? { "Access-Control-Allow-Origin": origin } : {};
    response.writeHead(200, {
      ...pageHeaders, ...corsHeaders, "Content-Type": "text/event-stream; charset=utf-8", Connection: "keep-alive",
    });
    response.write("retry: 2000\n\n");
    response.stageLocal = local;
    entry.clients.add(response);
    writeEvent(response, "layout", layoutPayload(entry.screen));
    sendUpdate(entry, response);
    response.on("close", () => {
      entry.clients.delete(response);
      onClientsChanged();
    });
    onClientsChanged();
  }

  // Serves a /stage request; returns false when the path is not a stage route. Local requests come from this computer's own windows.
  function handleRequest(request, url, pathname, response, { local = false } = {}) {
    if (request.method !== "GET") return false;
    if (STAGE_FILES[pathname]) {
      serveFile(pathname, response);
      return true;
    }
    if (pathname === "/stage/events") {
      handleEvents(request, url, response, local);
      return true;
    }
    return false;
  }

  function ping() {
    for (const entry of entries.values()) {
      for (const client of entry.clients) client.write(": ping\n\n");
    }
  }

  // Closes open stage pages (only Wi-Fi ones with networkOnly) but keeps the screen list.
  function closeAll(reason, { networkOnly = false } = {}) {
    for (const entry of entries.values()) {
      for (const client of [...entry.clients]) {
        if (networkOnly && client.stageLocal) continue;
        writeEvent(client, "ended", { reason });
        client.end();
        entry.clients.delete(client);
      }
    }
    onClientsChanged();
  }

  function getScreen(screenId) {
    return entries.get(screenId)?.screen ?? null;
  }

  // Devices connected over Wi-Fi per screen; windows on this computer are not counted, but OBS on it is.
  function connectedCounts() {
    return Object.fromEntries([...entries].map(([screenId, entry]) => [
      screenId, [...entry.clients].filter((client) => entry.screen.kind === "overlay" || entry.screen.kind === "slide" || !client.stageLocal).length,
    ]));
  }

  // Livestream overlays and full-slide sources, which OBS keeps open.
  const hasObsSources = () => [...entries.values()].some((entry) => entry.screen.kind === "overlay" || entry.screen.kind === "slide");

  return {
    setScreens, pushState, pushOutput, pushVideo, slideKeyMatches, handleRequest, ping, closeAll, getScreen, connectedCounts,
    hasObsSources, screenIds: () => [...entries.keys()],
  };
}

module.exports = { createStageHub, sanitizeScreens, isLoopbackOrigin };
