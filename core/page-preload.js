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
    copy: text => ipcRenderer.send("limbo:copy", String(text)),
    pwList: () => ipcRenderer.invoke("limbo:pw-list"),
    pwReveal: (origin, user) => ipcRenderer.invoke("limbo:pw-reveal", origin, user),
    pwDel: (origin, user) => ipcRenderer.invoke("limbo:pw-del", origin, user),
    pwUnnever: origin => ipcRenderer.invoke("limbo:pw-unnever", origin),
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

// Contraseñas: al enviar un formulario de acceso se ofrece guardarla (cifrada en este ordenador);
// solo se rellena cuando el usuario lo pide desde la llave de la barra, y solo en la misma web
if (/^https?:$/.test(location.protocol) && window === window.top) {
  let last = "";
  const grab = scope => {
    const root = scope && scope.querySelectorAll ? scope : document;
    const pw = [...root.querySelectorAll("input[type=password]")].filter(i => i.value);
    if (!pw.length) return;
    const p = pw[0], inputs = [...root.querySelectorAll("input")], idx = inputs.indexOf(p);
    const u = inputs.slice(0, idx).reverse().find(i => /^(text|email|tel|)$/i.test(i.getAttribute("type") || "") && i.value && i.offsetParent !== null);
    const key = (u ? u.value : "") + "\u0000" + p.value; if (key === last) return; last = key;
    ipcRenderer.send("limbo:pw-capture", { user: u ? u.value.slice(0, 200) : "", pass: p.value.slice(0, 500) });
  };
  addEventListener("submit", e => grab(e.target), true);
  addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button,input[type=submit],[role=button]"); if (!b) return;
    const f = b.closest("form"), label = (b.textContent || b.value || b.getAttribute("aria-label") || "").trim();
    const submits = (f && b.matches("button:not([type]),button[type=submit],input[type=submit]")) || /^(entrar|iniciar sesi[oó]n|acceder|login|log in|sign in|continuar|siguiente|next|enviar|registr\w*|crear cuenta|sign up)$/i.test(label);
    if (submits && (f || document).querySelector("input[type=password]")) setTimeout(() => grab(f), 0);
  }, true);
  addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.type === "password") grab(e.target.form); }, true);
  ipcRenderer.on("limbo:pw-fill", (_e, d) => {
    const set = (el, v) => { const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value"); proto.set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
    const p = [...document.querySelectorAll("input[type=password]")].find(i => i.offsetParent !== null) || document.querySelector("input[type=password]");
    if (!p) return;
    const inputs = [...document.querySelectorAll("input")], idx = inputs.indexOf(p);
    const u = inputs.slice(0, idx).reverse().find(i => /^(text|email|tel|)$/i.test(i.getAttribute("type") || "") && i.offsetParent !== null);
    if (u && d.user) set(u, d.user);
    set(p, d.pass); p.focus();
  });
  ipcRenderer.on("limbo:pw-probe", () => ipcRenderer.send("limbo:pw-probe-answer", !!document.querySelector("input[type=password]")));
}
