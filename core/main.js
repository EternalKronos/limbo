// Limbo — núcleo (se actualiza solo desde GitHub)
const { app, BrowserWindow, Menu, ipcMain, clipboard, session, nativeImage } = require("electron");
const path = require("path");

// Se presenta como un Chrome normal para que las webs (YouTube, Google…) funcionen igual
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
app.userAgentFallback = UA;
app.setName("Limbo");
if (process.platform === "win32") app.setAppUserModelId("Limbo");

let win;
const send = (ch, ...a) => win && !win.isDestroyed() && win.webContents.send(ch, ...a);

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 640, minHeight: 420,
    backgroundColor: "#0e0e10", title: "Limbo",
    icon: nativeImage.createFromPath(path.join(__dirname, "icon.png")),
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0e0e10", symbolColor: "#9a9aa1", height: 40 },
    webPreferences: { preload: path.join(__dirname, "preload.js"), webviewTag: true, contextIsolation: true, sandbox: false },
  });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, "shell.html"));
  win.on("enter-full-screen", () => send("win-fullscreen", true));
  win.on("leave-full-screen", () => send("win-fullscreen", false));
}

// Atajos de teclado: funcionan tanto en la barra como dentro de las webs
function shortcut(input) {
  if (input.type !== "keyDown") return null;
  const c = input.control || input.meta, k = input.key.toLowerCase();
  if (c && input.shift && k === "t") return "reopen";
  if (c && k === "t") return "new-tab";
  if (c && k === "w") return "close-tab";
  if (c && (k === "l" || k === "k")) return "focus-address";
  if (c && k === "r" || k === "f5") return "reload";
  if (c && k === "f") return "find";
  if (c && k === "tab") return input.shift ? "prev-tab" : "next-tab";
  if (c && (k === "+" || k === "=")) return "zoom-in";
  if (c && k === "-") return "zoom-out";
  if (c && k === "0") return "zoom-reset";
  if (input.alt && k === "arrowleft") return "back";
  if (input.alt && k === "arrowright") return "forward";
  if (input.alt && k === "home") return "home";
  if (k === "f11") return "fullscreen";
  if (k === "escape") return "escape";
  if (c && /^[1-9]$/.test(k)) return "tab-" + k;
  return null;
}

app.on("web-contents-created", (_e, contents) => {
  contents.on("before-input-event", (ev, input) => {
    const cmd = shortcut(input);
    if (!cmd) return;
    if (cmd === "escape" && contents.getType() !== "webview") return;
    if (cmd === "escape") { send("cmd", "escape"); return; }
    ev.preventDefault();
    send("cmd", cmd);
  });

  if (contents.getType() !== "webview") return;

  // Enlaces que abren ventana nueva → pestaña nueva dentro de Limbo
  contents.setWindowOpenHandler(({ url, disposition }) => {
    send("open-tab", url, disposition !== "background-tab");
    return { action: "deny" };
  });

  // Menú del botón derecho
  contents.on("context-menu", (_e, p) => {
    const t = [];
    if (p.linkURL) t.push(
      { label: "Abrir enlace en pestaña nueva", click: () => send("open-tab", p.linkURL, false) },
      { label: "Copiar dirección del enlace", click: () => clipboard.writeText(p.linkURL) }, { type: "separator" });
    if (p.mediaType === "image" && p.srcURL) t.push(
      { label: "Abrir imagen en pestaña nueva", click: () => send("open-tab", p.srcURL, true) },
      { label: "Guardar imagen como…", click: () => contents.downloadURL(p.srcURL) },
      { label: "Copiar imagen", click: () => contents.copyImageAt(p.x, p.y) }, { type: "separator" });
    if (p.isEditable) t.push({ role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, { type: "separator" },
      { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" }, { role: "selectAll", label: "Seleccionar todo" });
    else if (p.selectionText) t.push({ role: "copy", label: "Copiar" },
      { label: `Buscar «${p.selectionText.trim().slice(0, 30)}» en Limbo`, click: () => send("search-tab", p.selectionText.trim()) });
    if (!p.isEditable) {
      if (t.length && t[t.length - 1].type !== "separator") t.push({ type: "separator" });
      t.push(
        { label: "Atrás", enabled: contents.navigationHistory.canGoBack(), click: () => contents.navigationHistory.goBack() },
        { label: "Adelante", enabled: contents.navigationHistory.canGoForward(), click: () => contents.navigationHistory.goForward() },
        { label: "Recargar", click: () => contents.reload() }, { type: "separator" },
        { label: "Inspeccionar", click: () => contents.inspectElement(p.x, p.y) });
    }
    Menu.buildFromTemplate(t).popup({ window: win });
  });
});

ipcMain.on("set-fullscreen", (_e, on) => win && win.setFullScreen(!!on));
ipcMain.on("toggle-fullscreen", () => win && win.setFullScreen(!win.isFullScreen()));
ipcMain.on("set-title", (_e, t) => win && win.setTitle(t ? `${t} — Limbo` : "Limbo"));
ipcMain.on("clear-data", async () => {
  await session.fromPartition("persist:limbo").clearStorageData();
  await session.fromPartition("persist:limbo").clearCache();
  send("data-cleared");
});

// Descargas: aviso en la barra
app.whenReady().then(() => {
  const ses = session.fromPartition("persist:limbo");
  ses.setUserAgent(UA);
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(["fullscreen", "clipboard-sanitized-write", "media", "pointerLock"].includes(perm)));
  ses.on("will-download", (_e, item) => {
    send("download", { name: item.getFilename(), state: "start" });
    item.once("done", (_ev, state) => send("download", { name: item.getFilename(), state, path: item.getSavePath() }));
  });
  createWindow();
});

// Si se vuelve a abrir Limbo, se usa la ventana que ya está abierta
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); send("cmd", "new-tab"); } });

// ---------- actualizaciones (las gestiona el arrancador) ----------
const L = global.LIMBO || { state: { core: "dev", engine: app.getVersion(), status: "idle" }, onStatus() {}, check: async () => false, restart: () => { app.relaunch(); app.exit(0); } };
L.onStatus(s => send("update", s));
ipcMain.handle("limbo-info", () => L.state);
ipcMain.handle("limbo-check", async () => { await L.check(); return L.state; });
ipcMain.on("limbo-restart", () => L.restart());
app.on("window-all-closed", () => app.quit());
