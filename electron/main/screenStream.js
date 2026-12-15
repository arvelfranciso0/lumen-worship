// Sends the first audience window to phones as live video; a hidden window holds the WebRTC connections.

const path = require("node:path");
const { BrowserWindow } = require("electron");

const ANSWER_TIMEOUT_MS = 8000;
const IDLE_CLOSE_MS = 60000;
const STREAM_WIDTH = 1280;

function createScreenStream({ getSourceWindow }) {
  let streamWindow = null;
  let loaded = null;
  let nextRequestId = 1;
  let idleTimer = null;
  const pending = new Map();

  function liveWindow() {
    return streamWindow && !streamWindow.isDestroyed() ? streamWindow : null;
  }

  function failPending() {
    for (const waiting of pending.values()) {
      clearTimeout(waiting.timer);
      waiting.resolve(null);
    }
    pending.clear();
  }

  function openWindow() {
    if (liveWindow()) return loaded;
    const opened = new BrowserWindow({
      show: false, width: 320, height: 200, skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, "..", "preload", "screenStream.js"),
        contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false,
      },
    });
    streamWindow = opened;
    opened.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    opened.webContents.on("will-navigate", (navigationEvent) => navigationEvent.preventDefault());
    opened.on("closed", () => {
      if (streamWindow !== opened) return;
      streamWindow = null;
      loaded = null;
      failPending();
    });
    loaded = opened.loadFile(path.join(__dirname, "..", "screenStream", "index.html"));
    return loaded;
  }

  // The audience window to show and the video size that keeps its shape.
  function sourceOf() {
    const source = getSourceWindow();
    if (!source || source.isDestroyed() || !source.isVisible()) return null;
    const [sourceWidth, sourceHeight] = source.getContentSize();
    if (sourceWidth < 2 || sourceHeight < 2) return null;
    const width = Math.floor(Math.min(STREAM_WIDTH, sourceWidth) / 2) * 2;
    const height = Math.round((width * sourceHeight) / sourceWidth / 2) * 2;
    return { source, key: source.webContents.id + ":" + sourceWidth + "x" + sourceHeight, width, height };
  }

  // Resolves the answer to a phone's offer, or null when there's no audience window or the video can't start.
  async function answer(viewerId, offer) {
    const found = sourceOf();
    if (!found) return null;
    try { await openWindow(); } catch { return null; }
    const target = liveWindow();
    if (!target) return null;
    clearTimeout(idleTimer);
    const requestId = nextRequestId++;
    const sourceId = found.source.webContents.getMediaSourceId(target.webContents);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(requestId);
        resolve(null);
      }, ANSWER_TIMEOUT_MS);
      pending.set(requestId, { resolve, timer });
      target.webContents.send("screen-stream:offer", {
        requestId, viewerId, offer, sourceId, sourceKey: found.key, width: found.width, height: found.height,
      });
    });
  }

  function fromStreamWindow(event) {
    const target = liveWindow();
    return !!target && event.sender === target.webContents;
  }

  function handleAnswer(event, payload) {
    if (!fromStreamWindow(event) || !payload) return;
    const waiting = pending.get(payload.requestId);
    if (!waiting) return;
    pending.delete(payload.requestId);
    clearTimeout(waiting.timer);
    waiting.resolve(typeof payload.answer === "string" ? payload.answer : null);
  }

  // Closes the hidden window a minute after the last phone stops watching.
  function handleViewers(event, count) {
    if (!fromStreamWindow(event)) return;
    clearTimeout(idleTimer);
    if (count === 0) idleTimer = setTimeout(shutdown, IDLE_CLOSE_MS);
  }

  function stop(viewerId) {
    const target = liveWindow();
    if (target) target.webContents.send("screen-stream:stop", viewerId);
  }

  // Ends the video when the audience window it shows has closed or changed.
  function sourceChanged() {
    const target = liveWindow();
    if (!target) return;
    const found = sourceOf();
    target.webContents.send("screen-stream:source", found ? found.key : null);
  }

  function shutdown() {
    clearTimeout(idleTimer);
    const target = liveWindow();
    streamWindow = null;
    loaded = null;
    if (target) target.destroy();
    failPending();
  }

  return { answer, stop, sourceChanged, handleAnswer, handleViewers, shutdown };
}

module.exports = { createScreenStream };
