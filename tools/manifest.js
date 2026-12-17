// Uso: node tools/manifest.js 1.0.1
// Prepara core/manifest.json (versión + huella de cada archivo) para publicar una actualización.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, ".."), core = path.join(root, "core");
const old = (() => { try { return JSON.parse(fs.readFileSync(path.join(core, "manifest.json"))); } catch { return {}; } })();
const version = process.argv[2] || old.version || "1.0.0";
const engine = JSON.parse(fs.readFileSync(path.join(__dirname, "engine.json")));
const files = {};
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f);
  if (fs.statSync(p).isDirectory()) walk(p);
  else if (f !== "manifest.json") files[path.relative(core, p).split(path.sep).join("/")] = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } })(core);
const m = { version, minEngine: old.minEngine || "1.0.0", engine, files };
fs.writeFileSync(path.join(core, "manifest.json"), JSON.stringify(m, null, 2) + "\n");
console.log("manifest", version, Object.keys(files).length, "archivos");
