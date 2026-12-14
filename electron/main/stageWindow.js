// Stage screen windows on this computer: full screen on a chosen display, or a normal window.

const { BrowserWindow, screen } = require("electron");
const { forwardPresentationKey } = require("./presentationKeys");

const IDENTIFY_MS = 3000;

function createStageWindowManager({ getOperatorWindow }) {
  // screenId → { window, displayId }
  const stageWindows = new Map();
  let identifyWindows = [];

  function list() {
    return [...stageWindows].map(([screenId, entry]) => ({ screenId, displayId: entry.displayId }));
  }

  function broadcast() {
    const operatorWindow = getOperatorWindow();
    if (operatorWindow && !operatorWindow.isDestroyed()) operatorWindow.webContents.send("stage:windows", list());
  }

  function findDisplay(displayId) {
    return displayId == null ? null : screen.getAllDisplays().find((display) => display.id === displayId) ?? null;
  }

  function placeOnDisplay(stageWindow, display) {
    // Listed in Alt+Tab and the taskbar only on this laptop's screen, where Lumen can hide it.
    stageWindow.setSkipTaskbar(display.id !== screen.getPrimaryDisplay().id);
    stageWindow.setFullScreen(false);
    stageWindow.setBounds(display.bounds);
    stageWindow.setFullScreen(true);
  }

  // Opens (or moves) a stage screen; with a display it fills that display without a frame.
  function open(screenId, url, title, displayId) {
    const display = findDisplay(displayId);
    const existing = stageWindows.get(screenId);
    if (existing && !existing.window.isDestroyed()) {
      const wantsFrame = !display;
      const hasFrame = existing.displayId === null;
      if (wantsFrame === hasFrame) {
        if (display) placeOnDisplay(existing.window, display);
        existing.displayId = display ? display.id : null;
        if (display && display.id !== screen.getPrimaryDisplay().id) existing.window.showInactive();
        else {
          existing.window.show();
          existing.window.focus();
        }
        broadcast();
        return list();
      }
      close(screenId);
    }

    const bounds = display
      ? display.bounds
      : (() => {
        const workArea = screen.getPrimaryDisplay().workArea;
        const width = Math.min(1280, Math.round(workArea.width * 0.7));
        const height = Math.round((width * 9) / 16);
        return { x: workArea.x + Math.round((workArea.width - width) / 2), y: workArea.y + Math.round((workArea.height - height) / 2), width, height };
      })();
    const stageWindow = new BrowserWindow({
      ...bounds,
      title: title + " · Lumen",
      frame: !display,
      skipTaskbar: !!display && display.id !== screen.getPrimaryDisplay().id,
      show: false,
      backgroundColor: "#000000",
      autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });
    stageWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    stageWindow.webContents.on("will-navigate", (navigationEvent) => navigationEvent.preventDefault());
    stageWindow.on("page-title-updated", (titleEvent) => titleEvent.preventDefault());
    stageWindow.webContents.on("before-input-event", (inputEvent, input) => {
      if (input.type !== "keyDown") return;
      // Esc closes this screen and ends the show; other keys still move the slides in Lumen.
      if (input.key === "Escape") {
        inputEvent.preventDefault();
        close(screenId);
        forwardPresentationKey(getOperatorWindow, input);
      } else if (!display && input.key === "F11") {
        inputEvent.preventDefault();
        stageWindow.setFullScreen(!stageWindow.isFullScreen());
      } else {
        inputEvent.preventDefault();
        forwardPresentationKey(getOperatorWindow, input);
      }
    });
    stageWindow.once("ready-to-show", () => {
      if (display) placeOnDisplay(stageWindow, display);
      // On a second monitor Lumen keeps the keyboard; on this computer's own screen the stage screen takes it.
      if (display && display.id !== screen.getPrimaryDisplay().id) stageWindow.showInactive();
      else stageWindow.show();
    });
    stageWindow.on("closed", () => {
      if (stageWindows.get(screenId)?.window === stageWindow) stageWindows.delete(screenId);
      broadcast();
    });
    stageWindow.loadURL(url);
    stageWindows.set(screenId, { window: stageWindow, displayId: display ? display.id : null });
    broadcast();
    return list();
  }

  function close(screenId) {
    const entry = stageWindows.get(screenId);
    stageWindows.delete(screenId);
    if (entry && !entry.window.isDestroyed()) entry.window.close();
    broadcast();
    return list();
  }

  function closeAll() {
    for (const screenId of [...stageWindows.keys()]) close(screenId);
  }

  // Closes full-screen stage windows whose display was unplugged.
  function handleDisplaysChanged() {
    for (const [screenId, entry] of stageWindows) {
      if (entry.displayId !== null && !findDisplay(entry.displayId)) close(screenId);
    }
  }

  // Shows each display's number in big type for a few seconds.
  function identifyDisplays() {
    for (const identifyWindow of identifyWindows) if (!identifyWindow.isDestroyed()) identifyWindow.close();
    identifyWindows = screen.getAllDisplays().map((display, displayIndex) => {
      const size = Math.round(Math.min(display.bounds.width, display.bounds.height) * 0.3);
      const identifyWindow = new BrowserWindow({
        x: display.bounds.x + Math.round((display.bounds.width - size) / 2),
        y: display.bounds.y + Math.round((display.bounds.height - size) / 2),
        width: size, height: size,
        frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false,
        show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false },
      });
      const html = "<body style=\"margin:0;height:100vh;display:flex;align-items:center;justify-content:center;"
        + "background:rgba(124,92,255,.92);border-radius:24px;color:#fff;font:700 " + Math.round(size * 0.6)
        + "px system-ui,sans-serif\">" + (displayIndex + 1) + "</body>";
      identifyWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
      identifyWindow.once("ready-to-show", () => identifyWindow.showInactive());
      return identifyWindow;
    });
    const shown = identifyWindows;
    setTimeout(() => {
      for (const identifyWindow of shown) if (!identifyWindow.isDestroyed()) identifyWindow.close();
    }, IDENTIFY_MS);
  }

  return { open, close, closeAll, list, handleDisplaysChanged, identifyDisplays };
}

module.exports = { createStageWindowManager };
