"use strict";
/* Utilidades comunes de las páginas de Limbo */
const API = window.limboAPI || null;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
function crumbs(u) {
  try {
    const x = new URL(u); const p = x.pathname.split("/").filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } });
    return x.hostname.replace(/^www\./, "") + (p.length ? " › " + p.slice(0, 3).join(" › ") : "");
  } catch { return u; }
}
function siteName(u) {
  if (/^[\d.]+$|^\[|^localhost$/.test(host(u))) return host(u);
  const h = host(u).split("."); let k = h.length - 2;
  if (k > 0 && /^(com|co|org|net|gob|gov|edu|ac|nic)$/.test(h[k])) k--;
  const b = h[Math.max(0, k)] || "";
  const known = { wikipedia: "Wikipedia", youtube: "YouTube", github: "GitHub", stackoverflow: "Stack Overflow", nasa: "NASA", bbc: "BBC", elpais: "El País", rtve: "RTVE", nationalgeographic: "National Geographic", reddit: "Reddit", amazon: "Amazon", xataka: "Xataka", elmundo: "El Mundo", abc: "ABC", lavanguardia: "La Vanguardia", eldiario: "elDiario.es", "20minutos": "20minutos", marca: "Marca", as: "AS", investopedia: "Investopedia", britannica: "Britannica", mozilla: "MDN", microsoft: "Microsoft", apple: "Apple", google: "Google", x: "X", twitter: "X", instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", tiktok: "TikTok", spotify: "Spotify", netflix: "Netflix", imdb: "IMDb", rae: "RAE", wordreference: "WordReference", quora: "Quora", medium: "Medium" };
  return known[b] || (b ? b.charAt(0).toUpperCase() + b.slice(1) : "");
}
// webs cuyo icono es negro sobre transparente: sobre fondo oscuro se invierte para que se vea
const DARK_FAV = /(^|\.)(github\.com|x\.com|twitter\.com|tiktok\.com|medium\.com|apple\.com|notion\.so|notion\.site|vercel\.com|threads\.net|openai\.com|chatgpt\.com|nytimes\.com|uber\.com|substack\.com|wikipedia\.org|wiktionary\.org|wikimedia\.org|ft\.com|economist\.com|stackexchange\.com|wsj\.com|kick\.com)$/;
function favIMG(u, cls = "fav") {
  const h = host(u);
  return `<span class="${cls}${DARK_FAV.test(h) ? " inv" : ""}" data-l="${esc(h.charAt(0))}"><img src="https://icons.duckduckgo.com/ip3/${esc(h)}.ico" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.textContent=this.parentNode.dataset.l"></span>`;
}
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function fmtDate(d) {
  if (!(d instanceof Date) || isNaN(d)) return "";
  const days = (Date.now() - d) / 864e5;
  if (days < 1 / 24) return "hace " + Math.max(1, Math.round(days * 1440)) + " min";
  if (days < 1) return "hace " + Math.round(days * 24) + " h";
  if (days < 7) return "hace " + Math.round(days) + (Math.round(days) === 1 ? " día" : " días");
  return d.getDate() + " " + MES[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : "");
}
function parseLooseDate(s) {
  if (!s) return null;
  s = s.trim().replace(/\s*·\s*$/, "");
  let m = s.match(/^(\d+)\s*(minutes?|mins?|hours?|days?|weeks?|months?|minutos?|horas?|días?|dias?|semanas?|meses?)\s*(ago)?$/i) || s.match(/^hace\s+(\d+)\s*(\w+)/i);
  if (m) {
    const n = +m[1], u = m[2].toLowerCase();
    const mult = /^min/.test(u) ? 6e4 : /^(hour|hora)/.test(u) ? 36e5 : /^(day|d[ií]a)/.test(u) ? 864e5 : /^(week|semana)/.test(u) ? 6048e5 : 2592e6;
    return new Date(Date.now() - n * mult);
  }
  const EN = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const ES = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11 };
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m && EN[m[1].toLowerCase()] !== undefined) return new Date(+m[3], EN[m[1].toLowerCase()], +m[2]);
  m = s.match(/^(\d{1,2})\s+(?:de\s+)?([a-záé]{3})[a-záé]*\.?\s+(?:de\s+)?(\d{4})$/i);
  if (m && ES[m[2].toLowerCase()] !== undefined) return new Date(+m[3], ES[m[2].toLowerCase()], +m[1]);
  const d = new Date(s); return isNaN(d) ? null : d;
}
function fmtNum(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(".0", "").replace(".", ",") + " mil M";
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(".0", "").replace(".", ",") + " M";
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(".0", "").replace(".", ",") + " mil";
  return String(n);
}
function toast(msg, action, fn) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ""}`;
  if (action) t.querySelector("button").onclick = () => { t.classList.remove("on"); fn && fn(); };
  t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), action ? 6000 : 3200);
}
// Electron no tiene prompt(): diálogo propio con la estética de Limbo
function askText(title, value = "") {
  return new Promise(ok => {
    const m = document.createElement("div"); m.className = "askm";
    m.innerHTML = `<div class="askb"><div class="askt"></div><input spellcheck="false"><div class="askr"><button class="btn ghost" data-a="0">Cancelar</button><button class="btn" data-a="1">Aceptar</button></div></div>`;
    $(".askt", m).textContent = title; const i = $("input", m); i.value = value; document.body.appendChild(m); setTimeout(() => { i.focus(); i.select(); }, 10);
    const done = v => { m.remove(); ok(v); };
    i.onkeydown = e => { if (e.key === "Enter") done(i.value.trim() || null); if (e.key === "Escape") done(null); };
    m.onclick = e => { const b = e.target.closest("[data-a]"); if (b) done(b.dataset.a === "1" ? i.value.trim() || null : null); else if (e.target === m) done(null); };
  });
}
async function copyText(s) { try { await navigator.clipboard.writeText(s); toast("Copiado"); } catch { if (API && API.copy) { API.copy(s); toast("Copiado"); } else toast("No se pudo copiar"); } }
const ICON = {
  search: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  down: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m6 9 6 6 6-6"/></svg>',
  clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  ext: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  eye: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  more: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
  img: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  play: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/></svg>',
  news: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5"/></svg>',
  pin: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  cap: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/></svg>',
  books: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 4h4v16H5zM10 4h4v16h-4z"/><path d="m15.5 5 3.6-.9 2.4 15.4-3.6.9z"/></svg>',
  book: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/></svg>',
  web: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>',
  sliders: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  archive: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/></svg>',
  link: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg>',
  ban: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></svg>',
  up: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  site: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/></svg>',
  arrowL: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M15 6l-6 6 6 6"/></svg>',
  arrowR: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 6l6 6-6 6"/></svg>',
  dl: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
};

/* ---------- ajustes ---------- */
let SET = { source: "directo", region: "es", safe: "moderado", newTab: false, mixed: true, city: "", history: true, suggest: true };
// Tu ciudad: la de Ajustes; si está vacía, la aproximada de tu conexión (se pregunta una vez por semana y se guarda solo aquí)
function myCity(fallback = "Madrid") { if (SET.city) return SET.city; try { const c = localStorage.getItem("ipcity"); if (c) return c; } catch {} return fallback; }
async function detectCity() {
  if (SET.city) return;
  try { if (localStorage.getItem("ipcity") && Date.now() - +(localStorage.getItem("ipcityT") || 0) < 7 * 864e5) return; } catch {}
  try { const k = await net("https://ipapi.co/json/", { json: true, cloud: false }); if (k && k.city) { localStorage.setItem("ipcity", k.city + (k.region && k.region !== k.city ? ", " + k.region : "")); localStorage.setItem("ipcityT", String(Date.now())); } } catch {}
}
let BLOCKED = [], RAISED = [];
async function loadSettings() {
  if (!API) return;
  try { SET = { ...SET, ...(await API.get("settings")) }; BLOCKED = await API.get("blocked") || []; RAISED = await API.get("raised") || []; } catch {}
  try { if (typeof applyCustomBangs === "function") applyCustomBangs(); } catch {}
  detectCity().catch(() => {});
}

/* ---------- red: directo (Limbo pide los datos) o por la nube ---------- */
async function net(url, { cloud, headers, json, any, method, body, noCloud } = {}) {
  const wantCloud = cloud ?? (SET.source === "nube");
  const once = async viaCloud => {
    const target = viaCloud ? "https://r.jina.ai/" + url : url;
    const h = viaCloud ? { "X-Return-Format": json ? "text" : "html", ...(headers || {}) } : headers;
    let res;
    if (API) res = await API.fetch(target, { headers: h, any, method, body }).catch(e => { throw new Error(String(e.message || e).replace(/^Error invoking remote method '[^']+':\s*/, "").replace(/^(\w*Error):\s*/, "")); });
    else { const r = await fetch("https://r.jina.ai/" + url, { headers: { "X-Return-Format": json ? "text" : "html" } }); res = { status: r.status, url: r.url, text: await r.text() }; }
    if (res.status >= 400 && res.status !== 404) throw new Error("respuesta " + res.status);
    if (!json) return res.text;
    try { return JSON.parse(res.text); }
    catch {
      const pre = res.text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
      const raw = pre ? new DOMParser().parseFromString(pre[1], "text/html").documentElement.textContent : res.text.replace(/^[\s\S]*?(?=[{[])/, "");
      try { return JSON.parse(raw); } catch { throw new Error("respuesta no válida"); }
    }
  };
  if (wantCloud) return once(true);
  try { return await once(false).catch(async e => { if (/respuesta 50[234]/.test(e.message) && method !== "POST") { await sleep(450); return once(false); } throw e; }); }
  catch (e) {
    // si la conexión directa falla (red que bloquea el servicio, límite de peticiones…), se intenta por la nube
    if (noCloud || method === "POST") throw e;
    return once(true);
  }
}
const parseHTML = t => new DOMParser().parseFromString(t, "text/html");
const parseXML = t => new DOMParser().parseFromString(t, "text/xml");
