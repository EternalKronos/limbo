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
    watchCheck: url => ipcRenderer.invoke("limbo:watch-check", url),
    defaultBrowser: () => ipcRenderer.invoke("limbo:default-browser"),
    dangerOK: host => ipcRenderer.send("limbo:danger-ok", host),
    pwList: () => ipcRenderer.invoke("limbo:pw-list"),
    pwReveal: (origin, user) => ipcRenderer.invoke("limbo:pw-reveal", origin, user),
    pwDel: (origin, user) => ipcRenderer.invoke("limbo:pw-del", origin, user),
    pwCheck: () => ipcRenderer.invoke("limbo:pw-check"),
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
  // al crear una cuenta: Limbo propone una contraseña fuerte (y la recuerda cuando envíes el formulario)
  let sug = null;
  const strong = () => { const A = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", S = "!#$%&*+-=?@_"; const r = new Uint32Array(18); crypto.getRandomValues(r); let s = [...r].map((x, i) => i % 6 === 5 ? S[x % S.length] : A[x % A.length]).join(""); return s; };
  const closeSug = () => { if (sug) { sug.remove(); sug = null; } };
  addEventListener("focusin", e => {
    const i = e.target; if (!(i instanceof HTMLInputElement) || i.type !== "password" || i.value) return closeSug();
    const isNew = /new-password/i.test(i.autocomplete || "") || [...document.querySelectorAll("input[type=password]")].filter(x => x.offsetParent !== null).length >= 2 || /registr|sign ?up|crear (una )?cuenta|create (an )?account|regist/i.test((i.form || document.body).innerText.slice(0, 3000));
    if (!isNew) return closeSug();
    closeSug(); sug = document.createElement("limbo-pwsug"); const root = sug.attachShadow({ mode: "closed" }), r = i.getBoundingClientRect();
    root.innerHTML = `<style>.b{position:fixed;z-index:2147483647;left:${Math.round(r.left)}px;top:${Math.round(r.bottom + 6)}px;background:#121215;color:#e6e4df;border:1px solid #2e2e35;border-radius:10px;padding:8px 12px;font:13px "Segoe UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 30px #0008}.b:hover{border-color:#c9bfa6}.s{display:block;font:11px Consolas,monospace;color:#8a8a92;margin-top:2px}</style><div class="b">Usar una contraseña segura<span class="s">la genera Limbo y te ofrece guardarla</span></div>`;
    root.querySelector(".b").addEventListener("mousedown", ev => {
      ev.preventDefault(); const pw = strong();
      const set = el => { const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value"); d.set.call(el, pw); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
      [...(i.form || document).querySelectorAll("input[type=password]")].filter(x => !x.value || x === i).forEach(set);
      closeSug();
      // se ofrece guardarla ya (así no se pierde aunque la web no use un formulario normal)
      const inputs = [...document.querySelectorAll("input")], u = inputs.slice(0, inputs.indexOf(i)).reverse().find(x => /^(text|email|tel|)$/i.test(x.getAttribute("type") || "") && x.value && x.offsetParent !== null);
      ipcRenderer.send("limbo:pw-capture", { user: u ? u.value.slice(0, 200) : "", pass: pw });
    });
    document.documentElement.appendChild(sug);
  }, true);
  addEventListener("focusout", () => setTimeout(closeSug, 150), true);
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

// Diccionario al hacer doble clic (webs en inglés): aparece «Definir» junto a la palabra
if (/^https?:$/.test(location.protocol)) {
  let on = true; try { on = ipcRenderer.sendSync("limbo:lookup-pref"); } catch {}
  if (on) {
    let host = null, root = null;
    const close = () => { if (host) { host.remove(); host = null; } };
    const ensure = () => {
      close(); host = document.createElement("limbo-lookup"); root = host.attachShadow({ mode: "closed" });
      root.innerHTML = `<style>:host{all:initial}.w{position:absolute;z-index:2147483647;font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#e6e4df}
        .chip{background:#18181c;border:1px solid #3f3f46;border-radius:7px;padding:3px 9px;cursor:pointer;color:#e6e4df;font:12px "Segoe UI",system-ui,sans-serif;box-shadow:0 6px 18px #0009}.chip:hover{border-color:#c9bfa6}
        .card{width:330px;max-height:360px;overflow:auto;background:#121215;border:1px solid #2e2e35;border-radius:12px;padding:14px 16px;box-shadow:0 18px 50px #000c}
        .hd{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.wd{font:600 19px Georgia,serif}.ipa{font:12px Consolas,monospace;color:#9a9aa2}.sp{background:none;border:1px solid #2e2e35;border-radius:6px;color:#e6e4df;cursor:pointer;font-size:11px;padding:1px 7px}
        .es{margin:6px 0 2px;color:#c9bfa6}.pos{margin-top:10px;font:11px Consolas,monospace;color:#c9bfa6}ol{margin:4px 0 0;padding-left:18px}li{margin:3px 0}.ex{color:#9a9aa2;font-style:italic}.syn{color:#62626a;font-size:12px;margin-top:3px}
        .ft{margin-top:10px;font-size:11.5px;color:#62626a}.ft a{color:#9a9aa2}.ld{color:#9a9aa2}</style><div class="w"></div>`;
      document.documentElement.appendChild(host); return root.querySelector(".w");
    };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    addEventListener("dblclick", () => setTimeout(() => {
      const lang = (document.documentElement.lang || "").toLowerCase();
      if (lang && !lang.startsWith("en")) return;
      const sel = getSelection(), word = sel.toString().trim();
      if (!/^[A-Za-z][A-Za-z'-]{1,29}$/.test(word) || !sel.rangeCount) return;
      const r = sel.getRangeAt(0).getBoundingClientRect(); if (!r.width) return;
      const box = ensure(); box.style.left = (scrollX + r.left) + "px"; box.style.top = (scrollY + r.bottom + 6) + "px";
      box.innerHTML = `<button class="chip">Definir</button>`;
      box.querySelector(".chip").onclick = async ev => {
        ev.stopPropagation(); box.innerHTML = `<div class="card"><span class="ld">Buscando «${esc(word)}»…</span></div>`;
        const left = Math.min(scrollX + r.left, scrollX + innerWidth - 350); box.style.left = Math.max(scrollX + 8, left) + "px";
        const d = await ipcRenderer.invoke("limbo:lookup", word).catch(() => null);
        if (!host) return;
        if (!d || (!d.meanings.length && !d.es)) { box.innerHTML = `<div class="card"><span class="ld">No encuentro «${esc(word)}» en el diccionario.</span></div>`; return; }
        box.innerHTML = `<div class="card"><div class="hd"><span class="wd">${esc(d.word)}</span>${d.ipa ? `<span class="ipa">${esc(d.ipa)}</span>` : ""}${d.audio ? `<button class="sp">▶ oír</button>` : ""}</div>${d.es ? `<div class="es">${esc(d.es)}</div>` : ""}
          ${d.meanings.map(m => `<div class="pos">${esc(m.pos)}</div><ol>${m.defs.map(x => `<li>${esc(x.d)}${x.ex ? `<div class="ex">“${esc(x.ex)}”</div>` : ""}</li>`).join("")}</ol>${m.syn.length ? `<div class="syn">sinónimos: ${esc(m.syn.join(", "))}</div>` : ""}`).join("")}
          <div class="ft"><a href="https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(d.word)}" target="_blank">Cambridge</a> · <a href="https://www.wordreference.com/es/translation.asp?tranword=${encodeURIComponent(d.word)}" target="_blank">WordReference</a> · <a href="#" class="ths">Más sinónimos</a></div></div>`;
        const th = box.querySelector(".ths"); if (th) th.onclick = e => { e.preventDefault(); ipcRenderer.send("limbo:thesaurus", d.word); close(); };
        const sp = box.querySelector(".sp"); if (sp) sp.onclick = () => { try { new Audio(d.audio).play(); } catch {} };
      };
    }, 10), true);
    addEventListener("mousedown", e => { if (host && !e.composedPath().includes(host)) close(); }, true);
    addEventListener("keydown", e => { if (e.key === "Escape") close(); }, true);
  }
}

// YouTube: saltar anuncios y patrocinios (SponsorBlock)
if (/(^|\.)youtube\.com$/.test(location.hostname)) {
  let pref = {}; try { pref = ipcRenderer.sendSync("limbo:yt-pref"); } catch {}
  if (pref.ads || pref.sb) {
    let segs = [], vid = "", adWas = false, prevMuted = false, prevRate = 1, host = null;
    const NAMES = { sponsor: "Patrocinio saltado", selfpromo: "Autopromoción saltada", interaction: "Petición de suscripción saltada" };
    const note = msg => {
      if (!host) { host = document.createElement("limbo-note"); const r = host.attachShadow({ mode: "closed" }); r.innerHTML = `<style>.n{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:2147483647;background:#121215ee;color:#e6e4df;border:1px solid #2e2e35;border-radius:20px;padding:7px 14px;font:13px "Segoe UI",system-ui,sans-serif;opacity:0;transition:opacity .2s;pointer-events:none}.n.on{opacity:1}</style><div class="n"></div>`; host._n = r.querySelector(".n"); document.documentElement.appendChild(host); }
      host._n.textContent = msg; host._n.classList.add("on"); clearTimeout(host._t); host._t = setTimeout(() => host._n.classList.remove("on"), 2200);
    };
    const videoId = () => new URLSearchParams(location.search).get("v") || (location.pathname.match(/^\/(?:shorts|live)\/([\w-]{11})/) || [])[1] || "";
    setInterval(async () => {
      const v = document.querySelector("video.html5-main-video, video");
      if (pref.ads) {
        const p = document.querySelector("#movie_player, .html5-video-player"), ad = !!(p && p.classList.contains("ad-showing"));
        if (ad && v) {
          if (!adWas) { prevMuted = v.muted; prevRate = v.playbackRate || 1; adWas = true; }
          v.muted = true; try { if (v.playbackRate < 16) v.playbackRate = 16; } catch {}
          const sk = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-container button"); if (sk) sk.click();
        } else if (adWas && v) { adWas = false; v.muted = prevMuted; try { v.playbackRate = prevRate; } catch {} }
        document.querySelectorAll(".ytp-ad-overlay-close-button").forEach(b => b.click());
      }
      if (pref.sb) {
        const id = videoId();
        if (id !== vid) { vid = id; segs = []; if (id) { const got = await ipcRenderer.invoke("limbo:sponsorblock", id).catch(() => []); if (vid === id) segs = got; } }
        if (v && segs.length && !adWas && !v.paused) { const t = v.currentTime; for (const s of segs) if (t >= s.a && t < s.b - 0.5 && Date.now() - (s.at || 0) > 4000) { s.at = Date.now(); v.currentTime = s.b; note(NAMES[s.c] || "Segmento saltado"); } }
      }
    }, 350);
  }
}

// Velocidad de los vídeos (Ctrl Mayús . / Ctrl Mayús ,): vale para cualquier web y se mantiene en la pestaña
if (/^https?:$/.test(location.protocol)) {
  let host = null;
  const KEY = "limbo-rate";
  const want = () => { try { return +sessionStorage.getItem(KEY) || 0; } catch { return 0; } };
  const adOn = () => { const p = document.querySelector("#movie_player, .html5-video-player"); return !!(p && p.classList.contains("ad-showing")); };
  const fmtR = r => String(Math.round(r * 100) / 100).replace(".", ",") + "×";
  const note = msg => {
    if (!host) { host = document.createElement("limbo-rate"); const r = host.attachShadow({ mode: "closed" }); r.innerHTML = `<style>.n{position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:2147483647;background:#121215ee;color:#e6e4df;border:1px solid #2e2e35;border-radius:20px;padding:6px 14px;font:600 13px Consolas,"Cascadia Mono",monospace;opacity:0;transition:opacity .2s;pointer-events:none}.n.on{opacity:1}</style><div class="n"></div>`; host._n = r.querySelector(".n"); document.documentElement.appendChild(host); }
    host._n.textContent = msg; host._n.classList.add("on"); clearTimeout(host._t); host._t = setTimeout(() => host._n.classList.remove("on"), 1400);
  };
  const videos = () => [...document.querySelectorAll("video")].filter(v => v.readyState > 0 || v.src || v.currentSrc);
  ipcRenderer.on("limbo:rate", (_e, op) => {
    const vs = videos(); if (!vs.length) return;
    const main = vs.find(v => !v.paused) || vs.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
    const cur = adOn() ? (want() || 1) : (main.playbackRate || 1);
    let r = op === "up" ? cur + 0.25 : op === "down" ? cur - 0.25 : 1;
    r = Math.min(4, Math.max(0.25, Math.round(r * 4) / 4));
    try { sessionStorage.setItem(KEY, String(r)); } catch {}
    if (!adOn()) vs.forEach(v => { try { v.playbackRate = r; } catch {} });
    note("Velocidad " + fmtR(r));
  });
  // vídeos nuevos (siguiente vídeo, reproducción automática…) arrancan a la velocidad elegida
  document.addEventListener("play", e => { const r = want(); const v = e.target; if (r && r !== 1 && v && v.tagName === "VIDEO" && !adOn() && Math.abs(v.playbackRate - r) > 0.01) setTimeout(() => { if (!adOn()) try { v.playbackRate = r; } catch {} }, 50); }, true);
}

// botones laterales del ratón en Linux/Mac (en Windows los gestiona la ventana)
if (!/^Win/.test(navigator.platform)) window.addEventListener("mouseup", e => { if (e.button === 3 || e.button === 4) { e.preventDefault(); ipcRenderer.send("limbo:mouse-nav", e.button === 3 ? "back" : "forward"); } }, true);

// Vídeo protegido (DRM: Netflix, Spotify, Disney+…): Limbo no lo puede reproducir; se avisa y se ofrece abrirlo en el navegador del sistema
if (/^https?:$/.test(location.protocol)) {
  try {
    require("electron").webFrame.executeJavaScript(`(()=>{const n=navigator,o=n.requestMediaKeySystemAccess&&n.requestMediaKeySystemAccess.bind(n);if(!o)return;n.requestMediaKeySystemAccess=function(k,c){return o(k,c).catch(e=>{if(/widevine|playready/i.test(k))window.postMessage({__limboDRM:1},"*");throw e;});};})()`);
  } catch {}
  let told = false;
  const drm = () => { if (told || window.top !== window) return; told = true; ipcRenderer.send("limbo:drm", location.href); };
  // un intento fallido solo cuenta en webs que siempre lo necesitan (otras webs lo prueban sin necesitarlo); si un vídeo pide claves, cuenta siempre
  const DRM_SITES = /(^|\.)(netflix\.com|spotify\.com|disneyplus\.com|primevideo\.com|amazon\.\w+|max\.com|hbomax\.com|movistarplus\.es|atresplayer\.com|mitele\.es|dazn\.com|crunchyroll\.com|tv\.apple\.com|music\.apple\.com|filmin\.es|skyshowtime\.com|deezer\.com|tidal\.com)$/;
  window.addEventListener("message", e => { if (e.source === window && e.data && e.data.__limboDRM && DRM_SITES.test(location.hostname)) drm(); });
  document.addEventListener("encrypted", drm, true);
}
