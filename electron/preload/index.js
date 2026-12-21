// Exposes window.electronAPI, matching the AppRepository interface.

const { contextBridge, ipcRenderer, webFrame } = require("electron");
const { parseBibleXml } = require("../bibleXml.js");

contextBridge.exposeInMainWorld("electronAPI", {
  loadAll: () => ipcRenderer.invoke("repo:loadAll"),
  upsertSong: (song) => ipcRenderer.invoke("repo:upsertSong", song),
  deleteSong: (id) => ipcRenderer.invoke("repo:deleteSong", id),
  upsertLineup: (lineup) => ipcRenderer.invoke("repo:upsertLineup", lineup),
  deleteLineup: (id) => ipcRenderer.invoke("repo:deleteLineup", id),
  upsertSermon: (sermon) => ipcRenderer.invoke("repo:upsertSermon", sermon),
  deleteSermon: (id) => ipcRenderer.invoke("repo:deleteSermon", id),
  setSongOverride: (songId, sections) => ipcRenderer.invoke("repo:setSongOverride", songId, sections),
  deleteSongOverride: (songId) => ipcRenderer.invoke("repo:deleteSongOverride", songId),
  setPrefs: (patch) => ipcRenderer.invoke("repo:setPrefs", patch),
  addBackground: (input) => ipcRenderer.invoke("repo:addBackground", input),
  deleteBackground: (id) => ipcRenderer.invoke("repo:deleteBackground", id),
  addBibleTranslation: (input) => ipcRenderer.invoke("repo:addBibleTranslation", input),
  deleteBibleTranslation: (code) => ipcRenderer.invoke("repo:deleteBibleTranslation", code),
  // Parses the raw translation data returned by the main process.
  getBibleTranslationData: (code) => ipcRenderer.invoke("repo:getBibleTranslationData", code).then(
    (raw) => raw ? (raw.format === "xml" ? parseBibleXml(raw.text) : JSON.parse(raw.text)) : null
  ),
  setSongMetaOverride: (songId, patch) => ipcRenderer.invoke("repo:setSongMetaOverride", songId, patch),
  deleteSongMetaOverride: (songId) => ipcRenderer.invoke("repo:deleteSongMetaOverride", songId),
});

// Exposes window.electronDisplay for the second-monitor output feature.
contextBridge.exposeInMainWorld("electronDisplay", {
  list: () => ipcRenderer.invoke("display:list"),
  getStatus: () => ipcRenderer.invoke("display:status"),
  onStatusChanged: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("output:status", handler);
    return () => ipcRenderer.removeListener("output:status", handler);
  },
  openOutput: (displayIds, title) => ipcRenderer.invoke("output:open", displayIds, title),
  onPresentationKey: (callback) => {
    const handler = (_event, keyPress) => callback(keyPress);
    ipcRenderer.on("presentation:key", handler);
    return () => ipcRenderer.removeListener("presentation:key", handler);
  },
  closeOutput: () => ipcRenderer.invoke("output:close"),
  sendState: (payload) => ipcRenderer.send("output:state", payload),
  sendVideoCommand: (command) => ipcRenderer.send("output:video", command),
  onVideoStatus: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("output:video-status", handler);
    return () => ipcRenderer.removeListener("output:video-status", handler);
  },
  onState: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("output:state", handler);
    return () => ipcRenderer.removeListener("output:state", handler);
  },
  notifyReady: () => ipcRenderer.send("output:ready"),
  setOperatorFullScreen: (fullScreen) => ipcRenderer.invoke("window:setFullScreen", fullScreen),
});

// Exposes window.electronShell for opening URLs in the system browser.
contextBridge.exposeInMainWorld("electronShell", {
  openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url),
});

// Exposes window.electronCompat for the GPU-acceleration compatibility toggle.
contextBridge.exposeInMainWorld("electronCompat", {
  getGpuAccelerationDisabled: () => ipcRenderer.invoke("compat:getGpuAccelerationDisabled"),
  setGpuAccelerationDisabled: (disabled) => ipcRenderer.invoke("compat:setGpuAccelerationDisabled", disabled),
});

