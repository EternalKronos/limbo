// Se carga en cada pestaña. Solo da funciones a las páginas propias de Limbo (archivos locales);
// el proceso principal vuelve a comprobarlo en cada llamada.
const { contextBridge, ipcRenderer } = require("electron");

if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("limboAPI", {
    fetch: (url, opts = {}) => ipcRenderer.invoke("limbo:fetch", { url, ...opts }),
    get: key => ipcRenderer.invoke("limbo:get", key),
    set: (key, value) => ipcRenderer.invoke("limbo:set", key, value),
    openTab: (url, focus = true) => ipcRenderer.send("limbo:open-tab", url, focus),
    shell: (cmd, arg) => ipcRenderer.send("limbo:navigate-shell", cmd, arg),
    logSearch: q => ipcRenderer.send("limbo:search-log", q),
    take: id => ipcRenderer.invoke("limbo:handoff-take", id),
    downloads: () => ipcRenderer.invoke("limbo:downloads"),
    showFile: p => ipcRenderer.send("limbo:show-file", p),
    openFile: p => ipcRenderer.send("limbo:open-file", p),
    info: () => ipcRenderer.invoke("limbo-info"),
    onChanged: fn => ipcRenderer.on("limbo:changed", (_e, key) => fn(key)),
  });
}
