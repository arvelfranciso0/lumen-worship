// Preload for the output window; exposes only onState, onInk, the video command and status calls, and notifyReady.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronDisplay", {
  onState: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("output:state", handler);
    return () => ipcRenderer.removeListener("output:state", handler);
  },
  onInk: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("output:ink", handler);
    return () => ipcRenderer.removeListener("output:ink", handler);
  },
  onVideoCommand: (callback) => {
    const handler = (_event, command) => callback(command);
    ipcRenderer.on("output:video", handler);
    return () => ipcRenderer.removeListener("output:video", handler);
  },
  sendVideoStatus: (status) => ipcRenderer.send("output:video-status", status),
  sendVideoCommand: (command) => ipcRenderer.send("output:video", command),
  notifyReady: () => ipcRenderer.send("output:ready"),
});
