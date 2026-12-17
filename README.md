# limbo_

Navegador propio de Mario para Windows. Se actualiza solo desde este repositorio.

- `core/` — el núcleo: interfaz, buscador y toda la lógica. Limbo lo descarga al arrancar y cada 20 minutos.
- `engine/` — el arrancador y la configuración para generar `Limbo.exe` (motor Electron).
- `tools/manifest.js` — prepara `core/manifest.json` para publicar una versión: `node tools/manifest.js 1.0.1`.

Publicar una actualización del núcleo: cambiar archivos en `core/`, subir la versión con `tools/manifest.js` y hacer push a `main`.
Publicar un motor nuevo: subir `version` en `engine/package.json`, `npm run build` en `engine/`, crear la release `engine-X.Y.Z` con `Limbo.exe`, y volver a generar el manifest.
