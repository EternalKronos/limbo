const { contextBridge, ipcRenderer } = require("electron");
const { pathToFileURL } = require("url");
const path = require("path");

contextBridge.exposeInMainWorld("limbo", {
  home: pathToFileURL(path.join(__dirname, "home.html")).href,
  core: pathToFileURL(__dirname).href,
  on: (ch, fn) => ipcRenderer.on(ch, (_e, ...a) => fn(...a)),
  fullscreen: on => ipcRenderer.send("set-fullscreen", on),
  toggleFullscreen: () => ipcRenderer.send("toggle-fullscreen"),
  title: t => ipcRenderer.send("set-title", t),
  clearData: () => ipcRenderer.send("clear-data"),
  platform: process.platform,
  info: () => ipcRenderer.invoke("limbo-info"),
  checkUpdates: () => ipcRenderer.invoke("limbo-check"),
  restart: () => ipcRenderer.send("limbo-restart"),
  fetch: (url, opts = {}) => ipcRenderer.invoke("limbo:fetch", { url, ...opts }),
  get: key => ipcRenderer.invoke("limbo:get", key),
  set: (key, value) => ipcRenderer.invoke("limbo:set", key, value),
  visit: (url, title, incognito, from) => ipcRenderer.send("limbo:visit", url, title, incognito, from),
  saveSession: urls => ipcRenderer.send("limbo:session", urls),
  handoff: data => ipcRenderer.invoke("limbo:handoff-put", data),
  saveCapture: (dataUrl, name) => ipcRenderer.invoke("limbo:save-capture", dataUrl, name),
  captureFull: (wcid, name) => ipcRenderer.invoke("limbo:capture-full", wcid, name),
  offlineSave: (url, data) => ipcRenderer.invoke("limbo:offline-save", url, data),
  permAnswer: (id, allow, remember) => ipcRenderer.send("limbo:perm-answer", id, allow, remember),
  readabilitySrc: () => ipcRenderer.invoke("limbo:readability-src"),
  pdf: (wcid, title) => ipcRenderer.invoke("limbo:pdf", wcid, title),
  copy: text => ipcRenderer.send("limbo:copy", text),
  remember: (url, title, text) => ipcRenderer.send("limbo:remember", url, title, text),
});
