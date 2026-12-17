const { contextBridge, ipcRenderer } = require("electron");
const { pathToFileURL } = require("url");
const path = require("path");

contextBridge.exposeInMainWorld("limbo", {
  home: pathToFileURL(path.join(__dirname, "home.html")).href,
  on: (ch, fn) => ipcRenderer.on(ch, (_e, ...a) => fn(...a)),
  fullscreen: on => ipcRenderer.send("set-fullscreen", on),
  toggleFullscreen: () => ipcRenderer.send("toggle-fullscreen"),
  title: t => ipcRenderer.send("set-title", t),
  clearData: () => ipcRenderer.send("clear-data"),
  platform: process.platform,
  info: () => ipcRenderer.invoke("limbo-info"),
  checkUpdates: () => ipcRenderer.invoke("limbo-check"),
  restart: () => ipcRenderer.send("limbo-restart"),
});