// Exposes window.electronZoom for the Settings "Interface size" option.
contextBridge.exposeInMainWorld("electronZoom", {
  setZoomFactor: (factor) => webFrame.setZoomFactor(factor),
});

// Exposes window.electronUpdater for update status and install control.
contextBridge.exposeInMainWorld("electronUpdater", {
  getStatus: () => ipcRenderer.invoke("update:status"),
  onStatusChanged: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("update:status", handler);
    return () => ipcRenderer.removeListener("update:status", handler);
  },
  installUpdate: () => ipcRenderer.invoke("update:install"),
  cancelInstall: () => ipcRenderer.invoke("update:cancelInstall"),
  setAutoUpdateEnabled: (enabled) => ipcRenderer.invoke("update:setAutoUpdateEnabled", enabled),
  setBetaUpdatesEnabled: (enabled) => ipcRenderer.invoke("update:setBetaUpdatesEnabled", enabled),
  downloadUpdate: () => ipcRenderer.invoke("update:download"),
});

// Exposes window.electronRemote for the phone remote.
contextBridge.exposeInMainWorld("electronRemote", {
  getStatus: () => ipcRenderer.invoke("remote:status"),
  onStatusChanged: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("remote:status", handler);
    return () => ipcRenderer.removeListener("remote:status", handler);
  },
  start: () => ipcRenderer.invoke("remote:start"),
  stop: () => ipcRenderer.invoke("remote:stop"),
  createPairing: (options) => ipcRenderer.invoke("remote:createPairing", options),
  updatePairing: (pairingId, changes) => ipcRenderer.invoke("remote:updatePairing", pairingId, changes),
  control: (action, itemId, allow) => ipcRenderer.invoke("remote:control", action, itemId, allow),
  resolveSubmission: (submissionId, accepted) => ipcRenderer.invoke("remote:resolveSubmission", submissionId, accepted),
  setPaused: (pairingId, paused) => ipcRenderer.invoke("remote:setPaused", pairingId, paused),
  disconnectPairing: (pairingId) => ipcRenderer.invoke("remote:disconnectPairing", pairingId),
  deletePairing: (pairingId) => ipcRenderer.invoke("remote:deletePairing", pairingId),
  setAddress: (address) => ipcRenderer.invoke("remote:setAddress", address),
  sendState: (payload) => ipcRenderer.send("remote:state", payload),
  onCommand: (callback) => {
    const handler = (_event, command) => callback(command);
    ipcRenderer.on("remote:command", handler);
    return () => ipcRenderer.removeListener("remote:command", handler);
  },
  onQuery: (callback) => {
    const handler = (_event, query) => callback(query);
    ipcRenderer.on("remote:query", handler);
    return () => ipcRenderer.removeListener("remote:query", handler);
  },
  sendQueryResult: (requestId, result) => ipcRenderer.send("remote:queryResult", { requestId, result }),
});

// Exposes window.electronStage for stage screens; status arrives through electronRemote.
contextBridge.exposeInMainWorld("electronStage", {
  setScreens: (screens) => ipcRenderer.invoke("stage:setScreens", screens),
  openWindow: (screenId, title, displayId) => ipcRenderer.invoke("stage:openWindow", screenId, title, displayId),
  closeWindow: (screenId) => ipcRenderer.invoke("stage:closeWindow", screenId),
  localUrl: (screenId) => ipcRenderer.invoke("stage:localUrl", screenId),
  getWindows: () => ipcRenderer.invoke("stage:windows"),
  onWindowsChanged: (callback) => {
    const handler = (_event, windows) => callback(windows);
    ipcRenderer.on("stage:windows", handler);
    return () => ipcRenderer.removeListener("stage:windows", handler);
  },
  identifyDisplays: () => ipcRenderer.invoke("display:identify"),
  sendState: (payload) => ipcRenderer.send("stage:state", payload),
});
