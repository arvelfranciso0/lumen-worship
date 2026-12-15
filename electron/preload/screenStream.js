// Preload for the hidden screen video window; exposes only the offer, stop and source messages and its replies.

const { contextBridge, ipcRenderer } = require("electron");

const listen = (channel) => (callback) => {
  ipcRenderer.on(channel, (_event, payload) => callback(payload));
};

contextBridge.exposeInMainWorld("screenStream", {
  onOffer: listen("screen-stream:offer"),
  onStop: listen("screen-stream:stop"),
  onSource: listen("screen-stream:source"),
  sendAnswer: (payload) => ipcRenderer.send("screen-stream:answer", payload),
  sendViewers: (count) => ipcRenderer.send("screen-stream:viewers", count),
});
