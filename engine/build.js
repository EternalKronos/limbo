// Genera dist/Limbo.exe: copia el núcleo actual dentro del .exe (como respaldo sin conexión)
const { execSync } = require("child_process");
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const run = c => execSync(c, { stdio: "inherit", cwd: __dirname });
const core = path.join(__dirname, "..", "core"), dest = path.join(__dirname, "boot", "core");
fs.rmSync(dest, { recursive: true, force: true }); fs.cpSync(core, dest, { recursive: true });
fs.rmSync(path.join(__dirname, "dist"), { recursive: true, force: true });
run("npx electron-builder --win portable --x64 --dir");
run("node seticon.mjs dist/win-unpacked/Limbo.exe icon.ico");
run("npx electron-builder --win portable --x64 --prepackaged dist/win-unpacked");
const exe = path.join(__dirname, "dist", "Limbo.exe");
const sha = crypto.createHash("sha256").update(fs.readFileSync(exe)).digest("hex");
const v = require("./package.json").version;
fs.writeFileSync(path.join(__dirname, "..", "tools", "engine.json"), JSON.stringify({
  version: v, url: `https://github.com/EternalKronos/limbo/releases/download/engine-${v}/Limbo.exe`, sha256: sha }, null, 2) + "\n");
console.log("Limbo.exe listo · motor", v, "· sha256", sha);
