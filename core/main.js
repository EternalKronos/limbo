// Limbo — núcleo (se actualiza solo desde GitHub)
const { app, BrowserWindow, Menu, ipcMain, clipboard, session, nativeImage, nativeTheme, shell, net } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

// Se presenta como un Chrome normal para que las webs (YouTube, Google…) funcionen igual
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
app.userAgentFallback = UA;
if (process.platform === "win32") app.setAppUserModelId("Limbo");

const CORE_URL = pathToFileURL(__dirname).href.replace(/\/$/, "") + "/";
let win;
const send = (ch, ...a) => win && !win.isDestroyed() && win.webContents.send(ch, ...a);

/* =========================================================
   Datos guardados (ajustes, historial, marcadores…) en un JSON
   ========================================================= */
const DATA_FILE = path.join(app.getPath("userData"), "limbo-data.json");
const DEFAULTS = {
  settings: {
    source: "directo",        // directo | nube
    region: "es",             // es | global
    safe: "moderado",         // estricto | moderado | desactivado
    newTab: false,            // abrir resultados en pestaña nueva
    mixed: true,              // imágenes y vídeos dentro de "Todo"
    city: "Murcia",           // ciudad por defecto para el tiempo
    history: true,            // guardar historial de navegación
    adblock: true,            // bloquear anuncios y rastreadores
    darkWeb: true,            // pedir a las webs su modo oscuro
    restore: true,            // reabrir las pestañas de la última vez
    suggest: true,            // sugerencias al escribir
    cleanLinks: true,         // quitar parámetros de rastreo de los enlaces
    gpc: true,                // pedir a las webs que no vendan tus datos (GPC)
    cookieReject: true,       // rechazar solo los avisos de cookies
    spell: true,              // corrector ortográfico
    startInfo: true,          // fecha, hora y tiempo en la página de inicio
    memory: true,             // recordar el texto de las páginas visitadas (solo en este ordenador)
    highlightQ: true,         // resaltar lo buscado al abrir un resultado
    resume: true,             // recordar por dónde ibas leyendo
    autoDark: false,          // oscurecer todas las webs claras
    autoPip: false,           // al cambiar de pestaña, el vídeo que suena sigue en una ventanita
    lookup: true,             // diccionario al hacer doble clic en webs en inglés
    safeBrowsing: true,       // avisar antes de abrir webs de suplantación o virus conocidas
    httpsFirst: true,         // abrir las webs con conexión segura (https) siempre que se pueda
    askDownload: false,       // preguntar dónde guardar cada descarga
    ytAds: true,              // saltar los anuncios de YouTube
    usage: true,              // contar el tiempo que pasas en cada web (solo en este ordenador)
    vtabs: false,             // pestañas en una columna a la izquierda
    bmbar: false,             // barra de marcadores bajo la de direcciones
    sponsorBlock: true,       // saltar patrocinios dentro de los vídeos (SponsorBlock)
    darkSites: [],            // webs que el usuario ha pedido oscurecer
    customBangs: "",          // atajos propios: una línea por atajo, «!clave dirección-con-%s»
    hideRules: {},            // elementos ocultados por el usuario: { "web.com": ["selector", …] }
    zoomSites: {},            // zoom recordado por web
    perms: {},                // permisos por sitio: { "https://meet.google.com": { media: "allow" } }
    focusSites: ["youtube.com", "tiktok.com", "instagram.com", "x.com", "twitter.com", "reddit.com", "twitch.tv", "netflix.com", "facebook.com", "9gag.com"],
  },
  history: [], bookmarks: [], blocked: [], raised: [], session: [], searches: [], focus: { until: 0 }, marks: [], reading: {}, searchLog: [], collections: [], watches: [], usage: {},
  panel: { on: false, w: 380, cur: "notas", sites: [] }, notes: "", feeds: [],
};
let DB;
try { DB = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch { DB = {}; }
for (const k in DEFAULTS) if (DB[k] === undefined) DB[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
DB.settings = { ...DEFAULTS.settings, ...DB.settings };
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(DATA_FILE + ".tmp", JSON.stringify(DB)); fs.renameSync(DATA_FILE + ".tmp", DATA_FILE); } catch {} }, 400); };
app.on("will-quit", () => { clearTimeout(saveT); try { fs.writeFileSync(DATA_FILE, JSON.stringify(DB)); } catch {} });
function broadcast(ch, ...a) { for (const w of require("electron").webContents.getAllWebContents()) { try { w.send(ch, ...a); } catch {} } }

/* =========================================================
   Seguridad: solo las páginas propias de Limbo usan estas funciones
   ========================================================= */
const isInternal = e => { const u = (e.senderFrame && e.senderFrame.url) || (e.sender && e.sender.getURL()) || ""; return u.startsWith(CORE_URL); };
const guard = fn => async (e, ...a) => { if (!isInternal(e)) throw new Error("no permitido"); return fn(e, ...a); };

/* =========================================================
   Búsquedas directas: Limbo pide los datos él mismo
   ========================================================= */
const ALLOW = [
  /(^|\.)yahoo\.com$/, /(^|\.)bing\.com$/, /(^|\.)bing\.net$/, /(^|\.)duckduckgo\.com$/, /^www\.youtube\.com$/,
  /(^|\.)wikipedia\.org$/, /(^|\.)wiktionary\.org$/, /(^|\.)wikimedia\.org$/, /^api\.wikimedia\.org$/, /^www\.wikidata\.org$/,
  /(^|\.)open-meteo\.com$/, /^api\.frankfurter\.app$/, /^news\.google\.com$/, /^r\.jina\.ai$/,
  /^api\.github\.com$/, /^registry\.npmjs\.org$/, /^api\.npmjs\.org$/, /^pypi\.org$/, /^api\.coingecko\.com$/,
  /^api\.mymemory\.translated\.net$/, /^wiby\.me$/, /^archive\.org$/, /^api\.ipify\.org$/, /^ipapi\.co$/,
  /^api\.dictionaryapi\.dev$/, /^api\.datamuse\.com$/, /^site\.api\.espn\.com$/, /^api\.stackexchange\.com$/, /^raw\.githubusercontent\.com$/, /^nominatim\.openstreetmap\.org$/, /^photon\.komoot\.io$/, /^api\.worldbank\.org$/, /^date\.nager\.at$/, /^date\.nager\.at$/, /^api\.openalex\.org$/, /^openlibrary\.org$/,
];
const privateHost = h => /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|\[?::1\]?)$/i.test(h) ||
  /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
