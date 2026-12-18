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
    recall: q => ipcRenderer.invoke("limbo:recall", q),
    offlineSave: (url, data) => ipcRenderer.invoke("limbo:offline-save", url, data),
    offlineGet: url => ipcRenderer.invoke("limbo:offline-get", url),
    offlineHas: urls => ipcRenderer.invoke("limbo:offline-has", urls),
    offlineDel: url => ipcRenderer.invoke("limbo:offline-del", url),
    forgetMemory: () => ipcRenderer.invoke("limbo:forget-memory"),
    onChanged: fn => ipcRenderer.on("limbo:changed", (_e, key) => fn(key)),
  });
}

// Avisos de cookies: en webs externas se pulsa "Rechazar" en los gestores más comunes (OneTrust, Didomi, Cookiebot, Quantcast, Google…)
if (/^https?:$/.test(location.protocol)) {
  let on = false; try { on = ipcRenderer.sendSync("limbo:cookie-pref"); } catch {}
  if (on) {
    const REJECT = ["#onetrust-reject-all-handler", "#didomi-notice-disagree-button", ".didomi-continue-without-agreeing", "#CybotCookiebotDialogBodyButtonDecline", "#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll",
      ".qc-cmp2-summary-buttons button[mode=secondary]", ".fc-cta-do-not-consent", "button.fc-cta-do-not-consent", "[data-testid=uc-deny-all-button]", "#truste-consent-required", ".cmpboxbtnno", "#cmpbntnotxt",
      ".sp_choice_type_REJECT_ALL", "button[title='Rechazar todo']", "button[title='Reject All']", "#tarteaucitronAllDenied2", ".cc-deny", ".cky-btn-reject", "#cookiescript_reject", ".iubenda-cs-reject-btn",
      "button[data-cookiebanner=accept_only_essential_button]", "[aria-label='Rechazar todo']", "[aria-label='Reject all']", "form[action*='consent'] button[aria-label*='echazar']", "#L2AGLb ~ button", "button#W0wltc"];
    const TEXT = /^(rechazar( todo| todas( las cookies)?| cookies)?|no acepto|denegar( todo)?|reject all|reject|decline( all)?|continuar sin aceptar|solo (las )?necesarias|only necessary)$/i;
    let tries = 0;
    const tick = () => {
      if (++tries > 40) return;
      for (const s of REJECT) { const b = document.querySelector(s); if (b && b.offsetParent !== null) { b.click(); return; } }
      // botones con texto claro de "rechazar" dentro de un aviso de cookies
      const box = [...document.querySelectorAll("[id*=cookie i],[class*=cookie i],[id*=consent i],[class*=consent i],[aria-label*=cookie i],[role=dialog]")].find(x => x.offsetParent !== null && /cookie/i.test(x.textContent || ""));
      if (box) { const b = [...box.querySelectorAll("button,a[role=button],[role=button]")].find(x => TEXT.test((x.textContent || "").trim())); if (b) { b.click(); return; } }
      setTimeout(tick, 500);
    };
    addEventListener("DOMContentLoaded", () => setTimeout(tick, 400));
  }
}
