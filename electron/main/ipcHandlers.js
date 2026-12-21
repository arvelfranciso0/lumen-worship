// IPC channel registration for the operator window.

const fs = require("node:fs");
const { ipcMain, shell } = require("electron");

function registerIpcHandlers({
  db, getOperatorWindow, gpuCompatFlagPath, gpuAccelerationDisabled, updater, outputWindowManager, remoteServer, stageWindowManager,
  screenStream,
}) {
  ipcMain.handle("repo:loadAll", () => db.loadAll());
  ipcMain.handle("repo:upsertSong", (_event, song) => db.upsertSong(song));
  ipcMain.handle("repo:deleteSong", (_event, id) => db.deleteSong(id));
  ipcMain.handle("repo:upsertLineup", (_event, lineup) => db.upsertLineup(lineup));
  ipcMain.handle("repo:deleteLineup", (_event, id) => db.deleteLineup(id));
  ipcMain.handle("repo:upsertSermon", (_event, sermon) => db.upsertSermon(sermon));
  ipcMain.handle("repo:deleteSermon", (_event, id) => db.deleteSermon(id));
  ipcMain.handle("repo:setSongOverride", (_event, songId, sections) => db.setSongOverride(songId, sections));
  ipcMain.handle("repo:deleteSongOverride", (_event, songId) => db.deleteSongOverride(songId));
  ipcMain.handle("repo:setPrefs", (_event, patch) => db.setPrefs(patch));
  ipcMain.handle("repo:addBackground", (_event, input) => db.addBackground(input));
  ipcMain.handle("repo:deleteBackground", (_event, id) => db.deleteBackground(id));
  ipcMain.handle("repo:addBibleTranslation", (_event, input) => db.addBibleTranslation(input));
  ipcMain.handle("repo:deleteBibleTranslation", (_event, code) => db.deleteBibleTranslation(code));
  ipcMain.handle("repo:getBibleTranslationData", (_event, code) => db.getBibleTranslationData(code));
  ipcMain.handle("repo:setSongMetaOverride", (_event, songId, patch) => db.setSongMetaOverride(songId, patch));
  ipcMain.handle("repo:deleteSongMetaOverride", (_event, songId) => db.deleteSongMetaOverride(songId));

  // Only allows http(s) URLs to be opened.
  ipcMain.handle("shell:openExternal", (_event, url) => {
    if (!/^https?:\/\//i.test(url)) return;
    return shell.openExternal(url);
  });

  ipcMain.handle("display:list", () => outputWindowManager.listDisplays());
  ipcMain.handle("display:status", () => outputWindowManager.outputStatusPayload());

  // Toggles OS-level fullscreen for the operator window.
  ipcMain.handle("window:setFullScreen", (_event, fullScreen) => {
    const operatorWindow = getOperatorWindow();
    if (operatorWindow && !operatorWindow.isDestroyed()) operatorWindow.setFullScreen(fullScreen);
  });

  // Reads/writes the GPU-acceleration compatibility flag; takes effect after restart.
  ipcMain.handle("compat:getGpuAccelerationDisabled", () => gpuAccelerationDisabled);
  ipcMain.handle("compat:setGpuAccelerationDisabled", (_event, disabled) => {
    if (disabled) fs.writeFileSync(gpuCompatFlagPath, "");
    else { try { fs.unlinkSync(gpuCompatFlagPath); } catch { /* already absent */ } }
  });

  ipcMain.handle("update:status", () => updater.getStatus());
  // Closes the app, installs the downloaded update and reopens it.
  ipcMain.handle("update:install", () => updater.requestRestart());
  ipcMain.handle("update:cancelInstall", () => updater.cancelRestart());
  ipcMain.handle("update:setAutoUpdateEnabled", (_event, enabled) => updater.setAutoUpdateEnabled(enabled));
  ipcMain.handle("update:setBetaUpdatesEnabled", (_event, enabled) => updater.setBetaUpdatesEnabled(enabled === true));
  // Starts downloading an available update the user chose to get (used for betas).
  ipcMain.handle("update:download", () => updater.downloadUpdate());

  ipcMain.handle("output:open", (_event, displayIds, title) => outputWindowManager.open(displayIds, title));
  ipcMain.handle("output:close", () => outputWindowManager.close());

  ipcMain.on("output:state", (event, payload) => {
    outputWindowManager.pushState(event, payload);
    remoteServer.pushSlideState(event, payload);
  });
  ipcMain.on("output:ready", (event) => outputWindowManager.handleReady(event));
  ipcMain.on("output:video", (event, command) => {
    outputWindowManager.sendVideoCommand(event, command);
    remoteServer.pushSlideVideo(event, command);
  });
  ipcMain.on("output:video-status", (event, status) => outputWindowManager.relayVideoStatus(event, status));
  ipcMain.on("screen-stream:answer", (event, payload) => screenStream.handleAnswer(event, payload));
  ipcMain.on("screen-stream:viewers", (event, count) => screenStream.handleViewers(event, count));

  // Phone remote: only the operator window may manage pairings or push state.
  const fromOperator = (event) => {
    const operatorWindow = getOperatorWindow();
    return !!operatorWindow && event.sender === operatorWindow.webContents;
  };
  const operatorOnly = (handler) => (event, ...args) => {
    if (!fromOperator(event)) throw new Error("Not allowed");
    return handler(...args);
  };
  ipcMain.handle("remote:status", operatorOnly(() => remoteServer.getStatus()));
  ipcMain.handle("remote:start", operatorOnly(() => remoteServer.start()));
  ipcMain.handle("remote:stop", operatorOnly(() => remoteServer.stop()));
  ipcMain.handle("remote:createPairing", operatorOnly((options) => remoteServer.createPairing(options || {})));
  ipcMain.handle("remote:updatePairing", operatorOnly((pairingId, changes) => remoteServer.updatePairing(pairingId, changes || {})));
  ipcMain.handle("remote:control", operatorOnly((action, itemId, allow) => remoteServer.operatorControl(action, itemId, allow)));
  ipcMain.handle("remote:resolveSubmission", operatorOnly((submissionId, accepted) => remoteServer.resolveSubmission(submissionId, accepted)));
  ipcMain.handle("remote:setPaused", operatorOnly((pairingId, paused) => remoteServer.setPaused(pairingId, paused)));
  ipcMain.handle("remote:disconnectPairing", operatorOnly((pairingId) => remoteServer.disconnectPairing(pairingId)));
  ipcMain.handle("remote:deletePairing", operatorOnly((pairingId) => remoteServer.deletePairing(pairingId)));
  ipcMain.handle("remote:setAddress", operatorOnly((address) => remoteServer.setAddress(address)));
  ipcMain.on("remote:state", (event, payload) => remoteServer.pushState(event, payload));
  ipcMain.on("remote:queryResult", (event, payload) => remoteServer.handleQueryResult(event, payload));

  // Stage screens: Wi-Fi devices use the remote server, windows on this computer a loopback-only one.
  ipcMain.handle("stage:setScreens", operatorOnly((screens) => remoteServer.setStageScreens(screens)));
  ipcMain.handle("stage:openWindow", operatorOnly(async (screenId, title, displayId) => {
    const url = await remoteServer.stageLocalUrl(screenId);
    if (!url) throw new Error("This stage screen isn't ready yet. Try again.");
    return stageWindowManager.open(screenId, url, String(title || "Stage screen").slice(0, 60), typeof displayId === "number" ? displayId : null);
  }));
  ipcMain.handle("stage:localUrl", operatorOnly((screenId) => remoteServer.stageLocalUrl(String(screenId || ""))));
  ipcMain.handle("stage:closeWindow", operatorOnly((screenId) => stageWindowManager.close(screenId)));
  ipcMain.handle("stage:windows", operatorOnly(() => stageWindowManager.list()));
  ipcMain.handle("display:identify", operatorOnly(() => stageWindowManager.identifyDisplays()));
  ipcMain.on("stage:state", (event, payload) => remoteServer.pushStageState(event, payload));
}

module.exports = { registerIpcHandlers };