let searchSes;
function decode(buf, type) {
  const cs = (/charset=([\w-]+)/i.exec(type || "") || [])[1] || "utf-8";
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder().decode(buf); }
}
async function rawFetch(url, { method = "GET", headers = {}, body, timeout = 15000 } = {}) {
  const r = await Promise.race([
    searchSes.fetch(url, { method, body, redirect: "follow", headers: { "Accept-Language": "es-ES,es;q=0.9,en;q=0.6", ...headers } }),
    new Promise((_, no) => setTimeout(() => no(new Error("tiempo de espera agotado")), timeout)),
  ]);
  const buf = await r.arrayBuffer();
  if (buf.byteLength > 8e6) throw new Error("respuesta demasiado grande");
  return { status: r.status, url: r.url, type: r.headers.get("content-type") || "", text: decode(buf, r.headers.get("content-type")) };
}
// Yahoo (Europa) a veces pide aceptar cookies antes de buscar: se rechazan solas
async function passConsent(res) {
  if (!/consent\.(yahoo|youtube|google)\.com/.test(res.url)) return null;
  const form = (/<form[^>]*method="?post"?[^>]*>([\s\S]*?)<\/form>/i.exec(res.text) || [])[0];
  if (!form) return null;
  const action = (/action="([^"]*)"/i.exec(form) || [])[1] || res.url;
  const fields = new URLSearchParams();
  for (const m of form.matchAll(/<input[^>]*type="hidden"[^>]*>/gi)) {
    const n = (/name="([^"]+)"/.exec(m[0]) || [])[1], v = (/value="([^"]*)"/.exec(m[0]) || [])[1] || "";
    if (n) fields.append(n, v.replace(/&amp;/g, "&"));
  }
  fields.append("reject", "reject");
  return rawFetch(new URL(action.replace(/&amp;/g, "&"), res.url).href, { method: "POST", body: fields.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
}
ipcMain.handle("limbo:fetch", guard(async (_e, { url, headers, any, method, body }) => {
  const u = new URL(url);
  if (u.protocol !== "https:" && !(any && u.protocol === "http:")) throw new Error("dirección no permitida");
  if (!(ALLOW.some(r => r.test(u.hostname)) || (any && !privateHost(u.hostname)))) throw new Error("sitio no permitido: " + u.hostname);
  let res = await rawFetch(url, { headers, method, body });
  const after = await passConsent(res).catch(() => null);
  if (after) res = /consent\./.test(after.url) ? after : await rawFetch(url, { headers });
  return res;
}));

/* =========================================================
   Almacén: ajustes, historial, marcadores, sitios bloqueados…
   ========================================================= */
ipcMain.handle("limbo:get", guard((_e, key) => key ? DB[key] : DB));
ipcMain.handle("limbo:set", guard((_e, key, value) => {
  if (!(key in DEFAULTS)) throw new Error("clave desconocida");
  DB[key] = key === "settings" ? { ...DB.settings, ...value } : value;
  save();
  if (key === "settings") applySettings();
  broadcast("limbo:changed", key);
  return DB[key];
}));
function addHistory(url, title, from) {
  if (!DB.settings.history || !/^https?:/.test(url)) return;
  const now = Date.now(), last = DB.history[0];
  if (last && last.url === url) { last.title = title || last.title; last.t = now; if (from) last.q = from; }
  else DB.history.unshift({ url, title: title || "", t: now, ...(from ? { q: String(from).slice(0, 200) } : {}) });
  if (DB.history.length > 6000) DB.history.length = 6000;
  save();
}
ipcMain.on("limbo:visit", (e, url, title, incognito, from) => { if (isInternal(e) && !incognito) addHistory(url, title, from); });
ipcMain.on("limbo:session", (e, urls) => { if (isInternal(e)) { DB.session = urls.slice(0, 40); save(); } });
ipcMain.on("limbo:search-log", (e, q) => {
  if (!isInternal(e) || !DB.settings.history || !q) return;
  DB.searches = [q, ...DB.searches.filter(x => x !== q)].slice(0, 200);
  const last = DB.searchLog[0]; if (!(last && last.q === q && Date.now() - last.t < 60e3)) DB.searchLog.unshift({ q, t: Date.now() });
  if (DB.searchLog.length > 800) DB.searchLog.length = 800;
  save();
});

/* Memoria: texto de las páginas visitadas, guardado solo en este ordenador para poder buscarlo después */
const MEM_FILE = path.join(app.getPath("userData"), "limbo-memory.json");
let MEM = null, memT;
const memNorm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function memLoad() { if (MEM) return MEM; try { MEM = JSON.parse(fs.readFileSync(MEM_FILE, "utf8")); } catch { MEM = []; } MEM.forEach(x => x.n = memNorm(x.title + " " + x.text)); return MEM; }
function memSave() { clearTimeout(memT); memT = setTimeout(() => { try { fs.writeFileSync(MEM_FILE, JSON.stringify(MEM.map(({ n, ...x }) => x))); } catch {} }, 2000); }
ipcMain.on("limbo:remember", (e, url, title, text) => {
  if (!isInternal(e) || !DB.settings.memory || !/^https?:/.test(url) || !text || text.length < 200) return;
  memLoad();
  const i = MEM.findIndex(x => x.url === url); if (i >= 0) MEM.splice(i, 1);
  const t = String(text).replace(/\s+/g, " ").slice(0, 8000);
  MEM.unshift({ url, title: String(title || "").slice(0, 300), t: Date.now(), text: t, n: memNorm(title + " " + t) });
  if (MEM.length > 1500) MEM.length = 1500;
  memSave();
});
ipcMain.handle("limbo:recall", guard((_e, q) => {
  if (DB.settings.memory) memLoad();
  const terms = memNorm(q).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
  if (!terms.length) return [];
  const out = [];
  for (const x of DB.settings.memory ? MEM : []) {
    let score = 0, ok = true;
    for (const w of terms) { const c = x.n.split(w).length - 1; if (!c) { ok = false; break; } score += Math.min(c, 6); }
    if (!ok) continue;
    score += Math.max(0, 6 - (Date.now() - x.t) / (7 * 864e5));
    const at = x.n.indexOf(terms[0], memNorm(x.title).length), from = Math.max(0, at - 90);
    out.push({ url: x.url, title: x.title, t: x.t, score, snip: at >= 0 ? (from ? "…" : "") + x.text.slice(from, from + 240) + "…" : x.text.slice(0, 200) + "…" });
  }
  for (const k of DB.marks || []) {
    const n = memNorm(k.text);
    if (terms.every(w => n.includes(w))) out.push({ url: k.url, title: k.title, t: k.ts, score: 50 + terms.length, snip: k.text.slice(0, 260) + (k.text.length > 260 ? "…" : ""), mark: true });
  }
  // la misma página guardada con direcciones distintas (http/https, parámetros…) solo una vez
  const seenMem = new Set();
  return out.sort((a, b) => b.score - a.score).filter(x => { const k = (x.title || "") + "|" + String(x.snip || "").slice(0, 120); if (seenMem.has(k)) return false; seenMem.add(k); return true; }).slice(0, 5);
}));
ipcMain.handle("limbo:forget-memory", guard((_e, since) => {
  if (since) { memLoad(); MEM = MEM.filter(x => (x.t || 0) < since); try { fs.writeFileSync(MEM_FILE, JSON.stringify(MEM)); } catch {} return true; }   // solo lo de ese periodo
  MEM = []; try { fs.unlinkSync(MEM_FILE); } catch {} return true;
}));

// Contenido de una página para el modo lectura (lo pasa la barra a la página de lectura)
const handoff = new Map();
ipcMain.handle("limbo:handoff-put", guard((_e, data) => { const id = Math.random().toString(36).slice(2); handoff.set(id, data); setTimeout(() => handoff.delete(id), 10 * 60e3); return id; }));
ipcMain.handle("limbo:handoff-take", guard((_e, id) => handoff.get(id) || null));
ipcMain.on("limbo:copy", (e, text) => { if (isInternal(e)) clipboard.writeText(String(text || "")); });
ipcMain.on("limbo:copy-image", (e, dataUrl) => { if (isInternal(e)) try { clipboard.writeImage(nativeImage.createFromDataURL(String(dataUrl))); } catch {} });
ipcMain.on("limbo:open-tab", (e, url, focus = true) => { if (isInternal(e)) send("open-tab", url, focus); });
ipcMain.on("limbo:navigate-shell", (e, cmd, arg) => { if (isInternal(e)) send("cmd", cmd, arg); });
ipcMain.handle("limbo:open-external-folder", guard(() => shell.openPath(app.getPath("downloads"))));
// Copias para leer sin conexión (artículo limpio de «Para leer»)
const OFF_DIR = path.join(app.getPath("userData"), "offline");
const offFile = url => path.join(OFF_DIR, require("crypto").createHash("sha1").update(String(url)).digest("hex") + ".json");
ipcMain.handle("limbo:offline-save", guard((_e, url, data) => {
  fs.mkdirSync(OFF_DIR, { recursive: true });
  const d = { url, title: String(data.title || "").slice(0, 300), site: String(data.site || "").slice(0, 100), byline: String(data.byline || "").slice(0, 200), date: data.date || null, html: String(data.html || "").slice(0, 3e6), t: Date.now() };
  fs.writeFileSync(offFile(url), JSON.stringify(d)); return true;
}));
ipcMain.handle("limbo:offline-get", guard((_e, url) => { try { return JSON.parse(fs.readFileSync(offFile(url), "utf8")); } catch { return null; } }));
ipcMain.handle("limbo:offline-has", guard((_e, urls) => (urls || []).map(u => fs.existsSync(offFile(u)))));
ipcMain.handle("limbo:offline-del", guard((_e, url) => { try { fs.unlinkSync(offFile(url)); } catch {} return true; }));
ipcMain.handle("limbo:readability-src", guard(() => fs.readFileSync(path.join(__dirname, "vendor", "Readability.js"), "utf8")));

/* Contraseñas guardadas: cifradas con el sistema (DPAPI en Windows), nunca en texto plano */
const PW_FILE = path.join(app.getPath("userData"), "limbo-passwords.json");
let PW = null;
const pwLoad = () => { if (PW) return PW; try { PW = JSON.parse(fs.readFileSync(PW_FILE, "utf8")); } catch { PW = { list: [], never: [] }; } return PW; };
const pwSave = () => { try { fs.writeFileSync(PW_FILE + ".tmp", JSON.stringify(PW)); fs.renameSync(PW_FILE + ".tmp", PW_FILE); } catch {} };
const pendingPw = new Map(); let pwSeq = 0;
const originOf = u => { try { return new URL(u).origin; } catch { return ""; } };
ipcMain.on("limbo:pw-capture", (e, d) => {
  if (e.sender.getType() !== "webview" || e.sender.session === session.fromPartition("incognito")) return;
  const origin = originOf((e.senderFrame && e.senderFrame.url) || e.sender.getURL()); if (!/^https?:/.test(origin) || !d || !d.pass) return;
  const { safeStorage } = require("electron"); if (!safeStorage.isEncryptionAvailable()) return;
  const db = pwLoad(); if (db.never.includes(origin)) return;
  const old = db.list.find(x => x.origin === origin && x.user === (d.user || ""));
  if (old) { try { if (safeStorage.decryptString(Buffer.from(old.enc, "base64")) === d.pass) return; } catch {} }
  for (const [k, p] of pendingPw) if (p.origin === origin && p.user === (d.user || "")) pendingPw.delete(k);
  const id = ++pwSeq; pendingPw.set(id, { origin, user: d.user || "", pass: d.pass });
  send("pw-ask", { id, wcid: e.sender.id, origin, user: d.user || "", update: !!old });
  setTimeout(() => pendingPw.delete(id), 5 * 60e3);
});
ipcMain.on("limbo:pw-answer", (e, id, action) => {
  if (!isInternal(e)) return;
  const p = pendingPw.get(id); pendingPw.delete(id); if (!p) return;
  const db = pwLoad();
  if (action === "never") { if (!db.never.includes(p.origin)) db.never.push(p.origin); pwSave(); return; }
  if (action !== "save") return;
  const { safeStorage } = require("electron");
  const enc = safeStorage.encryptString(p.pass).toString("base64");
  db.list = db.list.filter(x => !(x.origin === p.origin && x.user === p.user)); db.list.unshift({ origin: p.origin, user: p.user, enc, t: Date.now() }); pwSave();
});
// Revisión de contraseñas: filtradas (Have I Been Pwned, por «k-anonimato»: solo salen los 5 primeros caracteres del hash) y repetidas
ipcMain.handle("limbo:pw-check", guard(async () => {
  const { safeStorage } = require("electron"), crypto = require("crypto"), db = pwLoad(), out = [], seen = new Map(), cache = new Map();
  for (const x of db.list) {
    let pass = null; try { pass = safeStorage.decryptString(Buffer.from(x.enc, "base64")); } catch {}
    if (!pass) continue;
    const h = crypto.createHash("sha1").update(pass, "utf8").digest("hex").toUpperCase(), pre = h.slice(0, 5), suf = h.slice(5);
    let txt = cache.get(pre);
    if (txt === undefined) { try { const r = await rawFetch("https://api.pwnedpasswords.com/range/" + pre, { timeout: 15000, headers: { "Add-Padding": "true" } }); txt = r.status === 200 ? r.text : null; } catch { txt = null; } cache.set(pre, txt); }
    const line = txt ? txt.split(/\r?\n/).find(l => l.startsWith(suf + ":")) : null, count = line ? +line.split(":")[1] : 0;
    const key = h; (seen.get(key) || seen.set(key, []).get(key)).push(x.origin);
    out.push({ origin: x.origin, user: x.user, leaked: count, checked: txt !== null, weak: pass.length < 8 || /^(\d+|[a-z]+)$/i.test(pass), h: key });
  }
  return out.map(o => ({ ...o, reused: seen.get(o.h).length > 1 ? seen.get(o.h).length : 0, h: undefined }));
}));
ipcMain.handle("limbo:pw-for", guard((_e, origin) => pwLoad().list.filter(x => x.origin === origin).map(x => x.user)));
ipcMain.handle("limbo:pw-list", guard(() => { const db = pwLoad(); return { list: db.list.map(({ origin, user, t }) => ({ origin, user, t })), never: db.never }; }));
ipcMain.handle("limbo:pw-fill", guard((_e, wcid, origin, user) => {
  const wc = require("electron").webContents.fromId(wcid); if (!wc || originOf(wc.getURL()) !== origin) return false;   // solo en la misma web
  const x = pwLoad().list.find(x => x.origin === origin && x.user === user); if (!x) return false;
  const { safeStorage } = require("electron");
  try { wc.send("limbo:pw-fill", { user: x.user, pass: safeStorage.decryptString(Buffer.from(x.enc, "base64")) }); return true; } catch { return false; }
}));
ipcMain.handle("limbo:pw-reveal", guard((_e, origin, user) => { const x = pwLoad().list.find(x => x.origin === origin && x.user === user); if (!x) return null; try { return require("electron").safeStorage.decryptString(Buffer.from(x.enc, "base64")); } catch { return null; } }));
ipcMain.handle("limbo:pw-del", guard((_e, origin, user) => { const db = pwLoad(); db.list = db.list.filter(x => !(x.origin === origin && x.user === user)); pwSave(); return true; }));
ipcMain.handle("limbo:pw-unnever", guard((_e, origin) => { const db = pwLoad(); db.never = db.never.filter(x => x !== origin); pwSave(); return true; }));
const pwProbe = new Map();
ipcMain.on("limbo:pw-probe-answer", (e, has) => { const r = pwProbe.get(e.sender.id); if (r) { pwProbe.delete(e.sender.id); r(has); } });
ipcMain.handle("limbo:pw-probe", guard((_e, wcid) => new Promise(ok => { const wc = require("electron").webContents.fromId(wcid); if (!wc) return ok(false); pwProbe.set(wcid, ok); wc.send("limbo:pw-probe"); setTimeout(() => { if (pwProbe.get(wcid) === ok) { pwProbe.delete(wcid); ok(false); } }, 1500); })));

// Webs del panel lateral: su menú contextual no ofrece las acciones de la pestaña
const PANEL = new Set();
ipcMain.on("limbo:panel-wc", (e, id) => { if (isInternal(e)) PANEL.add(id); });
ipcMain.handle("limbo:clip-text", guard(() => clipboard.readText()));
ipcMain.on("limbo:drm", (e, url) => { if (e.sender.getType() === "webview" && /^https?:/.test(String(url))) send("drm", e.sender.id, String(url)); });
// Guardar la página entera en un solo archivo (.mhtml): se abre sin internet, con imágenes y estilos
ipcMain.handle("limbo:save-page", guard(async (_e, wcid) => {
  const wc = require("electron").webContents.fromId(wcid); if (!wc) return null;
  const { dialog } = require("electron"), name = (wc.getTitle() || "página").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 100);
  const r = await dialog.showSaveDialog(win, { title: "Guardar página", defaultPath: path.join(app.getPath("downloads"), name + ".mhtml"), filters: [{ name: "Página web, un solo archivo", extensions: ["mhtml"] }, { name: "Página web completa", extensions: ["html"] }] });
  if (r.canceled || !r.filePath) return null;
  await wc.savePage(r.filePath, /\.html?$/i.test(r.filePath) ? "HTMLComplete" : "MHTML");
  return r.filePath;
}));
ipcMain.on("limbo:mouse-nav", (e, dir) => { if (process.platform === "win32") return; const h = e.sender.navigationHistory; if (dir === "back" && h.canGoBack()) h.goBack(); if (dir === "forward" && h.canGoForward()) h.goForward(); });
ipcMain.on("limbo:thesaurus", (_e, w) => { if (typeof w === "string" && /^[a-z][a-z' -]{0,40}$/i.test(w)) send("search-tab", "synonyms of " + w.toLowerCase()); });
// Abrir un archivo del ordenador (PDF, imagen, página guardada…) en una pestaña
ipcMain.handle("limbo:pick-file", guard(async () => {
  const { dialog } = require("electron");
  const r = await dialog.showOpenDialog(win, { title: "Abrir archivo", properties: ["openFile", "multiSelections"], filters: [{ name: "Documentos, imágenes y páginas", extensions: ["pdf", "html", "htm", "mhtml", "mht", "txt", "md", "json", "xml", "svg", "png", "jpg", "jpeg", "gif", "webp", "avif", "mp4", "webm", "mp3", "ogg", "wav"] }, { name: "Todos los archivos", extensions: ["*"] }] });
  return r.canceled ? [] : r.filePaths.slice(0, 20).map(p => pathToFileURL(p).href);
}));
ipcMain.on("limbo:yt-thumb", (e, wcid, id) => { if (!isInternal(e) || !/^[\w-]{11}$/.test(id)) return; const wc = require("electron").webContents.fromId(wcid); if (wc) saveThumb(wc, id); });

// «142 palabras · 803 caracteres» de lo seleccionado (para redacciones con límite de palabras)
function countLabel(s) { const w = (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length, c = [...String(s).replace(/\s+$/, "")].length; return `${w.toLocaleString("es-ES")} ${w === 1 ? "palabra" : "palabras"} · ${c.toLocaleString("es-ES")} caracteres`; }
// Miniatura de un vídeo de YouTube a la máxima resolución disponible
const NAME_HINT = new Map();   // nombre de archivo sugerido para descargas que inicia Limbo
async function saveThumb(contents, id) {
  const title = contents.getTitle().replace(/\s*-\s*YouTube\s*$/i, "").replace(/^\(\d+\)\s*/, "").trim().slice(0, 80) || id;
  for (const q of ["maxresdefault", "sddefault", "hqdefault"]) {
    const u = `https://i.ytimg.com/vi/${id}/${q}.jpg`;
    try { const r = await contents.session.fetch(u); if (r.ok && +(r.headers.get("content-length") || 2000) > 1500) { NAME_HINT.set(u, "Miniatura - " + title + ".jpg"); contents.downloadURL(u); send("toast", "Guardando la miniatura en Descargas"); return; } } catch {}
  }
  send("toast", "No se ha encontrado la miniatura");
}
// Enlace que lleva a un texto concreto de la página (fragmento de texto «#:~:text=», como el «Copiar enlace a lo destacado» de Chrome)
function textLink(url, sel) {
  const enc = s => encodeURIComponent(s).replace(/-/g, "%2D").replace(/,/g, "%2C");
  const words = String(sel || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return url;
  const frag = words.join(" ").length <= 80 ? enc(words.join(" ")) : enc(words.slice(0, 5).join(" ")) + "," + enc(words.slice(-5).join(" "));
  const base = url.replace(/:~:.*$/, "").replace(/#$/, "");
  return base + (base.includes("#") ? ":~:text=" : "#:~:text=") + frag;
}
// Reconocimiento de texto (OCR): sus archivos (≈9 MB) se bajan del repositorio de Limbo la primera vez que se usan
const OCR_DIR = path.join(app.getPath("userData"), "ocr");
const OCR_FILES = {
  "tesseract.min.js": "000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e",
  "worker.min.js": "576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d",
  "tesseract-core-simd-lstm.wasm.js": "c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38",
  "spa.traineddata.gz": "40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb",
  "eng.traineddata.gz": "45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91",
};
const OCR_SRC = ["https://raw.githubusercontent.com/EternalKronos/limbo/main/assets/ocr/", "https://cdn.jsdelivr.net/gh/EternalKronos/limbo@main/assets/ocr/"];
let ocrReady = null;
ipcMain.handle("limbo:ocr-ready", guard(() => ocrReady || (ocrReady = (async () => {
  const sha = b => require("crypto").createHash("sha256").update(b).digest("hex");
  fs.mkdirSync(OCR_DIR, { recursive: true });
  for (const [f, h] of Object.entries(OCR_FILES)) {
    const p = path.join(OCR_DIR, f);
    try { if (sha(fs.readFileSync(p)) === h) continue; } catch {}
    let err = null, ok = false;
    for (const base of OCR_SRC) {
      try {
        const r = await net.fetch(base + f, { cache: "no-store" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const b = Buffer.from(await r.arrayBuffer());
        if (sha(b) !== h) throw new Error("archivo dañado");
        fs.writeFileSync(p + ".part", b); fs.renameSync(p + ".part", p); ok = true; break;
      } catch (e) { err = e; }
    }
    if (!ok) throw err || new Error("sin conexión");
  }
  return pathToFileURL(OCR_DIR).href.replace(/\/$/, "") + "/";
})().catch(e => { ocrReady = null; throw e; }))));
// la imagen de una web, como data: URL, para leer su texto (con la sesión de la propia web)
async function imageData(contents, src) {
  if (/^data:image\//.test(src)) return src;
  const r = await contents.session.fetch(src, { headers: { Referer: contents.getURL() } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const type = (r.headers.get("content-type") || "image/png").split(";")[0];
  return "data:" + type + ";base64," + Buffer.from(await r.arrayBuffer()).toString("base64");
}

// Captura de la página entera (no solo lo visible), con el protocolo de las herramientas de desarrollo
ipcMain.handle("limbo:capture-full", guard(async (_e, wcid, name) => {
  const wc = require("electron").webContents.fromId(wcid); if (!wc) throw new Error("pestaña no encontrada");
  const dbg = wc.debugger, mine = !dbg.isAttached();
  if (mine) dbg.attach("1.3");
  try {
    const m = await dbg.sendCommand("Page.getLayoutMetrics");
    const size = m.cssContentSize || m.contentSize, w = Math.ceil(size.width), h = Math.min(Math.ceil(size.height), 20000);
    const shot = await dbg.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    const file = path.join(app.getPath("downloads"), name);
    fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
    return { file, w, h, cut: Math.ceil(size.height) > h };
  } finally { if (mine) try { dbg.detach(); } catch {} }
}));
ipcMain.handle("limbo:save-capture", guard(async (_e, dataUrl, name) => {
  const file = path.join(app.getPath("downloads"), name);
  fs.writeFileSync(file, Buffer.from(dataUrl.split(",")[1], "base64"));
  return file;
}));

/* =========================================================
   Bloqueador de anuncios y rastreadores (por dominios)
   ========================================================= */
const BUILTIN_ADS = ["doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com", "googletagmanager.com",
  "adservice.google.com", "adnxs.com", "criteo.com", "criteo.net", "taboola.com", "outbrain.com", "scorecardresearch.com", "quantserve.com",
  "amazon-adsystem.com", "adsrvr.org", "rubiconproject.com", "pubmatic.com", "openx.net", "casalemedia.com", "moatads.com",
  "hotjar.com", "mixpanel.com", "segment.io", "facebook.net", "ads-twitter.com", "ads.linkedin.com", "bat.bing.com", "smartadserver.com",
  "teads.tv", "yieldmo.com", "media.net", "zedo.com", "adform.net", "3lift.com", "sharethrough.com", "onetag-sys.com", "seedtag.com"];
let adHosts = new Set(BUILTIN_ADS);
const blockedCount = new Map();  // webContentsId → nº bloqueados
const ADS_FILE = path.join(app.getPath("userData"), "adblock-hosts.txt");
async function loadAdList() {
  try {
    const st = fs.existsSync(ADS_FILE) ? fs.statSync(ADS_FILE) : null;
    if (!st || Date.now() - st.mtimeMs > 7 * 864e5) {
      const r = await rawFetch("https://pgl.yoyo.org/adservers/serverlist.php?hostformat=nohtml&showintro=0&mimetype=plaintext", { timeout: 20000 });
      if (r.status === 200 && r.text.length > 1000) fs.writeFileSync(ADS_FILE, r.text);
    }
    const list = fs.readFileSync(ADS_FILE, "utf8").split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#"));
    adHosts = new Set([...BUILTIN_ADS, ...list]);
  } catch {}
}
const upgraded = new Set(), httpOnly = new Set();   // webs pasadas a https / webs que solo funcionan en http
// Webs de suplantación (phishing) y de virus conocidas: listas públicas que se renuevan cada día
const DANGER_FILE = path.join(app.getPath("userData"), "danger-hosts.txt");
let dangerHosts = new Set(); const dangerOK = new Set();   // las que el usuario decide abrir igualmente (solo esta sesión)
async function loadDangerList() {
  try {
    const st = fs.existsSync(DANGER_FILE) ? fs.statSync(DANGER_FILE) : null;
    if (!st || Date.now() - st.mtimeMs > 864e5) {
      const parts = await Promise.all(["https://malware-filter.gitlab.io/malware-filter/phishing-filter-hosts.txt", "https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-hosts.txt"]
        .map(u => rawFetch(u, { timeout: 30000 }).then(r => r.status === 200 ? r.text : "").catch(() => "")));
      const txt = parts.join("\n"); if (txt.length > 10000) fs.writeFileSync(DANGER_FILE, txt);
    }
    dangerHosts = new Set(fs.readFileSync(DANGER_FILE, "utf8").split(/\r?\n/).map(s => s.replace(/^0\.0\.0\.0\s+/, "").trim()).filter(s => s && !s.startsWith("#") && s.includes(".")));
  } catch {}
}
function isDanger(host) {
  if (!host || dangerOK.has(host)) return false;
  for (let h = host; h.includes("."); h = h.slice(h.indexOf(".") + 1)) if (dangerHosts.has(h)) return true;
  return false;
}
ipcMain.on("limbo:danger-ok", (e, host) => { if (isInternal(e) && typeof host === "string") dangerOK.add(host); });
function isAd(host) {
  for (let h = host; h.includes("."); h = h.slice(h.indexOf(".") + 1)) if (adHosts.has(h)) return true;
  return false;
}
const TRACK = /^(utm_[a-z_]+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_eid|mc_cid|igshid|igsh|yclid|_hsenc|_hsmi|mkt_tok|oly_anon_id|oly_enc_id|vero_id|rb_clickid|s_cid|srsltid|_ga|_gl|ref_src|ref_url|twclid|ttclid|li_fat_id|epik|sc_cid|wickedid)$/i;
function cleanURL(u) {
  try {
    const x = new URL(u); let ch = false;
    for (const k of [...x.searchParams.keys()]) if (TRACK.test(k)) { x.searchParams.delete(k); ch = true; }
    if (/(^|\.)youtube\.com$|^youtu\.be$/.test(x.hostname) && x.searchParams.has("si")) { x.searchParams.delete("si"); ch = true; }
    return ch ? x.href : null;
  } catch { return null; }
}
function attachAdblock(ses) {
  ses.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (d, cb) => {
    if (d.resourceType === "mainFrame") {
      if (DB.settings.safeBrowsing !== false && dangerHosts.size) { let h = ""; try { h = new URL(d.url).hostname; } catch {} if (isDanger(h)) { send("danger-block", d.webContentsId, d.url); return cb({ cancel: true }); } }
      // conexión segura primero: http:// pasa a https:// (si la web no lo admite, se vuelve a http y se recuerda)
      if (DB.settings.httpsFirst !== false && /^http:\/\//i.test(d.url) && d.method === "GET") {
        let u = null; try { u = new URL(d.url); } catch {}
        if (u && !privateHost(u.hostname) && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) && !u.port && !httpOnly.has(u.hostname)) { upgraded.add(u.hostname); u.protocol = "https:"; return cb({ redirectURL: u.href }); }
      }
      if (DB.focus && DB.focus.until > Date.now()) {
        let h = ""; try { h = new URL(d.url).hostname; } catch {}
        if ((DB.settings.focusSites || []).some(s => h === s || h.endsWith("." + s))) { send("focus-block", d.webContentsId, d.url); return cb({ cancel: true }); }
      }
      const c = DB.settings.cleanLinks && d.method === "GET" ? cleanURL(d.url) : null;
      return cb(c ? { redirectURL: c } : {});
    }
    if (!DB.settings.adblock) return cb({});
    let host = ""; try { host = new URL(d.url).hostname; } catch {}
    if (host && isAd(host)) {
      const id = d.webContentsId; if (id) { const n = (blockedCount.get(id) || 0) + 1; blockedCount.set(id, n); send("blocked", id, n); }
      return cb({ cancel: true });
    }
    cb({});
  });
}

/* =========================================================
   Ajustes que afectan al navegador entero
   ========================================================= */
function applySettings() {
  nativeTheme.themeSource = DB.settings.darkWeb ? "dark" : "system";
  if (app.isReady()) for (const n of ["persist:limbo", "incognito"]) try { session.fromPartition(n).setSpellCheckerEnabled(DB.settings.spell !== false); } catch {}
}
// las webs solo pueden preguntar si hay que rechazar avisos de cookies (nada más)
ipcMain.on("limbo:cookie-pref", e => { e.returnValue = !!DB.settings.cookieReject; });
ipcMain.on("limbo:lookup-pref", e => { e.returnValue = DB.settings.lookup !== false; });
ipcMain.on("limbo:yt-pref", e => { e.returnValue = { ads: DB.settings.ytAds !== false, sb: DB.settings.sponsorBlock !== false }; });
// SponsorBlock: se pide por un prefijo del hash del vídeo (el servidor no sabe qué vídeo exacto estás viendo)
ipcMain.handle("limbo:sponsorblock", async (e, id) => {
  if (e.sender.getType() !== "webview" || DB.settings.sponsorBlock === false || !/^[\w-]{11}$/.test(String(id))) return [];
  const prefix = require("crypto").createHash("sha256").update(id).digest("hex").slice(0, 4);
  try {
    const r = await rawFetch(`https://sponsor.ajay.app/api/skipSegments/${prefix}?categories=${encodeURIComponent(JSON.stringify(["sponsor", "selfpromo", "interaction"]))}`, { timeout: 8000 });
    if (r.status !== 200) return [];
    const v = JSON.parse(r.text).find(x => x.videoID === id);
    return v ? v.segments.filter(s => s.actionType === "skip").map(s => ({ c: s.category, a: s.segment[0], b: s.segment[1] })) : [];
  } catch { return []; }
});
// Diccionario de inglés para las webs (doble clic): solo consulta estas dos fuentes con la palabra, nada más
ipcMain.handle("limbo:lookup", async (e, word) => {
  if (e.sender.getType() !== "webview" || DB.settings.lookup === false) return null;
  const w = String(word || "").toLowerCase().trim(); if (!/^[a-z][a-z'-]{1,29}$/.test(w)) return null;
  const [d, t] = await Promise.all([
    rawFetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(w), { timeout: 8000 }).then(r => r.status === 200 ? JSON.parse(r.text) : null).catch(() => null),
    rawFetch("https://api.mymemory.translated.net/get?" + new URLSearchParams({ q: w, langpair: "en|es" }), { timeout: 8000 }).then(r => JSON.parse(r.text)).catch(() => null),
  ]);
  const e0 = Array.isArray(d) && d[0], tr = t && t.responseData && t.responseData.translatedText;
  return { word: w, ipa: e0 ? (e0.phonetic || (e0.phonetics || []).map(p => p.text).find(Boolean) || "") : "", audio: e0 ? ((e0.phonetics || []).find(p => p.audio) || {}).audio || "" : "",
    meanings: Array.isArray(d) ? d.flatMap(x => x.meanings || []).slice(0, 3).map(mm => ({ pos: mm.partOfSpeech, defs: (mm.definitions || []).slice(0, 2).map(x => ({ d: x.definition, ex: x.example || "" })), syn: (mm.synonyms || []).slice(0, 4) })) : [],
    es: tr && !/MYMEMORY WARNING|INVALID/i.test(tr) && tr.toLowerCase() !== w ? tr : "" };
});
// imprimir y guardar como PDF
ipcMain.handle("limbo:pdf", guard(async (_e, wcid, title) => {
  const wc = require("electron").webContents.fromId(wcid); if (!wc) throw new Error("pestaña no encontrada");
  const data = await wc.printToPDF({ printBackground: true, pageSize: "A4", margins: { marginType: "default" } });
  const name = (String(title || "pagina").replace(/[^\p{L}\p{N} ._-]+/gu, " ").trim().slice(0, 80) || "pagina") + ".pdf";
  const file = path.join(app.getPath("downloads"), name);
  fs.writeFileSync(file, data);
  downloads.unshift({ name, state: "completed", path: file, total: data.length, got: data.length, t: Date.now() });
  return file;
}));

/* =========================================================
   Ventana
   ========================================================= */
function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 640, minHeight: 420,
    backgroundColor: "#0b0b0d", title: "Limbo",
    icon: nativeImage.createFromPath(path.join(__dirname, "icon.png")),
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0b0b0d", symbolColor: "#8d8d94", height: 40 },
    webPreferences: { preload: path.join(__dirname, "preload.js"), webviewTag: true, contextIsolation: true, sandbox: false },
  });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, "shell.html"));
  if (START_TARGETS.length) win.webContents.once("did-finish-load", () => setTimeout(() => START_TARGETS.forEach((u, i) => send("open-tab", u, i === START_TARGETS.length - 1)), 700));
  win.on("enter-full-screen", () => send("win-fullscreen", true));
  win.on("leave-full-screen", () => send("win-fullscreen", false));
  // Las pestañas reciben un pequeño "puente" que solo funciona en las páginas propias de Limbo
  win.webContents.on("will-navigate", e => e.preventDefault());
  // botones laterales del ratón (atrás / adelante)
  if (process.platform === "win32") win.on("app-command", (_e, c) => { if (c === "browser-backward") send("cmd", "back"); else if (c === "browser-forward") send("cmd", "forward"); });
  // menú de editar en los campos de Limbo (notas, buscar en la página, preguntas…); la barra de direcciones tiene el suyo
  win.webContents.on("context-menu", (_e, p) => {
    if (!p.isEditable) return;
    const t = [];
    if (p.misspelledWord) { (p.dictionarySuggestions || []).slice(0, 5).forEach(s => t.push({ label: s, click: () => win.webContents.replaceMisspelling(s) })); if (t.length) t.push({ type: "separator" }); }
    if (p.selectionText && p.selectionText.trim()) t.push({ label: countLabel(p.selectionText), enabled: false }, { type: "separator" });
    t.push({ role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, { type: "separator" }, { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" }, { role: "selectAll", label: "Seleccionar todo" });
    Menu.buildFromTemplate(t).popup({ window: win });
  });   // la ventana de Limbo nunca se sustituye (p. ej. al soltar un archivo encima)
  win.webContents.on("will-attach-webview", (_e, wp, params) => {
    wp.preload = path.join(__dirname, "page-preload.js");
    wp.contextIsolation = true; wp.nodeIntegration = false; wp.sandbox = true;
    delete wp.preloadURL;
    if (params.partition && !/^(persist:limbo|incognito)$/.test(params.partition)) params.partition = "persist:limbo";
  });
}

// Atajos de teclado: funcionan tanto en la barra como dentro de las webs
function shortcut(input) {
  if (input.type !== "keyDown") return null;
  const c = input.control || input.meta, k = input.key.toLowerCase();
  if (c && input.shift && k === "t") return "reopen";
  if (c && input.shift && k === "n") return "incognito";
  if (c && input.shift && k === "p") return "palette";
  if (c && input.shift && k === "s") return "capture-area";
  if (c && input.shift && k === "x") return "capture-text";
  if (c && input.shift && input.code === "Period") return "rate-up";     // vídeo más rápido
  if (c && input.shift && input.code === "Comma") return "rate-down";    // vídeo más lento
  if (c && k === "t") return "new-tab";
  if (c && !input.shift && k === "n") return "new-tab";   // Limbo usa una sola ventana: Ctrl N abre pestaña
  if (c && k === "w") return "close-tab";
  if (c && input.shift && k === "e") return "panel";
  if (c && input.shift && k === "b") return "bmbar";
  if (c && (k === "l" || k === "e")) return "focus-address";
  if (c && k === "k") return "palette";
  if (c && k === "r" || k === "f5") return "reload";
  if (c && k === "f") return "find";
  if (c && k === "d") return "bookmark";
  if (c && k === "h") return "history";
  if (c && input.shift && k === "o") return "bookmarks";
  if (c && k === "j") return "downloads";
  if (c && k === "tab") return input.shift ? "prev-tab" : "next-tab";
  if (c && (k === "+" || k === "=")) return "zoom-in";
  if (c && k === "-") return "zoom-out";
  if (c && k === "0") return "zoom-reset";
  if (c && k === ",") return "settings";
  if (input.alt && !c && !input.shift && k === "d") return "focus-address";
  if (input.alt && k === "arrowleft") return "back";
  if (input.alt && k === "arrowright") return "forward";
  if (input.alt && k === "home") return "home";
  if (k === "f11") return "fullscreen";
  if (k === "f9") return "reader";
  if (c && k === "p") return "print";
  if (c && !input.shift && k === "o") return "open-file";
  if (k === "f12") return "devtools";
  if (k === "escape") return "escape";
  if (c && /^[1-9]$/.test(k)) return "tab-" + k;
  return null;
}

app.on("web-contents-created", (_e, contents) => {
  contents.on("before-input-event", (ev, input) => {
    if (contents.getType() === "window" && (!win || contents !== win.webContents)) return;   // ventanitas emergentes: sus propias teclas
    const cmd = shortcut(input);
    if (!cmd) return;
    if (cmd === "escape" && contents.getType() !== "webview") return;
    if (cmd === "escape") { send("cmd", "escape"); return; }
    ev.preventDefault();
    send("cmd", cmd);
  });

  if (contents.getType() !== "webview") return;
  contents.on("did-navigate", () => { blockedCount.set(contents.id, 0); send("blocked", contents.id, 0); });

  // Enlaces que abren ventana nueva → pestaña nueva dentro de Limbo
  // …salvo las ventanitas de inicio de sesión o de pago (window.open con tamaño): necesitan seguir conectadas a la página que las abre
  contents.setWindowOpenHandler(({ url, disposition, features }) => {
    if (disposition === "new-window" && /(width|height|popup)/i.test(features || "") && /^(https?:|about:blank)/.test(url)) {
      const num = k => { const m = new RegExp(k + "=(\\d+)", "i").exec(features || ""); return m ? Math.min(Math.max(+m[1], 320), 1400) : null; };
      return { action: "allow", overrideBrowserWindowOptions: { width: num("width") || 520, height: num("height") || 680, backgroundColor: "#0b0b0d", autoHideMenuBar: true, title: "Limbo", parent: win || undefined, icon: nativeImage.createFromPath(path.join(__dirname, "icon.png")), webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    }
    send("open-tab", url, disposition !== "background-tab");
    return { action: "deny" };
  });

  // Enlaces a aplicaciones (correo, teléfono, Spotify, Zoom, Teams…): se pregunta antes de abrir el programa
  const external = (e, url) => {
    if (!/^[a-z][\w+.-]*:/i.test(url) || /^(https?|file|about|data|blob|javascript|chrome|chrome-extension|chrome-untrusted|devtools|view-source|filesystem|wss?):/i.test(url)) return;
    e.preventDefault();
    const scheme = url.split(":")[0].toLowerCase();
    if (/^(ms-msdt|search-ms|ms-officecmd|ms-word|ms-excel|ms-powerpoint|ms-cxh|ms-settings)$/.test(scheme)) return;   // protocolos de Windows peligrosos
    send("ext-ask", { url: url.slice(0, 500), scheme, wcid: contents.id });
  };
  contents.on("will-navigate", external);
  contents.on("will-frame-navigate", e => { if (e.isMainFrame === false) external(e, e.url); });

  // Menú del botón derecho
  // si una web pasada a https no responde así, se vuelve a cargar con http
  contents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (!isMain || code === -3 || !/^https:\/\//i.test(url)) return;
    let h = ""; try { h = new URL(url).hostname; } catch {}
    if (h && upgraded.has(h) && !httpOnly.has(h)) { httpOnly.add(h); upgraded.delete(h); contents.loadURL(url.replace(/^https:/i, "http:")).catch(() => {}); }
  });
  // Ctrl + rueda del ratón (o pellizco en el panel táctil): zoom de esa pestaña
  contents.on("zoom-changed", (_e, dir) => send("zoom-wheel", contents.id, dir));
  contents.on("context-menu", (_e, p) => {
    const internal = contents.getURL().startsWith(CORE_URL);
    const t = [];
    if (p.linkURL && /^https?:/.test(p.linkURL)) t.push(
      { label: "Abrir enlace en pestaña nueva", click: () => send("open-tab", p.linkURL, false) },
      { label: "Abrir enlace en pestaña de incógnito", click: () => send("cmd", "incognito", p.linkURL) },
      { label: "Copiar dirección del enlace", click: () => clipboard.writeText(p.linkURL) }, { type: "separator" });
    if (p.mediaType === "image" && p.srcURL) t.push(
      { label: "Abrir imagen en pestaña nueva", click: () => send("open-tab", p.srcURL, true) },
      { label: "Guardar imagen como…", click: () => contents.downloadURL(p.srcURL) },
      { label: "Copiar imagen", click: () => contents.copyImageAt(p.x, p.y) },
      { label: "Copiar el texto de la imagen", click: () => imageData(contents, p.srcURL).then(d => send("cmd", "ocr-image", d)).catch(() => send("cmd", "ocr-image", null)) },
      { label: "Buscar esta imagen en la web", click: () => send("open-tab", "https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:" + encodeURIComponent(p.srcURL), true) },
      { type: "separator" });
    if (p.mediaType === "video") t.push(
      { label: "Ver en ventana flotante", click: () => contents.executeJavaScript(`(()=>{const v=[...document.querySelectorAll('video')].find(v=>!v.paused)||document.querySelector('video');v&&v.requestPictureInPicture&&v.requestPictureInPicture().catch(()=>{})})()`, true) },
      { type: "separator" });
    if (p.isEditable && p.misspelledWord) {
      (p.dictionarySuggestions || []).slice(0, 5).forEach(s => t.push({ label: s, click: () => contents.replaceMisspelling(s) }));
      if (!(p.dictionarySuggestions || []).length) t.push({ label: "Sin sugerencias", enabled: false });
      t.push({ label: `Añadir «${p.misspelledWord}» al diccionario`, click: () => contents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: "separator" });
    }
    if (p.isEditable && p.selectionText && p.selectionText.trim()) t.push({ label: countLabel(p.selectionText), enabled: false }, { type: "separator" });
    if (p.isEditable) t.push({ role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, { type: "separator" },
      { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" }, { role: "selectAll", label: "Seleccionar todo" });
    else if (p.selectionText) {
      const s = p.selectionText.trim().replace(/\s+/g, " ");
      t.push({ label: countLabel(p.selectionText), enabled: false }, { type: "separator" });
      t.push({ role: "copy", label: "Copiar" },
        { label: `Buscar «${s.slice(0, 28)}${s.length > 28 ? "…" : ""}»`, click: () => send("search-tab", s) },
        { label: "Traducir al español", click: () => send("search-tab", "traducir " + s.slice(0, 450) + " al español") });
      if (/^[\p{L}-]{2,30}$/u.test(s)) t.push({ label: `Definir «${s}»`, click: () => send("search-tab", "definir " + s) });
      t.push({ label: "Añadir a mis notas", click: () => send("cmd", "note-add", { text: p.selectionText, url: contents.getURL(), title: contents.getTitle() }) });
      if (/^https?:/.test(contents.getURL()) && !PANEL.has(contents.id)) t.push({ label: "Subrayar", click: () => send("cmd", "mark", p.selectionText) },
        { label: "Copiar enlace a este texto", click: () => { clipboard.writeText(textLink(contents.getURL(), p.selectionText)); send("toast", "Enlace copiado: al abrirlo, la página irá directa a ese texto"); } });
    }
    if (!p.isEditable) {
      if (t.length && t[t.length - 1].type !== "separator") t.push({ type: "separator" });
      t.push(
        { label: "Atrás", enabled: contents.navigationHistory.canGoBack(), click: () => contents.navigationHistory.goBack() },
        { label: "Adelante", enabled: contents.navigationHistory.canGoForward(), click: () => contents.navigationHistory.goForward() },
        { label: "Recargar", click: () => contents.reload() });
      const ytId = (contents.getURL().match(/youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/)([\w-]{11})/) || [])[1];
      if (ytId && !PANEL.has(contents.id)) t.push({ type: "separator" }, { label: "Guardar la miniatura del vídeo", click: () => saveThumb(contents, ytId) });
      if (PANEL.has(contents.id)) t.push({ type: "separator" }, { label: "Abrir esta página en una pestaña", click: () => send("open-tab", contents.getURL(), true) });
      else if (!internal) t.push({ type: "separator" },
        { label: "Modo lectura", click: () => send("cmd", "reader") },
        { label: "Seguir esta web (novedades en el inicio)", click: () => send("cmd", "follow") },
        { label: "Resumir esta página", click: () => send("cmd", "summary") },
        { label: "Leer más tarde (sin conexión)", click: () => send("cmd", "later") },
        { label: "Avisarme si cambia esta página", click: () => send("cmd", "watch") },
        { label: "Abrir en el móvil (código QR)", click: () => send("cmd", "qr") },
        { label: "Traducir página", click: () => send("cmd", "translate") },
        { label: "Recortar una captura…", click: () => send("cmd", "capture-area") },
        { label: "Captura de lo visible", click: () => send("cmd", "capture") },
        { label: "Captura de la página entera", click: () => send("cmd", "capture-full") },
        { label: "Oscurecer / aclarar esta web", click: () => send("cmd", "dark-site") },
        { label: "Ocultar este elemento", click: () => send("cmd", "hide-el", { x: p.x, y: p.y, wcid: contents.id }) });
      t.push({ type: "separator" }, { label: "Inspeccionar", click: () => contents.inspectElement(p.x, p.y) });
    }
    Menu.buildFromTemplate(t).popup({ window: win });
  });
});

ipcMain.on("set-fullscreen", (_e, on) => win && win.setFullScreen(!!on));
ipcMain.on("toggle-fullscreen", () => win && win.setFullScreen(!win.isFullScreen()));
ipcMain.on("set-title", (_e, t) => win && win.setTitle(t ? `${t} — Limbo` : "Limbo"));
// Borrar los datos de una sola web (cookies, almacenamiento, caché de esa web)
ipcMain.handle("limbo:clear-site", guard(async (_e, origin) => {
  const o = new URL(origin).origin, ses = session.fromPartition("persist:limbo");
  await ses.clearStorageData({ origin: o });
  const host = new URL(o).hostname.replace(/^www\./, "");
  const cs = await ses.cookies.get({}); let n = 0;
  for (const c of cs) { const d = (c.domain || "").replace(/^\./, ""); if (d === host || d.endsWith("." + host) || host.endsWith("." + d) && d.split(".").length > 1 && d === host.split(".").slice(-d.split(".").length).join(".")) { await ses.cookies.remove((c.secure ? "https://" : "http://") + d + (c.path || "/"), c.name).catch(() => {}); n++; } }
  return n;
}));
ipcMain.handle("limbo:site-cookies", guard(async (_e, origin) => { const host = new URL(origin).hostname.replace(/^www\./, ""); const cs = await session.fromPartition("persist:limbo").cookies.get({}); return cs.filter(c => { const d = (c.domain || "").replace(/^\./, ""); return d === host || d.endsWith("." + host) || host.endsWith("." + d); }).length; }));
ipcMain.on("clear-data", async () => {
  for (const p of ["persist:limbo", "persist:limbo-search"]) {
    await session.fromPartition(p).clearStorageData();
    await session.fromPartition(p).clearCache();
  }
  send("data-cleared");
});

// Descargas: aviso en la barra y lista
const downloads = [];
ipcMain.handle("limbo:downloads", guard(() => downloads));
ipcMain.on("limbo:show-file", (e, p) => { if (isInternal(e) && downloads.some(d => d.path === p)) shell.showItemInFolder(p); });
ipcMain.on("limbo:open-file", (e, p) => { if (isInternal(e) && downloads.some(d => d.path === p && d.state === "completed")) shell.openPath(p); });

/* Permisos de las webs (cámara, micrófono, ubicación…): se pregunta al usuario y se recuerda por sitio */
const SAFE_PERMS = new Set(["fullscreen", "clipboard-sanitized-write", "pointerLock", "window-management"]);
const ASK_PERMS = { media: "usar la cámara o el micrófono", geolocation: "saber tu ubicación", notifications: "enviarte notificaciones", "display-capture": "ver y grabar tu pantalla", midi: "usar dispositivos MIDI", midiSysex: "usar dispositivos MIDI", "clipboard-read": "leer el portapapeles", hid: "usar dispositivos USB", serial: "usar puertos serie", usb: "usar dispositivos USB" };
const pendingPerms = new Map(); let permSeq = 0;
function askPermission(wc, perm, cb, details, incog) {
  if (SAFE_PERMS.has(perm)) return cb(true);
  if (!ASK_PERMS[perm]) return cb(false);
  let origin = ""; try { origin = new URL(details.requestingUrl || wc.getURL()).origin; } catch {}
  if (!/^https?:/.test(origin)) return cb(false);
  const saved = incog ? null : (DB.settings.perms?.[origin] || {})[perm];
  if (saved) return cb(saved === "allow");
  const id = ++permSeq;
  let what = ASK_PERMS[perm];
  if (perm === "media" && details.mediaTypes) { const t = details.mediaTypes; what = t.includes("video") && t.includes("audio") ? "usar la cámara y el micrófono" : t.includes("video") ? "usar la cámara" : t.includes("audio") ? "usar el micrófono" : what; }
  pendingPerms.set(id, { cb, origin, perm, incog });
  send("perm-ask", { id, wcid: wc.id, origin, perm, what, incog });
  setTimeout(() => { const p = pendingPerms.get(id); if (p) { pendingPerms.delete(id); p.cb(false); send("perm-done", id); } }, 120e3);
}
ipcMain.on("limbo:perm-answer", (e, id, allow, remember) => {
  if (!isInternal(e)) return;
  const p = pendingPerms.get(id); if (!p) return; pendingPerms.delete(id);
  if (remember && !p.incog) { const all = { ...(DB.settings.perms || {}) }; all[p.origin] = { ...(all[p.origin] || {}), [p.perm]: allow ? "allow" : "deny" }; DB.settings.perms = all; save(); broadcast("limbo:changed", "settings"); }
  p.cb(!!allow);
});

app.whenReady().then(() => {
  searchSes = session.fromPartition("persist:limbo-search");
  searchSes.setUserAgent(UA);
  // YouTube en Europa pide aceptar cookies: se indica "rechazar" para poder buscar vídeos
  searchSes.cookies.set({ url: "https://www.youtube.com", name: "SOCS", value: "CAI", domain: ".youtube.com", secure: true, expirationDate: Date.now() / 1000 + 3e7 }).catch(() => {});

  for (const name of ["persist:limbo", "incognito"]) {
    const ses = session.fromPartition(name);
    ses.setUserAgent(UA);
    const incog = name === "incognito";
    ses.setPermissionRequestHandler((wc, perm, cb, details) => askPermission(wc, perm, cb, details, incog));
    ses.setPermissionCheckHandler((_wc, perm, origin) => {
      if (SAFE_PERMS.has(perm)) return true;
      if (!ASK_PERMS[perm]) return false;
      let o = origin; try { o = new URL(origin).origin; } catch {}
      return !incog && (DB.settings.perms?.[o] || {})[perm] === "allow";
    });
    attachAdblock(ses);
    ses.webRequest.onBeforeSendHeaders({ urls: ["http://*/*", "https://*/*"] }, (d, cb) => {
      if (DB.settings.gpc) { d.requestHeaders["Sec-GPC"] = "1"; d.requestHeaders["DNT"] = "1"; }
      cb({ requestHeaders: d.requestHeaders });
    });
    try { ses.setSpellCheckerLanguages(["es", "en-US"]); ses.setSpellCheckerEnabled(DB.settings.spell !== false); } catch {}
    ses.on("will-download", (_e, item) => {
      // como Chrome: directo a Descargas con nombre único (salvo que se pida preguntar)
      if (!DB.settings.askDownload) {
        const hint = NAME_HINT.get(item.getURL()); NAME_HINT.delete(item.getURL());
        const dir = app.getPath("downloads"), name = (hint || item.getFilename()).replace(/[\\/:*?"<>|]+/g, "_") || "descarga";
        const ext = path.extname(name), base = name.slice(0, name.length - ext.length); let p = path.join(dir, name), i = 1;
        while (fs.existsSync(p) && i < 500) p = path.join(dir, `${base} (${i++})${ext}`);
        try { fs.mkdirSync(dir, { recursive: true }); item.setSavePath(p); } catch {}
      }
      const d = { name: (item.getSavePath() && path.basename(item.getSavePath())) || item.getFilename(), state: "progressing", path: "", total: item.getTotalBytes(), got: 0, t: Date.now() };
      downloads.unshift(d); if (downloads.length > 50) downloads.length = 50;
      send("download", { ...d, state: "start" });
      item.on("updated", () => { d.got = item.getReceivedBytes(); d.path = item.getSavePath(); send("download-progress", { ...d }); });
      item.once("done", (_ev, state) => { d.state = state; d.path = item.getSavePath(); d.got = item.getReceivedBytes(); send("download", { ...d }); });
    });
  }
  applySettings();
  loadAdList();
  loadDangerList(); setInterval(loadDangerList, 6 * 3600e3);
  createWindow();
});

ipcMain.on("limbo:open-external", (e, url) => { if (isInternal(e) && /^[a-z][\w+.-]*:/i.test(url) && !/^(https?|file|javascript|data):/i.test(url)) shell.openExternal(url).catch(() => {}); });

// Webs que piden usuario y contraseña al navegador (autenticación HTTP)
const pendingAuth = new Map(); let authSeq = 0;
app.on("login", (event, wc, details, authInfo, callback) => {
  if (!wc || wc.getType() !== "webview") return;
  event.preventDefault();
  const id = ++authSeq; pendingAuth.set(id, callback);
  send("auth-ask", { id, host: authInfo.host + (authInfo.port && ![80, 443].includes(authInfo.port) ? ":" + authInfo.port : ""), realm: authInfo.realm || "", proxy: !!authInfo.isProxy });
  setTimeout(() => { const cb = pendingAuth.get(id); if (cb) { pendingAuth.delete(id); cb(); } }, 120e3);
});
ipcMain.on("limbo:auth-answer", (e, id, user, pass) => { if (!isInternal(e)) return; const cb = pendingAuth.get(id); if (!cb) return; pendingAuth.delete(id); user == null ? cb() : cb(String(user), String(pass || "")); });

/* Páginas vigiladas: Limbo las abre en segundo plano (con tu sesión), compara el texto y avisa si cambia */
const WATCH_MIN = 15;   // minutos entre comprobaciones como mínimo
function pageText(url) {
  return new Promise(ok => {
    const w = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { partition: "persist:limbo", sandbox: true, contextIsolation: true, javascript: true, images: false, backgroundThrottling: false } });
    w.webContents.setAudioMuted(true);
    let done = false; const end = t => { if (done) return; done = true; try { w.destroy(); } catch {} ok(t); };
    setTimeout(() => end(null), 45000);
    w.webContents.once("did-fail-load", (_e, code, _d, _u, main) => { if (main && code !== -3) end(null); });
    w.webContents.once("did-finish-load", () => setTimeout(() => w.webContents.executeJavaScript(`[document.title, (document.querySelector("main, article, [role=main]") || document.body || {}).innerText || ""]`).then(r => end(r)).catch(() => end(null)), 3500));
    w.loadURL(url).catch(() => end(null));
  });
}
const normText = t => String(t || "").replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, "").replace(/[ \t]+/g, " ").split("\n").map(s => s.trim()).filter(s => s.length > 1);
async function checkWatch(w, manual) {
  const r = await pageText(w.url); if (!r) { w.err = (w.err || 0) + 1; w.last = Date.now(); save(); return { ok: false }; }
  const lines = normText(r[1]), sig = require("crypto").createHash("sha1").update(lines.join("\n")).digest("hex");
  w.err = 0; w.last = Date.now(); w.title = r[0] || w.title;
  if (!w.sig) { w.sig = sig; w.lines = lines.slice(0, 3000); save(); return { ok: true, first: true }; }
  if (sig === w.sig) { save(); return { ok: true, same: true }; }
  const old = new Set(w.lines || []), now = new Set(lines);
  const added = lines.filter(s => !old.has(s)).slice(0, 12), removed = (w.lines || []).filter(s => !now.has(s)).slice(0, 12);
  w.sig = sig; w.lines = lines.slice(0, 3000); w.changed = Date.now(); w.diff = { added, removed }; w.seen = false; save();
  broadcast("limbo:changed", "watches");
  try {
    const { Notification } = require("electron");
    if (Notification.isSupported()) { const n = new Notification({ title: "Ha cambiado: " + (w.title || new URL(w.url).hostname).slice(0, 80), body: (added[0] || "Hay cambios en la página").slice(0, 180), silent: false }); n.on("click", () => { if (win) { win.show(); win.focus(); } send("open-tab", w.url, true); }); n.show(); }
  } catch {}
  send("watch-changed", { url: w.url, title: w.title, added });
  return { ok: true, changed: true };
}
let watchBusy = false;
setInterval(async () => {
  if (watchBusy) return; watchBusy = true;
  try { for (const w of DB.watches || []) { const every = Math.max(WATCH_MIN, w.every || 60) * 60e3; if (Date.now() - (w.last || 0) >= every) await checkWatch(w); } } catch {}
  watchBusy = false;
}, 60e3);
ipcMain.handle("limbo:watch-add", guard(async (_e, url, title, every) => {
  if (!/^https?:/.test(url)) throw new Error("solo webs");
  DB.watches = (DB.watches || []).filter(w => w.url !== url); const w = { url, title, every: every || 60, added: Date.now() };
  DB.watches.unshift(w); if (DB.watches.length > 20) DB.watches.length = 20; save(); broadcast("limbo:changed", "watches");
  return checkWatch(w);
}));
ipcMain.handle("limbo:watch-check", guard(async (_e, url) => { const w = (DB.watches || []).find(w => w.url === url); return w ? checkWatch(w, true) : { ok: false }; }));

// Tiempo por web: la barra avisa cada 15 s de qué web está a la vista; solo cuenta si la ventana está activa y no estás ausente
ipcMain.on("limbo:usage-tick", (e, host, secs) => {
  if (!isInternal(e) || DB.settings.usage === false || !host || !win || !win.isFocused()) return;
  try { if (require("electron").powerMonitor.getSystemIdleTime() > 90) return; } catch {}
  const d = new Date(), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const u = DB.usage || (DB.usage = {}); (u[day] = u[day] || {})[host] = ((u[day] || {})[host] || 0) + Math.min(60, +secs || 15);
  const days = Object.keys(u).sort(); while (days.length > 30) delete u[days.shift()];
  save();
});

// Direcciones o archivos con los que se abre Limbo («Abrir con → Limbo», enlaces si es el navegador predeterminado)
function argTargets(argv) {
  const out = [];
  for (const a of (argv || []).slice(1)) {
    if (!a || a.startsWith("-") || /bootstrap\.js$|\.asar$|app\.asar/i.test(a) || a === app.getAppPath() || a === ".") continue;
    if (/^https?:\/\//i.test(a)) { out.push(a); continue; }
    if (/^file:\/\//i.test(a)) { out.push(a); continue; }
    try { if (/\.(pdf|html?|mhtml?|xhtml|svg|txt|md|json|xml|png|jpe?g|gif|webp|avif|mp4|webm|mp3|ogg|wav)$/i.test(a) && fs.statSync(a).isFile()) out.push(pathToFileURL(path.resolve(a)).href); } catch {}
  }
  return out.slice(0, 20);
}
// Si se vuelve a abrir Limbo, se usa la ventana que ya está abierta
app.on("second-instance", (_e, argv) => {
  if (!win) return; if (win.isMinimized()) win.restore(); win.focus();
  const t = argTargets(argv); if (t.length) t.forEach((u, i) => send("open-tab", u, i === t.length - 1)); else send("cmd", "new-tab");
});
const START_TARGETS = argTargets(process.argv);

// ---------- Limbo como navegador predeterminado (Windows) ----------
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
function regAdd(key, name, value) {
  return new Promise(ok => require("child_process").execFile("reg", ["add", key, ...(name === null ? ["/ve"] : ["/v", name]), "/t", "REG_SZ", "/d", value, "/f"], { windowsHide: true }, err => ok(!err)));
}
async function registerBrowser() {
  if (process.platform !== "win32") return { ok: false, why: "Solo en Windows" };
  const exe = exePath(), cmd = `"${exe}" "%1"`, icon = `"${exe}",0`, base = "HKCU\\Software\\";
  const steps = [
    [base + "Classes\\LimboURL", null, "URL de Limbo"], [base + "Classes\\LimboURL", "URL Protocol", ""], [base + "Classes\\LimboURL\\DefaultIcon", null, icon], [base + "Classes\\LimboURL\\shell\\open\\command", null, cmd],
    [base + "Classes\\LimboHTML", null, "Documento de Limbo"], [base + "Classes\\LimboHTML\\DefaultIcon", null, icon], [base + "Classes\\LimboHTML\\shell\\open\\command", null, cmd],
    [base + "Clients\\StartMenuInternet\\Limbo", null, "Limbo"], [base + "Clients\\StartMenuInternet\\Limbo\\DefaultIcon", null, icon], [base + "Clients\\StartMenuInternet\\Limbo\\shell\\open\\command", null, `"${exe}"`],
    [base + "Clients\\StartMenuInternet\\Limbo\\Capabilities", "ApplicationName", "Limbo"], [base + "Clients\\StartMenuInternet\\Limbo\\Capabilities", "ApplicationDescription", "Buscador y navegador propio"], [base + "Clients\\StartMenuInternet\\Limbo\\Capabilities", "ApplicationIcon", icon],
    [base + "Clients\\StartMenuInternet\\Limbo\\Capabilities\\StartMenu", "StartMenuInternet", "Limbo"],
    ...["http", "https"].map(p => [base + "Clients\\StartMenuInternet\\Limbo\\Capabilities\\URLAssociations", p, "LimboURL"]),
    ...[".htm", ".html", ".xhtml", ".pdf", ".svg"].map(x => [base + "Clients\\StartMenuInternet\\Limbo\\Capabilities\\FileAssociations", x, "LimboHTML"]),
    [base + "RegisteredApplications", "Limbo", "Software\\Clients\\StartMenuInternet\\Limbo\\Capabilities"],
  ];
  for (const [k, n, v] of steps) if (!(await regAdd(k, n, v))) return { ok: false, why: "Windows no ha dejado guardar la configuración" };
  DB.settings.defaultBrowserExe = exe; save();
  return { ok: true };
}
ipcMain.handle("limbo:default-browser", guard(async () => {
  const r = await registerBrowser();
  if (r.ok) { DB.settings.defaultBrowser = true; save(); shell.openExternal("ms-settings:defaultapps?registeredAppUser=Limbo").catch(() => shell.openExternal("ms-settings:defaultapps").catch(() => {})); }
  return r;
}));
// si Limbo.exe se ha movido de carpeta, se actualiza la ruta guardada en Windows
app.whenReady().then(() => { if (process.platform === "win32" && DB.settings.defaultBrowser && DB.settings.defaultBrowserExe !== exePath()) registerBrowser().catch(() => {}); });

// ---------- actualizaciones (las gestiona el arrancador) ----------
const L = global.LIMBO || { state: { core: "dev", engine: app.getVersion(), status: "idle" }, onStatus() {}, check: async () => false, restart: () => { app.relaunch(); app.exit(0); } };
L.onStatus(s => send("update", s));
ipcMain.handle("limbo-info", () => L.state);
ipcMain.handle("limbo-check", async () => { await L.check(); return L.state; });
ipcMain.on("limbo-restart", () => L.restart());
app.on("window-all-closed", () => app.quit());
