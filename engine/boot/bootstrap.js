// Limbo — arrancador.
// Esto es lo único que va fijo dentro del .exe. Todo lo demás (interfaz, buscador, lógica)
// es el "núcleo", que se descarga y actualiza solo desde GitHub.
const { app, net } = require("electron");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const REPO = "EternalKronos/limbo";
const BRANCH = "main";
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/core/`;
const ENGINE = require("../package.json").version;           // versión del motor (.exe)
const PORTABLE = process.env.PORTABLE_EXECUTABLE_FILE || "";  // ruta del Limbo.exe que abrió el usuario

if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const DATA = app.getPath("userData");
const DIR = {
  bundled: path.join(__dirname, "core"),
  current: path.join(DATA, "core"),
  next: path.join(DATA, "core-next"),
  tmp: path.join(DATA, "core-tmp"),
  old: path.join(DATA, "core-old"),
};
const log = (...a) => { try { fs.appendFileSync(path.join(DATA, "limbo.log"), new Date().toISOString() + " " + a.join(" ") + "\n"); } catch {} };

/* ---------- utilidades ---------- */
const newer = (a, b) => {                       // ¿a es más nueva que b?
  const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
};
const readManifest = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")); } catch { return null; } };
const sha = buf => crypto.createHash("sha256").update(buf).digest("hex");
const rm = d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} };
function valid(dir) {
  const m = readManifest(dir); if (!m || !m.files) return false;
  try { return Object.entries(m.files).every(([f, h]) => sha(fs.readFileSync(path.join(dir, f))) === h); } catch { return false; }
}
async function get(url, ms = 15000) {
  const sep = url.includes("?") ? "&" : "?";
  const r = await Promise.race([
    net.fetch(url + sep + "t=" + Date.now(), { cache: "no-store" }),
    new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms)),
  ]);
  if (!r.ok) throw new Error("HTTP " + r.status + " " + url);
  return Buffer.from(await r.arrayBuffer());
}

/* ---------- estado que puede ver el núcleo ---------- */
const listeners = new Set();
const state = { core: null, engine: ENGINE, status: "idle", detail: "", portable: !!PORTABLE, repo: REPO };
function set(status, detail = "") { state.status = status; state.detail = detail; listeners.forEach(f => { try { f({ ...state }); } catch {} }); }

/* ---------- actualizar el núcleo ---------- */
let busy = null;
async function sync() {
  if (busy) return busy;
  busy = (async () => {
    set("checking");
    const remote = JSON.parse((await get(RAW + "manifest.json", 8000)).toString("utf8"));
    // motor nuevo: descargar el .exe y cambiarlo al reiniciar
    if (remote.engine && newer(remote.engine.version, ENGINE)) await updateEngine(remote.engine);
    if (remote.minEngine && newer(remote.minEngine, ENGINE)) { set(state.status === "engine-ready" ? "engine-ready" : "needs-engine", remote.version); return false; }
    const have = [readManifest(DIR.next), readManifest(DIR.current), readManifest(DIR.bundled)].filter(Boolean).map(m => m.version)
      .reduce((a, b) => newer(b, a) ? b : a, "0");
    if (!newer(remote.version, have)) { if (state.status !== "engine-ready") set(state.core && newer(have, state.core) ? "ready" : "up-to-date", have); return false; }
    set("downloading", remote.version);
    rm(DIR.tmp); fs.mkdirSync(DIR.tmp, { recursive: true });
    for (const [file, hash] of Object.entries(remote.files)) {
      const buf = await get(RAW + file.split("/").map(encodeURIComponent).join("/"), 30000);
      if (sha(buf) !== hash) throw new Error("archivo dañado: " + file);
      fs.mkdirSync(path.dirname(path.join(DIR.tmp, file)), { recursive: true });
      fs.writeFileSync(path.join(DIR.tmp, file), buf);
    }
    fs.writeFileSync(path.join(DIR.tmp, "manifest.json"), JSON.stringify(remote, null, 2));
    rm(DIR.next); fs.renameSync(DIR.tmp, DIR.next);
    log("núcleo", remote.version, "descargado");
    if (state.status !== "engine-ready") set("ready", remote.version);
    return true;
  })().catch(e => { log("sync error", e.message); if (!/ready/.test(state.status)) set("error", e.message); return false; })
    .finally(() => { busy = null; });
  return busy;
}

// Pasa core-next → core (solo al arrancar, antes de cargar nada)
function promote() {
  if (!fs.existsSync(DIR.next)) return;
  if (!valid(DIR.next)) { rm(DIR.next); return; }
  rm(DIR.old);
  try { if (fs.existsSync(DIR.current)) fs.renameSync(DIR.current, DIR.old); fs.renameSync(DIR.next, DIR.current); }
  catch (e) { log("promote error", e.message); }
}

/* ---------- actualizar el motor (.exe) ---------- */
let pendingExe = "";
async function updateEngine(engine) {
  if (!PORTABLE || !engine.url) return;
  const dest = path.join(path.dirname(PORTABLE), "Limbo.update.exe");
  if (fs.existsSync(dest) && engine.sha256 && sha(fs.readFileSync(dest)) === engine.sha256) { pendingExe = dest; set("engine-ready", engine.version); return; }
  set("downloading-engine", engine.version);
  const buf = await get(engine.url, 10 * 60 * 1000);
  if (engine.sha256 && sha(buf) !== engine.sha256) throw new Error("motor dañado");
  fs.writeFileSync(dest, buf);
  pendingExe = dest; log("motor", engine.version, "descargado");
  set("engine-ready", engine.version);
}
function swapExeAndRestart(restart) {
  const script = path.join(app.getPath("temp"), "limbo-update.cmd");
  fs.writeFileSync(script, [
    "@echo off", "set n=0",
    ":l", `move /y "${pendingExe}" "${PORTABLE}" >nul 2>&1 && goto ok`,
    "set /a n+=1", "if %n% gtr 60 goto end", "timeout /t 1 /nobreak >nul", "goto l",
    ":ok", restart ? `start "" "${PORTABLE}"` : "",
    ":end", `del "%~f0"`,
  ].join("\r\n"));
  spawn("cmd.exe", ["/c", script], { detached: true, stdio: "ignore", windowsHide: true }).unref();
}

function restart() {
  if (pendingExe && process.platform === "win32") { swapExeAndRestart(true); app.exit(0); return; }
  app.relaunch(PORTABLE ? { execPath: PORTABLE, args: [] } : undefined);
  app.exit(0);
}
app.on("will-quit", () => { if (pendingExe && process.platform === "win32" && !restart.done) { restart.done = true; swapExeAndRestart(false); } });

/* ---------- arranque ---------- */
global.LIMBO = {
  get state() { return { ...state }; },
  onStatus: f => { listeners.add(f); return () => listeners.delete(f); },
  check: () => sync(),
  restart,
};

app.whenReady().then(async () => {
  promote();
  // Si hay actualización y llega rápido (≤3,5 s), se usa ya en este arranque
  const quick = await Promise.race([sync(), new Promise(r => setTimeout(() => r(false), 3500))]);
  if (quick === true) promote();

  // Elegir el núcleo más nuevo que esté sano; si falla, el que viene dentro del .exe
  const choices = [DIR.current, DIR.bundled].filter(d => readManifest(d))
    .sort((a, b) => newer(readManifest(a).version, readManifest(b).version) ? -1 : 1);
  let loaded = false;
  for (const dir of choices) {
    const m = readManifest(dir);
    if (m.minEngine && newer(m.minEngine, ENGINE)) continue;
    if (dir !== DIR.bundled && !valid(dir)) continue;
    try { state.core = m.version; require(path.join(dir, "main.js")); loaded = true; log("cargado núcleo", m.version, dir); break; }
    catch (e) { log("núcleo roto", m.version, e.stack); }
  }
  if (!loaded) { state.core = "?"; require(path.join(DIR.bundled, "main.js")); }
  // si la actualización ya se ha aplicado en este arranque, no hay nada pendiente
  if (state.status === "ready" && !newer(state.detail, state.core)) set("up-to-date", state.core);
  else set(state.status, state.detail);

  // Buscar actualizaciones cada 20 minutos mientras Limbo está abierto
  setInterval(sync, 20 * 60 * 1000);
  setTimeout(sync, 15000);
});
