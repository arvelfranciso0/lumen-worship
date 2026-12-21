const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow, dialog, screen } = require("electron");
const { openDatabase } = require("../db/openDatabase.js");
const { resolveAppUrl, closeStaticServer } = require("./staticServer.js");
const { createOutputWindowManager } = require("./outputWindow.js");
const { createUpdater } = require("./updater.js");
const { registerMediaProtocolScheme, registerMediaProtocolHandler } = require("./mediaProtocol.js");
const { registerIpcHandlers } = require("./ipcHandlers.js");
const { createRemoteServer } = require("./remoteServer.js");
const { createStageWindowManager } = require("./stageWindow.js");
const { createScreenStream } = require("./screenStream.js");
const { guardNavigation } = require("./navigationGuard.js");
const { findRunningInstall, showInstallingMessage } = require("./installingMessage.js");

let db;
let operatorWindow;

const getOperatorWindow = () => operatorWindow;

const updater = createUpdater({ getOperatorWindow });
const outputWindowManager = createOutputWindowManager({
  getOperatorWindow, resolveAppUrl,
  onOutputChanged: () => {
    remoteServer.refreshScreen();
    screenStream.sourceChanged();
  },
  onVideoStatus: (status) => remoteServer.pushVideoStatus(status),
});
const screenStream = createScreenStream({ getSourceWindow: () => outputWindowManager.firstWindow() });
const remoteServer = createRemoteServer({
  getOperatorWindow, captureOutput: () => outputWindowManager.capture(), sendInk: (ink) => outputWindowManager.sendInk(ink),
  requestStream: (viewerId, offer) => screenStream.answer(viewerId, offer), stopStream: (viewerId) => screenStream.stop(viewerId),
  resolveAppUrl, mediaDir: path.join(app.getPath("userData"), "backgrounds"),
});
const stageWindowManager = createStageWindowManager({ getOperatorWindow });

// Reads the GPU-acceleration compatibility flag from a marker file before app.ready.
const gpuCompatFlagPath = path.join(app.getPath("userData"), "disable-gpu-acceleration");
const gpuAccelerationDisabled = fs.existsSync(gpuCompatFlagPath);
if (gpuAccelerationDisabled) app.disableHardwareAcceleration();

registerMediaProtocolScheme();

// Stops Windows from treating an unfocused output window as hidden, which pauses its videos,
// and lets phones reach this computer's address for the live screen video.
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns");
app.commandLine.appendSwitch("disable-background-media-suspend");

async function createWindow() {
  operatorWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    icon: path.join(__dirname, "..", "..", "public", "lumen.ico"),
    // Hides the menu bar without removing it, so text-input accelerators still work.
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // Disabled so preload/index.js can require its sibling bibleXml.js module.
      sandbox: false,
    },
  });
  guardNavigation(operatorWindow.webContents);
  operatorWindow.loadURL(await resolveAppUrl());
  operatorWindow.on("closed", () => {
    operatorWindow = null;
    // Closes the output window when the operator window closes.
    outputWindowManager.close();
    stageWindowManager.closeAll();
    remoteServer.shutdown();
    screenStream.shutdown();
  });
}

// Tells the operator their saved data was unreadable and where the old file went.
function warnAboutDamagedData(damagedCopyPath) {
  dialog.showMessageBox({
    type: "warning",
    title: "Lumen Worship",
    message: "Lumen couldn't read its saved data, so it started with an empty library.",
    detail: "The damaged file was kept here, in case it can be recovered:\n" + damagedCopyPath,
  });
}

app.whenReady().then(() => {
  // Opened while its update is still installing: says so and gets out of the installer's way.
  const runningInstall = app.isPackaged ? findRunningInstall(app.getPath("userData"), app.getVersion()) : null;
  if (runningInstall) {
    showInstallingMessage(runningInstall, { appName: app.getName(), exePath: process.execPath });
    app.exit(0);
    return;
  }
  let damagedCopyPath = null;
  try {
    ({ db, damagedCopyPath } = openDatabase(path.join(app.getPath("userData"), "lumen.db")));
  } catch (error) {
    dialog.showErrorBox("Lumen can't open its saved data", String(error?.message ?? error));
    app.quit();
    return;
  }
  if (damagedCopyPath) warnAboutDamagedData(damagedCopyPath);
  const persistedPrefs = db.loadAll().prefs;
  if (typeof persistedPrefs.autoUpdateEnabled === "boolean") updater.setPersistedAutoUpdateEnabled(persistedPrefs.autoUpdateEnabled);
  if (typeof persistedPrefs.betaUpdatesEnabled === "boolean") updater.setPersistedBetaUpdatesEnabled(persistedPrefs.betaUpdatesEnabled);

  const backgroundsDir = path.join(app.getPath("userData"), "backgrounds");
  registerMediaProtocolHandler(backgroundsDir);

  registerIpcHandlers({
    db, getOperatorWindow, gpuCompatFlagPath, gpuAccelerationDisabled, updater, outputWindowManager, remoteServer, stageWindowManager,
    screenStream,
  });
  createWindow();
  // Checks for updates only in packaged builds.
  updater.checkForUpdatesIfEnabled();

  screen.on("display-added", outputWindowManager.handleDisplaysChanged);
  screen.on("display-removed", outputWindowManager.handleDisplayRemoved);
  screen.on("display-removed", stageWindowManager.handleDisplaysChanged);
  screen.on("display-metrics-changed", outputWindowManager.handleDisplaysChanged);

  app.on("activate", () => {
    if (!operatorWindow || operatorWindow.isDestroyed()) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Runs once every window has closed, so what a window saves as it closes still reaches the database.
app.on("will-quit", () => {
  if (db) db.close();
  closeStaticServer();
  remoteServer.shutdown();
  screenStream.shutdown();
  updater.installAfterClose();
});
