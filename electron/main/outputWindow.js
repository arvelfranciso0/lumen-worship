// The full-screen audience output: one window per chosen monitor, all showing the same slide.

const path = require("node:path");
const { BrowserWindow, screen } = require("electron");
const { forwardPresentationKey } = require("./presentationKeys");
const { cleanVideoCommand, cleanVideoStatus } = require("./videoControl");
const { guardNavigation } = require("./navigationGuard");

// Width of the audience-screen pictures sent to phone presenter views.
const SCREEN_PICTURE_WIDTH = 960;
const SCREEN_PICTURE_QUALITY = 72;

// onOutputChanged runs whenever output windows open, close or move.
// onVideoStatus gets each audience video report, for the phones.
function createOutputWindowManager({ getOperatorWindow, resolveAppUrl, onOutputChanged = () => {}, onVideoStatus = () => {} }) {
  // displayId → output window on that monitor.
  const outputWindows = new Map();
  // The most recent payload pushed via output:state, replayed once each output window loads.
  let lastOutputStatePayload = null;
  // Window title shown in Alt+Tab and the taskbar.
  let outputTitle = "Main output · Lumen";

  function serializeDisplay(display) {
    const primaryId = screen.getPrimaryDisplay().id;
    return {
      id: display.id,
      label: display.size.width + "×" + display.size.height + (display.id === primaryId ? " (Primary)" : ""),
      width: display.size.width,
      height: display.size.height,
      x: display.bounds.x,
      y: display.bounds.y,
      isPrimary: display.id === primaryId,
    };
  }

  function listDisplays() {
    return screen.getAllDisplays().map(serializeDisplay);
  }

  function findDisplay(displayId) {
    return screen.getAllDisplays().find((display) => display.id === displayId) || null;
  }

  function liveEntries() {
    return [...outputWindows].filter(([, win]) => !win.isDestroyed());
  }

  function outputStatusPayload() {
    const displayIds = liveEntries().map(([displayId]) => displayId);
    const firstDisplay = displayIds.length ? findDisplay(displayIds[0]) : null;
    return {
      active: displayIds.length > 0,
      displayIds,
      display: firstDisplay ? serializeDisplay(firstDisplay) : null,
      displays: listDisplays(),
    };
  }

  // Only the first audience window plays video sound, so several monitors don't echo.
  function updateOutputAudio() {
    liveEntries().forEach(([, win], windowIndex) => win.webContents.setAudioMuted(windowIndex > 0));
  }

  function broadcastOutputStatus() {
    onOutputChanged();
    const operatorWindow = getOperatorWindow();
    if (operatorWindow && !operatorWindow.isDestroyed()) {
      operatorWindow.webContents.send("output:status", outputStatusPayload());
    }
  }

  // Full screen on its monitor; a second monitor opens without taking the keyboard from Lumen.
  function placeOnDisplay(win, display) {
    // Listed in Alt+Tab and the taskbar only on this laptop's screen, where Lumen can hide it.
    win.setSkipTaskbar(display.id !== screen.getPrimaryDisplay().id);
    win.setFullScreen(false);
    win.setBounds(display.bounds);
    win.setFullScreen(true);
    if (display.id !== screen.getPrimaryDisplay().id) win.showInactive();
    else win.show();
  }

  async function createOutputWindow(display) {
    const win = new BrowserWindow({
      x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height,
      title: outputTitle,
      frame: false, skipTaskbar: display.id !== screen.getPrimaryDisplay().id, show: false, autoHideMenuBar: true, backgroundColor: "#000000",
      webPreferences: {
        // Uses its own minimal preload rather than the operator's, so this window gets no privileged APIs.
        preload: path.join(__dirname, "..", "preload", "output.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        // Keeps videos and timers running when the window is behind others or never focused.
        backgroundThrottling: false,
      },
    });
    guardNavigation(win.webContents);
    outputWindows.set(display.id, win);
    updateOutputAudio();
    win.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
      console.error("[output] window failed to load:", errorCode, errorDescription);
    });
    win.webContents.on("render-process-gone", (_event, details) => {
      console.error("[output] renderer process gone:", details.reason);
    });
    // Esc on any output ends the show everywhere; other keys still move the slides in Lumen.
    win.webContents.on("before-input-event", (inputEvent, input) => {
      if (input.type !== "keyDown") return;
      inputEvent.preventDefault();
      if (input.key === "Escape") closeAll();
      forwardPresentationKey(getOperatorWindow, input);
    });
    win.on("page-title-updated", (titleEvent) => titleEvent.preventDefault());
    // The phones' live video is sized to this window.
    win.on("resize", () => onOutputChanged());
    win.on("closed", () => {
      if (outputWindows.get(display.id) === win) outputWindows.delete(display.id);
      updateOutputAudio();
      broadcastOutputStatus();
    });
    broadcastOutputStatus();
    // Stays hidden until output:ready confirms the page has rendered.
    await win.loadURL(await resolveAppUrl("output=1"));
  }

  // Opens a window on every chosen monitor that is plugged in and closes the rest.
  async function open(displayIds, title) {
    if (typeof title === "string" && title.trim()) {
      outputTitle = title.trim().slice(0, 60) + " · Lumen";
      for (const [, win] of liveEntries()) win.setTitle(outputTitle);
    }
    const wanted = (Array.isArray(displayIds) ? displayIds : [])
      .filter((displayId) => Number.isInteger(displayId))
      .map(findDisplay)
      .filter(Boolean);
    const wantedIds = new Set(wanted.map((display) => display.id));
    for (const [displayId, win] of liveEntries()) {
      if (!wantedIds.has(displayId)) win.close();
    }
    const opening = [];
    for (const display of wanted) {
      const existing = outputWindows.get(display.id);
      if (existing && !existing.isDestroyed()) continue;
      opening.push(createOutputWindow(display).catch((error) => {
        console.error("[output] could not open on display", display.id, error);
      }));
    }
    await Promise.all(opening);
    updateOutputAudio();
    broadcastOutputStatus();
    return { ok: liveEntries().length > 0 || wanted.length === 0 };
  }

  function closeAll() {
    for (const [, win] of liveEntries()) win.close();
    outputWindows.clear();
    broadcastOutputStatus();
    return { ok: true };
  }

  // Closes outputs whose monitor was unplugged and re-fits the rest.
  function handleDisplaysChanged() {
    for (const [displayId, win] of liveEntries()) {
      const display = findDisplay(displayId);
      if (!display) {
        win.close();
        continue;
      }
      const current = win.getBounds();
      const target = display.bounds;
      if (current.x !== target.x || current.y !== target.y || current.width !== target.width || current.height !== target.height) {
        win.setFullScreen(false);
        win.setBounds(target);
        win.setFullScreen(true);
      }
    }
    broadcastOutputStatus();
  }

  // Relays the operator's live state to every output window.
  function pushState(event, payload) {
    // Ignores state pushes from any window other than the operator.
    if (BrowserWindow.fromWebContents(event.sender) !== getOperatorWindow()) return;
    lastOutputStatePayload = payload;
    for (const [, win] of liveEntries()) win.webContents.send("output:state", payload);
  }

  // A JPEG of the first audience window, or null when none is open.
  async function capture() {
    const first = liveEntries()[0];
    if (!first) return null;
    const image = await first[1].webContents.capturePage();
    if (image.isEmpty()) return null;
    const { width } = image.getSize();
    return (width > SCREEN_PICTURE_WIDTH ? image.resize({ width: SCREEN_PICTURE_WIDTH, quality: "good" }) : image).toJPEG(SCREEN_PICTURE_QUALITY);
  }

  // The audience window phones watch as live video.
  function firstWindow() {
    const first = liveEntries()[0];
    return first ? first[1] : null;
  }

  // A phone's pen drawing, shown on every audience window while its slide is on screen.
  function sendInk(ink) {
    for (const [, win] of liveEntries()) win.webContents.send("output:ink", ink);
  }

  // A play, pause, seek or sound command for the slide's video, from the operator or an audience window's own play bar,
  // sent to every other audience window.
  function sendVideoCommand(event, input) {
    const sender = BrowserWindow.fromWebContents(event.sender);
    const fromAudience = liveEntries().some(([, win]) => win === sender);
    if (sender !== getOperatorWindow() && !fromAudience) return;
    const command = cleanVideoCommand(input);
    if (!command) return;
    for (const [, win] of liveEntries()) if (win !== sender) win.webContents.send("output:video", command);
  }

  // Passes the first audience window's video report to the operator; the others show the same video.
  function relayVideoStatus(event, input) {
    const first = liveEntries()[0];
    if (!first || BrowserWindow.fromWebContents(event.sender) !== first[1]) return;
    const status = cleanVideoStatus(input);
    if (status) onVideoStatus(status);
    const operatorWindow = getOperatorWindow();
    if (status && operatorWindow && !operatorWindow.isDestroyed()) operatorWindow.webContents.send("output:video-status", status);
  }

  // Reveals an output window once it signals it has rendered.
  function handleReady(event) {
    const win = BrowserWindow.fromWebContents(event.sender);
    const entry = liveEntries().find(([, candidate]) => candidate === win);
    if (!entry) return;
    // Replays the last pushed state before showing the window.
    if (lastOutputStatePayload) win.webContents.send("output:state", lastOutputStatePayload);
    const display = findDisplay(entry[0]);
    if (display) placeOnDisplay(win, display);
    broadcastOutputStatus();
  }

  return {
    listDisplays,
    outputStatusPayload,
    open,
    close: closeAll,
    handleDisplayRemoved: handleDisplaysChanged,
    handleDisplaysChanged,
    pushState,
    handleReady,
    capture,
    firstWindow,
    sendInk,
    sendVideoCommand,
    relayVideoStatus,
  };
}

module.exports = { createOutputWindowManager };
