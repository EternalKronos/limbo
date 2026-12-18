"use strict";
/* Limbo — página de inicio, resultados y páginas internas */

const EXT = {
  "!g": "https://www.google.com/search?q=", "!b": "https://search.brave.com/search?q=", "!ddg": "https://duckduckgo.com/?q=", "!bing": "https://www.bing.com/search?q=",
  "!sp": "https://www.startpage.com/do/search?q=", "!yt": "https://www.youtube.com/results?search_query=", "!w": "https://es.wikipedia.org/w/index.php?search=",
  "!wen": "https://en.wikipedia.org/w/index.php?search=", "!gh": "https://github.com/search?q=", "!so": "https://stackoverflow.com/search?q=", "!mdn": "https://developer.mozilla.org/es/search?q=",
  "!a": "https://www.amazon.es/s?k=", "!r": "https://www.reddit.com/search/?q=", "!maps": "https://www.google.com/maps/search/", "!osm": "https://www.openstreetmap.org/search?query=",
  "!rae": "https://dle.rae.es/", "!wr": "https://www.wordreference.com/es/en/translation.asp?spen=", "!imdb": "https://www.imdb.com/find/?q=", "!fa": "https://www.filmaffinity.com/es/search.php?stext=",
  "!x": "https://x.com/search?q=", "!tw": "https://x.com/search?q=", "!ig": "https://www.instagram.com/explore/search/keyword/?q=", "!tt": "https://www.tiktok.com/search?q=", "!sc": "https://scholar.google.com/scholar?q=",
  "!arxiv": "https://arxiv.org/search/?searchtype=all&query=", "!npm": "https://www.npmjs.com/search?q=", "!pypi": "https://pypi.org/search/?q=", "!wa": "https://www.wolframalpha.com/input?i=",
  "!ia": "https://web.archive.org/web/*/", "!spotify": "https://open.spotify.com/search/", "!twitch": "https://www.twitch.tv/search?term=", "!wallapop": "https://es.wallapop.com/app/search?keywords=",
  "!vinted": "https://www.vinted.es/catalog?search_text=", "!ali": "https://es.aliexpress.com/w/wholesale-", "!trad": "https://translate.google.com/?sl=auto&tl=es&text=", "!deepl": "https://www.deepl.com/translator#auto/es/",
};
const SVG_SEARCH = ICON.search;
let cur = null;           // búsqueda actual
let ctl = 0;              // contador para descartar respuestas viejas
let IMGS = [];            // imágenes del visor
let sel = -1;             // resultado seleccionado con el teclado

/* ---------- arranque ---------- */
document.addEventListener("DOMContentLoaded", async () => {
  await loadSettings();
  if (API) API.onChanged(async k => { if (k === "settings" || k === "blocked" || k === "raised") await loadSettings(); });
  window.addEventListener("hashchange", route);
  document.addEventListener("keydown", keys);
  document.addEventListener("click", e => {
    const q = e.target.closest("[data-q]"); if (q) { e.preventDefault(); search(q.dataset.q, q.dataset.t); return; }
    const m = $(".menu"); if (m && !e.target.closest(".menu")) m.remove();
  });
  route();
});

function params() { return new URLSearchParams(location.hash.slice(1)); }
function go(o) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "" && v !== null && !(k === "t" && v === "web") && !(k === "p" && v === 1)) p.set(k, v);
  const h = p.toString(); if (location.hash.slice(1) === h) route(); else location.hash = h;
}
// atajos: los de Limbo más los que crea el usuario en Ajustes («!clave https://web/buscar?q=%s»)
function bangURL(bang, rest) { const u = EXT[bang.toLowerCase()]; return u.includes("%s") ? u.replace("%s", encodeURIComponent(rest)) : u + encodeURIComponent(rest); }
function applyCustomBangs() {
  for (const line of String(SET.customBangs || "").split(/\n/)) {
    const m = line.trim().match(/^(!\S+)\s+(https?:\/\/\S+)$/i); if (m) EXT[m[1].toLowerCase()] = m[2];
  }
}
function search(q, t) {
  q = (q || "").trim(); if (!q) return;
  const words = q.split(/\s+/), bang = words.find(w => EXT[w.toLowerCase()]);
  if (bang) { location.href = bangURL(bang, words.filter(w => w !== bang).join(" ")); return; }
  if (/^(https?|file):\/\//i.test(q) || (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(q) && !/\s/.test(q) && !/^\d+([.,]\d+)?$/.test(q))) { location.href = /^[a-z]+:\/\//i.test(q) ? q : "https://" + q; return; }
  const p = params(); const keep = cur && cur.q !== q ? {} : Object.fromEntries([...p].filter(([k]) => !["q", "p"].includes(k)));
  go({ ...keep, q, t: t || p.get("t") || "web" });
}

function route() {
  ctl++;   // cualquier cambio de página deja sin efecto lo que siguiera cargando de la anterior
  const p = params(); closeOverlays();
  const page = [...p.keys()][0] || "";
  if (["ajustes", "historial", "marcadores", "descargas", "subrayados", "vigiladas", "novedades", "tiempo", "siguiendo"].includes(page.split("/")[0])) return renderPage(page.split("/")[0]);
  if (p.get("lector") || p.get("id")) return renderReader(p.get("id"), p.get("u"));
  if (p.has("foco")) return renderFocus(p.get("foco"));
  if (p.has("peligro")) return renderDanger(p.get("peligro"));
  const q = p.get("q");
  if (!q) return renderStart();
  const bw = q.trim().split(/\s+/), bang = bw.find(w => EXT[w.toLowerCase()]);
  if (bang) { location.replace(bangURL(bang, bw.filter(w => w !== bang).join(" "))); return; }
  if (API && (!cur || cur.q !== q)) API.logSearch(q);
  cur = { q, t: p.get("t") || "web", f: { exact: p.get("exact") || "", license: p.get("license") || "", lang: p.get("lang") || "", time: p.get("time") || "", lens: p.get("lens") || "", sort: p.get("sort") || "", oa: p.get("oa") || "", since: p.get("since") || "", blang: p.get("blang") || "", free: p.get("free") || "", size: p.get("size") || "", color: p.get("color") || "", itype: p.get("itype") || "", dur: p.get("dur") || "", sort: p.get("sort") || "" } };
  renderSerp();
}

/* =========================================================
   Caja de búsqueda con sugerencias (historial + Bing)
   ========================================================= */
function attachSuggest(form, input, onPick) {
  let box = null, items = [], idx = -1, tm, seq = 0;
  // pegar o soltar una imagen en la caja: Limbo lee su texto para buscarlo
  const fromImage = file => { if (!file || !API || !/^image\//.test(file.type)) return false; const r = new FileReader(); r.onload = () => API.shell("ocr-image", { data: r.result, here: true }); r.readAsDataURL(file); return true; };
  input.addEventListener("paste", e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith("image/")); if (it && fromImage(it.getAsFile())) e.preventDefault(); });
  form.addEventListener("dragover", e => { if ([...(e.dataTransfer?.items || [])].some(i => i.type.startsWith("image/"))) { e.preventDefault(); form.classList.add("drop"); } });
  form.addEventListener("dragleave", () => form.classList.remove("drop"));
  form.addEventListener("drop", e => { form.classList.remove("drop"); const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith("image/")); if (f) { e.preventDefault(); fromImage(f); } });
  const close = () => { if (box) box.remove(); box = null; form.classList.remove("open"); idx = -1; };
  const paint = (list, q) => {
    close(); items = list; if (!list.length) return;
    box = document.createElement("div"); box.className = "sug";
    const hi = s => { const i = s.toLowerCase().indexOf(q.toLowerCase()); return i === 0 && q ? esc(s.slice(0, q.length)) + "<b>" + esc(s.slice(q.length)) + "</b>" : esc(s); };
    box.innerHTML = list.map((s, i) => s.calc ? `<div data-i="${i}" class="calcrow"><span class="eq">=</span><span class="t"><b>${esc(s.calc)}</b></span><span class="x">calculadora</span></div>` : `<div data-i="${i}">${s.h ? ICON.clock : SVG_SEARCH}<span class="t">${hi(s.q)}</span>${s.h ? `<span class="x" data-del="${i}">quitar</span>` : ""}</div>`).join("");
    form.appendChild(box); form.classList.add("open");
    box.onmousedown = async e => {
      e.preventDefault();
      const d = e.target.closest("[data-del]");
      if (d) { const s = items[+d.dataset.del]; const all = (await API.get("searches")).filter(x => x !== s.q); await API.set("searches", all); input.dispatchEvent(new Event("input")); return; }
      const el = e.target.closest("[data-i]"); if (el) { input.value = items[+el.dataset.i].q; close(); onPick(input.value); }
    };
  };
  const load = async () => {
    const q = input.value.trim(), my = ++seq;
    let hist = [];
    try { if (API && SET.history) hist = (await API.get("searches")).filter(s => !q || (s.toLowerCase().startsWith(q.toLowerCase()) && s !== q)).slice(0, q ? 3 : 6).map(s => ({ q: s, h: 1 })); } catch {}
    if (my !== seq) return;
    if (!q) { paint(hist, q); return; }
    let cm = null; try { cm = typeof looksMath === "function" && looksMath(q); } catch {}
    if (cm) hist = [{ q, calc: fmt(cm.v) }, ...hist];
    paint(hist, q);
    if (cm || !SET.suggest || /^[a-z]+:\/\//i.test(q)) return;
    try { const s = await suggest(q); if (my !== seq || document.activeElement !== input) return; paint([...hist, ...s.filter(x => !hist.some(h => h.q === x) && x !== q).map(x => ({ q: x }))].slice(0, 9), q); } catch {}
  };
  input.addEventListener("input", () => { form.classList.toggle("has", !!input.value); clearTimeout(tm); tm = setTimeout(load, 110); });
  input.addEventListener("focus", () => { if (!input.value) load(); });
  input.addEventListener("blur", () => setTimeout(close, 120));
  input.addEventListener("keydown", e => {
    if (!box) return;
    const n = items.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); idx = e.key === "ArrowDown" ? (idx + 1) % n : (idx - 1 + n) % n;
      $$("[data-i]", box).forEach((d, i) => d.classList.toggle("on", i === idx)); input.value = items[idx].q;
    } else if (e.key === "Escape") close();
  });
  form.addEventListener("submit", e => { e.preventDefault(); close(); onPick(input.value); });
  const clr = $(".clear", form); if (clr) clr.onclick = () => { input.value = ""; form.classList.remove("has"); input.focus(); load(); };
  form.classList.toggle("has", !!input.value);
}
const sboxHTML = (id, ph, val = "") => `<form class="sbox" id="${id}f" autocomplete="off">${SVG_SEARCH}<input id="${id}" placeholder="${esc(ph)}" value="${esc(val)}" spellcheck="false"><button type="button" class="clear" title="Borrar">${ICON.x}</button></form>`;

/* =========================================================
   Inicio
   ========================================================= */
let START_GEN = 0;
async function renderStart() {
  cur = null; document.title = "Nueva pestaña"; const gen = ++START_GEN, gone = () => gen !== START_GEN;
  document.body.innerHTML = `<div id="start"><div class="logo">limbo<i>_</i></div>${sboxHTML("sq", "Busca o escribe una dirección")}<div class="tiles" id="tiles"></div>
    <div class="starthint"><b>!yt</b> youtube · <b>!w</b> wikipedia · <b>!g</b> google · <b>Ctrl K</b> comandos · <b>Ctrl ,</b> ajustes</div><div class="startinfo" id="sinfo"></div></div>`;
  const inp = $("#sq"); attachSuggest($("#sqf"), inp, v => search(v)); setTimeout(() => inp.focus(), 30);
  if (!API) return;
  if (SET.startInfo !== false) startInfo();
  const [hist, s] = await Promise.all([API.get("history"), API.get("settings")]);
  if (gone()) return;   // se volvió a pintar el inicio mientras tanto: no duplicar nada
  const hidden = new Set(s.hiddenTiles || []), cnt = new Map(), since = Date.now() - 60 * 864e5;
  for (const h of hist) { if (h.t < since) break; const k = host(h.url); if (!k || hidden.has(k)) continue; const c = cnt.get(k) || { n: 0, url: "https://" + new URL(h.url).hostname + "/", title: "" }; c.n++; cnt.set(k, c); }
  const pinned = (s.pinnedTiles || []).map(p => [host(p.url), { url: p.url, title: p.title, pin: true }]).filter(([h]) => h && !hidden.has(h));
  pinned.forEach(([h]) => cnt.delete(h));
  const top = [...pinned, ...[...cnt.entries()].sort((a, b) => b[1].n - a[1].n)].slice(0, 8);
  const defaults = ["youtube.com", "es.wikipedia.org", "github.com", "elpais.com"].filter(h => !hidden.has(h) && !cnt.has(h)).map(h => [h, { url: "https://" + (h.includes(".") && h.split(".").length > 2 ? h : "www." + h) + "/" }]);
  const list = [...top, ...defaults].slice(0, 8);
  $("#tiles").innerHTML = list.map(([h, c]) => `<a class="tile" href="${esc(c.url)}"><button class="rm" data-h="${esc(h)}" title="Quitar">×</button><span class="ic${DARK_FAV.test(h) ? " inv" : ""}">${favIMG(c.url, "x").replace(/class="x( inv)?"/, 'style="display:contents"')}</span><span>${esc(c.title || siteName(c.url) || h)}</span></a>`).join("");
  $$(".tile .rm").forEach(b => b.onclick = async e => { e.preventDefault(); e.stopPropagation(); const st = await API.get("settings"); await API.set("settings", { hiddenTiles: [...(st.hiddenTiles || []), b.dataset.h], pinnedTiles: (st.pinnedTiles || []).filter(p => host(p.url) !== b.dataset.h) }); renderStart(); });
  // añadir un acceso directo propio
  if (list.length < 8 || (s.pinnedTiles || []).length < 8) {
    $("#tiles").insertAdjacentHTML("beforeend", `<a class="tile add" href="#" title="Añadir acceso directo"><span class="ic"><span class="fav" style="display:grid;place-items:center;font:300 18px var(--sans)">+</span></span><span>Añadir</span></a>`);
    $(".tile.add").onclick = async e => {
      e.preventDefault();
      let u = (await askText("Dirección de la web (por ejemplo classroom.google.com)", "")) || ""; u = u.trim(); if (!u) return;
      if (!/^https?:\/\//i.test(u)) u = "https://" + u;
      let ok = true; try { new URL(u); } catch { ok = false; } if (!ok || !host(u).includes(".")) { toast("Esa dirección no parece válida"); return; }
      const st = await API.get("settings"), pins = (st.pinnedTiles || []).filter(p => host(p.url) !== host(u));
      const hs = host(u).split("."), sub = hs.length > 2 && !/^(www|m|app|es)$/.test(hs[0]) ? hs[0] : "", title = sub ? sub.charAt(0).toUpperCase() + sub.slice(1) : "";
      await API.set("settings", { pinnedTiles: [{ url: u, title }, ...pins].slice(0, 8), hiddenTiles: (st.hiddenTiles || []).filter(h => h !== host(u)) });
      renderStart();
    };
  }
  // próximos exámenes (los que apuntas con «añadir examen …» o en «mis exámenes»)
  const ex = (s.exams || []).map(x => { const [y, mo, d] = x.date.split("-").map(Number), t = new Date(y, mo - 1, d), n0 = new Date(); n0.setHours(0, 0, 0, 0); return { ...x, dd: Math.round((t - n0) / 864e5) }; }).filter(x => x.dd >= 0 && x.dd <= 60).slice(0, 3);
  if (ex.length) $("#start").insertAdjacentHTML("beforeend", `<a class="exstart" data-q="mis exámenes">${ex.map(x => `<span><b>${esc(x.name)}</b> ${x.dd === 0 ? "hoy" : x.dd === 1 ? "mañana" : "en " + x.dd + " días"}</span>`).join("")}</a>`);
  // novedades, repaso pendiente y lo que dejaste a medias
  if (s.newsSeen !== NEWS_VER) $("#start").insertAdjacentHTML("beforeend", `<a class="revlink" href="#novedades">novedades en Limbo →</a>`);
  const rdRaw = s.resume === false ? {} : (await API.get("reading")) || {}; if (gone()) return;
  const rd = s.resume === false ? [] : Object.entries(rdRaw).filter(([, r]) => Date.now() - r.t < 21 * 864e5).sort((a, b) => b[1].t - a[1].t).slice(0, 3);
  const mk = (await API.get("marks")) || []; if (gone()) return; const pend = mk.filter(m => m.box && m.due && m.due <= Date.now()).length;
  if (pend) $("#start").insertAdjacentHTML("beforeend", `<a class="revlink" href="#subrayados/repasar">${pend} ${pend === 1 ? "subrayado" : "subrayados"} para repasar hoy →</a>`);
  if (rd.length) $("#start").insertAdjacentHTML("beforeend", `<div class="resume"><div class="rh">seguir leyendo</div>${rd.map(([u, r]) => `<a class="ri" href="${esc(u)}">${favIMG(u)}<div><b>${esc(r.title || u)}</b><span>${esc(host(u))} · ${esc(fmtDate(new Date(r.t)))}</span></div><i style="--p:${Math.min(95, Math.round(100 * r.y / r.h))}%"></i></a>`).join("")}</div>`);
  const fdz = (await API.get("feeds")) || []; if (gone()) return;
  startFeeds(fdz).catch(() => {});
}

let WX_CACHE = null;
async function startInfo() {
  const el = $("#sinfo"); if (!el) return;
  const tick = () => { const n = new Date(); return n.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) + " · " + n.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); };
  let wx = "";
  const draw = () => { if (!document.body.contains(el)) return clearInterval(iv); el.innerHTML = `<span>${esc(tick())}</span>${wx}`; };
  const iv = setInterval(draw, 15000); draw();
  try {
    if (!WX_CACHE) try { WX_CACHE = JSON.parse(localStorage.getItem("wx") || "null"); if (WX_CACHE && WX_CACHE.city !== (SET.city || "Madrid")) WX_CACHE = null; } catch {}
    if (!WX_CACHE || Date.now() - WX_CACHE.t > 20 * 60e3) {
      const g = await geocode(SET.city || "Madrid");
      const w = await net("https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({ latitude: g.lat, longitude: g.lon, current: "temperature_2m,weather_code", daily: "temperature_2m_max,temperature_2m_min", timezone: "auto", forecast_days: "1" }), { json: true });
      WX_CACHE = { t: Date.now(), city: SET.city || "Madrid", name: g.name, temp: Math.round(w.current.temperature_2m), code: w.current.weather_code, max: Math.round(w.daily.temperature_2m_max[0]), min: Math.round(w.daily.temperature_2m_min[0]) };
      try { localStorage.setItem("wx", JSON.stringify(WX_CACHE)); } catch {}
    }
    const c = WX_CACHE, [txt, ic] = WMO[c.code] || ["", ""];
    wx = ` · <a data-q="tiempo en ${esc(c.name)}">${esc(c.name)} ${ic} ${c.temp}° <span>${esc(txt.toLowerCase())} · ${c.max}°/${c.min}°</span></a>`; draw();
  } catch {}
}

/* =========================================================
   Resultados
   ========================================================= */
const TABS = [["web", "Todo", ICON.web], ["images", "Imágenes", ICON.img], ["videos", "Vídeos", ICON.play], ["news", "Noticias", ICON.news], ["maps", "Mapas", ICON.pin], ["wiki", "Wikipedia", ICON.book], ["scholar", "Académico", ICON.cap], ["books", "Libros", ICON.books]];
const TOOLS = {
  web: [["time", "Fecha", [["", "Cualquier fecha"], ["d", "Último día"], ["w", "Última semana"], ["m", "Último mes"]]],
    ["exact", "Literal", [["", "Todos los resultados"], ["1", "Literal: frase exacta"]]],
    ["lens", "Lente", [["", "Sin lente"], ...Object.entries(LENSES).map(([k, v]) => [k, v.name])]]],
  images: [["size", "Tamaño", [["", "Cualquier tamaño"], ["large", "Grande"], ["medium", "Mediano"], ["small", "Pequeño"], ["wallpaper", "Fondo de pantalla"]]],
    ["color", "Color", [["", "Cualquier color"], ["color", "En color"], ["bw", "Blanco y negro"]]],
    ["itype", "Tipo", [["", "Cualquier tipo"], ["photo", "Foto"], ["clipart", "Ilustración"], ["linedrawing", "Dibujo"], ["animatedgif", "GIF animado"], ["transparent", "Fondo transparente"]]],
    ["time", "Fecha", [["", "Cualquier fecha"], ["d", "Último día"], ["w", "Última semana"], ["m", "Último mes"], ["y", "Último año"]]],
    ["license", "Licencia", [["", "Cualquier licencia"], ["L2_L3_L4_L5_L6_L7", "Creative Commons"], ["L2_L3_L4", "Uso comercial permitido"], ["L1", "Dominio público"]]]],
  videos: [["dur", "Duración", [["", "Cualquier duración"], ["short", "Menos de 4 min"], ["medium", "4–20 min"], ["long", "Más de 20 min"]]],
    ["time", "Fecha", [["", "Cualquier fecha"], ["d", "Hoy"], ["w", "Esta semana"], ["m", "Este mes"], ["y", "Este año"]]]],
  news: [["time", "Fecha", [["", "Cualquier fecha"], ["d", "Últimas 24 h"], ["w", "Última semana"], ["m", "Último mes"]]],
    ["sort", "Orden", [["", "Más relevantes"], ["date", "Más recientes"]]]],
  wiki: [], maps: [],
  scholar: [["sort", "Orden", [["", "Más relevantes"], ["cites", "Más citados"], ["date", "Más recientes"]]], ["oa", "Acceso", [["", "Todos"], ["1", "Solo acceso abierto (PDF gratis)"]]], ["since", "Desde", [["", "Cualquier año"], ["2024", "Desde 2024"], ["2020", "Desde 2020"], ["2015", "Desde 2015"], ["2000", "Desde 2000"]]]],
  books: [["blang", "Idioma", [["", "Cualquier idioma"], ["spa", "Español"], ["eng", "Inglés"]]], ["free", "Lectura", [["", "Todos"], ["1", "Con texto completo en línea"]]]],
};
function renderSerp() {
  const my = ++ctl; sel = -1;
  document.title = cur.q;
  const tools = TOOLS[cur.t] || [], active = tools.some(([k]) => cur.f[k]);
  document.body.innerHTML = `<div id="serp"><div class="head"><div class="row1">${sboxHTML("hq", "Buscar", cur.q)}</div>
    <div class="tabs">${TABS.map(([k, n, ic]) => `<button class="tab ${k === cur.t ? "on" : ""}" data-tab="${k}">${ic}${n}</button>`).join("")}<span class="sp"></span>
    ${tools.length ? `<button class="tools-btn ${active ? "on" : ""}" id="tb">${ICON.sliders}Herramientas</button>` : ""}</div>
    <div class="tools ${active ? "" : "hide"}" id="tools">${tools.map(([k, label, opts]) => { const v = cur.f[k]; const o = opts.find(x => x[0] === v) || opts[0];
      return `<label class="chip ${v ? "set" : ""}">${esc(v ? o[1] : label)} <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m6 9 6 6 6-6"/></svg><select data-f="${k}">${opts.map(([a, b]) => `<option value="${a}" ${a === v ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></label>`; }).join("")}
      ${["web", "images", "news"].includes(cur.t) && API ? `<label class="chip">${SET.region === "es" ? "España" : "Global"} <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m6 9 6 6 6-6"/></svg><select id="treg"><option value="es" ${SET.region === "es" ? "selected" : ""}>Resultados de España</option><option value="global" ${SET.region !== "es" ? "selected" : ""}>Resultados globales</option></select></label>` : ""}
      ${active ? `<button class="chip" id="treset">Quitar filtros</button>` : ""}</div></div>
    <div class="body ${cur.t === "web" || cur.t === "wiki" ? "" : "full"}" id="body"><main id="main"></main>${cur.t === "web" ? `<aside class="side" id="side"></aside>` : ""}</div></div><div id="pv"></div>`;
  attachSuggest($("#hqf"), $("#hq"), v => search(v));
  $$(".tab").forEach(b => b.onclick = () => go({ q: cur.q, t: b.dataset.tab }));
  if ($("#tb")) $("#tb").onclick = () => { $("#tools").classList.toggle("hide"); $("#tb").classList.toggle("on"); };
  $$("#tools select").forEach(s => s.onchange = () => go({ q: cur.q, t: cur.t, ...cur.f, [s.dataset.f]: s.value }));
  if ($("#treset")) $("#treset").onclick = () => go({ q: cur.q, t: cur.t });
  if ($("#treg")) $("#treg").onchange = async e => { await API.set("settings", { region: e.target.value }); await loadSettings(); route(); };
  window.scrollTo(0, 0);
  ({ web: renderWeb, images: renderImages, videos: renderVideos, news: renderNews, wiki: renderWiki, maps: renderMaps, scholar: renderScholar, books: renderBooks }[cur.t] || renderWeb)(my);
}
const stale = my => my !== ctl;
const skel = n => Array.from({ length: n }, (_, i) => `<div style="padding:14px 0 22px"><div style="display:flex;gap:11px;align-items:center;margin-bottom:10px"><div class="sk" style="width:28px;height:28px;border-radius:8px"></div><div><div class="sk" style="width:${110 + i * 13}px;height:10px;margin-bottom:6px"></div><div class="sk" style="width:${170 + i * 9}px;height:9px"></div></div></div><div class="sk" style="width:${72 - i * 4}%;height:17px;margin-bottom:10px"></div><div class="sk" style="width:96%;height:11px;margin-bottom:7px"></div><div class="sk" style="width:${58 + i * 5}%;height:11px"></div></div>`).join("");
/* ---------- Fragmento destacado: para preguntas, Limbo lee los primeros resultados y saca el párrafo que responde ---------- */
const QWORDS = /^(¿\s*)?(qu[eé]|c[oó]mo|por\s*qu[eé]|para\s*qu[eé]|cu[aá]ndo|d[oó]nde|qui[eé]n(es)?|cu[aá]l(es)?|cu[aá]nt[oa]s?|what|how|why|when|where|who|which|is|are|does|do|can)(?![\p{L}\p{N}])/iu;
const isQuestion = q => QWORDS.test(q.trim()) || /\?\s*$/.test(q) || /\b(significado|definici[oó]n|significa|diferencias? entre|ventajas|desventajas|causas|consecuencias|caracter[ií]sticas|tipos de|funci[oó]n de|para qu[eé] sirve)\b/i.test(q);
const markTerms = (text, ts) => text.replace(/([\p{L}\p{N}]+)|([^\p{L}\p{N}]+)/gu, (m, w) => { if (!w) return esc(m); const n = norm(w); return ts.some(t => n.startsWith(t) && n.length <= t.length + 3) ? "<b>" + esc(w) + "</b>" : esc(w); });
async function featured(q, list, ms = 5500) {
  const ts = [...new Set(terms(q))]; if (!ts.length) return null;
  const res = ts.map(w => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\w{0,3}\\b"));
  const cands = list.filter(r => !/(youtube\.com|youtu\.be|facebook\.|instagram\.|tiktok\.|twitter\.|\/\/x\.com|reddit\.com|pinterest\.|amazon\.|\.pdf($|\?))/i.test(r.url)).slice(0, 3);
  const one = async (r, rank) => {
    const html = await Promise.race([net(r.url, { any: true, noCloud: SET.source !== "nube" }), sleep(ms).then(() => { throw new Error("lento"); })]);
    const a = readable(html, r.url); if (!a) return null;
    const d = parseHTML("<body>" + a.html + "</body>");
    const blocks = $$("p, li, dd", d).map(e => ({ e, t: e.textContent.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim() })).filter(b => b.t.length > 60 && b.t.length < 900 && !/cookies|suscr[ií]bete|newsletter|copyright|todos los derechos/i.test(b.t));
    let best = null, bs = 0;
    blocks.forEach((b, i) => {
      const n = norm(b.t), hits = res.filter(re => re.test(n)).length; if (!hits) return;
      let s = hits / res.length * 10 + Math.max(0, 3 - i * 0.2);
      if (b.t.length >= 110 && b.t.length <= 520) s += 1.5;
      if (b.e.tagName !== "P") s -= 1.5;
      if (/\b(es|son|significa|consiste|se define|se refiere|is|are|means)\b/i.test(b.t.slice(0, 160))) s += 1;
      if (/^(te (explicamos|contamos|mostramos|ense[ñn]amos)|en este (art[ií]culo|post|v[ií]deo)|a continuaci[oó]n|descubre|aqu[ií] te|hoy te|aprende|¡|in this (article|post|video)|learn |discover )/i.test(b.t)) s -= 6;
      if (/(haga? clic|click here|desc[aá]rga|descargar|mira (este|el) v[ií]deo|suscr[ií]b|comparte|s[ií]guenos|lee tambi[eé]n|watch (this|the) video|subscribe)/i.test(b.t)) s -= 6;
      if (/^(¿\s*)?(por\s*qu[eé]|why)(?![\p{L}])/iu.test(q) && /(porque|debido a|se debe|la raz[oó]n|esto (se debe|ocurre|sucede)|because|due to|the reason)/i.test(b.t)) s += 2;
      if (/^(¿\s*)?(qu[eé]|what)(?![\p{L}])/iu.test(q) && new RegExp("^(el|la|los|las|un|una|the|an?)?\\s*[^.]{0,60}\\b(es|son|is|are|fue|was)\\b", "i").test(b.t) && res.some(re => re.test(norm(b.t.slice(0, 80))))) s += 3;
      if (s > bs) { bs = s; best = b; }
    });
    // para «cómo…»: una lista de pasos vale más que un párrafo
    if (/^(¿\s*)?(c[oó]mo|how)\b|\b(pasos|receta|tutorial|instrucciones)\b/i.test(q)) {
      let bl = null, bls = 0;
      for (const l of $$("ol, ul", d)) {
        const lis = $$(":scope > li", l).map(li => li.textContent.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
        if (lis.length < 3 || lis.length > 15) continue;
        const avg = lis.join("").length / lis.length; if (avg < 18 || avg > 420) continue;
        let hd = l.previousElementSibling; while (hd && !/^H[1-6]$/.test(hd.tagName) && hd.tagName !== "P") hd = hd.previousElementSibling;
        const head = hd ? hd.textContent.replace(/\s+/g, " ").trim() : "";
        const n = norm(head + " " + lis.join(" "));
        let s = res.filter(re => re.test(n)).length / res.length * 6 + (l.tagName === "OL" ? 3 : 0);
        if (/paso|elaboraci|preparaci|instrucci|procedimiento|c[oó]mo|modo de|steps?|method|directions/i.test(head)) s += 5;
        if (/ingredientes|ingredients|materiales/i.test(head) || avg < 30) s -= 4;
        if (/^\d+[.)]?\s|^paso\s*\d/i.test(lis[0])) s += 2;
        if (s > bls) { bls = s; bl = { head: hd && /^H/.test(hd.tagName) && head.length < 90 ? head : "", lis, ordered: l.tagName === "OL" || /^\d+[.)]?\s|^paso/i.test(lis[0]) }; }
      }
      if (bl && bls >= 8) return { text: bl.head || "Pasos", lead: true, items: bl.lis.slice(0, 8).map(x => x.length > 240 ? x.slice(0, 230).replace(/\s+\S*$/, "") + "…" : x), more: bl.lis.length > 8, ordered: bl.ordered, url: r.url, title: r.title, score: bls + 2 - rank * 1.2, ts };
    }
    if (!best || bs < 8) return null;
    let items = [], ordered = false;
    if (/:\s*$/.test(best.t)) { const n = best.e.nextElementSibling; if (n && /^(UL|OL)$/.test(n.tagName)) { ordered = n.tagName === "OL"; items = $$(":scope > li", n).slice(0, 7).map(li => li.textContent.replace(/\s+/g, " ").trim().slice(0, 170)).filter(Boolean); } }
    let text = best.t; if (text.length > 560) text = text.slice(0, 540).replace(/\s+\S*$/, "") + "…";
    return { text, items, ordered, url: r.url, title: r.title, score: bs - rank * 1.2, ts };
  };
  const got = (await Promise.all(cands.map((r, i) => one(r, i).catch(() => null)))).filter(Boolean);
  return got.sort((x, y) => y.score - x.score)[0] || null;
}
function featuredHTML(f) {
  const frag = f.text.split(/\s+/).slice(0, 7).join(" ").replace(/[.,;:…]+$/, "");
  return `<div class="feat"><div class="ftx${f.lead ? " lead" : ""}">${f.lead ? esc(f.text) : markTerms(f.text, f.ts)}</div>${f.items.length ? `<${f.ordered ? "ol" : "ul"}>${f.items.map(x => `<li>${f.lead ? esc(x.replace(/^(\d+[.)]|paso\s*\d+[.:)]?)\s*/i, "")) : markTerms(x, f.ts)}</li>`).join("")}</${f.ordered ? "ol" : "ul"}>${f.more ? `<div class="fmore">y más pasos en la página</div>` : ""}` : ""}
    <a class="fsrc" href="${esc(f.url + "#:~:text=" + encodeURIComponent(frag).replace(/-/g, "%2D").replace(/,/g, "%2C"))}">${favIMG(f.url)}<div style="min-width:0"><b>${esc(f.title)}</b><span>${esc(crumbs(f.url))}</span></div></a>
    <div class="fnote">fragmento destacado · sacado de la página por Limbo</div></div>`;
}

/* ---------- Otras preguntas (como «Más preguntas» de Google) ---------- */
async function moreQuestions(q) {
  let core = q.trim().replace(/^¿\s*/, "").replace(/\?+\s*$/, "").replace(QWORDS, "").trim().replace(/^(es|son|se|is|are)\s+/i, "");
  const withArt = core; for (let i = 0; i < 2; i++) core = core.replace(/^(el|la|los|las|un|una|the|a|an)\s+/i, "");
  if (!core || core.split(/\s+/).length > 6) return [];
  const en = !/[ñáéíóú¿]/i.test(q) && /\b(the|of|and|to|is|for|how|what|why|does)\b/i.test(q);
  const pre = en ? ["what is ", "how to ", "why ", "how does ", "can you "] : ["qué es ", "cómo ", "por qué ", "para qué sirve ", "se puede "];
  const qw = new Set(norm(q).split(" "));
  const lists = [];
  for (const p of pre) { const c = /^(qu[eé] es|what is)/.test(p) ? core : withArt; lists.push(await suggest(p + c, en ? "en-US" : undefined).catch(() => [])); if (lists.flat().length > 30) break; }
  const key = norm(core).split(" ").filter(w => w.length > 2)[0] || norm(core);
  const seen = new Set([norm(q)]), out = [];
  for (let i = 0; i < 6; i++) for (const l of lists) {
    const s = l[i]; if (!s) continue;
    const n = norm(s); if (seen.has(n) || !n.includes(key) || s.length > 90 || !(QWORDS.test(s) || /^(se puede|que pasa)/.test(n))) continue;
    if (n.split(" ").filter(w => !qw.has(w)).length < 2 || /\b(pdf|ppt|resumen|wikipedia|brainly|youtube|reddit|yahoo|quizlet|para ni[nñ]os|mapa conceptual|dibujos?|png|jpg|imagenes|images|meme)\s*$/.test(n) || /^(explica|menciona|explicar|describe)\b/.test(n)) continue;
    seen.add(n); out.push(s.charAt(0).toUpperCase() + s.slice(1) + (/\?$/.test(s) ? "" : "?"));
  }
  return out.slice(0, 5).map(s => en ? s : "¿" + s.replace(/^¿/, ""));
}
function questionsHTML(qs) {
  return `<div class="blk paa"><div class="bh"><h4>${ICON.search || ""}Otras preguntas</h4></div>${qs.map((x, i) => `<div class="pq" data-i="${i}"><button class="pqh">${esc(x)}<i>${ICON.down || "▾"}</i></button><div class="pqb"></div></div>`).join("")}</div>`;
}
function bindQuestions(qs, my) {
  $$(".paa .pq").forEach(el => {
    const h = $(".pqh", el), b = $(".pqb", el);
    h.onclick = async () => {
      el.classList.toggle("on"); if (b.dataset.done) return; b.dataset.done = 1;
      const qq = qs[+el.dataset.i].replace(/^¿|\?$/g, "");
      b.innerHTML = `<div class="sk" style="width:92%;height:12px;margin:4px 0 10px"></div><div class="sk" style="width:76%;height:12px"></div>`;
      try {
        const r = await webSearch(qq, 1, {});
        const f = await featured(qq, r.list, 4500).catch(() => null);
        const top = r.list.find(x => x.snip) || r.list[0];
        b.innerHTML = (f ? `<div class="ftx">${markTerms(f.text, f.ts)}</div>${f.items.length ? `<ul>${f.items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}` : `<div class="ftx">${top.snip}</div>`) +
          `<a class="fsrc" href="${esc((f || top).url)}">${favIMG((f || top).url)}<div style="min-width:0"><b>${esc((f || top).title)}</b><span>${esc(crumbs((f || top).url))}</span></div></a><a class="pqs" data-q="${esc(qq)}">${SVG_SEARCH}Buscar «${esc(qq)}»</a>`;
      } catch { b.innerHTML = `<div class="dim" style="padding:6px 0">No se ha podido cargar la respuesta. <a class="pqs" data-q="${esc(qq)}">Buscarla</a></div>`; }
    };
  });
}
/* ---------- Mapas: lugares de OpenStreetMap sobre un mapa oscuro (OpenFreeMap + MapLibre) ---------- */
let MLP;
function loadMapLib() {
  return MLP || (MLP = new Promise((ok, no) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "vendor/maplibre/maplibre-gl.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "vendor/maplibre/maplibre-gl.js"; s.onload = () => ok(window.maplibregl); s.onerror = () => { MLP = null; no(new Error("no se pudo cargar el mapa")); }; document.head.appendChild(s);
  }));
}
const webglOK = (() => { let v; return () => v ?? (v = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } })()); })();
const boundsOf = pts => { const lo = pts.map(p => p.lon), la = pts.map(p => p.lat); return [[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]]; };
// Mapa oscuro: vectorial si hay WebGL; si no, el mapa incrustado de OpenStreetMap oscurecido
async function darkMap(el, pts, opts = {}) {
  if (webglOK()) {
    try {
      const ml = await loadMapLib();
      const map = new ml.Map({ container: el, style: "https://tiles.openfreemap.org/styles/dark", bounds: boundsOf(pts), fitBoundsOptions: { padding: opts.mini ? { top: 34, bottom: 46, left: 40, right: 40 } : 60, maxZoom: opts.zoom || 16 }, attributionControl: { compact: true }, interactive: !opts.mini, fadeDuration: 0, dragRotate: false, pitchWithRotate: false });
      if (!opts.mini) map.addControl(new ml.NavigationControl({ showCompass: false }), "top-left");
      map.on("styleimagemissing", e => { try { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); } catch {} });
      const els = pts.map((p, i) => { const d = document.createElement("div"); d.className = "lpin"; d.innerHTML = `<span>${i + 1}</span>`; new ml.Marker({ element: d }).setLngLat([p.lon, p.lat]).addTo(map); return d; });
      return {
        markers: els,
        on: (i, fn) => els[i].addEventListener("click", fn),
        focus: (i) => { els.forEach((d, j) => d.classList.toggle("on", i === j)); map.flyTo({ center: [pts[i].lon, pts[i].lat], zoom: Math.max(map.getZoom(), 16), duration: 650 }); },
        fitBox: (b) => map.fitBounds([[b[2], b[0]], [b[3], b[1]]], { padding: 40, maxZoom: 16, duration: 0 }),
        resize: () => map.resize(),
      };
    } catch {}
  }
  const frame = document.createElement("iframe"); frame.className = "osmframe"; el.appendChild(frame);
  const show = (i) => { const [[w, s], [e, n]] = boundsOf(i == null ? pts : [pts[i]]), pad = i == null ? .004 : .003; const p = i == null ? pts[0] : pts[i]; frame.src = `https://www.openstreetmap.org/export/embed.html?bbox=${w - pad},${s - pad},${e + pad},${n + pad}&layer=mapnik&marker=${p.lat},${p.lon}`; };
  show(null);
  return { markers: [], on: () => {}, focus: show, fitBox: () => {}, resize: () => {} };
}
const fmtKm = k => k < 1 ? Math.round(k * 1000 / 10) * 10 + " m" : k.toFixed(k < 10 ? 1 : 0).replace(".", ",") + " km";
function placeItem(p, i) {
  const open = openNow(p.hours);
  return `<div class="pl" data-i="${i}"><span class="pn">${i + 1}</span><div class="pb"><b>${esc(p.name)}</b>
    <div class="pt">${esc(p.type)}${p.cuisine ? " · " + esc(p.cuisine.replace(/_/g, " ").replace(/;/g, ", ")) : ""}${p.dist != null ? " · " + fmtKm(p.dist) : ""}${open === true ? ` · <span class="op">abierto ahora</span>` : open === false ? ` · <span class="cl">cerrado ahora</span>` : ""}</div>
    ${p.addr ? `<div class="pa">${esc(p.addr)}</div>` : ""}${p.hours ? `<div class="pa ph">${esc(ohES(p.hours))}</div>` : ""}
    <div class="pacts"><a href="https://www.openstreetmap.org/directions?route=%3B${p.lat}%2C${p.lon}#map=16/${p.lat}/${p.lon}">Cómo llegar</a>${p.web ? `<a href="${esc(/^https?:/.test(p.web) ? p.web : "https://" + p.web)}">Web</a>` : ""}${p.phone ? `<a href="tel:${esc(p.phone.replace(/\s/g, ""))}">${esc(p.phone)}</a>` : ""}${p.wiki ? `<a href="https://${esc(p.wiki.split(":")[0])}.wikipedia.org/wiki/${esc(encodeURIComponent(p.wiki.split(":").slice(1).join(":")))}">Wikipedia</a>` : ""}<a href="${esc(p.osm)}">OpenStreetMap</a></div></div></div>`;
}
async function renderMaps(my) {
  const main = $("#main");
  main.innerHTML = `<div class="maps"><div class="plist" id="plist">${skel(4)}</div><div class="pmap" id="pmap"></div></div>`;
  let r;
  try { r = await placeSearch(cur.q); }
  catch (e) { if (!stale(my)) $("#plist").innerHTML = `<div class="note"><div class="t">// mapa no disponible</div>No se ha podido buscar en OpenStreetMap ahora mismo (${esc(e.message)}).<div class="row"><button class="btn" onclick="route()">Reintentar</button><a class="btn ghost" href="https://www.openstreetmap.org/search?query=${esc(encodeURIComponent(cur.q))}">Abrir en OpenStreetMap ↗</a></div></div>`; return; }
  if (stale(my)) return;
  const list = r.list;
  if (!list.length) {
    $("#plist").innerHTML = `<div class="note"><div class="t">// sin lugares</div>No hay nada en OpenStreetMap que coincida con «${esc(cur.q)}»${r.pq.where ? " en " + esc(r.pq.where) : ""}. Prueba con otro nombre o añade la ciudad.<div class="row"><a class="btn ghost" href="https://www.openstreetmap.org/search?query=${esc(encodeURIComponent(cur.q))}">Buscar en OpenStreetMap ↗</a></div></div>`;
    if (r.center) darkMap($("#pmap"), [r.center], { zoom: 13 });
    return;
  }
  $("#plist").innerHTML = `<div class="pmeta">${list.length} ${list.length === 1 ? "lugar" : "lugares"}${r.center ? " en " + esc(r.center.name) : ""} · ${esc(r.via)}</div>` + list.map(placeItem).join("");
  const m = await darkMap($("#pmap"), list);
  if (stale(my)) return;
  if (list.length === 1 && list[0].bbox.length === 4 && (list[0].bbox[1] - list[0].bbox[0]) > 0.002) m.fitBox(list[0].bbox);
  let on = -1;
  const pick = (i, scroll) => {
    $(`.pl[data-i="${on}"]`)?.classList.remove("on"); on = i;
    const el = $(`.pl[data-i="${i}"]`); el.classList.add("on"); if (scroll) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    m.focus(i);
  };
  list.forEach((_, i) => m.on(i, () => pick(i, true)));
  $$(".pl").forEach(el => el.addEventListener("click", e => { if (!e.target.closest("a")) pick(+el.dataset.i); }));
}
// bloque «Lugares» en Todo, como el mapa local de Google
async function localPack(my, q) {
  const pq = placeQuery(q); if (!pq.cat) return;
  const r = await placeSearch(q, 12);
  if (stale(my) || r.list.length < 2) return;
  const at = $("#list"); if (!at) return;
  const top = r.list.slice(0, 3);
  at.insertAdjacentHTML("afterbegin", `<div class="blk lpack"><div class="bh"><h4>${ICON.pin}Lugares${r.center ? " · " + esc(r.center.name) : ""}</h4><a data-q="${esc(q)}" data-t="maps">ver en el mapa →</a></div><div class="lmap" id="lmap"></div>${top.map(placeItem).join("")}</div>`);
  darkMap($("#lmap"), top, { mini: true, zoom: 15 });
  $$(".lpack .pl").forEach(el => el.addEventListener("click", e => { if (!e.target.closest("a")) go({ q, t: "maps" }); }));
}
// «¿Quisiste decir…?»: la primera sugerencia, si es la misma búsqueda con alguna palabra corregida
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 3; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
async function didYouMean(q) {
  const words = q.trim().toLowerCase().split(/\s+/); if (!words.length || words.length > 6 || /[0-9:/.@!]/.test(q)) return null;
  const sug = await suggest(q).catch(() => []);
  for (const s of sug.slice(0, 3)) {
    const sw = s.toLowerCase().split(/\s+/); if (sw.length !== words.length) continue;
    let changed = 0, ok = true;
    for (let i = 0; i < sw.length; i++) {
      if (sw[i] === words[i]) continue;
      if (norm(sw[i]) === norm(words[i])) { if (/[áéíóúüñ]/.test(sw[i]) && !/[áéíóúüñ]/.test(words[i])) changed++; continue; }   // solo tildes: cuenta si faltaban, no si la sugerencia las quita
      const d = lev(norm(words[i]), norm(sw[i])); if (d > (words[i].length > 6 ? 2 : 1) || words[i].length < 4) { ok = false; break; } changed++;
    }
    if (ok && changed) return s;
  }
  return null;
}
function showMemory(my, box, seen) {
  if (!API || !box) return;
  API.recall(cur.q).then(mem => {
    if (stale(my) || !mem.length) return;
    const fresh = mem.filter(x => x.mark || !seen.has(x.url)).slice(0, 3); if (!fresh.length) return;
    box.insertAdjacentHTML("afterbegin", `<div class="blk mem"><div class="bh"><h4>${ICON.clock}De tu memoria</h4><a href="#${fresh.some(x => x.mark) ? "subrayados" : "historial"}">${fresh.some(x => x.mark) ? "subrayados" : "historial"} →</a></div>${fresh.map(x => `<a class="memi" href="${esc(x.url)}">${favIMG(x.url)}<div style="min-width:0"><div class="mt">${esc(x.title || x.url)}</div><div class="ms${x.mark ? " mk" : ""}">${esc(x.snip)}</div><div class="mu">${esc(crumbs(x.url))} · ${x.mark ? "subrayado" : "visitada"} ${esc(fmtDate(new Date(x.t)))}</div></div></a>`).join("")}</div>`);
  }).catch(() => {});
}
function errorBox(msg, retry) {
  return `<div class="note"><div class="t">// sin resultados</div>${esc(msg)}<div class="row"><button class="btn" onclick="route()">Reintentar</button>
    <a class="btn ghost" href="https://duckduckgo.com/?q=${encodeURIComponent(cur.q)}">DuckDuckGo ↗</a><a class="btn ghost" href="https://www.google.com/search?q=${encodeURIComponent(cur.q)}">Google ↗</a><a class="btn ghost" href="https://www.bing.com/search?q=${encodeURIComponent(cur.q)}">Bing ↗</a></div></div>`;
}

/* ---------- Todo ---------- */
async function renderWeb(my) {
  const main = $("#main"), side = $("#side");
  main.innerHTML = `<div id="answers"></div><div id="res">${skel(6)}</div>`;
  const ansP = runAnswers(cur.q, $("#answers"));
  // dudas de programación: respuesta aceptada de Stack Overflow
  // las cuentas y los ejercicios de mates no son preguntas de programación (nada de Stack Overflow para «|x−3|<5»)
  const mathy = q => /^[\s\d.,+\-*/^()×÷√π!²³%=_ixyz|<>≤≥]*$/i.test(q) || /^\s*(log|ln|sin|cos|tan|sen|sqrt|ra[ií]z|lim|l[ií]mite|dominio|recorrido|derivad|integral|ecuaci|inecuaci|as[ií]ntota|funci[oó]n|factoriz|simplific|resolver|resuelve|calcula)/i.test(q) || (/\bx\b|\dx/.test(q) && /[<>=^|]/.test(q) && !/[{};]|=>|::|\.\w+\(/.test(q));
  if ((looksCode(cur.q) && !mathy(cur.q)) || cur.f.lens === "code") ansP.then(had => had ? null : stackAnswer(cur.q)).then(so => {
    if (!so || stale(my)) return;
    const box = document.createElement("div"); $("#answers").appendChild(box);
    box.innerHTML = `<div class="ans"><div class="lbl"><span>${esc(so.site === "stackoverflow" ? "stack overflow" : "stack overflow en español")} · respuesta aceptada · ▲ ${so.score}</span><span>${so.tags.slice(0, 4).map(esc).join(" · ")}</span></div>
      <a href="${esc(so.url)}" style="font:500 17px var(--sans);color:#ebe9e4;display:block;margin-bottom:10px">${esc(so.title)}</a>
      <div class="art so" style="font:15px/1.65 var(--sans);max-height:340px;overflow:hidden;position:relative">${sanitize(so.body, so.url)}</div>
      <div class="row"><a class="btn" href="${esc(so.url)}">Ver la pregunta completa ↗</a><button class="btn ghost" id="somore">Mostrar toda la respuesta</button><span class="sm" style="margin:0">${so.answers} respuestas · ${esc(fmtDate(so.date))}</span></div></div>`;
    $("#somore", box).onclick = e => { $(".so", box).style.maxHeight = "none"; e.target.remove(); };
  }).catch(() => {});
  knowledge(cur.q).then(k => { if (!stale(my) && k) side.innerHTML = panelHTML(k); }).catch(() => {});
  const extras = SET.mixed && !cur.f.lens ? {
    images: imageSearch(cur.q, 1, { time: cur.f.time }).catch(() => []),
    videos: videoSearch(cur.q, { time: cur.f.time }).catch(() => []),
    news: newsSearch(cur.q, { time: cur.f.time }).catch(() => []),
  } : null;
  const t0 = performance.now();
  let r;
  const visP = API ? loadVisited() : Promise.resolve();
  try { r = await webSearch(cur.q, 1, cur.f); await visP; }
  catch (e) {
    if (stale(my)) return;
    const had = await ansP;
    let alt = []; try { alt = (await suggest(cur.q)).filter(s => norm(s) !== norm(cur.q)); } catch {}
    $("#res").innerHTML = (alt.length ? `<div class="fix">¿Quisiste decir <a data-q="${esc(alt[0])}">${esc(alt[0])}</a>?</div>` : "") + (had ? "" : errorBox("No se han podido obtener resultados ahora mismo (" + e.message + "). Suele ser algo momentáneo.")) + `<div id="memx"></div>`;
    showMemory(my, $("#memx"), new Set());
    return;
  }
  if (stale(my)) return;
  const secs = ((performance.now() - t0) / 1000).toFixed(2).replace(".", ",");
  const st = { page: 1, seen: new Set(), n: 0, hidden: 0, done: false, loading: false };
  const res = $("#res");
  res.innerHTML = `<div class="meta"><span>${secs} s</span><span>fuente: ${esc(r.via)}</span>${cur.f.lens ? `<span>lente: ${esc(LENSES[cur.f.lens].name)}</span>` : ""}<span id="hidn"></span></div>` + (r.fix ? `<div class="fix">Mostrando resultados de <a data-q="${esc(r.fix)}">${esc(r.fix)}</a></div>` : "") + `<div id="dym"></div><div id="feat"></div><div id="list"></div><div id="more" class="loadmore"></div>`;
  addResults(r.list, st);
  if (!r.fix && !cur.f.exact) didYouMean(cur.q).then(s => { if (s && !stale(my) && $("#dym")) $("#dym").innerHTML = `<div class="fix">¿Quisiste decir <a data-q="${esc(s)}">${esc(s)}</a>?</div>`; }).catch(() => {});
  if (!cur.f.lens && !cur.f.exact && isQuestion(cur.q)) featured(cur.q, r.list).then(f => { if (!stale(my) && f && $("#feat")) $("#feat").innerHTML = featuredHTML(f); }).catch(() => {});
  if (!cur.f.lens) localPack(my, cur.q).catch(() => {});
  if (!cur.f.lens && !cur.f.site) moreQuestions(cur.q).then(qs => { if (stale(my) || qs.length < 3) return; const at = $$("#list .r")[2] || $$("#list .r").pop(); if (!at) return; at.insertAdjacentHTML("afterend", questionsHTML(qs)); bindQuestions(qs, my); }).catch(() => {});
  // páginas que ya visitaste y que hablan de esto (búsqueda local en tu memoria)
  showMemory(my, $("#list"), st.seen);
  // bloques de imágenes, vídeos y noticias intercalados, como en Google
  if (extras) {
    extras.images.then(imgs => { if (stale(my) || imgs.length < 4) return; const at = $$("#list .r")[1]; if (!at) return; IMGS = imgs; at.insertAdjacentHTML("afterend", imageStrip(imgs)); bindStrip(); });
    const howto = /^(c[oó]mo|how to|tutorial|aprender|receta|ejercicios? de)\b/i.test(cur.q), newsy = /\b(noticias?|[uú]ltima hora|hoy|ayer|en directo|resultado|elecciones|partido)\b/i.test(cur.q);
    extras.videos.then(v => { if (stale(my) || v.length < 3) return; const at = $$("#list .r")[howto ? 0 : 4] || $$("#list .r").pop(); if (!at) return; at.insertAdjacentHTML("afterend", `<div class="blk"><div class="bh"><h4>${ICON.play}Vídeos</h4><a data-q="${esc(cur.q)}" data-t="videos">ver todos →</a></div><div class="vrow">${v.slice(0, 3).map(videoCard).join("")}</div></div>`); bindVideos(); });
    extras.news.then(n => { if (stale(my)) return; const fresh = n.filter(x => Date.now() - x.date < 4 * 864e5); if (fresh.length < 3) return; const at = $$("#list .r")[newsy ? 0 : 7] || $$("#list .r").pop(); if (!at) return; at.insertAdjacentHTML("afterend", `<div class="blk"><div class="bh"><h4>${ICON.news}Noticias</h4><a data-q="${esc(cur.q)}" data-t="news">ver todas →</a></div><div class="newsrow">${fresh.slice(0, 3).map(x => `<a class="ncard" href="${esc(x.url)}"><div class="ns"><span>${esc(x.source)}</span><span>${esc(fmtDate(x.date))}</span></div><h3>${esc(x.title)}</h3></a>`).join("")}</div></div>`); });
  }
  // búsquedas relacionadas
  suggest(cur.q).then(s => {
    if (stale(my)) return; const rel = s.filter(x => norm(x) !== norm(cur.q)).slice(0, 8); if (!rel.length) return;
    st.related = `<div class="related"><h4>Búsquedas relacionadas</h4><div class="grid">${rel.map(x => `<a data-q="${esc(x)}">${SVG_SEARCH}${esc(x)}</a>`).join("")}</div></div>`;
    if (st.done) $("#more").outerHTML = st.related;
  }).catch(() => {});
  // más resultados al bajar (scroll infinito)
  const io = new IntersectionObserver(async ents => {
    if (!ents[0].isIntersecting || st.loading || st.done || stale(my)) return;
    st.loading = true; $("#more").innerHTML = "cargando más resultados…";
    try {
      const nx = await webSearch(cur.q, st.page + 1, cur.f); if (stale(my)) return;
      st.page++;
      const before = st.n; $("#list").insertAdjacentHTML("beforeend", `<div class="pagebreak">página ${st.page}</div>`); addResults(nx.list, st);
      if (st.n === before || st.page >= 10) throw 0;
      $("#more").innerHTML = "";
    } catch { st.done = true; const m = $("#more"); if (m) m.outerHTML = st.related || `<div class="loadmore">no hay más resultados</div>`; io.disconnect(); }
    st.loading = false;
  }, { rootMargin: "900px" });
  io.observe($("#more"));
}
function addResults(list, st) {
  const out = [];
  for (const r of list) {
    if (st.seen.has(r.url)) continue; st.seen.add(r.url);
    const h = host(r.url);
    if (BLOCKED.some(b => h === b || h.endsWith("." + b))) { st.hidden++; continue; }
    r.raised = RAISED.some(b => h === b || h.endsWith("." + b));
    out.push(r);
  }
  out.sort((a, b) => (b.raised ? 1 : 0) - (a.raised ? 1 : 0));
  // varios resultados de la misma web: el primero manda y los demás van debajo, más pequeños (como en Google)
  const firstOf = new Map(), grouped = [];
  for (const r of out) {
    const h = host(r.url).replace(/^www\./, ""), f = firstOf.get(h);
    if (f && !/(^|\.)youtube\.com$/.test(h) && (f.more || (f.more = [])).length < 2) { f.more.push(r); continue; }
    if (!f) firstOf.set(h, r); grouped.push(r);
  }
  out.length = 0; out.push(...grouped);
  st.n += out.length;
  $("#list").insertAdjacentHTML("beforeend", out.map(resultHTML).join(""));
  if (st.hidden) $("#hidn").innerHTML = `<a href="#ajustes">${st.hidden} ocultos por tus sitios bloqueados</a>`;
}
let VISITED = new Map();
async function loadVisited() { try { const h = await API.get("history"); VISITED = new Map(); for (const x of h) { const k = x.url.split("#")[0].replace(/\/$/, ""); if (!VISITED.has(k)) VISITED.set(k, x.t); } } catch {} }
function resultHTML(r) {
  const tgt = SET.newTab ? ` target="_blank"` : "";
  const vis = VISITED.get(r.url.split("#")[0].replace(/\/$/, ""));
  const yt = (r.url.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})/) || [])[1];
  return `<article class="r${yt ? " withthumb" : ""}" data-url="${esc(r.url)}">${yt ? `<a class="rthumb" href="${esc(r.url)}"${tgt}><img src="https://i.ytimg.com/vi/${yt}/mqdefault.jpg" alt="" loading="lazy"><i>▶</i></a>` : ""}
    <div class="src">${favIMG(r.url)}<div style="min-width:0"><div class="nm">${esc(siteName(r.url))}${r.raised ? `<span class="pin">priorizado</span>` : ""}</div><div class="pt">${esc(crumbs(r.url))}</div></div></div>
    <h3><a href="${esc(r.url)}"${tgt}>${esc(r.title)}</a></h3>${vis ? `<div class="vis">visitada ${esc(fmtDate(new Date(vis)))}</div>` : ""}
    ${r.snip || r.date ? `<p class="jump" title="Abrir la página justo en este fragmento">${r.date ? `<span class="date">${esc(fmtDate(r.date))}</span>` : ""}${r.snip}</p>` : ""}
    ${r.deep && r.deep.length ? `<div class="sub">${r.deep.map(d => `<a href="${esc(d.url)}"${tgt}>${esc(d.title)}</a>`).join("")}</div>` : ""}
    ${r.more && r.more.length ? `<div class="more1">${r.more.map(x => `<div><a href="${esc(x.url)}"${tgt}>${esc(x.title)}</a>${x.snip ? `<p>${x.snip}</p>` : ""}</div>`).join("")}</div>` : ""}
    <div class="act"><button class="ib" data-act="pv" title="Vista previa (espacio)">${ICON.eye}</button><button class="ib" data-act="nt" title="Abrir en pestaña nueva">${ICON.ext}</button><button class="ib" data-act="menu" title="Más">${ICON.more}</button></div>
  </article>`;
}
document.addEventListener("click", e => {
  const pj = e.target.closest(".r p.jump");
  if (pj && !getSelection().toString()) {
    const url = pj.closest("[data-url]").dataset.url, words = pj.textContent.replace(/^\s*(hace \d+ \w+|\d+ \w{3}( \d{4})?)\s*/, "").replace(/[…|·]/g, " ").trim().split(/\s+/);
    const frag = words.length > 6 ? `#:~:text=${encodeURIComponent(words.slice(0, 4).join(" "))},${encodeURIComponent(words.slice(-4).join(" ").replace(/[.,;:]$/, ""))}` : `#:~:text=${encodeURIComponent(words.join(" "))}`;
    const target = url.split("#")[0] + frag;
    if (e.ctrlKey || e.button === 1) API ? API.openTab(target, false) : window.open(target); else location.href = target;
    return;
  }
  const b = e.target.closest("[data-act]"); if (!b) return;
  const r = b.closest("[data-url]"); if (!r) return;
  e.preventDefault(); const url = r.dataset.url;
  if (b.dataset.act === "pv") preview(url);
  if (b.dataset.act === "nt") API ? API.openTab(url, false) : window.open(url);
  if (b.dataset.act === "menu") resultMenu(url, b);
});
function resultMenu(url, anchor) {
  $(".menu")?.remove();
  const h = host(url), m = document.createElement("div"); m.className = "menu";
  const items = [
    [ICON.ext, "Abrir en pestaña nueva", () => API ? API.openTab(url) : window.open(url)],
    [ICON.eye, "Vista previa", () => preview(url)],
    [ICON.web, "Abrir en vista dividida", () => API ? API.shell("split-open", url) : window.open(url)],
    [ICON.archive, "Ver copia archivada", () => location.href = "https://web.archive.org/web/2/" + url],
    [ICON.link, "Copiar enlace", () => copyText(url)],
    [ICON.book, "Leer más tarde", async () => { if (!API) return; const bm = await API.get("bookmarks"); if (!bm.some(b => b.url === url)) { const r = $$(".r").find(x => x.dataset.url === url); bm.unshift({ url, title: r ? $("h3", r).textContent : url, t: Date.now(), later: true }); await API.set("bookmarks", bm); } toast("Guardado en «Para leer»", "Ver", () => API.shell("bookmarks"));
      try { const art = readable(await net(url, { any: true }), url); if (art && API.offlineSave) { await API.offlineSave(url, { title: art.title, site: art.site, byline: art.byline, date: art.date && !isNaN(art.date) ? art.date.toISOString() : null, html: art.html }); toast("Guardado en «Para leer» · disponible sin conexión", "Ver", () => API.shell("bookmarks")); } } catch {} }],
    [ICON.site, "Buscar solo en " + h, () => search(cur.q + " site:" + h)],
    [ICON.web, "Acerca de este sitio", () => aboutSite(url)],
    null,
    [ICON.up, "Priorizar " + h, async () => { if (!API) return; await API.set("raised", [...new Set([...RAISED, h])]); await loadSettings(); toast(h + " aparecerá primero"); route(); }],
    [ICON.ban, "No mostrar " + h, async () => { if (!API) return; await API.set("blocked", [...new Set([...BLOCKED, h])]); await loadSettings(); $$(`.r`).filter(x => host(x.dataset.url) === h || host(x.dataset.url).endsWith("." + h)).forEach(x => x.remove()); toast(h + " no volverá a salir", "Deshacer", async () => { await API.set("blocked", BLOCKED.filter(b => b !== h)); await loadSettings(); route(); }); }],
  ];
  m.innerHTML = items.map((it, i) => it ? `<button data-i="${i}">${it[0]}${esc(it[1])}</button>` : "<hr>").join("");
  document.body.appendChild(m);
  const rc = anchor.getBoundingClientRect();
  m.style.left = Math.min(rc.right - m.offsetWidth, innerWidth - m.offsetWidth - 10) + "px";
  m.style.top = (rc.bottom + m.offsetHeight + 8 > innerHeight ? rc.top - m.offsetHeight - 4 : rc.bottom + 4) + "px";
  m.onclick = e => { const b = e.target.closest("[data-i]"); if (b) { m.remove(); items[+b.dataset.i][2](); } };
}
function panelHTML(k) {
  return `<div class="panel">${k.img ? `<img class="pimg" src="${esc(k.img)}" alt="" onerror="this.remove()">` : ""}<div class="in"><h2>${esc(k.title)}</h2><div class="k">${esc(k.desc)}</div><p>${esc(k.text.length > 520 ? k.text.slice(0, 517).replace(/\s\S*$/, "") + "…" : k.text)}</p>
    ${k.facts && k.facts.length ? `<dl class="facts">${k.facts.map(f => `<div><dt>${esc(f.label)}</dt><dd style="margin:0">${f.link ? `<a href="${esc(f.value)}" style="border-bottom:1px solid var(--line2)">${esc(host(f.value))}</a>` : esc(f.value)}</dd></div>`).join("")}</dl>` : ""}
    <div class="links" style="margin-top:14px"><a href="${esc(k.url)}">Wikipedia</a><a data-q="${esc(k.title)}" data-t="images">Imágenes</a><a data-q="${esc(k.title)}" data-t="news">Noticias</a>${k.item ? `<a href="https://www.wikidata.org/wiki/${esc(k.item)}">Wikidata</a>` : ""}</div></div></div>`;
}

/* ---------- imágenes ---------- */
function imageStrip(imgs) {
  return `<div class="blk"><div class="bh"><h4>${ICON.img}Imágenes</h4><a data-q="${esc(cur.q)}" data-t="images">ver todas →</a></div><div class="strip">${imgs.slice(0, 7).map((m, i) => `<div class="im" data-img="${i}" style="flex-grow:${(m.w / m.h).toFixed(2)}"><img src="${esc(m.thumb)}" alt="${esc(m.title)}" loading="lazy" referrerpolicy="no-referrer"></div>`).join("")}</div></div>`;
}
function bindStrip() { $$("[data-img]").forEach(el => el.onclick = () => lightbox(+el.dataset.img)); }
async function renderImages(my) {
  const main = $("#main");
  main.innerHTML = `<div class="igrid" id="ig">${Array.from({ length: 18 }, (_, i) => `<div class="it sk" style="width:${160 + (i * 37) % 140}px"></div>`).join("")}</div><div id="more" class="loadmore"></div>`;
  IMGS = []; let page = 0, done = false, loading = false;
  const load = async () => {
    if (loading || done) return; loading = true;
    try {
      const imgs = await imageSearch(cur.q, page + 1, cur.f); if (stale(my)) return;
      if (!page) $("#ig").innerHTML = "";
      const fresh = imgs.filter(m => !IMGS.some(x => x.full === m.full)); if (!fresh.length) throw new Error("fin");
      const start = IMGS.length; IMGS.push(...fresh); page++;
      $("#ig").insertAdjacentHTML("beforeend", fresh.map((m, i) => `<div class="it" data-img="${start + i}" style="width:${Math.round(190 * m.w / m.h)}px;flex-grow:${Math.round(100 * m.w / m.h)}"><img src="${esc(m.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onload="this.classList.add('ok')"><div class="cap">${esc(m.title)}<span>${esc(host(m.page))}</span></div></div>`).join(""));
      $$("#ig [data-img]").forEach(el => el.onclick = () => lightbox(+el.dataset.img));
      if (page >= 12) throw new Error("fin");
    } catch (e) { if (!page && !stale(my)) main.innerHTML = errorBox("No se han podido cargar imágenes (" + e.message + ")."); done = true; const m = $("#more"); if (m && page) m.textContent = "no hay más imágenes"; }
    loading = false;
  };
  await load();
  const io = new IntersectionObserver(e => { if (e[0].isIntersecting) load(); }, { rootMargin: "1200px" });
  if ($("#more")) io.observe($("#more"));
}
function lightbox(i) {
  const m = IMGS[i]; if (!m) return;
  let lb = $("#lb"); if (!lb) { lb = document.createElement("div"); lb.id = "lb"; document.body.appendChild(lb); document.body.style.overflow = "hidden"; }
  lb.dataset.i = i;
  lb.innerHTML = `<div class="stage"><img src="${esc(m.thumb)}" alt="" referrerpolicy="no-referrer"><button class="nav prev" ${i ? "" : "disabled"}>${ICON.arrowL}</button><button class="nav next">${ICON.arrowR}</button></div>
    <aside><button class="ib close" title="Cerrar (Esc)">${ICON.x}</button><div style="display:flex;gap:10px;align-items:center;margin-top:24px">${favIMG(m.page)}<div class="hst">${esc(host(m.page))}</div></div>
    <div class="ttl">${esc(m.title)}</div>${m.info ? `<div class="hst">${esc(m.info)}</div>` : ""}
    <div class="bts"><a class="btn" href="${esc(m.page)}">Visitar la página</a><a class="btn ghost" href="${esc(m.full)}">Ver imagen a tamaño completo</a>
    <button class="btn ghost" id="lbc">${ICON.link}Copiar enlace de la imagen</button><button class="btn ghost" id="lbd">${ICON.dl}Descargar</button>
    <a class="btn ghost" href="https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:${encodeURIComponent(m.full)}">Buscar imágenes similares ↗</a></div>
    <div class="hst" style="margin-top:auto">← → para moverte · Esc para cerrar</div></aside>`;
  const big = new Image(); big.referrerPolicy = "no-referrer"; big.onload = () => { const im = $(".stage img", lb); if (im && +lb.dataset.i === i) im.src = m.full; }; big.src = m.full;
  $(".prev", lb).onclick = () => lightbox(i - 1); $(".next", lb).onclick = () => lightbox(i + 1);
  $(".close", lb).onclick = closeOverlays; $("#lbc", lb).onclick = () => copyText(m.full);
  $("#lbd", lb).onclick = () => { API ? API.shell("download", m.full) : window.open(m.full); toast("Descargando imagen…"); };
  $(".stage", lb).onclick = e => { if (e.target.classList.contains("stage")) closeOverlays(); };
}

/* ---------- vídeos ---------- */
function videoCard(v) {
  return `<a class="vc" href="${esc(v.url)}"${SET.newTab ? ' target="_blank"' : ""} data-mv="${esc(v.moving)}"><div class="th"><img src="${esc(v.thumb)}" alt="" loading="lazy">${v.moving ? `<img class="mv" alt="">` : ""}${v.dur ? `<span class="dur">${esc(v.dur)}</span>` : ""}${v.live ? `<span class="live">EN DIRECTO</span>` : ""}</div>
    <div class="vt">${esc(v.title)}</div><div class="vm">${esc(v.channel)}<br>${esc([v.views, v.ago].filter(Boolean).join(" · "))}</div></a>`;
}
function bindVideos() {
  $$(".vc[data-mv]").forEach(a => {
    if (a.dataset.bound) return; a.dataset.bound = 1;
    const mv = $(".mv", a); if (!mv) return;
    a.addEventListener("mouseenter", () => { if (!mv.src) { mv.onload = () => mv.classList.add("ok"); mv.src = a.dataset.mv; } else mv.classList.add("ok"); });
    a.addEventListener("mouseleave", () => mv.classList.remove("ok"));
  });
}
async function renderVideos(my) {
  const main = $("#main");
  main.innerHTML = `<div class="vgrid">${Array.from({ length: 12 }, () => `<div><div class="sk" style="aspect-ratio:16/9;border-radius:10px"></div><div class="sk" style="height:13px;width:90%;margin-top:10px"></div><div class="sk" style="height:10px;width:50%;margin-top:7px"></div></div>`).join("")}</div>`;
  try {
    const v = await videoSearch(cur.q, cur.f); if (stale(my)) return;
    if (!v.length) throw new Error("sin vídeos");
    main.innerHTML = `<div class="meta"><span>${v.length} vídeos</span><span>fuente: youtube</span><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(cur.q)}">ver más en YouTube ↗</a></div><div class="vgrid">${v.map(videoCard).join("")}</div>`;
    bindVideos();
  } catch (e) { if (!stale(my)) main.innerHTML = errorBox("No se han podido cargar vídeos (" + e.message + ")."); }
}

/* ---------- noticias ---------- */
// Agrupa la misma noticia contada por varios medios (palabras clave del titular en común)
function clusterNews(list, q = "") {
  const qw = new Set(norm(q).split(/[^\p{L}\p{N}]+/u).flatMap(w => [w, w.replace(/(es|s)$/, "")]));
  const key = t => new Set(norm(t.replace(/\s[-–|]\s[^-–|]{2,40}$/, "")).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3 && !SUM_STOP.has(w) && !qw.has(w) && !qw.has(w.replace(/(es|s)$/, "")) && !/^\d{4}$/.test(w)).map(w => w.slice(0, 5)));
  const out = [];
  for (const x of list) {
    const k = key(x.title); let best = null, bs = 0;
    for (const c of out) { let inter = 0; k.forEach(w => c.k.has(w) && inter++); const s = inter / Math.min(k.size || 1, c.k.size || 1); if (inter >= 2 && s > bs) { bs = s; best = c; } }
    if (best && bs >= .4) best.more.push(x); else out.push({ lead: x, k, more: [] });
  }
  return out;
}
async function renderNews(my) {
  const main = $("#main"); main.style.maxWidth = "820px";
  main.innerHTML = skel(6);
  try {
    const n = await newsSearch(cur.q, cur.f); if (stale(my)) return;
    if (!n.length) throw new Error("sin noticias");
    const groups = clusterNews(n, cur.q), tgt = SET.newTab ? ' target="_blank"' : "";
    const card = x => `<a class="nc" href="${esc(x.url)}"${tgt}><div class="nb"><div class="ns">${favIMG(x.site || x.url)}<span>${esc(x.source || siteName(x.url))}</span><span class="ago">${esc(fmtDate(x.date))}</span></div><h3>${esc(x.title)}</h3>${x.desc ? `<p>${esc(x.desc)}</p>` : ""}</div>${x.image ? `<div class="ni"><img src="${esc(x.image)}" alt="" loading="lazy" onerror="this.parentNode.remove()"></div>` : ""}</a>`;
    main.innerHTML = `<div class="meta"><span>${n.length} noticias · ${groups.length} ${groups.length === 1 ? "historia" : "historias"}</span><span>fuentes: ${[...new Set(n.map(x => x.via + " news"))].join(" · ")}</span></div>` + groups.map((g, gi) => card(g.lead) + (g.more.length ? `<div class="ncov"><button class="nct" data-g="${gi}">${ICON.news}Cobertura completa · ${g.more.length + 1} noticias<span>${esc([...new Set(g.more.map(x => x.source || siteName(x.url)))].slice(0, 4).join(" · "))}${g.more.length > 4 ? "…" : ""}</span></button><div class="ncl">${g.more.map(x => `<a href="${esc(x.url)}"${tgt}>${favIMG(x.site || x.url)}<b>${esc(x.title.replace(/\s[-–|]\s[^-–|]{2,40}$/, ""))}</b><span>${esc(x.source || siteName(x.url))} · ${esc(fmtDate(x.date))}</span></a>`).join("")}</div></div>` : "")).join("");
    $$(".nct").forEach(b => b.onclick = () => b.parentNode.classList.toggle("on"));
  } catch (e) { if (!stale(my)) main.innerHTML = errorBox("No se han podido cargar noticias (" + e.message + ")."); }
}

/* ---------- Wikipedia ---------- */
/* ---------- Académico ---------- */
async function renderScholar(my) {
  const main = $("#main"); main.style.maxWidth = "820px"; main.innerHTML = skel(6);
  let page = 1, done = false, busy = false;
  const item = (x, i) => `<article class="sch" data-i="${i}"><h3><a href="${esc(x.url)}">${esc(x.title)}</a></h3>
    <div class="sa">${esc(x.authors.slice(0, 4).join(", ") + (x.authors.length > 4 ? " et al." : ""))}${x.venue ? ` · <i>${esc(x.venue)}</i>` : ""}${x.year ? " · " + x.year : ""}</div>
    ${x.abstract ? `<p>${esc(x.abstract.split(/\s+/).slice(0, 55).join(" "))}${x.abstract.split(/\s+/).length > 55 ? "…" : ""}</p>` : ""}
    <div class="sm2"><span>citado ${fmtNum(x.cites)} ${x.cites === 1 ? "vez" : "veces"}</span>${x.pdf ? `<a href="${esc(x.pdf)}" class="pdf">PDF gratis</a>` : x.oa ? `<span>acceso abierto</span>` : ""}${x.doi ? `<span>doi ${esc(x.doi)}</span>` : ""}<button class="lk" data-cite="${i}">Citar (APA)</button></div></article>`;
  const all = [];
  const load = async () => {
    if (busy || done) return; busy = true;
    try {
      const r = await scholarSearch(cur.q, page, cur.f); if (stale(my)) return;
      if (page === 1) { if (!r.list.length) throw new Error("sin artículos"); main.innerHTML = `<div class="meta"><span>${fmtNum(r.total)} artículos</span><span>fuente: OpenAlex</span></div><div id="schl"></div><div id="more" class="loadmore"></div>`; }
      const base = all.length; all.push(...r.list);
      $("#schl").insertAdjacentHTML("beforeend", r.list.map((x, i) => item(x, base + i)).join(""));
      $$("[data-cite]").forEach(b => b.onclick = () => copyText(apaPaper(all[+b.dataset.cite])));
      page++; if (r.list.length < 20 || page > 10) { done = true; $("#more").textContent = ""; }
    } catch (e) { if (page === 1 && !stale(my)) main.innerHTML = errorBox("No se han podido cargar artículos (" + e.message + ")."); done = true; }
    busy = false;
  };
  await load();
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) load(); }, { rootMargin: "600px" }); if ($("#more")) io.observe($("#more"));
}
/* ---------- Libros ---------- */
async function renderBooks(my) {
  const main = $("#main"); main.style.maxWidth = "960px"; main.innerHTML = skel(4);
  try {
    const r = await bookSearch(cur.q, 1, cur.f); if (stale(my)) return;
    if (!r.list.length) throw new Error("sin libros");
    const acc = b => b.access === "public" && b.ia ? `<a class="pdf" href="https://archive.org/details/${esc(b.ia)}">Leer gratis</a>` : b.access === "borrowable" && b.ia ? `<a href="https://archive.org/details/${esc(b.ia)}">Préstamo digital</a>` : "";
    main.innerHTML = `<div class="meta"><span>${fmtNum(r.total)} libros</span><span>fuente: Open Library</span></div><div class="bgrid">${r.list.map(b => `<div class="bk"><a class="bc" href="${esc(b.url)}">${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<span>${esc(b.title.slice(0, 60))}</span></a><div class="bi"><a href="${esc(b.url)}"><b>${esc(b.title)}</b></a><div class="sa">${esc(b.authors.slice(0, 2).join(", "))}${b.year ? " · " + b.year : ""}</div><div class="sm2">${b.editions > 1 ? `<span>${fmtNum(b.editions)} ediciones</span>` : ""}${b.pages ? `<span>${b.pages} págs.</span>` : ""}${acc(b)}</div></div></div>`).join("")}</div>`;
  } catch (e) { if (!stale(my)) main.innerHTML = errorBox("No se han podido cargar libros (" + e.message + ")."); }
}

async function renderWiki(my) {
  const main = $("#main"); main.innerHTML = skel(6);
  try {
    const lang = cur.f.lang || "es";
    const w = await wikiSearch(cur.q, lang); if (stale(my)) return;
    if (!w.list.length) throw new Error("sin artículos");
    main.innerHTML = `<div class="meta"><span>${lang}.wikipedia.org</span><a data-wl="${lang === "es" ? "en" : "es"}">ver en ${lang === "es" ? "inglés" : "español"}</a></div>` + w.list.map(x => `<article class="r" data-url="${esc(x.url)}" style="display:flex;gap:16px"><div style="flex:1;min-width:0"><div class="src">${favIMG(x.url)}<div><div class="nm">Wikipedia</div><div class="pt">${esc(crumbs(x.url))}</div></div></div><h3><a href="${esc(x.url)}">${esc(x.title)}</a></h3><p>${esc(x.extract)}</p></div>${x.thumb ? `<img src="${esc(x.thumb)}" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line);flex:none;margin-top:34px">` : ""}<div class="act"><button class="ib" data-act="pv" title="Vista previa">${ICON.eye}</button><button class="ib" data-act="nt" title="Abrir en pestaña nueva">${ICON.ext}</button></div></article>`).join("");
    $$("[data-wl]").forEach(x => x.onclick = () => go({ q: cur.q, t: "wiki", lang: x.dataset.wl }));
  } catch (e) { if (!stale(my)) main.innerHTML = errorBox("Wikipedia no responde (" + e.message + ")."); }
}

/* =========================================================
   Vista previa (lectura limpia sin salir de los resultados)
   ========================================================= */
const OK_TAGS = new Set("A ABBR B BLOCKQUOTE BR CAPTION CODE DD DEL DFN DIV DL DT EM FIGCAPTION FIGURE H1 H2 H3 H4 H5 H6 HR I IMG INS KBD LI MARK OL P PICTURE PRE Q S SAMP SECTION SMALL SOURCE SPAN STRONG SUB SUP TABLE TBODY TD TFOOT TH THEAD TIME TR U UL ARTICLE HEADER FOOTER MAIN ASIDE".split(" "));
function sanitize(html, base) {
  const d = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html"), root = d.body.firstChild;
  (function walk(el) {
    for (const c of [...el.children]) {
      if (!OK_TAGS.has(c.tagName)) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|SELECT|TEXTAREA|SVG|MATH|LINK|META|NOSCRIPT|TEMPLATE|CANVAS|VIDEO|AUDIO)$/.test(c.tagName)) { c.remove(); continue; } c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) {
        const n = a.name.toLowerCase();
        if (n === "href" || n === "src" || n === "srcset") {
          if (n === "srcset") { c.removeAttribute(a.name); continue; }
          try { const u = new URL(a.value, base); if (!/^https?:$/.test(u.protocol)) c.removeAttribute(a.name); else c.setAttribute(n, u.href); } catch { c.removeAttribute(a.name); }
        } else if (!["alt", "title", "colspan", "rowspan", "datetime"].includes(n)) c.removeAttribute(a.name);
      }
      if (c.tagName === "IMG") { c.setAttribute("loading", "lazy"); c.setAttribute("referrerpolicy", "no-referrer"); }
      walk(c);
    }
  })(root);
  return root.innerHTML;
}
function readable(html, url) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const b = doc.createElement("base"); b.href = url; doc.head.prepend(b);
  // las imágenes perezosas suelen guardar la dirección real en data-src
  $$("img", doc).forEach(i => { const s = i.getAttribute("data-src") || i.getAttribute("data-lazy-src") || i.getAttribute("data-original"); if (s && (!i.getAttribute("src") || /data:|blank|placeholder/.test(i.getAttribute("src")))) i.setAttribute("src", s); });
  const art = new Readability(doc, { charThreshold: 300 }).parse();
  if (!art || !art.content) return null;
  return { title: art.title || doc.title, byline: art.byline || "", site: art.siteName || host(url), html: sanitize(art.content, url), len: art.length || 0, date: art.publishedTime ? new Date(art.publishedTime) : null };
}
async function preview(url) {
  const pv = $("#pv"); if (!pv) return;
  pv.innerHTML = `<div class="pvh"><button class="ib" id="pvx" title="Cerrar (Esc)">${ICON.x}</button><div class="u">${esc(url)}</div><a class="btn" href="${esc(url)}">Abrir</a><button class="btn ghost" id="pvt">${ICON.ext}</button></div><div class="pvb"><div class="sk" style="width:70%;height:30px;margin-bottom:16px"></div>${Array.from({ length: 8 }, (_, i) => `<div class="sk" style="width:${94 - (i % 3) * 9}%;height:13px;margin-bottom:11px"></div>`).join("")}</div>`;
  pv.classList.add("on");
  $("#pvx").onclick = closeOverlays; $("#pvt").onclick = () => API ? API.openTab(url) : window.open(url);
  try {
    const html = await net(url, { any: true, cloud: SET.source === "nube" });
    const a = readable(html, url); if (!a) throw new Error("esta página no tiene un texto principal que mostrar");
    if (!pv.classList.contains("on")) return;
    $(".pvb", pv).innerHTML = `<div class="art"><h1 style="font-size:30px">${esc(a.title)}</h1><div class="byline"><span>${esc(a.site)}</span>${a.byline ? `<span>${esc(a.byline)}</span>` : ""}${a.date && !isNaN(a.date) ? `<span>${esc(fmtDate(a.date))}</span>` : ""}<span>${Math.max(1, Math.round(a.len / 1100))} min de lectura</span>${typeof offline !== "undefined" && offline ? `<span>copia guardada</span>` : ""}</div>${a.html}</div>`;
  } catch (e) { $(".pvb", pv).innerHTML = `<div class="note"><div class="t">// sin vista previa</div>${esc(e.message)}.<div class="row"><a class="btn" href="${esc(url)}">Abrir la página</a></div></div>`; }
}
/* "Acerca de este sitio": qué es, desde cuándo existe y tus ajustes para él */
async function aboutSite(url) {
  const pv = $("#pv"); if (!pv) return;
  const h = host(url), name = siteName(url);
  pv.innerHTML = `<div class="pvh"><button class="ib" id="pvx" title="Cerrar (Esc)">${ICON.x}</button><div class="u">acerca de ${esc(h)}</div></div><div class="pvb" id="ab"><div class="sk" style="width:50%;height:26px;margin-bottom:16px"></div><div class="sk" style="width:90%;height:13px;margin-bottom:10px"></div><div class="sk" style="width:80%;height:13px"></div></div>`;
  pv.classList.add("on"); $("#pvx").onclick = closeOverlays;
  const [wk, arch] = await Promise.all([
    (async () => { const s = await net("https://es.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", list: "search", srsearch: name + " sitio web " + h, srlimit: "3", format: "json", origin: "*" }), { json: true }); const hit = (s.query?.search || []).find(x => similar(x.title.replace(/\s*\(.*\)$/, ""), name) >= 0.5); if (!hit) return null; return net("https://es.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(hit.title.replace(/ /g, "_")), { json: true }); })().catch(() => null),
    net("https://archive.org/wayback/available?url=" + encodeURIComponent(h) + "&timestamp=19960101", { json: true }).catch(() => null),
  ]);
  const first = arch?.archived_snapshots?.closest?.timestamp, year = first ? first.slice(0, 4) : "";
  const raised = RAISED.includes(h), blocked = BLOCKED.includes(h);
  $("#ab").innerHTML = `<div style="display:flex;gap:12px;align-items:center;margin-bottom:18px">${favIMG(url)}<div><div style="font:600 24px var(--serif)">${esc(name)}</div><div class="dim mono" style="font-size:12px">${esc(h)}</div></div></div>
    ${wk && wk.extract ? `<p style="font:16px/1.65 var(--serif);color:#c9c6bf;margin:0 0 8px">${esc(wk.extract.length > 600 ? wk.extract.slice(0, 597).replace(/\s\S*$/, "") + "…" : wk.extract)}</p><div class="dim" style="font-size:12px;margin-bottom:18px">según Wikipedia</div>` : `<p class="mut" style="margin:0 0 18px">Wikipedia no tiene información sobre este sitio.</p>`}
    <div class="kv kv2" style="margin-bottom:20px">
      <span>en internet desde</span><span>${year ? "al menos " + esc(year) + " (archive.org)" : "sin registros en archive.org"}</span>
      <span>conexión</span><span>${/^https:/.test(url) ? "cifrada (https)" : "sin cifrar (http)"}</span>
      <span>en tus búsquedas</span><span>${raised ? "priorizado" : blocked ? "bloqueado" : "normal"}</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-q="${esc(cur ? cur.q + " site:" + h : "site:" + h)}">Más resultados de ${esc(h)}</button>${wk && wk.content_urls ? `<a class="btn ghost" href="${esc(wk.content_urls.desktop.page)}">Wikipedia</a>` : ""}<a class="btn ghost" href="https://web.archive.org/web/*/${esc(h)}">Historial en archive.org</a>
      ${API ? `<button class="btn ghost" id="abr">${raised ? "Quitar prioridad" : "Priorizar"}</button><button class="btn ghost" id="abb">${blocked ? "Desbloquear" : "No mostrar más"}</button>` : ""}</div>`;
  if (API) {
    $("#abr").onclick = async () => { await API.set("raised", raised ? RAISED.filter(x => x !== h) : [...new Set([...RAISED, h])]); await loadSettings(); aboutSite(url); };
    $("#abb").onclick = async () => { await API.set("blocked", blocked ? BLOCKED.filter(x => x !== h) : [...new Set([...BLOCKED, h])]); await loadSettings(); aboutSite(url); };
  }
}
function closeOverlays() {
  $("#pv")?.classList.remove("on");
  if ($("#lb")) { $("#lb").remove(); document.body.style.overflow = ""; }
  $(".menu")?.remove();
}

/* =========================================================
   Teclado: j/k o flechas para moverse, Intro abre, espacio = vista previa
   ========================================================= */
function keys(e) {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === "Escape") { if ($("#lb") || $("#pv.on") || $(".menu")) { closeOverlays(); e.preventDefault(); } else if (typing) document.activeElement.blur(); return; }
  if ($("#lb")) { const i = +$("#lb").dataset.i; if (e.key === "ArrowLeft" && i > 0) lightbox(i - 1); if (e.key === "ArrowRight") lightbox(i + 1); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { const i = $("#hq") || $("#sq"); if (i) { e.preventDefault(); i.focus(); i.select(); } return; }
  if (e.key === "?") { e.preventDefault(); if ($("#keys")) { $("#keys").remove(); return; } const k = document.createElement("div"); k.id = "keys";
    k.innerHTML = `<div class="card"><h3>atajos</h3><div class="kv">${[["/", "ir al buscador"], ["j · k", "bajar · subir por los resultados"], ["Intro", "abrir el resultado elegido"], ["Mayús Intro", "abrirlo en pestaña nueva"], ["Espacio", "vista previa del resultado"], ["Esc", "cerrar vista previa o visor"], ["← →", "moverse por las imágenes del visor"], ["Ctrl K", "paleta de comandos"], ["Ctrl L", "barra de direcciones"], ["Ctrl Mayús N", "pestaña de incógnito"], ["F9", "modo lectura"], ["?", "mostrar u ocultar esta ayuda"]].map(([x, y]) => `<span>${x}</span><span>${y}</span>`).join("")}</div></div>`;
    k.onclick = () => k.remove(); document.body.appendChild(k); return; }
  const rs = $$("#list .r, #main > .r");
  if (!rs.length) return;
  if (e.key === "j" || e.key === "ArrowDown" && sel >= 0 || e.key === "k" || e.key === "ArrowUp" && sel >= 0) {
    e.preventDefault(); sel = Math.max(0, Math.min(rs.length - 1, sel + (e.key === "j" || e.key === "ArrowDown" ? 1 : -1)));
    rs.forEach((r, i) => r.classList.toggle("sel", i === sel)); rs[sel].scrollIntoView({ block: "center", behavior: "smooth" });
    if ($("#pv.on")) preview(rs[sel].dataset.url);
  } else if (sel >= 0 && e.key === "Enter") { e.preventDefault(); const u = rs[sel].dataset.url; if (e.shiftKey && API) API.openTab(u); else location.href = u; }
  else if (sel >= 0 && e.key === " ") { e.preventDefault(); if ($("#pv.on")) closeOverlays(); else preview(rs[sel].dataset.url); }
}

/* =========================================================
   Lectura (modo lectura de páginas abiertas)
   ========================================================= */
async function renderReader(id, url) {
  document.body.innerHTML = `<div class="reader"><div class="sk" style="width:70%;height:36px;margin-bottom:18px"></div>${Array.from({ length: 10 }, (_, i) => `<div class="sk" style="width:${94 - (i % 3) * 8}%;height:15px;margin-bottom:12px"></div>`).join("")}</div>`;
  try {
    let html = id && API ? await API.take(id) : null, a = null, offline = false;
    const off = !html && url && API && API.offlineGet ? await API.offlineGet(url).catch(() => null) : null;
    if (off && (new URLSearchParams(location.hash.slice(1)).get("off") || !navigator.onLine)) { a = { title: off.title, site: off.site || host(url), byline: off.byline, date: off.date ? new Date(off.date) : null, html: sanitize(off.html, url), len: off.html.replace(/<[^>]+>/g, "").length }; offline = true; }
    if (!a) {
      if (!html && url) html = await net(url, { any: true }).catch(e => { if (off) return null; throw e; });
      if (!html && off) { a = { title: off.title, site: off.site || host(url), byline: off.byline, date: off.date ? new Date(off.date) : null, html: sanitize(off.html, url), len: off.html.replace(/<[^>]+>/g, "").length }; offline = true; }
    }
    if (!a && !html) throw new Error("No queda nada que leer: vuelve a abrir el modo lectura desde la página");
    if (!a) a = readable(html, url); if (!a) throw new Error("Esta página no tiene un texto principal que se pueda leer así");
    document.title = a.title;
    let size = +(localStorage.getItem("rsize") || 19);
    document.body.innerHTML = `<div class="rtools"><button class="btn ghost" id="rv" title="Leer en voz alta">▶ Escuchar</button><select class="btn ghost" id="rr" title="Velocidad de lectura" style="padding:0 8px"><option value="0.85">0,85×</option><option value="1" selected>1×</option><option value="1.2">1,2×</option><option value="1.5">1,5×</option></select><button class="btn ghost" id="rs" title="Marca las frases más importantes del texto">Resumir</button><button class="btn ghost" id="rq" title="Preguntas para comprobar si te has enterado">Ponme a prueba</button><button class="btn ghost" id="rm" title="Letra más pequeña">A−</button><button class="btn ghost" id="rp" title="Letra más grande">A+</button><a class="btn ghost" href="${esc(url)}">Ver original</a></div>
      <div class="reader"><div class="art" id="art"><h1>${esc(a.title)}</h1><div class="byline"><span>${esc(a.site)}</span>${a.byline ? `<span>${esc(a.byline)}</span>` : ""}${a.date && !isNaN(a.date) ? `<span>${esc(fmtDate(a.date))}</span>` : ""}<span>${Math.max(1, Math.round(a.len / 1100))} min de lectura</span>${typeof offline !== "undefined" && offline ? `<span>copia guardada</span>` : ""}</div>${a.html}</div></div>`;
    const setSize = () => { $("#art").style.fontSize = size + "px"; try { localStorage.setItem("rsize", size); } catch {} };
    $("#rm").onclick = () => { size = Math.max(14, size - 1); setSize(); }; $("#rp").onclick = () => { size = Math.min(28, size + 1); setSize(); }; setSize();
    readAloud($("#art"), $("#rv"), $("#rr"));
    $("#rs").onclick = () => summarize($("#art"), $("#rs"));
    $("#rq").onclick = () => quizMe($("#art"), url, a.title);
    if (new URLSearchParams(location.hash.slice(1)).get("voz")) $("#rv").click();
    if (new URLSearchParams(location.hash.slice(1)).get("resumen")) $("#rs").click();
  } catch (e) { document.body.innerHTML = `<div class="reader"><div class="note"><div class="t">// modo lectura</div>${esc(e.message)}.<div class="row">${url ? `<a class="btn" href="${esc(url)}">Volver a la página</a>` : ""}</div></div></div>`; }
}

/* Resumen extractivo (sin IA): se puntúa cada frase por las palabras importantes del texto, su posición y su longitud,
   y se marcan las mejores en el propio artículo, más una caja con ellas en orden al principio */
const SUM_STOP = new Set("a al algo algunas algunos ante antes como con contra cual cuando de del desde donde durante e el ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estado estan estar estas este esto estos fue fueron ha habia han hasta hay la las le les lo los mas me mi mientras muy nada ni no nos o otra otras otro otros para pero poco por porque que quien se sea segun ser si sin sobre son su sus tambien tanto te tiene tienen todo todos tu un una uno unos ya the of and to in is it that for on as with was are be by this an or from at which have has not but they their can its were been more also will one all would there".split(" "));
function keySentences(art) {
  const paras = $$("p, li", art).filter(p => p.innerText.trim().length > 40 && !p.closest(".sumbox") && !p.closest(".quiz"));
  const sents = [];
  paras.forEach((p, pi) => (p.innerText.match(/[^.!?¿¡]+(?:[.!?]+["»”)]?|$)/g) || []).map(s => s.trim()).filter(s => s.split(/\s+/).length >= 6 && s.length < 420).forEach(s => sents.push({ s, p, pi })));
  if (sents.length < 4) return null;
  const words = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !SUM_STOP.has(w));
  const tf = new Map(); sents.forEach(x => new Set(words(x.s)).forEach(w => tf.set(w, (tf.get(w) || 0) + 1)));
  const title = new Set(words($("h1", art)?.innerText || ""));
  const n = sents.length;
  sents.forEach((x, i) => {
    const ws = words(x.s); if (!ws.length) { x.score = 0; return; }
    let sc = ws.reduce((a, w) => a + Math.log(1 + (tf.get(w) || 0)) * (title.has(w) ? 2 : 1), 0) / Math.pow(ws.length, .6);
    if (x.pi === 0) sc *= 1.35; else if (i < n * .2) sc *= 1.12;
    if (/^(pero|sin embargo|adem[aá]s|tambi[eé]n|por eso|y |o |as[ií] que|however|but|also)\b/i.test(x.s)) sc *= .8;
    if (/\d/.test(x.s)) sc *= 1.08;
    x.score = sc;
  });
  return sents;
}
function summarize(art, btn) {
  const old = $(".sumbox", art); if (old) { old.remove(); $$(".sum-hl", art).forEach(e => e.replaceWith(...e.childNodes)); btn.textContent = "Resumir"; return; }
  const sents = keySentences(art); if (!sents) { toast("El texto es demasiado corto para resumirlo"); return; }
  const n = sents.length, k = Math.max(3, Math.min(7, Math.round(n / 9)));
  const best = sents.slice().sort((a, b) => b.score - a.score).slice(0, k).sort((a, b) => sents.indexOf(a) - sents.indexOf(b));
  best.forEach(x => { const html = x.p.innerHTML, at = html.indexOf(x.s.slice(0, 40)); if (at >= 0 && !x.p.querySelector(".sum-hl")) { const end = html.indexOf(x.s.slice(-25), at); if (end > at) { const stop = end + x.s.slice(-25).length; x.p.innerHTML = html.slice(0, at) + '<mark class="sum-hl">' + html.slice(at, stop) + "</mark>" + html.slice(stop); } } });
  ($(".byline", art) || $("h1", art)).insertAdjacentHTML("afterend", `<div class="sumbox"><div class="sh">resumen · las ${k} frases más importantes de ${n}, marcadas también en el texto</div><ul>${best.map(x => `<li>${esc(x.s)}</li>`).join("")}</ul></div>`);
  btn.textContent = "Quitar resumen";
}

/* «Ponme a prueba»: de las frases clave del artículo se oculta una palabra importante y hay que escribirla */
function quizMe(art, url, title) {
  const old = $(".quiz", art); if (old) { old.remove(); return; }
  const sents = keySentences(art); if (!sents) { toast("El texto es demasiado corto para hacer preguntas"); return; }
  const qs = sents.slice().sort((a, b) => b.score - a.score).map(x => ({ s: x.s, c: clozeOf(x.s) })).filter(x => x.c).slice(0, 6);
  if (qs.length < 2) { toast("No he encontrado frases buenas para preguntar"); return; }
  let i = 0, ok = 0; const fails = [];
  const box = document.createElement("div"); box.className = "quiz"; ($(".byline", art) || $("h1", art)).after(box);
  art.classList.add("quizzing"); new MutationObserver((_, o) => { if (!box.isConnected) { art.classList.remove("quizzing"); o.disconnect(); } }).observe(art, { childList: true });
  box.scrollIntoView({ block: "center", behavior: "smooth" });
  const same = (a, b) => { const f = s => norm(s).replace(/[^\p{L}\p{N}]/gu, ""); a = f(a); b = f(b); if (a === b) return true; if (b.length >= 6 && a.length >= b.length - 1) { let d = 0; for (let k = 0; k < Math.max(a.length, b.length); k++) if (a[k] !== b[k]) d++; return d <= 1; } return false; };
  const show = () => {
    if (i >= qs.length) {
      art.classList.remove("quizzing");
      box.innerHTML = `<div class="qh">resultado</div><div class="qq" style="text-align:center"><b>${ok} de ${qs.length}</b> ${ok === qs.length ? "· perfecto" : ""}</div><div class="qr">${fails.length && API ? `<button class="btn" id="qsave">Guardar las ${fails.length} falladas en Subrayados para repasarlas</button>` : ""}<button class="btn ghost" id="qagain">Otra vez</button><button class="btn ghost" id="qclose">Cerrar</button></div>`;
      if ($("#qsave", box)) $("#qsave", box).onclick = async () => { const mk = (await API.get("marks")) || []; fails.forEach(s => mk.push({ url: url.split("#")[0].replace(/\/$/, ""), title, text: s, ts: Date.now() })); await API.set("marks", mk); toast("Guardadas en Subrayados · aparecerán en el repaso"); $("#qsave", box).remove(); };
      $("#qagain", box).onclick = () => { box.remove(); quizMe(art, url, title); }; $("#qclose", box).onclick = () => box.remove(); return;
    }
    const q = qs[i];
    box.innerHTML = `<div class="qh"><span>ponme a prueba · ${i + 1} / ${qs.length}</span><button class="lk" id="qx">cerrar</button></div><div class="qq">${esc(q.c.before)}<input class="qin" id="qin" spellcheck="false" autocomplete="off" style="width:${Math.max(5, q.c.word.length + 1)}ch">${esc(q.c.after)}</div><div class="qr"><span class="qhint">pista: empieza por «${esc(q.c.word[0])}», ${q.c.word.length} letras</span><button class="btn ghost" id="qskip">No lo sé</button><button class="btn" id="qok">Comprobar</button></div>`;
    const inp = $("#qin", box); setTimeout(() => inp.focus(), 50);
    const check = skip => {
      const good = !skip && same(inp.value, q.c.word);
      if (good) ok++; else fails.push(q.s);
      inp.replaceWith(Object.assign(document.createElement("span"), { className: "qans " + (good ? "good" : "bad"), textContent: q.c.word }));
      $(".qr", box).innerHTML = `<span class="qhint">${good ? "bien" : skip ? "era «" + esc(q.c.word) + "»" : "no: era «" + esc(q.c.word) + "»"}</span><button class="btn" id="qnext">Siguiente</button>`;
      $("#qnext", box).onclick = () => { i++; show(); }; $("#qnext", box).focus();
    };
    $("#qok", box).onclick = () => check(false); $("#qskip", box).onclick = () => check(true); $("#qx", box).onclick = () => box.remove();
    inp.onkeydown = e => { if (e.key === "Enter") check(false); };
  };
  show();
}

/* Leer en voz alta (voces del sistema). Se lee párrafo a párrafo y se resalta el que suena. */
function readAloud(art, btn, rate) {
  const synth = window.speechSynthesis; if (!synth) { btn.remove(); rate.remove(); return; }
  const parts = $$("h1, h2, h3, p, li, blockquote", art).filter(x => x.innerText.trim().length > 1);
  let i = 0, playing = false;
  const lang = /[áéíóúñ¿¡]|\b(el|la|los|que|de|y)\b/i.test(art.innerText.slice(0, 600)) ? "es" : "en";
  let chosen = ""; try { chosen = localStorage.getItem("voice-" + lang) || ""; } catch {}
  const voice = () => { const v = synth.getVoices(); return (chosen && v.find(x => x.name === chosen)) || v.find(x => x.lang.startsWith(lang) && /natural|online|neural/i.test(x.name)) || v.find(x => x.lang.startsWith(lang === "es" ? "es-ES" : "en")) || v.find(x => x.lang.startsWith(lang)); };
  // selector de voz (las voces instaladas en el sistema para el idioma del texto)
  const fillVoices = () => { const vs = synth.getVoices().filter(x => x.lang.startsWith(lang)); if (vs.length < 2 || $("#rvo")) return; const sel = document.createElement("select"); sel.id = "rvo"; sel.className = "btn ghost"; sel.title = "Voz"; sel.style.cssText = "padding:0 8px;max-width:170px"; sel.innerHTML = vs.map(x => `<option value="${esc(x.name)}"${voice() && voice().name === x.name ? " selected" : ""}>${esc(x.name.replace(/^Microsoft\s+|\s+-\s+.*$|\s+Online.*$/g, ""))}</option>`).join(""); sel.onchange = () => { chosen = sel.value; try { localStorage.setItem("voice-" + lang, chosen); } catch {} if (playing) { synth.cancel(); speak(); } }; rate.after(sel); };
  fillVoices(); synth.onvoiceschanged = fillVoices;
  const mark = n => { parts.forEach((p, k) => p.style.background = k === n ? "#c9bfa614" : ""); if (parts[n]) parts[n].scrollIntoView({ block: "center", behavior: "smooth" }); };
  const speak = () => {
    if (i >= parts.length) { stop(); i = 0; return; }
    const u = new SpeechSynthesisUtterance(parts[i].innerText); u.voice = voice() || null; u.lang = lang === "es" ? "es-ES" : "en-US"; u.rate = +rate.value;
    u.onend = () => { if (playing) { i++; speak(); } };
    mark(i); synth.speak(u);
  };
  const stop = () => { playing = false; synth.cancel(); btn.textContent = "▶ Escuchar"; mark(-1); };
  btn.onclick = () => { if (playing) { stop(); return; } playing = true; btn.textContent = "■ Parar"; synth.cancel(); speak(); };
  rate.onchange = () => { if (playing) { synth.cancel(); speak(); } };
  parts.forEach((p, k) => p.addEventListener("dblclick", () => { i = k; if (!playing) btn.click(); else { synth.cancel(); speak(); } }));
  window.addEventListener("hashchange", stop, { once: true });
}

/* =========================================================
   Modo foco: página que aparece al intentar abrir una web que distrae
   ========================================================= */
function renderDanger(url) {
  document.title = "Web peligrosa";
  let h = ""; try { h = new URL(url).hostname; } catch {}
  document.body.innerHTML = `<div id="start"><div class="dangerbox"><div class="dgi">!</div><h1>Esta web parece peligrosa</h1>
    <p><b>${esc(h)}</b> aparece en las listas públicas de webs que suplantan a otras para robar contraseñas o datos de pago, o que reparten virus. Limbo no la ha abierto.</p>
    <p class="dim">Si te ha llegado por un mensaje, un correo o un anuncio, lo más seguro es no entrar.</p>
    <div class="row" style="justify-content:center;margin-top:20px;gap:8px"><button class="btn" id="dgb">Volver a un sitio seguro</button><button class="btn ghost" id="dgc">Entrar igualmente</button></div></div></div>`;
  $("#dgb").onclick = () => { if (history.length > 1) history.back(); else location.hash = ""; };
  $("#dgc").onclick = () => { if (!confirmOnce()) return; if (API && API.dangerOK) API.dangerOK(h); location.href = url; };
  let armed = false; function confirmOnce() { if (armed) return true; armed = true; $("#dgc").textContent = "Pulsa otra vez para entrar (no recomendado)"; return false; }
}
async function renderFocus(url) {
  document.title = "Modo foco";
  const f = API ? await API.get("focus") : { until: 0 };
  const draw = () => {
    const left = (f.until || 0) - Date.now();
    if (left <= 0) { document.body.innerHTML = `<div id="start"><div class="logo" style="font-size:40px">foco<i>_</i></div><p class="dim" style="margin:0 0 22px">El modo foco ha terminado.</p><a class="btn" href="${esc(url)}">Ir a ${esc(host(url))}</a></div>`; return false; }
    const m = Math.floor(left / 60e3), s = Math.floor(left % 60e3 / 1e3);
    const fx = $("#fx"); if (fx) { fx.textContent = `${m}:${String(s).padStart(2, "0")}`; return true; }
    document.body.innerHTML = `<div id="start"><div class="logo" style="font-size:40px">foco<i>_</i></div>
      <div class="clockface" id="fx" style="font-size:64px;margin:6px 0 10px">${m}:${String(s).padStart(2, "0")}</div>
      <p class="dim" style="margin:0 0 6px;text-align:center;max-width:440px;line-height:1.6">${esc(host(url))} está en pausa mientras dure el modo foco.<br>Lo que tengas que hacer ahora puede más que esto.</p>
      <div class="row" style="display:flex;gap:10px;margin-top:22px"><button class="btn ghost" onclick="history.length>1?history.back():location.hash=''">Volver</button><button class="btn ghost" id="fend">Terminar el modo foco</button></div></div>`;
    $("#fend").onclick = async () => { if (!confirm("¿Seguro que quieres terminar el modo foco?")) return; await API.set("focus", { until: 0 }); location.href = url; };
    return true;
  };
  if (draw()) { const iv = setInterval(() => { if (!location.hash.includes("foco") || !draw()) clearInterval(iv); }, 1000); }
}

/* =========================================================
   Páginas internas: ajustes, historial, marcadores, descargas
   ========================================================= */
async function renderPage(page) {
  cur = null;
  if (!API) { document.body.innerHTML = `<div class="page"><h1>${page}</h1><p class="lead">Solo disponible dentro de Limbo.</p></div>`; return; }
  ({ ajustes: pageSettings, historial: pageHistory, marcadores: pageBookmarks, descargas: pageDownloads, subrayados: pageMarks, vigiladas: pageWatches, novedades: pageNews, tiempo: pageUsage, siguiendo: pageFollow })[page]();
}
async function pageSettings() {
  document.title = "Ajustes";
  const s = await API.get("settings"), blocked = await API.get("blocked"), raised = await API.get("raised"), info = await API.info().catch(() => ({}));
  const sw = (k, t, d) => `<div class="opt"><div class="l"><b>${t}</b><span>${d}</span></div><button class="sw ${s[k] ? "on" : ""}" data-k="${k}"></button></div>`;
  const selx = (k, t, d, opts) => `<div class="opt"><div class="l"><b>${t}</b><span>${d}</span></div><select data-k="${k}">${opts.map(([v, n]) => `<option value="${v}" ${s[k] === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>`;
  const lst = (arr, key, empty) => arr.length ? `<div class="list">${arr.map(h => `<div class="it">${favIMG("https://" + h)}<div class="tt"><b>${esc(h)}</b></div><button class="ib" data-rm="${key}" data-h="${esc(h)}" title="Quitar">${ICON.x}</button></div>`).join("")}</div>` : `<div class="dim" style="font-size:13.5px;padding:8px 0">${empty}</div>`;
  document.body.innerHTML = `<div class="page"><h1>ajustes</h1><p class="lead">Todo se guarda solo en este ordenador.</p>
    <div class="sec"><h2>Búsqueda</h2>
      ${selx("source", "Cómo busca Limbo", "Directo es más rápido y trae imágenes y vídeos. Por la nube, tu conexión no habla con los buscadores.", [["directo", "Directo"], ["nube", "Por la nube"]])}
      ${selx("region", "Región de los resultados", "Prioriza resultados de España o del mundo entero.", [["es", "España"], ["global", "Global"]])}
      ${selx("safe", "Búsqueda segura", "Filtra contenido para adultos en resultados e imágenes.", [["estricto", "Estricta"], ["moderado", "Moderada"], ["desactivado", "Desactivada"]])}
      ${sw("mixed", "Imágenes, vídeos y noticias en «Todo»", "Muestra bloques mezclados entre los resultados, como Google.")}
      ${sw("suggest", "Sugerencias al escribir", "Las sugerencias vienen de Bing; tu historial de búsquedas no sale del ordenador.")}
      ${sw("newTab", "Abrir resultados en pestaña nueva", "Si no, se abren en la misma pestaña.")}
      ${sw("startInfo", "Fecha, hora y tiempo en el inicio", "Una línea discreta bajo el buscador de la página de inicio.")}
      <div class="opt"><div class="l"><b>Ciudad para el tiempo</b><span>Se usa cuando buscas «tiempo» sin decir dónde.</span></div><input type="text" data-k="city" value="${esc(s.city)}"></div>
    </div>
    <div class="sec"><h2>Navegación</h2>
      ${/^Win/.test(navigator.platform) ? `<div class="opt"><div class="l"><b>Navegador predeterminado</b><span>Para que los enlaces de otros programas (correo, WhatsApp, documentos) se abran en Limbo. Windows te pedirá que lo confirmes.</span></div><button class="btn" id="defb">${s.defaultBrowser ? "Volver a elegir" : "Usar Limbo"}</button></div>` : ""}
      ${sw("bmbar", "Barra de marcadores", "Tus marcadores a un clic, en una fila fina bajo la barra de direcciones (Ctrl Mayús B).")}
      ${sw("vtabs", "Pestañas en vertical", "Las pestañas pasan a una columna a la izquierda, más cómodo cuando tienes muchas abiertas.")}
      ${sw("restore", "Reabrir las pestañas al arrancar", "Limbo vuelve a abrir lo que tenías abierto.")}
      ${sw("history", "Guardar historial", "Webs visitadas y búsquedas, solo en este ordenador. Las pestañas de incógnito nunca guardan nada.")}
      ${sw("spell", "Corrector ortográfico", "Subraya las faltas al escribir (español e inglés); clic derecho para ver sugerencias.")}
      ${sw("askDownload", "Preguntar dónde guardar cada descarga", "Si está apagado, las descargas van directas a tu carpeta Descargas, como en Chrome.")}
      ${sw("autoPip", "Vídeo flotante al cambiar de pestaña", "Si estás viendo un vídeo y te vas a otra pestaña, sigue en una ventanita encima de todo. Al volver, regresa a su sitio.")}
    </div>
    <div class="sec"><h2>Aspecto de las webs</h2>
      ${sw("darkWeb", "Webs en modo oscuro", "Pide a las webs que tengan modo oscuro que lo usen (YouTube, GitHub, Wikipedia…).")}
      ${sw("autoDark", "Oscurecer las webs claras", "Invierte los colores de las páginas con fondo blanco para que todo sea oscuro (las fotos se quedan como están). Cada web se puede cambiar con clic derecho → «Oscurecer / aclarar esta web».")}
      <div class="opt" id="hidebox"><div class="l"><b>Elementos ocultados</b><span>Clic derecho en una web → «Ocultar este elemento» para quitar banners, avisos fijos o lo que estorbe. Se recuerda por web.</span></div></div>
    </div>
    <div class="sec"><h2>Leer y estudiar</h2>
      ${sw("usage", "Contar el tiempo en cada web", "Para ver en Ctrl K → «Tiempo en cada web» cuánto rato pasas en cada sitio. Solo en este ordenador.")}
      ${sw("lookup", "Diccionario al hacer doble clic", "En webs en inglés, al hacer doble clic en una palabra aparece «Definir»: significado, pronunciación y traducción al español.")}
      ${sw("highlightQ", "Resaltar lo que buscaste", "Al abrir un resultado, marca tus palabras en la página. El botón del lápiz en la barra salta de una a otra.")}
      ${sw("resume", "Seguir leyendo donde lo dejaste", "Recuerda por dónde ibas en los artículos largos y te ofrece volver a ese punto. También aparecen en la página de inicio.")}
      ${sw("memory", "Memoria de páginas", "Guarda el texto de las webs que visitas (solo en este ordenador) para encontrarlas después buscando lo que decían.")}
    </div>
    <div class="sec"><h2>Contraseñas y permisos</h2>
      <div class="opt" id="pwbox"><div class="l"><b>Contraseñas guardadas</b><span>Cifradas con tu usuario de Windows y guardadas solo en este ordenador. Se rellenan cuando pulsas la llave de la barra de direcciones.</span><div id="pwchk" class="diag"></div></div><button class="btn ghost" id="pwchkb">Revisar</button></div>
      <div class="opt" id="permsbox"><div class="l"><b>Permisos de las webs</b><span>Cámara, micrófono, ubicación y notificaciones: Limbo pregunta la primera vez y recuerda tu respuesta.</span></div></div>
    </div>
    <div class="sec"><h2>Privacidad</h2>
      ${sw("adblock", "Bloquear anuncios y rastreadores", "Usa una lista pública de más de 3.000 dominios de publicidad y rastreo.")}
      ${sw("ytAds", "Saltar los anuncios de YouTube", "Silencia y acelera los anuncios de los vídeos y pulsa «Saltar» en cuanto aparece.")}
      ${sw("sponsorBlock", "Saltar patrocinios en los vídeos", "Usa SponsorBlock, una base de datos hecha por usuarios, para saltar los trozos de patrocinio y autopromoción de los vídeos de YouTube.")}
      ${sw("cleanLinks", "Limpiar enlaces de rastreo", "Quita de las direcciones los parámetros que sirven para seguirte (utm, fbclid, gclid…).")}
      ${sw("httpsFirst", "Conexión segura siempre que se pueda", "Los enlaces http:// se abren como https://; si una web no lo admite, Limbo vuelve a la versión normal y lo recuerda.")}
      ${sw("safeBrowsing", "Avisar de webs peligrosas", "Antes de abrir una web conocida por suplantar a otras (phishing) o por repartir virus, Limbo avisa. Las listas son públicas y se renuevan cada día.")}
      ${sw("cookieReject", "Rechazar avisos de cookies", "Cuando una web pregunta por cookies, Limbo pulsa «Rechazar» por ti si puede.")}
      ${sw("gpc", "Pedir que no vendan tus datos", "Envía la señal Global Privacy Control a todas las webs.")}
    </div>
    <div class="sec"><h2>Atajos de búsqueda</h2>
      <div class="opt"><div class="l"><b>Tus propios atajos</b><span>Uno por línea: el atajo y la dirección de búsqueda con %s donde va lo que buscas. Ejemplo: <code>!pc https://www.pccomponentes.com/buscar/?query=%s</code>. Luego busca «!pc teclado».</span></div></div>
      <textarea id="cbangs" rows="3" spellcheck="false" placeholder="!pc https://www.pccomponentes.com/buscar/?query=%s" style="width:100%;border-radius:10px;border:1px solid var(--line2);background:var(--surface);padding:10px 12px;outline:0;font:13px var(--mono);resize:vertical">${esc(s.customBangs || "")}</textarea>
      <div class="sm" style="margin:6px 0 0;color:var(--dim)">Atajos incluidos: ${Object.keys(EXT).filter(k => !String(s.customBangs || "").toLowerCase().includes(k + " ")).join(" ")}</div>
    </div>
    <div class="sec"><h2>Modo foco</h2>
      <div class="opt"><div class="l"><b>Webs que se bloquean</b><span>Separadas por comas. Empieza el modo foco buscando «foco 25» o desde la paleta (Ctrl K).</span></div></div>
      <textarea id="fsites" rows="2" style="width:100%;border-radius:10px;border:1px solid var(--line2);background:var(--surface);padding:10px 12px;outline:0;font:13px var(--mono);resize:vertical">${esc((s.focusSites || []).join(", "))}</textarea>
    </div>
    <div class="sec"><h2>Sitios priorizados</h2>${lst(raised, "raised", "Ninguno. Usa el menú ⋯ de un resultado para priorizar un sitio.")}</div>
    <div class="sec"><h2>Sitios bloqueados</h2>${lst(blocked, "blocked", "Ninguno. Usa el menú ⋯ de un resultado para que un sitio no vuelva a salir.")}</div>
    <div class="sec"><h2>Borrar datos</h2>
      <div class="opt"><div class="l"><b>Historial</b><span>Borra las webs visitadas, las búsquedas guardadas y la memoria de páginas.</span></div><div class="row" style="margin:0;gap:6px;flex:none"><select class="btn ghost" id="clhr" style="padding:0 8px"><option value="3600000">Última hora</option><option value="86400000">Últimas 24 horas</option><option value="604800000">Últimos 7 días</option><option value="0" selected>Todo</option></select><button class="btn" id="clh">Borrar</button></div></div>
      <div class="opt"><div class="l"><b>Cookies e inicios de sesión</b><span>Cierra todas las sesiones y borra los datos de las webs.</span></div><button class="btn" id="clc">Borrar datos de webs</button></div>
    </div>
    <div class="sec"><h2>Llevar tus datos a otro ordenador</h2>
      <div class="opt"><div class="l"><b>Exportar</b><span>Guarda en un archivo tus marcadores, ajustes, sitios priorizados y bloqueados.</span></div><button class="btn" id="exp">Exportar</button></div>
      <div class="opt"><div class="l"><b>Importar</b><span>Carga un archivo exportado desde otro Limbo. Se suma a lo que ya tienes.</span></div><label class="btn" style="cursor:pointer">Importar<input type="file" id="imp" accept=".json,application/json" style="display:none"></label></div>
    </div>
    <div class="sec"><h2>Limbo</h2><div class="opt"><div class="l"><b>Versión ${esc(info.core || "—")} · motor ${esc(info.engine || "—")}</b><span>Se actualiza solo desde github.com/${esc(info.repo || "EternalKronos/limbo")}</span></div><button class="btn" id="upd">Buscar actualizaciones</button></div>
      <div class="opt"><div class="l"><b>Comprobar los buscadores</b><span>Si alguna vez no salen resultados, esto prueba cada fuente desde tu conexión y dice cuáles responden.</span><div id="diag" class="diag"></div></div><button class="btn" id="diagb">Probar</button></div></div>
    <div class="sec"><h2>Atajos de teclado</h2><div class="kv kv2" style="font-size:12.5px;;gap:8px 20px">
      ${[["Ctrl T / Ctrl W", "nueva pestaña / cerrar"], ["Ctrl Mayús T", "reabrir pestaña cerrada"], ["Ctrl Mayús N", "pestaña de incógnito"], ["Ctrl K", "paleta de comandos"], ["Ctrl L", "ir a la barra"], ["web + Tab", "buscar dentro de esa web (en la barra)"], ["@historial…", "buscar solo en historial, pestañas, marcadores o subrayados"], ["Ctrl D", "guardar en marcadores"], ["Ctrl H / Ctrl J", "historial / descargas"], ["Ctrl F", "buscar en la página"], ["F9", "modo lectura"], ["Ctrl Mayús S", "recortar una captura"], ["Ctrl Mayús X", "copiar el texto de una zona"], ["Ctrl Mayús E", "panel lateral con notas y webs fijas"], ["Ctrl Mayús B", "barra de marcadores"], ["Ctrl Mayús . / ,", "vídeo más rápido / más lento"], ["Ctrl P", "imprimir"], ["Ctrl O", "abrir un archivo del ordenador"], ["Ctrl + / Ctrl −", "zoom (se recuerda por web)"], ["F11", "pantalla completa"], ["Alt ← / Alt →", "atrás / adelante"], ["Ctrl 1…9", "ir a la pestaña"], ["doble clic", "definir una palabra (webs en inglés)"], ["j / k", "moverse por los resultados"], ["Espacio", "vista previa del resultado"], ["/", "ir al buscador"]].map(([a, b]) => `<span>${a}</span><span style="color:var(--mut)">${b}</span>`).join("")}
    </div></div></div>`;
  $("#diagb").onclick = async () => {
    const box = $("#diag"), b = $("#diagb"); b.disabled = true; box.innerHTML = "";
    const tests = [["Yahoo", () => WEB.yahoo("tiempo hoy", 1, {}, false)], ["DuckDuckGo", () => WEB.ddg("tiempo hoy", 1, {}, false)], ["Bing", () => WEB.bing("tiempo hoy", 1, {}, false)], ["Yahoo (nube)", () => WEB.yahoo("tiempo hoy", 1, {}, false), true], ["Wikipedia", null], ["Imágenes", "img"], ["Sugerencias", "sug"]];
    for (const [name, mk, cloud] of tests) {
      const row = document.createElement("div"); row.innerHTML = `<span>${esc(name)}</span><i>probando…</i>`; box.appendChild(row);
      const t0 = performance.now(); let ok = false, why = "";
      try {
        if (mk === null) ok = (await wikiResults("tiempo")).list.length > 0;
        else if (mk === "img") ok = (await imageSearch("gato", 1, {})).length > 0;
        else if (mk === "sug") ok = (await suggest("tiemp")).length > 0;
        else { const src = mk(); const txt = await Promise.race([net(src.url, { cloud: !!cloud, noCloud: !cloud }), sleep(9000).then(() => { throw new Error("tarda demasiado"); })]); ok = src.parse(txt).list.length > 0; if (!ok) why = "responde, pero sin resultados (puede que pida un captcha)"; }
      } catch (e) { why = e.message || "error"; }
      row.innerHTML = `<span>${esc(name)}</span><i class="${ok ? "ok" : "bad"}">${ok ? "funciona · " + Math.round(performance.now() - t0) + " ms" : "no responde" + (why ? " · " + esc(why).slice(0, 90) : "")}</i>`;
    }
    b.disabled = false;
  };
  $$(".sw").forEach(b => b.onclick = async () => { b.classList.toggle("on"); await API.set("settings", { [b.dataset.k]: b.classList.contains("on") }); toast("Guardado"); });
  const PN = { media: "cámara/micrófono", geolocation: "ubicación", notifications: "notificaciones", "display-capture": "pantalla", midi: "MIDI", midiSysex: "MIDI", "clipboard-read": "portapapeles", hid: "USB", serial: "puertos serie", usb: "USB" };
  const drawPerms = async () => {
    const st = await API.get("settings"), pm = st.perms || {}, rows = Object.entries(pm).filter(([, v]) => Object.keys(v).length);
    const box = $("#permsbox"); if (!box) return; $$(".permrow").forEach(x => x.remove());
    box.insertAdjacentHTML("afterend", rows.length ? rows.map(([o, v]) => `<div class="opt permrow"><div class="l"><b style="font-weight:400">${esc(o.replace(/^https?:\/\//, ""))}</b><span>${Object.entries(v).map(([k, x]) => `${PN[k] || k}: ${x === "allow" ? "permitido" : "bloqueado"}`).join(" · ")}</span></div><button class="btn ghost" data-po="${esc(o)}">Olvidar</button></div>`).join("") : `<div class="opt permrow"><div class="l"><span>Ninguna web tiene permisos guardados.</span></div></div>`);
    $$("[data-po]").forEach(b => b.onclick = async () => { const cur2 = { ...((await API.get("settings")).perms || {}) }; delete cur2[b.dataset.po]; await API.set("settings", { perms: cur2 }); drawPerms(); });
  };
  drawPerms();
  // elementos ocultados
  const drawHide = async () => {
    const hr = (await API.get("settings")).hideRules || {}, rows = Object.entries(hr).filter(([, v]) => v.length);
    $$(".hiderow").forEach(x => x.remove());
    $("#hidebox").insertAdjacentHTML("afterend", rows.length ? rows.map(([h, v]) => `<div class="opt hiderow"><div class="l"><b style="font-weight:400">${esc(h)}</b><span>${v.length} ${v.length === 1 ? "elemento oculto" : "elementos ocultos"}</span></div><button class="btn ghost" data-hr="${esc(h)}">Restaurar</button></div>`).join("") : `<div class="opt hiderow"><div class="l"><span>No has ocultado nada.</span></div></div>`);
    $$("[data-hr]").forEach(b => b.onclick = async () => { const cur2 = { ...((await API.get("settings")).hideRules || {}) }; delete cur2[b.dataset.hr]; await API.set("settings", { hideRules: cur2 }); drawHide(); });
  };
  drawHide();
  // contraseñas
  const drawPw = async () => {
    const r = API.pwList ? await API.pwList().catch(() => ({ list: [], never: [] })) : { list: [], never: [] };
    $$(".pwrow").forEach(x => x.remove());
    const rows = r.list.map(x => `<div class="opt pwrow"><div class="l"><b style="font-weight:400">${esc(x.origin.replace(/^https?:\/\//, ""))}</b><span>${esc(x.user || "(sin usuario)")} · <span class="pwv" data-o="${esc(x.origin)}" data-u="${esc(x.user)}">••••••••</span></span></div><button class="btn ghost" data-pv="1" data-o="${esc(x.origin)}" data-u="${esc(x.user)}">Ver</button><button class="btn ghost" data-pd="1" data-o="${esc(x.origin)}" data-u="${esc(x.user)}">Quitar</button></div>`).join("")
      + r.never.map(o => `<div class="opt pwrow"><div class="l"><b style="font-weight:400">${esc(o.replace(/^https?:\/\//, ""))}</b><span>nunca guardar aquí</span></div><button class="btn ghost" data-pn="${esc(o)}">Permitir</button></div>`).join("");
    $("#pwbox").insertAdjacentHTML("afterend", rows || `<div class="opt pwrow"><div class="l"><span>Aún no hay contraseñas guardadas.</span></div></div>`);
    $$("[data-pv]").forEach(b => b.onclick = async () => { const s = $(`.pwv[data-o="${CSS.escape(b.dataset.o)}"][data-u="${CSS.escape(b.dataset.u)}"]`); if (b.textContent === "Ver") { s.textContent = await API.pwReveal(b.dataset.o, b.dataset.u) || "?"; b.textContent = "Ocultar"; setTimeout(() => { s.textContent = "••••••••"; b.textContent = "Ver"; }, 15000); } else { s.textContent = "••••••••"; b.textContent = "Ver"; } });
    $$("[data-pd]").forEach(b => b.onclick = async () => { await API.pwDel(b.dataset.o, b.dataset.u); drawPw(); });
    $$("[data-pn]").forEach(b => b.onclick = async () => { await API.pwUnnever(b.dataset.pn); drawPw(); });
  };
  drawPw();
  if ($("#pwchkb")) $("#pwchkb").onclick = async () => {
    const box = $("#pwchk"), b = $("#pwchkb"); b.disabled = true; box.innerHTML = "<div><i>revisando…</i></div>";
    const r = await API.pwCheck().catch(() => null); b.disabled = false;
    if (!r) { box.innerHTML = "<div><i class='bad'>No se ha podido revisar</i></div>"; return; }
    if (!r.length) { box.innerHTML = "<div><i>No hay contraseñas guardadas.</i></div>"; return; }
    const bad = r.filter(x => x.leaked || x.reused || x.weak);
    box.innerHTML = (bad.length ? bad.map(x => `<div><span>${esc(x.origin.replace(/^https?:\/\//, ""))}</span><i class="bad">${[x.leaked ? `aparece en ${x.leaked.toLocaleString("es-ES")} filtraciones: cámbiala` : "", x.reused ? `la usas en ${x.reused} webs` : "", x.weak ? "es muy fácil de adivinar" : ""].filter(Boolean).join(" · ")}</i></div>`).join("") : "<div><i class='ok'>Todas bien: ninguna filtrada, repetida ni demasiado fácil.</i></div>")
      + (r.some(x => !x.checked) ? "<div><i>Sin conexión con el servicio de filtraciones: solo se han revisado las repetidas y las fáciles.</i></div>" : "")
      + "<div><i>Para comprobar si está filtrada solo se envían los 5 primeros caracteres de su huella, nunca la contraseña.</i></div>";
  };
  $$("select[data-k], input[data-k]").forEach(x => x.onchange = async () => { await API.set("settings", { [x.dataset.k]: x.value }); toast("Guardado"); });
  $$("[data-rm]").forEach(b => b.onclick = async () => { const k = b.dataset.rm; await API.set(k, (await API.get(k)).filter(h => h !== b.dataset.h)); await loadSettings(); pageSettings(); });
  $("#clh").onclick = async () => {
    const span = +$("#clhr").value, since = span ? Date.now() - span : 0, lbl = $("#clhr").selectedOptions[0].textContent.toLowerCase();
    if (!since) { if (!confirm("¿Borrar todo el historial, las búsquedas guardadas y la memoria de páginas?")) return; await API.set("history", []); await API.set("searches", []); await API.set("searchLog", []); await API.forgetMemory(); toast("Historial borrado"); return; }
    const h = (await API.get("history")) || [], log = (await API.get("searchLog")) || [], gone = new Set(log.filter(x => x.t >= since).map(x => x.q));
    await API.set("history", h.filter(x => (x.t || 0) < since)); await API.set("searchLog", log.filter(x => x.t < since));
    await API.set("searches", ((await API.get("searches")) || []).filter(q => !gone.has(q))); await API.forgetMemory(since);
    toast("Historial borrado: " + lbl);
  };
  $("#cbangs").onchange = async e => { const bad = e.target.value.split(/\n/).filter(l => l.trim() && !/^!\S+\s+https?:\/\/\S+$/i.test(l.trim())); await API.set("settings", { customBangs: e.target.value.trim() }); await loadSettings(); toast(bad.length ? `Guardado · ${bad.length} ${bad.length === 1 ? "línea no válida" : "líneas no válidas"} (formato: !atajo https://…%s)` : "Atajos guardados"); };
  $("#fsites").onchange = async e => { await API.set("settings", { focusSites: e.target.value.split(/[\s,]+/).map(x => x.trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "")).filter(Boolean) }); toast("Guardado"); };
  $("#clc").onclick = () => { if (confirm("¿Borrar cookies, datos de webs e inicios de sesión?")) API.shell("clear-data"); };
  $("#upd").onclick = () => API.shell("updates");
  if ($("#defb")) $("#defb").onclick = async () => { const r = await API.defaultBrowser().catch(e => ({ ok: false, why: e.message })); toast(r.ok ? "Ahora elige Limbo en la ventana de Windows que se ha abierto" : "No se ha podido: " + (r.why || "error")); };
  $("#exp").onclick = async () => {
    const data = { limbo: 1, exported: new Date().toISOString(), settings: await API.get("settings"), bookmarks: await API.get("bookmarks"), blocked: await API.get("blocked"), raised: await API.get("raised") };
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" })); a.download = "limbo-datos-" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
    toast("Archivo exportado (mira en Descargas)");
  };
  $("#imp").onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text()); if (!d.limbo) throw 0;
      const merge = async (k, key) => { const cur = await API.get(k) || []; const seen = new Set(cur.map(key)); await API.set(k, [...cur, ...(d[k] || []).filter(x => !seen.has(key(x)))]); };
      await merge("bookmarks", x => x.url); await merge("blocked", x => x); await merge("raised", x => x);
      if (d.settings) await API.set("settings", d.settings);
      await loadSettings(); toast("Datos importados"); pageSettings();
    } catch { toast("Ese archivo no es una exportación de Limbo"); }
  };
}
async function pageHistory() {
  document.title = "Historial";
  const hist = await API.get("history"), srch = await API.get("searches"), slog = (await API.get("searchLog")) || [], marks = (await API.get("marks")) || [];
  let mode = localStorage.getItem("hmode") || "inv";
  document.body.innerHTML = `<div class="page"><h1>historial</h1><p class="lead">${hist.length} páginas y ${srch.length} búsquedas guardadas solo en este ordenador.</p>
    <div class="mkbar" style="grid-template-columns:1fr auto auto auto"><input class="search-in" id="hf" placeholder="Buscar en el historial"><button class="btn ghost" id="hm1">Investigaciones</button><button class="btn ghost" id="hm2">Lista</button><button class="btn ghost" id="hc">Borrar todo</button></div><div class="list" id="hl"></div></div>`;
  const mkCount = new Map(); marks.forEach(m => mkCount.set(m.url, (mkCount.get(m.url) || 0) + 1));
  // investigaciones: cada búsqueda con las páginas que abriste desde ella
  const journeys = () => {
    const byQ = new Map();
    for (const h of hist) { if (!h.q) continue; const k = norm(h.q); if (!byQ.has(k)) byQ.set(k, { q: h.q, pages: [], t: 0 }); const j = byQ.get(k); if (!j.pages.some(p => p.url === h.url)) j.pages.push(h); j.t = Math.max(j.t, h.t); }
    for (const s of slog) { const k = norm(s.q); if (!byQ.has(k)) byQ.set(k, { q: s.q, pages: [], t: s.t }); else byQ.get(k).t = Math.max(byQ.get(k).t, s.t); }
    return [...byQ.values()].sort((a, b) => b.t - a.t);
  };
  const drawInv = f => {
    let day = "", html = "";
    for (const j of journeys()) {
      if (f && !norm(j.q + " " + j.pages.map(p => p.title + " " + p.url).join(" ")).includes(f)) continue;
      const ds = new Date(j.t).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
      if (ds !== day) { day = ds; html += `<div class="day">${esc(ds)}</div>`; }
      const nm = j.pages.reduce((a, p) => a + (mkCount.get(p.url.split("#")[0].replace(/\/$/, "")) || 0), 0);
      html += `<div class="jy"><div class="jh"><a data-q="${esc(j.q)}">${SVG_SEARCH}<b>${esc(j.q)}</b></a><span>${j.pages.length ? j.pages.length + (j.pages.length === 1 ? " página" : " páginas") : "sin páginas abiertas"}${nm ? " · " + nm + (nm === 1 ? " subrayado" : " subrayados") : ""} · ${new Date(j.t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span></div>
        ${j.pages.slice(0, 6).map(p => `<a class="jp" href="${esc(p.url)}">${favIMG(p.url)}<b>${esc(p.title || p.url)}</b><span>${esc(host(p.url))}</span></a>`).join("")}${j.pages.length > 6 ? `<div class="jmore">y ${j.pages.length - 6} más</div>` : ""}</div>`;
    }
    return html;
  };
  const drawList = f => {
    let day = "", html = "";
    hist.forEach((h, i) => {
      if (f && !norm(h.title + " " + h.url).includes(f)) return;
      const d = new Date(h.t), ds = d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
      if (ds !== day) { day = ds; html += `<div class="day">${esc(ds)}</div>`; }
      html += `<div class="it">${favIMG(h.url)}<a class="tt" href="${esc(h.url)}"><b>${esc(h.title || h.url)}</b><span>${esc(crumbs(h.url))}${h.q ? ` · desde «${esc(h.q)}»` : ""}</span></a><span class="tm">${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span><button class="ib" data-del="${i}" title="Quitar">${ICON.x}</button></div>`;
    });
    return html;
  };
  const draw = () => {
    const f = norm($("#hf").value);
    $("#hm1").classList.toggle("on", mode === "inv"); $("#hm2").classList.toggle("on", mode === "list");
    $("#hl").innerHTML = (mode === "inv" ? drawInv(f) : drawList(f)) || `<div class="dim" style="padding:20px 10px">${mode === "inv" ? "Aquí aparecerán tus búsquedas con las páginas que abriste desde cada una." : "Nada por aquí."}</div>`;
    $$("[data-del]").forEach(b => b.onclick = async () => { hist.splice(+b.dataset.del, 1); await API.set("history", hist); draw(); });
  };
  $("#hm1").onclick = () => { mode = "inv"; try { localStorage.setItem("hmode", mode); } catch {} draw(); };
  $("#hm2").onclick = () => { mode = "list"; try { localStorage.setItem("hmode", mode); } catch {} draw(); };
  $("#hf").oninput = draw; draw(); $("#hf").focus();
  $("#hc").onclick = async () => { if (!confirm("¿Borrar todo el historial y las búsquedas?")) return; await API.set("history", []); await API.set("searches", []); await API.set("searchLog", []); hist.length = 0; slog.length = 0; draw(); };
}
async function pageBookmarks() {
  document.title = "Marcadores";
  const bm = await API.get("bookmarks");
  const offl = API.offlineHas ? await API.offlineHas(bm.filter(b => b.later).map(b => b.url)).catch(() => []) : [];
  let cols = (await API.get("collections")) || [];
  const offSet = new Set(bm.filter(b => b.later).filter((_, i) => offl[i]).map(b => b.url));
  document.body.innerHTML = `<div class="page"><h1>marcadores</h1><p class="lead">Guarda cualquier página con Ctrl D o la estrella de la barra. Lo que guardes con «Leer más tarde» se puede leer sin conexión, y con Ctrl K → «Guardar pestañas como colección» guardas todas las pestañas abiertas de golpe.</p><input class="search-in" id="bf" placeholder="Buscar en marcadores"><div class="list" id="bl"></div></div>`;
  const draw = () => {
    const f = norm($("#bf").value);
    const row = (b, i) => f && !norm(b.title + " " + b.url).includes(f) ? "" : `<div class="it">${favIMG(b.url)}<a class="tt" href="${esc(b.url)}"><b>${esc(b.title || b.url)}</b><span>${esc(crumbs(b.url))}</span></a>${b.later && offSet.has(b.url) ? `<a class="btn ghost offbtn" href="#${esc(new URLSearchParams({ lector: "1", u: b.url, off: "1" }).toString())}" title="Leer la copia guardada, aunque no haya internet">leer sin conexión</a>` : ""}${b.later ? `<button class="ib" data-done="${i}" title="Marcar como leído">✓</button>` : `<button class="ib" data-ren="${i}" title="Renombrar">✎</button>`}<button class="ib" data-del="${i}" title="Quitar">${ICON.x}</button></div>`;
    const later = bm.map((b, i) => b.later ? row(b, i) : "").join(""), rest = bm.map((b, i) => b.later ? "" : row(b, i)).join("");
    const colh = cols.filter(c => !f || norm(c.name + " " + c.tabs.map(x => x.title + " " + x.url).join(" ")).includes(f)).map(c => `<div class="col"><div class="colh"><b>${esc(c.name)}</b><span>${c.tabs.length} pestañas · ${esc(fmtDate(new Date(c.t)))}</span><button class="btn" data-oc="${esc(c.id)}">Abrir todas</button><button class="ib" data-rc="${esc(c.id)}" title="Renombrar">✎</button><button class="ib" data-dc="${esc(c.id)}" title="Quitar">${ICON.x}</button></div><div class="colt">${c.tabs.slice(0, 8).map(x => `<a href="${esc(x.url)}" title="${esc(x.title)}">${favIMG(x.url)}<span>${esc(x.title || host(x.url))}</span></a>`).join("")}${c.tabs.length > 8 ? `<span class="dim">+${c.tabs.length - 8}</span>` : ""}</div></div>`).join("");
    $("#bl").innerHTML = (colh ? `<div class="day">colecciones de pestañas</div>${colh}` : "") + (later ? `<div class="day">para leer</div>${later}` : "") + (later || colh ? `<div class="day">marcadores</div>` : "") + (rest || `<div class="dim" style="padding:20px 10px">Aún no hay marcadores.</div>`);
    $$("[data-oc]").forEach(b => b.onclick = () => API.shell("open-collection", b.dataset.oc));
    $$("[data-dc]").forEach(b => b.onclick = async () => { cols = cols.filter(c => c.id !== b.dataset.dc); await API.set("collections", cols); draw(); });
    $$("[data-rc]").forEach(b => b.onclick = async () => { const c = cols.find(c => c.id === b.dataset.rc); const n = await askText("Nombre de la colección", c.name); if (n) { c.name = n; await API.set("collections", cols); draw(); } });
    $$("[data-done]").forEach(b => b.onclick = async () => { const [x] = bm.splice(+b.dataset.done, 1); if (x && API.offlineDel) API.offlineDel(x.url); await API.set("bookmarks", bm); draw(); });
    $$("[data-del]").forEach(b => b.onclick = async () => { bm.splice(+b.dataset.del, 1); await API.set("bookmarks", bm); draw(); });
    $$("[data-ren]").forEach(b => b.onclick = async () => { const x = bm[+b.dataset.ren]; const t = await askText("Nombre del marcador", x.title); if (t != null) { x.title = t; await API.set("bookmarks", bm); draw(); } });
  };
  $("#bf").oninput = draw; draw();
}
/* Repaso de subrayados con tarjetas: se oculta una palabra clave y se espacian los repasos (cajas de Leitner) */
const STOPW = new Set("porque aunque cuando donde entre sobre hasta desde durante mediante contra según sino también tampoco todavía siempre muchos muchas otros otras estos estas aquel aquella cual cuales quien quienes tiene tienen había habían puede pueden hacer hecho siendo están estaba estado sería además mientras through about which their there these those would could should because between other".split(" "));
function clozeOf(text) {
  const words = [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)].map(m => ({ w: m[0], i: m.index }));
  const cand = words.filter(x => (x.w.length >= 6 || /\d{2,}/.test(x.w)) && !STOPW.has(x.w.toLowerCase()));
  if (!cand.length) return null;
  const score = x => (/\d/.test(x.w) ? 12 : 0) + (/^[A-ZÁÉÍÓÚÑ]/.test(x.w) && x.i > 0 ? 4 : 0) + Math.min(x.w.length, 12);
  const best = cand.sort((a, b) => score(b) - score(a))[0];
  return { before: text.slice(0, best.i), word: best.w, after: text.slice(best.i + best.w.length) };
}
const BOX_DAYS = [0, 1, 3, 7, 16, 35, 90];
function review(mk, done) {
  const queue = mk.map((m, i) => i).filter(i => clozeOf(mk[i].text) && (!mk[i].due || mk[i].due <= Date.now())).sort(() => Math.random() - .5).slice(0, 20);
  if (!queue.length) { toast("No hay nada pendiente de repasar hoy"); return; }
  let ok = 0, total = queue.length;
  const box = $("#ml");
  const card = () => {
    if (!queue.length) { box.innerHTML = `<div class="rev"><div class="rvh">repaso terminado</div><div class="rvq" style="text-align:center">${ok} de ${total} a la primera</div><div class="row" style="justify-content:center"><button class="btn" id="rvx">Volver a la lista</button></div></div>`; $("#rvx").onclick = done; return; }
    const i = queue[0], m = mk[i], c = clozeOf(m.text);
    box.innerHTML = `<div class="rev"><div class="rvh"><span>${total - queue.length + 1} / ${total}</span><span>${esc(m.title || host(m.url))}</span></div>
      <div class="rvq">${esc(c.before)}<span class="gap" id="gap">${"_".repeat(Math.min(c.word.length, 12))}</span>${esc(c.after)}</div>
      <div class="row" id="rvb" style="justify-content:center;gap:10px"><button class="btn" id="rvs">Mostrar <kbd>espacio</kbd></button></div>
      <div class="rvf"><a href="${esc(m.url)}">ver en la página</a> · <a id="rvq">salir</a></div></div>`;
    const reveal = () => {
      $("#gap").textContent = c.word; $("#gap").classList.add("on");
      $("#rvb").innerHTML = `<button class="btn ghost" id="rvn">No lo sabía <kbd>1</kbd></button><button class="btn" id="rvy">Lo sabía <kbd>2</kbd></button>`;
      $("#rvn").onclick = () => grade(false); $("#rvy").onclick = () => grade(true);
    };
    const grade = async good => {
      const first = !m._seen; m._seen = true;
      if (good) { if (first) ok++; m.box = Math.min((m.box || 0) + 1, BOX_DAYS.length - 1); m.due = Date.now() + BOX_DAYS[m.box] * 864e5 - 3600e3; queue.shift(); }
      else { m.box = 0; m.due = Date.now(); queue.push(queue.shift()); }
      const clean = mk.map(({ _seen, ...x }) => x); await API.set("marks", clean);
      card();
    };
    $("#rvs").onclick = reveal; $("#rvq").onclick = done;
    document.onkeydown = e => { if (!$(".rev")) { document.onkeydown = null; return; } if (e.key === " " && $("#rvs")) { e.preventDefault(); reveal(); } else if (e.key === "1" && $("#rvn")) grade(false); else if (e.key === "2" && $("#rvy")) grade(true); else if (e.key === "Escape") done(); };
  };
  card();
}
/* Novedades: qué hay nuevo y cómo se usa */
const NEWS_VER = "noche-1";
const NEWS = [
  ["Buscar", [
    ["Respuestas que se leen solas", "En preguntas («qué es…», «por qué…», «cómo…») Limbo lee los primeros resultados y saca el párrafo que responde, o los pasos si es un «cómo». Debajo, «Otras preguntas» se despliegan con su respuesta."],
    ["¿Quisiste decir…?", "Si escribes con alguna falta, te propone la búsqueda corregida."],
    ["Mapas", "Pestaña nueva con lugares de OpenStreetMap sobre un mapa oscuro: abierto o cerrado ahora, teléfono, web y cómo llegar. Busca «farmacias en Murcia» o «farmacias cerca de mí»."],
    ["Académico y Libros", "Artículos científicos con número de citas, PDF gratis cuando existe y botón para copiar la cita en APA. Y libros de Open Library, con préstamo digital o lectura gratis."],
    ["Noticias agrupadas", "La misma noticia contada por varios medios aparece junta en «Cobertura completa»."],
    ["Fútbol y Fórmula 1", "Busca un equipo («real madrid», «barça», «partido del sevilla») o una liga («clasificación laliga», «premier league»): posición, racha, próximos partidos con hora, últimos resultados, la jornada y la tabla. Si hay partido en directo, el marcador sale al momento. Y «f1» da el mundial de pilotos y constructores y la próxima carrera."],
    ["Más respuestas al momento", "Bolsa («acciones santander», «ibex 35»), amanecer y atardecer, festivos con los de tu comunidad y los puentes, IVA, letra del DNI, porcentajes («qué porcentaje es 30 de 120»), media y mediana de tus notas, mcd y mcm, factores primos, regla de tres, números romanos y binario."],
    ["Buscar dentro de una web desde la barra", "Escribe «youtube», «wiki», «rae», «amazon», «github»… y pulsa Tab: la barra pasa a buscar directamente en esa web. También vale con los atajos que crees en Ajustes. Retroceso o Esc para salir."],
    ["@pestañas, @historial, @marcadores, @subrayados, @notas", "Empieza la barra con @ para buscar solo en una de esas cosas, por ejemplo «@historial física», «@pestañas correo» o «@notas examen»."],
    ["Calculadora mientras escribes", "Escribe una operación en la barra o en la caja y el resultado sale ya en las sugerencias."],
    ["Tus propios atajos", "En Ajustes puedes crear atajos como «!pc https://www.pccomponentes.com/buscar/?query=%s» y luego buscar «!pc teclado»."],
  ]],
  ["Matemáticas", [
    ["Calculadora con grados y fracciones", "«cos(60)» da 0,5 porque los ángulos van en grados (si escribes π, en radianes, y siempre te dice el otro valor), «seno de 30» también vale, y «1/3 + 1/4» te da además la fracción exacta 7/12."],
    ["Cifras significativas y notación científica", "«redondear 0,004567 a 2 cifras significativas», «cuántas cifras significativas tiene 0,0405», «0,00045 en notación científica»."],
    ["Decimal a fracción y fracción generatriz", "«0,75 a fracción», «fracción generatriz de 0,333» o «0,(27) a fracción»: detecta el periodo (puro o mixto) y aplica la regla, con la fracción simplificada."],
    ["Tablas de multiplicar y potencias exactas", "«tabla de multiplicar del 7»; «2^100» te da también el número exacto con todas sus cifras; «raíz cúbica de 27» y «raíz cuarta de 16» en la calculadora; «ecuación de segundo grado» abre la fórmula con a, b y c para rellenar."],
    ["Raíces exactas", "Escribe una expresión con raíces («√72», «√50 + √18», «racionalizar 1/(√3 − 1)», «(1 + √2)^2») y la deja exacta: simplifica cada raíz, opera y racionaliza el denominador con el conjugado, enseñando cada paso. También vale «raíz de 45» o «sqrt(48)»."],
    ["Logaritmos en cualquier base", "La calculadora entiende «log2(8)», «log_3(81)» y «logaritmo en base 2 de 32». «log» solo es en base 10 y «ln» es el neperiano."],
    ["Ecuaciones paso a paso", "Las de primer y segundo grado se resuelven de forma exacta: a, b y c, el discriminante, la fórmula con los números puestos y las soluciones como fracciones o raíces simplificadas (por ejemplo (3 ± √5)/2), además del valor aproximado."],
    ["Completar el cuadrado, factorizar, vértice e inecuaciones", "«completar el cuadrado x^2 + 6x + 5», «factorizar 6x^2 + x − 2», «vértice de y = −x^2 + 4x + 1», «x^2 − 5x + 6 > 0», «−3x + 1 ≥ 10»: cada paso en su línea, con fracciones exactas."],
    ["Ecuaciones exponenciales y logarítmicas", "«2^(x+1) = 32», «5^x = 7», «4^x − 3·2^x + 2 = 0», «log(x) + log(x − 3) = 1», «log_2(x) + log_2(x + 2) = 3»: iguala bases o toma logaritmos, hace el cambio t = 2^x cuando toca, aplica las propiedades de los logaritmos y comprueba al final qué soluciones valen."],
    ["Valor absoluto", "«|x − 3| < 5», «|2x + 1| ≥ 7», «|x + 4| = 6»: separa los casos, despeja paso a paso (dando la vuelta a la desigualdad si se divide entre un negativo) y da la solución también en intervalos."],
    ["Inecuaciones racionales", "«(x − 1)/(x + 2) ≥ 0», «(x^2 − 4)/(x − 1) < 0»: ceros del numerador y del denominador, la tabla de signos por tramos como en clase y la solución en intervalos (los ceros del denominador nunca entran)."],
    ["Sistemas de ecuaciones", "«x + y = 5, x − y = 1» o una lineal con otra de segundo grado («y = x + 1, x^2 + y^2 = 25»): despeja, sustituye, simplifica y da todos los puntos de corte."],
    ["Sistemas 3×3 por Gauss", "Escribe las tres ecuaciones separadas por comas («x + y + z = 6, 2x − y + z = 3, x + 2y − z = 2»): matriz ampliada, cada operación entre filas (F2 → F2 − 2F1…), la sustitución hacia atrás y si el sistema es compatible determinado, indeterminado o incompatible."],
    ["Ruffini y factorizar polinomios", "«factorizar x^3 − 6x^2 + 11x − 6», «ruffini 2x^4 − x^3 − 11x^2 + 4x + 12», «dividir x^3 + 2x − 1 entre x − 2» o la ecuación «… = 0»: posibles raíces racionales, cada tabla de Ruffini dibujada como en clase, la factorización (con (2x − 3) en vez de fracciones), las raíces con su multiplicidad, el teorema del resto y, si queda un trozo de grado 2, la fórmula con la raíz simplificada."],
    ["Combinatoria", "«combinaciones de 10 tomados de 3 en 3», «variaciones con repetición de 5 de 2 en 2», «permutaciones de 6», «10C3», «nCr(10,3)»: la fórmula con factoriales y el resultado exacto, y cuándo se usa cada una (¿importa el orden?, ¿se repite?)."],
    ["Números complejos", "Escribe la cuenta con i: «(2+3i)(1−i)», «(3+4i)/(1−2i)», «i^23», «raíz de −16», «forma polar de −1+i». Opera de forma exacta enseñando los pasos (i² = −1, dividir por el conjugado, potencias de i) y da el módulo, el argumento (avisando del cuadrante), la forma polar, la trigonométrica, el conjugado y el dibujo en el plano."],
    ["Vectores en el plano", "«producto escalar de (3,4) y (1,2)», «ángulo entre (1,0) y (1,1)», «módulo de (3,4)», «vector unitario de (3,4)»: con la fórmula, el ángulo y si son perpendiculares o paralelos."],
    ["Recta que pasa por dos puntos", "«recta que pasa por (1,2) y (3,8)» (o «line through…», «pendiente…», «punto medio…»): pendiente, ecuación y = mx + c y forma general con enteros, punto medio, distancia con la raíz simplificada y la mediatriz, todo con fracciones exactas. Con un botón para verlas en una gráfica. Si usas decimales con coma, separa las coordenadas con punto y coma: (1,5; 2)."],
    ["Resolver triángulos (teoremas del seno y del coseno)", "«resolver triángulo» o directamente «triángulo a=5 b=7 C=40»: con tres datos (al menos un lado) saca lo que falta con el teorema del seno o del coseno, explicando cuál usa y por qué, y te avisa del caso ambiguo cuando hay dos triángulos posibles. Dibuja el triángulo a escala y da el área (½ab sen C) y el perímetro."],
    ["Ecuaciones trigonométricas", "«sen x = 0,5», «2 cos x = −1», «sen 2x = √3/2», «tan x = 1 entre 0 y 2π»: ángulo principal, la segunda solución y por qué, la solución general en grados y en radianes (con π exacto) y todas las soluciones del intervalo (0°–360° si no dices otro)."],
    ["Gráficas con puntos clave", "«graficar x^2 − 3x» (o varias separadas por comas) marca los cortes con los ejes, los máximos y mínimos y los cortes entre curvas; pasa el ratón por encima para ver sus coordenadas."],
    ["Dominio de una función", "«dominio de 1/(x − 2)», «dominio de √(4 − x^2)», «dominio de ln(x^2 − 9)»: quita los valores que anulan el denominador, o estudia el signo por tramos cuando hay raíz o logaritmo, y da el dominio en intervalos."],
    ["Límites", "«límite de (x^2 − 1)/(x − 1) cuando x tiende a 1», «lim x->0 sin(x)/x», «lim x->∞ (3x^2 + 1)/(x^2 − 5)», «lim x->0+ 1/x»: sustituye, detecta la indeterminación 0/0 y la resuelve factorizando con Ruffini, estudia los laterales cuando el denominador se anula, compara grados en el infinito y, si no hay atajo, se acerca con una tabla de valores por los dos lados (reconoce e, π…)."],
    ["Derivadas, tangentes e integrales", "«derivada de 3x^2 + 2x − 5», «tangente a y = x^2 − 3x en x = 1», «normal a y = x^3 en x = 2», «integral de 0 a 2 de x^2»: resultado exacto, con fracciones y exponentes bien escritos, y cada paso en su línea (término a término, pendiente, punto, ecuación de la recta, regla de Barrow)."],
    ["Estudio de una función (monotonía, extremos, curvatura)", "«monotonía de x^3 − 3x + 2», «máximos y mínimos de x^3 − 6x^2 + 9x + 1», «puntos de inflexión de …» (polinomios): derivada, puntos críticos, tabla de signos de f′ con dónde crece y decrece, máximos y mínimos con sus coordenadas, y con f″ la curvatura y los puntos de inflexión. Con botón a la gráfica."],
  ]],
  ["Física y electrónica", [
    ["Constantes y datos físicos", "«valor de g», «constante de Planck», «carga del electrón», «densidad del agua», «velocidad del sonido», «calor específico del agua», «calor latente de fusión», «gravedad en la Luna» o «masa de la Tierra»: el valor con su unidad y su símbolo, listo para copiar. Los números muy grandes o muy pequeños salen ya como × 10 con exponente, en la calculadora y en el conversor."],
    ["Tablas de referencia", "«constantes físicas» (las 40, con buscador; pulsa una para copiarla), «prefijos del SI» (de quecto a quetta), «unidades del SI» (las 7 básicas y las derivadas con su expresión en kg, m, s, A) y «alfabeto griego» (cada letra con lo que suele significar en física)."],
    ["Incertidumbres (prácticas de física)", "Escribe la cuenta con ±: «(2,50 ± 0,05) × (1,20 ± 0,02)», «(12,0 ± 0,5)^2», «(5,0 ± 2%) / (2,0 ± 0,1)»: porcentaje de cada medida, cómo se combinan (sumas: absolutas; productos y cocientes: porcentajes; potencias: por el exponente) y el resultado bien redondeado."],
    ["Calculadora SUVAT", "Busca «suvat» o «ecuaciones de cinemática»: rellenas tres de s, u, v, a y t y te calcula las otras dos con las ecuaciones SUVAT, paso a paso y con la sustitución de cada una. El botón «a = −9,81» sirve para caídas y lanzamientos."],
    ["Formulario que despeja (física y geometría)", "«formulario» (o directamente «ley de Ohm», «módulo de Young», «fórmula de la densidad», «ley de Snell»…): 76 fórmulas de geometría (Pitágoras, áreas y volúmenes), mecánica (MRU, MCU, energía mecánica…), gravitación (órbitas, Kepler), fluidos (empuje, Stokes), ondas y física cuántica (red de difracción, efecto fotoeléctrico, De Broglie), circuitos (divisor de tensión, I = nAvq), campo y potencial eléctricos, gases ideales, progresiones, energía, materiales, electricidad y ondas. Rellenas lo que sabes, dejas vacío lo que buscas y te enseña la fórmula despejada, la sustitución y el resultado, con fracciones de verdad. Acepta notación científica (6,67e-11 o 6,67×10^-11)."],
    ["Poleas y partículas conectadas", "«poleas física», «partículas conectadas», «connected particles» o «máquina de Atwood»: una en una mesa o rampa (con rozamiento) y otra colgando, o las dos colgando. Escribe la segunda ley de Newton para cada una, saca la aceleración y la tensión, la fuerza sobre la polea y, si le das la altura, cuándo y a qué velocidad llega al suelo."],
    ["Momentos en una viga", "«momentos en una viga», «viga apoyada» o «uniform rod»: longitud, masa de la viga, dónde están los dos apoyos y hasta dos cargas. Toma momentos respecto a un apoyo, saca las dos reacciones (en función de g y en newtons), avisa si volcaría y calcula la masa máxima que aguanta en cada extremo antes de volcar."],
    ["Choques y conservación del momento", "«conservación del momento», «choque inelástico» o «colisiones física»: masas y velocidades de antes, y la que sepas de después. Saca la que falta (o la común si se quedan pegados), el impulso sobre cada uno y la energía cinética que se pierde, con un dibujo de antes y después."],
    ["Código de colores y resistencia para un LED", "«código de colores marrón negro rojo dorado» → 1 kΩ ±5 %; «220 ohm colores» → rojo, rojo, marrón (y avisa si no es un valor comercial); «resistencia para led 5V 2V 20mA» → 150 Ω, el valor E12 que hay que comprar y la potencia. Para el robot."],
    ["Resistencias en serie y en paralelo", "«resistencias en paralelo 4 6 12», «resistors in series 2, 3 and 5» (también condensadores): la resistencia equivalente con las fracciones paso a paso y el atajo producto/suma cuando son dos."],
    ["Componentes y fuerza resultante", "«resultante de 5 N a 30° y 8 N a 120°», «resolver una fuerza de 20 N a 35°» o «fuerza resultante»: descompone cada fuerza (F cos θ, F sen θ), suma las componentes y da el módulo y la dirección de la resultante, avisando cuando hay que sumar 180°. Hasta cuatro fuerzas, con dibujo."],
    ["Plano inclinado (Mechanics)", "«plano inclinado» o «inclined plane», y puedes añadir los datos: «plano inclinado 30 grados 5 kg mu 0,2». Dibuja las fuerzas, resuelve el peso en sus componentes, compara con el rozamiento máximo μR y te dice si se queda quieto o con qué aceleración se mueve (F = ma), paso a paso. Con θ = 0 sirve para un suelo horizontal."],
    ["Proyectiles con SUVAT", "«tiro parabólico» o «proyectil»: con la velocidad, el ángulo y la altura de salida, saca componentes, altura máxima, tiempo de vuelo, alcance y velocidad al llegar, todo con ecuaciones SUVAT y cada paso en su línea."],
  ]],
  ["Lengua e idiomas", [
    ["Palabras que se confunden en inglés", "«affect or effect», «difference between lend and borrow», «make or do», «lie vs lay» o «used to o be used to»: la diferencia explicada en español con ejemplos. «commonly confused words» abre las 40 parejas con buscador y «falsos amigos» solo las trampas (sensible, actually, eventually, embarrassed…)."],
    ["Dependent prepositions (CPE)", "«dependent prepositions» o «what preposition after interested»: 122 palabras con su preposición (interested in, rely on, proud of…) y su traducción, con buscador y un test de cuatro opciones."],
    ["Idioms (CPE)", "«english idioms» o «what does hit the nail on the head mean»: 80 expresiones idiomáticas de nivel C1–C2 con su equivalente en español y un ejemplo, buscador en los dos idiomas y un test de repaso."],
    ["Word formation (CPE, Part 3)", "«word formation succeed», «rely word family» o «word formation» para verlas todas: 90 familias de palabras con verbo, sustantivo, adjetivo y adverbio, marcando las formas negativas (un-, in-, dis-…). Con modo «practicar»: te da la raíz y te pide, por ejemplo, un adjetivo negativo."],
    ["Phrasal verbs (CPE)", "«phrasal verbs», «phrasal verbs with get» o «what does put up with mean»: 194 phrasal verbs de nivel B2–C2 con su significado en español y un ejemplo con el verbo resaltado. Con buscador (también en español: «aguantar») y un modo «practicar» que te da el significado y la frase con huecos para que escribas el phrasal verb."],
    ["Figuras retóricas", "«figuras retóricas» o el nombre de una («anáfora», «qué es un hipérbaton», «ejemplos de metáfora»): 39 recursos literarios agrupados (fónicos, de repetición, de significado, de construcción y de diálogo), cada uno con su definición y un ejemplo, casi siempre de un clásico (Manrique, Garcilaso, Quevedo, Góngora, Bécquer…). Con buscador."],
    ["Métrica y sílabas (Lengua y Literatura)", "«métrica» y pega el poema (un verso por línea o separados con /): mide cada verso con sinalefas y la ley del acento final, marca la rima (consonante o asonante, con letras) y reconoce la estrofa: soneto, cuarteto, redondilla, lira, décima, romance… Si un verso no encaja, te dice qué licencia lo arregla. Y «separar en sílabas murciélago» te da las sílabas, la tónica, si es aguda, llana o esdrújula y por qué lleva o no tilde."],
    ["Sinónimos en inglés", "«synonyms of important», «antonyms of generous» o «sinónimos en inglés de big»: agrupados por tipo de palabra y con las menos comunes destacadas, para subir el nivel de un writing. Debajo, las colocaciones: con qué adjetivos y palabras suele ir («final decision», «heavy rain»). También desde el diccionario del doble clic → «Más sinónimos»."],
    ["Verbos irregulares en inglés", "«pasado de buy», «past of go» o «verbos irregulares en inglés»: la tabla de los 155 más usados, con pronunciación y un modo «Ponme a prueba» para practicarlos. Funciona sin internet."],
    ["Conjugación de verbos", "Busca «conjugar tener» o «conjugación de ir»: todos los tiempos en indicativo, subjuntivo e imperativo, con las letras irregulares en color."],
  ]],
  ["Economía y dinero", [
    ["Media ponderada y qué nota necesito", "«media ponderada 8 30% 6 50%» o «qué nota necesito para aprobar»: escribes cada nota con lo que vale y Limbo calcula la media y lo que te hace falta sacar en lo que queda para llegar a la nota que quieras."],
    ["Interés compuesto e hipotecas", "«interés compuesto»: cuánto tendrás con un capital, lo que aportes cada mes y un interés, con la gráfica año a año. «hipoteca de 150.000 al 3% a 25 años»: la cuota, lo que pagas de intereses y el cuadro de amortización."],
    ["Datos de cada país", "«inflación en España», «paro en Francia», «PIB per cápita de Alemania», «deuda pública de Italia», «crecimiento del PIB de la zona euro» o «esperanza de vida en Japón»: el último dato anual del Banco Mundial con la evolución de los últimos años en barras. Para comparar países o tener cifras reales en una redacción de economía."],
    ["Glosario de Economics (Unit 1)", "«economics glossary» o «definition of merit good», «PED economics», «qué es una externalidad en economía»: 87 términos clave de Markets in action con su traducción y una definición breve en inglés, al estilo del examen. Con buscador en los dos idiomas y un test de repaso de cuatro opciones."],
    ["Oferta y demanda interactiva (Economics)", "«oferta y demanda», «impuesto indirecto», «subvención», «precio máximo», «precio mínimo» o «externalidad negativa/positiva»: el diagrama de siempre, pero moviendo las curvas con deslizadores. Calcula el nuevo equilibrio, los excedentes, la recaudación, quién soporta el impuesto, la pérdida irrecuperable, la escasez o el excedente, y en las externalidades el óptimo social y la pérdida de bienestar (con MPC, MSC, MPB y MSB como en el examen)."],
    ["Frontera de posibilidades de producción", "«PPF» o «frontera de posibilidades de producción»: mueve el punto por la curva y ves el coste de oportunidad; desplázala con el crecimiento o mete desempleo para ver un punto ineficiente."],
    ["Elasticidades (Economics)", "Busca «elasticidad», «PED», «YED», «XED» o «PES»: pones los valores de antes y después y te da los porcentajes, la elasticidad paso a paso y qué significa (con los términos en inglés del examen)."],
  ]],
  ["Otras respuestas útiles", [
    ["Preguntas de unidades con palabras", "«cuántos segundos tiene un año», «cuántos gramos tiene un kilo», «cuántas pulgadas tiene un pie» o «how many feet in a mile» abren el conversor ya rellenado, con las unidades en plural y con tildes."],
    ["Fechas y horas", "«qué día de la semana fue el 12 de octubre de 1492», «edad si nací el 5 de marzo de 2009», «en qué semana estamos», «30 días después del 18 de diciembre», «días entre hoy y el 11 de enero» u «horas entre 9:10 y 16:30». Las fechas se pueden escribir con palabras o con números."],
    ["Festivos y puentes", "«festivos 2027», «festivos Murcia», «próximo puente» o «calendario laboral Cataluña»: los festivos nacionales y los de tu comunidad (la toma de los ajustes si no la escribes), cuántos días faltan para el siguiente y cuáles hacen puente o fin de semana largo. También de otros países: «festivos Francia»."],
    ["Calorías y macros", "«calorías del plátano», «cuántas proteínas tiene un huevo», «pechuga de pollo calorías», «calories in oats»: kcal, proteínas, hidratos y grasas de 77 alimentos comunes, por 100 g o por la cantidad que escribas, con un botón para la ración típica. Valores medios de tablas públicas."],
    ["Vuelos", "Escribe el número de vuelo («IB3166», «vuelo FR1234») y te dice la aerolínea con enlaces directos a Flightradar24 y FlightAware para ver horario, retrasos y el avión en el mapa."],
    ["Frases estoicas", "«frase estoica», «frase de Séneca», «cita de Marco Aurelio» o «frase de Epicteto»: una cita con su fuente exacta (libro y capítulo), traducida del texto clásico, y un botón para otra."],
    ["Póker: equity y outs", "«AKs vs QQ», «As Ks vs Qh Qd mesa 7s 2s Jd», «AA vs KK vs QQ» (hasta cuatro manos, cartas concretas o rangos como AKs, AKo, 77): reparte decenas de miles de veces las cartas que faltan y da la equity de cada mano, cuánto gana y empata, y con qué jugada suele acabar. «outs 9» te da la probabilidad de ligar en el turn, en el river o en cualquiera de los dos, con la regla del 4 y el 2."],
    ["Seguimiento de envíos", "Pega el número de seguimiento (o «seguimiento …») y reconoce la empresa por el formato (Correos, UPS, Amazon, DHL, InPost, correo internacional) con un botón a su web y otro a 17TRACK, que busca en todas. Útil para los paquetes de Vinted."],
    ["Lente «Exámenes y ejercicios resueltos»", "En Herramientas → Lente: busca solo en webs de exámenes y ejercicios (Physics & Maths Tutor, Save My Exams, Pearson, Maths Genie, ExamSolutions, emestrada, Fisicalab, Matesfacil, Vitutor). Ideal para «moments past paper» o «ejercicios de trigonometría»."],
  ]],
  ["Leer y estudiar", [
    ["Contador de palabras para redacciones", "«contador de palabras»: palabras, caracteres, frases, párrafos y minutos de lectura mientras escribes, con el límite del examen (CPE Part 1 240–280, Part 2 280–320, C1 220–260 o el tuyo) y las palabras que más repites para que varíes el vocabulario."],
    ["Comparar dos textos", "«comparar textos»: pega la versión antigua y la nueva (de una redacción, un correo, unos apuntes) y verás en verde lo que se ha añadido y en rojo lo que se ha quitado, palabra por palabra."],
    ["Tus palabras, resaltadas", "Al abrir un resultado, lo que buscaste queda marcado en la página. El lápiz de la barra salta de una coincidencia a otra."],
    ["Subrayar y repasar", "Selecciona texto en cualquier web, clic derecho → «Subrayar». Se queda marcado al volver, sale al buscar y en Subrayados puedes repasarlos como tarjetas: Limbo oculta una palabra clave y te los vuelve a preguntar más espaciados cuanto mejor te los sabes."],
    ["Resumir y Ponme a prueba", "En el modo lectura (F9), «Resumir» marca las frases más importantes y «Ponme a prueba» te hace preguntas con huecos sobre ellas, con el texto difuminado."],
    ["Buscar con una foto", "Pega una imagen (Ctrl V) o suéltala en la caja de búsqueda: Limbo lee el texto que tenga, te deja corregirlo y lo busca. Perfecto para una captura de un ejercicio o una foto de los apuntes."],
    ["Copiar texto de imágenes", "Ctrl Mayús X y arrastra sobre cualquier cosa: una foto, un PDF escaneado, una diapositiva, un vídeo pausado. Limbo lee el texto y lo copia, y desde ahí puedes buscarlo o traducirlo. También con clic derecho en una imagen → «Copiar el texto de la imagen». Funciona en español e inglés y, tras la primera vez (descarga 9 MB), sin internet."],
    ["Diccionario de inglés", "En webs en inglés, doble clic en una palabra → «Definir»: significado, pronunciación con audio, ejemplos y traducción."],
    ["Contar palabras", "Selecciona un texto (también lo que escribes en un formulario) y haz clic derecho: arriba del menú verás cuántas palabras y caracteres tiene. Útil para las redacciones con límite de palabras."],
    ["Velocidad de los vídeos", "En cualquier web con vídeo (YouTube, clases grabadas, Moodle…), Ctrl Mayús . lo acelera y Ctrl Mayús , lo frena, de 0,25× a 4×. La pestaña recuerda la velocidad para los siguientes vídeos. También desde el botón de lo que suena."],
    ["Seguir leyendo", "Limbo recuerda por dónde ibas en los artículos largos y te ofrece volver a ese punto. Lo que dejaste a medias aparece en la página de inicio."],
    ["Leer sin conexión", "«Leer más tarde» guarda una copia limpia del artículo para leerlo aunque no haya internet."],
    ["Enlace a un texto concreto", "Selecciona una frase en cualquier web, clic derecho → «Copiar enlace a este texto». Quien lo abra irá directo a esa frase, marcada."],
  ]],
  ["Organizarte", [
    ["Cuenta atrás de exámenes", "Escribe «añadir examen Economics 11/01» (o «mis exámenes» para verlos, añadir con fecha y quitar). En la página de inicio salen los próximos con los días que faltan."],
    ["Panel lateral con notas", "Ctrl Mayús E (o el botón del panel, junto al menú) abre un panel a la derecha con tus notas, que se guardan solas. Selecciona texto en una web → clic derecho → «Añadir a mis notas» y se copia con la web de la que viene. Las notas se pueden copiar o guardar como .txt."],
    ["Webs fijas en el panel", "Con el «+» del panel fijas la web que estás viendo (WhatsApp Web, Claude, YouTube Music, Classroom, un PDF…) y la tienes siempre al lado mientras navegas. El borde del panel se arrastra para hacerlo más ancho."],
    ["Seguir webs y canales", "Clic derecho en una web → «Seguir esta web»: periódicos, blogs y también canales de YouTube (sin cuenta). Lo nuevo aparece en la página de inicio, y todo junto en «Webs que sigo» (Ctrl K)."],
    ["Buscar en todas las pestañas", "Ctrl K y escribe una frase: te dice en qué pestaña abierta aparece y te lleva a ella."],
    ["Historial por investigaciones", "El historial agrupa cada búsqueda con las páginas que abriste desde ella."],
  ]],
  ["Navegar", [
    ["Todo oscuro", "Clic derecho → «Oscurecer / aclarar esta web» invierte las webs blancas (las fotos se quedan igual), y en Ajustes puedes hacerlo con todas. Con un PDF abierto, Ctrl K → «Oscurecer / aclarar esta web» pone las páginas en negro para leer de noche."],
    ["Fuera lo que molesta", "Clic derecho → «Ocultar este elemento» quita banners y avisos fijos, y Limbo lo recuerda en esa web."],
    ["Contraseñas", "Al iniciar sesión, Limbo ofrece guardar la contraseña cifrada en este ordenador. Para rellenarla, pulsa la llave que aparece en la barra. En Ajustes, «Revisar» avisa si alguna aparece en filtraciones conocidas, si repites la misma en varias webs o si es demasiado fácil (sin enviar nunca la contraseña). Y al crear una cuenta, Limbo te propone una contraseña fuerte."],
    ["Permisos y candado", "Las webs ya no usan la cámara, el micrófono ni la ubicación sin preguntarte. Pulsando el candado ves rastreadores bloqueados, cookies y permisos, y puedes borrar los datos de esa web."],
    ["YouTube sin interrupciones", "Los anuncios de los vídeos se saltan solos y, con SponsorBlock, también los trozos de patrocinio y autopromoción. Se puede desactivar en Ajustes."],
    ["Miniaturas de YouTube", "En un vídeo de YouTube, clic derecho → «Guardar la miniatura del vídeo»: la baja a la máxima resolución, con el título del vídeo como nombre."],
    ["Tiempo en cada web", "Ctrl K → «Tiempo en cada web» te enseña cuánto rato pasas en cada sitio hoy y esta semana, y qué parte se va en webs que distraen."],
    ["Vigilar páginas", "Clic derecho → «Avisarme si cambia esta página» (por ejemplo, la de notas). Limbo la revisa en segundo plano y te avisa con lo que ha cambiado."],
    ["Pestañas", "Pueden ir en vertical, en una columna a la izquierda (Ajustes o Ctrl K). Guarda todas las pestañas como una colección y reábrelas cuando quieras, cierra duplicadas, y al pasar el ratón por una pestaña ves una miniatura. El vídeo puede seguir en una ventanita al cambiar de pestaña (Ajustes)."],
    ["Capturas", "Ctrl Mayús S para recortar una zona y copiarla o guardarla; también captura de la página entera."],
    ["Barra de marcadores", "Opcional: Ctrl Mayús B (o en Ajustes) muestra tus marcadores en una fila fina bajo la barra de direcciones. Clic para abrir, rueda o Ctrl clic para abrir en otra pestaña, clic derecho para quitar."],
    ["Navegador predeterminado", "En Ajustes → Navegación, «Usar Limbo» lo registra en Windows para que los enlaces de otros programas se abran aquí (Windows te pide confirmarlo). También puedes abrir un PDF o una página con clic derecho → Abrir con → Limbo."],
    ["Abrir archivos del ordenador", "Ctrl O abre PDFs, imágenes, vídeos o páginas guardadas de tu ordenador en una pestaña (puedes elegir varios a la vez)."],
    ["Detalles de navegador", "Abrir la página en el móvil con un código QR (clic derecho), elegir la voz de «Escuchar» en el modo lectura, zoom recordado por web, visor de JSON, descargas directas a tu carpeta, los inicios de sesión con Google y similares funcionan en su ventanita, y los enlaces de correo, Spotify o Zoom piden confirmación antes de abrir el programa. Ctrl + rueda hace zoom, los botones laterales del ratón van atrás y adelante, y clic derecho en la barra → «Pegar e ir». También: guardar una página en un solo archivo para verla sin internet (Ctrl K), la lista de pestañas cerradas en el menú y borrar solo la última hora del historial en Ajustes. Y en la página de inicio, «+ Añadir» fija tus propios accesos directos."],
    ["Aviso de webs peligrosas", "Antes de abrir una web conocida por suplantar a bancos, tiendas o servicios (phishing) o por repartir virus, Limbo la para y avisa. Usa listas públicas que se renuevan cada día; se puede desactivar en Ajustes. Además, los enlaces http:// se abren con conexión segura (https) siempre que la web lo admita."],
    ["Lo que no puede reproducir", "Netflix, Spotify web, Disney+ y otras plataformas usan vídeo o música protegidos (DRM) que solo funcionan en navegadores con licencia. Limbo lo detecta y te ofrece abrir esa web en tu otro navegador con un clic."],
  ]],
];
async function pageNews() {
  document.title = "Novedades";
  document.body.innerHTML = `<div class="page"><h1>novedades</h1><p class="lead">Lo que ha aprendido Limbo. Todo funciona solo, sin configurar nada; aquí tienes cómo sacarle partido.</p><div class="nwidx">${NEWS.map(([sec], i) => `<a data-sec="${i}">${esc(sec)}</a>`).join("")}</div>${NEWS.map(([sec, items], i) => `<div class="sec" id="nws${i}"><h2>${esc(sec)}</h2>${items.map(([t, d]) => `<div class="nw"><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div>`).join("")}</div>`;
  $$(".nwidx a").forEach(x => x.onclick = () => $("#nws" + x.dataset.sec).scrollIntoView({ behavior: "smooth", block: "start" }));
  if (API) API.set("settings", { newsSeen: NEWS_VER }).catch(() => {});
}
async function pageUsage() {
  document.title = "Tiempo en cada web";
  const u = (await API.get("usage")) || {}, s = await API.get("settings"), focusSites = new Set(s.focusSites || []);
  const key = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = key(new Date()), last7 = Array.from({ length: 7 }, (_, i) => key(new Date(Date.now() - i * 864e5)));
  const sum = days => { const m = new Map(); for (const d of days) for (const [h, s2] of Object.entries(u[d] || {})) m.set(h, (m.get(h) || 0) + s2); return [...m].sort((a, b) => b[1] - a[1]); };
  const fmtT = s2 => s2 >= 3600 ? `${Math.floor(s2 / 3600)} h ${Math.round(s2 % 3600 / 60)} min` : s2 >= 60 ? `${Math.round(s2 / 60)} min` : "<1 min";
  const isFocus = h => [...focusSites].some(f => h === f || h.endsWith("." + f));
  const block = (title, rows) => { const tot = rows.reduce((a, r) => a + r[1], 0), max = rows[0] ? rows[0][1] : 1, distr = rows.filter(r => isFocus(r[0])).reduce((a, r) => a + r[1], 0);
    return `<div class="sec"><h2>${title}</h2><div class="ut">${fmtT(tot)}<span>${tot && distr ? ` · ${Math.round(100 * distr / tot)} % en webs que distraen` : ""}</span></div>${rows.slice(0, 12).map(([h, v]) => `<div class="ur">${favIMG("https://" + h + "/")}<span class="un">${esc(h)}${isFocus(h) ? ` <em>distrae</em>` : ""}</span><span class="ub"><i style="width:${Math.max(2, 100 * v / max)}%"></i></span><span class="uv">${fmtT(v)}</span></div>`).join("") || `<div class="dim" style="padding:10px 0">Nada todavía.</div>`}</div>`; };
  const week = last7.slice().reverse().map(d => [d, Object.values(u[d] || {}).reduce((a, b) => a + b, 0)]), wmax = Math.max(60, ...week.map(w => w[1]));
  document.body.innerHTML = `<div class="page"><h1>tiempo</h1><p class="lead">Cuánto rato pasas en cada web, contado solo con Limbo en primer plano y sin estar ausente. Se guarda únicamente en este ordenador${s.usage === false ? " (ahora mismo está desactivado en Ajustes)" : ""}.</p>
    <div class="uw">${week.map(([d, v]) => `<div class="ud"><i style="height:${Math.max(2, 100 * v / wmax)}%"></i><span>${new Date(d + "T12:00").toLocaleDateString("es-ES", { weekday: "short" })}</span></div>`).join("")}</div>
    ${block("hoy", sum([today]))}${block("últimos 7 días", sum(last7))}
    <div class="row" style="margin-top:18px;display:flex;gap:8px"><button class="btn ghost" onclick="API.shell('focus-25')">Empezar 25 min de foco</button><button class="btn ghost" id="uclr">Borrar estos datos</button></div></div>`;
  $("#uclr").onclick = async () => { await API.set("usage", {}); pageUsage(); };
}
/* ---------- webs que sigues (RSS/Atom, también canales de YouTube): lo nuevo en la página de inicio ---------- */
function parseFeed(xml, feedUrl) {
  const d = new DOMParser().parseFromString(xml, "text/xml"); if (d.querySelector("parsererror")) return null;
  const txt = n => (n && n.textContent || "").trim();
  return [...d.querySelectorAll("item, entry")].slice(0, 40).map(it => {
    let link = "";
    for (const l of it.querySelectorAll("link")) { const h = l.getAttribute("href"); if (h && (!l.getAttribute("rel") || l.getAttribute("rel") === "alternate")) { link = h; break; } if (!h && txt(l)) { link = txt(l); break; } }
    if (!link) { const g = it.querySelector("guid"); if (g && /^https?:/.test(txt(g))) link = txt(g); }
    const ds = txt(it.querySelector("pubDate, published, updated") || it.getElementsByTagNameNS("*", "date")[0]);
    const date = ds ? new Date(ds) : null, th = it.getElementsByTagNameNS("*", "thumbnail")[0];
    let url = ""; try { url = new URL(link, feedUrl).href; } catch {}
    return { title: txt(it.querySelector("title")).replace(/\s+/g, " "), url, date: date && !isNaN(date) ? +date : 0, thumb: th ? th.getAttribute("url") || "" : "" };
  }).filter(x => x.title && /^https?:/.test(x.url));
}
const FEED_CACHE = new Map();
async function feedItems(feeds, maxAge = 20 * 60e3) {
  const all = await Promise.all(feeds.map(async f => {
    let c = FEED_CACHE.get(f.feed);
    if (!c) try { c = JSON.parse(localStorage.getItem("feed:" + f.feed) || "null"); } catch {}   // compartida entre pestañas nuevas
    if (c && Date.now() - c.t < maxAge) return c.items;
    try {
      const r = await API.fetch(f.feed, { any: true }); const items = (parseFeed(r.text, f.feed) || []).slice(0, 30).map(x => ({ ...x, src: f.title, site: f.site, feed: f.feed }));
      const e = { t: Date.now(), items }; FEED_CACHE.set(f.feed, e); try { localStorage.setItem("feed:" + f.feed, JSON.stringify(e)); } catch {}
      return items;
    } catch { return c ? c.items : []; }
  }));
  return all.flat().sort((a, b) => b.date - a.date);
}
const ago = t => { const m = Math.round((Date.now() - t) / 60e3); return m < 60 ? `hace ${Math.max(1, m)} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : m < 2880 ? "ayer" : fmtDate(new Date(t)); };
const feedRow = x => `<a class="fi" href="${esc(x.url)}">${x.thumb ? `<img class="ft" src="${esc(x.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ft">${favIMG(x.url)}</span>`}<div><b>${esc(x.title)}</b><span>${esc(x.src)}${x.date ? " · " + esc(ago(x.date)) : ""}</span></div></a>`;
async function startFeeds(feeds) {
  if (!feeds.length) return;
  const box = document.createElement("div"); box.className = "resume feeds"; box.innerHTML = `<div class="rh">lo nuevo de lo que sigues <a href="#siguiendo">ver todo</a></div><div class="fl"><div class="sk" style="height:46px;border-radius:10px"></div></div>`;
  $("#start").appendChild(box);
  const per = new Map(), items = (await feedItems(feeds)).filter(x => Date.now() - x.date < 14 * 864e5).filter(x => { const n = per.get(x.feed) || 0; per.set(x.feed, n + 1); return n < (feeds.length > 2 ? 2 : 4); }).slice(0, 6);   // que una web muy activa no tape a las demás
  if (!document.body.contains(box)) return;
  if (!items.length) { box.remove(); return; }
  $(".fl", box).innerHTML = items.map(feedRow).join("");
}
async function pageFollow() {
  document.title = "Webs que sigues";
  const draw = async () => {
    const feeds = (await API.get("feeds")) || [];
    document.body.innerHTML = `<div class="page"><h1>siguiendo</h1><p class="lead">Las webs y canales que sigues. Lo más reciente aparece en la página de inicio. Para seguir una web: clic derecho en ella → «Seguir esta web» (funciona también con canales de YouTube, blogs y periódicos).</p>
      ${feeds.length ? `<div class="fsrcs">${feeds.map((f, i) => `<span class="fsc">${favIMG(f.site)}<a href="${esc(f.site)}" data-fo="${esc(f.feed)}" title="Ver solo esta">${esc(f.title)}</a><button class="ib" data-un="${i}" title="Dejar de seguir">${ICON.x}</button></span>`).join("")}</div><div id="fall"><div class="sk" style="height:60px;border-radius:10px"></div></div>` : `<div class="empty">Todavía no sigues ninguna web.</div>`}</div>`;
    $$("[data-un]").forEach(b => b.onclick = async () => { const fs = (await API.get("feeds")) || []; fs.splice(+b.dataset.un, 1); await API.set("feeds", fs); draw(); });
    if (!feeds.length) return;
    const items = await feedItems(feeds, 5 * 60e3);
    const day = t => { const d = new Date(t), n = new Date(); const diff = Math.round((new Date(n.toDateString()) - new Date(d.toDateString())) / 864e5); return diff === 0 ? "hoy" : diff === 1 ? "ayer" : d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }); };
    let only = "";
    const paint = () => { const gs = new Map(); for (const x of items.filter(x => !only || x.feed === only).slice(0, 150)) { const k = x.date ? new Date(x.date).toDateString() : "sin fecha"; if (!gs.has(k)) gs.set(k, []); gs.get(k).push(x); }
      $("#fall").innerHTML = gs.size ? [...gs.entries()].map(([k, xs]) => `<div class="fday">${esc(k === "sin fecha" ? k : day(xs[0].date))}</div><div class="fl">${xs.map(feedRow).join("")}</div>`).join("") : `<div class="empty">No se han podido leer las novedades ahora mismo.</div>`;
      $$("[data-fo]").forEach(b => b.classList.toggle("on", b.dataset.fo === only)); };
    $$("[data-fo]").forEach(b => b.onclick = e => { e.preventDefault(); only = only === b.dataset.fo ? "" : b.dataset.fo; paint(); });
    paint();
  };
  draw();
}
async function pageWatches() {
  document.title = "Páginas vigiladas";
  const draw = async () => {
    const ws = (await API.get("watches")) || [];
    document.body.innerHTML = `<div class="page"><h1>vigiladas</h1><p class="lead">Limbo revisa estas páginas en segundo plano (con tu sesión iniciada) y te avisa cuando cambia su texto. Añade una con clic derecho → «Avisarme si cambia esta página».</p><div id="wl">${ws.map((w, i) => `<div class="wt${w.changed && !w.seen ? " new" : ""}"><div class="wh">${favIMG(w.url)}<a href="${esc(w.url)}"><b>${esc(w.title || w.url)}</b><span>${esc(host(w.url))} · cada ${w.every || 60} min · ${w.last ? "revisada " + esc(fmtDate(new Date(w.last))) : "sin revisar"}${w.err ? " · error al leer" : ""}</span></a><button class="btn ghost" data-wc="${i}">Revisar ahora</button><button class="ib" data-wd="${i}" title="Dejar de vigilar">${ICON.x}</button></div>
      ${w.changed ? `<div class="wd"><div class="wdh">cambió ${esc(fmtDate(new Date(w.changed)))}</div>${(w.diff?.added || []).map(s => `<div class="wa">+ ${esc(s.slice(0, 220))}</div>`).join("")}${(w.diff?.removed || []).slice(0, 6).map(s => `<div class="wr">− ${esc(s.slice(0, 220))}</div>`).join("")}</div>` : `<div class="wd dim">Sin cambios desde que la vigilas.</div>`}</div>`).join("") || `<div class="dim" style="padding:20px 10px">No vigilas ninguna página.</div>`}</div></div>`;
    $$("[data-wd]").forEach(b => b.onclick = async () => { const ws2 = (await API.get("watches")) || []; ws2.splice(+b.dataset.wd, 1); await API.set("watches", ws2); draw(); });
    $$("[data-wc]").forEach(b => b.onclick = async () => { b.textContent = "Revisando…"; b.disabled = true; const r = await API.watchCheck(ws[+b.dataset.wc].url).catch(() => null); toast(!r || !r.ok ? "No se ha podido leer la página" : r.changed ? "¡Ha cambiado!" : "Sin cambios"); draw(); });
    if (ws.some(w => w.changed && !w.seen)) { ws.forEach(w => w.seen = true); API.set("watches", ws); }
  };
  draw();
}
async function pageMarks() {
  document.title = "Subrayados";
  let mk = (await API.get("marks")) || [];
  document.body.innerHTML = `<div class="page"><h1>subrayados</h1><p class="lead">Selecciona texto en cualquier web, clic derecho y «Subrayar». Se queda marcado cuando vuelves a la página y aparece al buscar algo que contenga.</p>
    <div class="mkbar"><input class="search-in" id="mf" placeholder="Buscar en tus subrayados"><button class="btn" id="mrev"></button><button class="btn ghost" id="mcopy">Copiar todo</button></div><div id="ml"></div></div>`;
  const due = () => mk.filter(m => clozeOf(m.text) && (!m.due || m.due <= Date.now())).length;
  const paintRev = () => { const n = due(); $("#mrev").textContent = n ? `Repasar (${n})` : "Repasar"; $("#mrev").disabled = !mk.some(m => clozeOf(m.text)); };
  $("#mrev").onclick = () => review(mk, () => { paintRev(); draw(); });
  const draw = () => {
    const f = norm($("#mf").value), groups = new Map();
    mk.forEach((m, i) => { if (f && !norm(m.text + " " + m.title + " " + m.url).includes(f)) return; if (!groups.has(m.url)) groups.set(m.url, []); groups.get(m.url).push(i); });
    const order = [...groups.entries()].sort((a, b) => Math.max(...b[1].map(i => mk[i].ts)) - Math.max(...a[1].map(i => mk[i].ts)));
    $("#ml").innerHTML = order.map(([u, ids]) => `<div class="mkg"><a class="mkh" href="${esc(u)}">${favIMG(u)}<div style="min-width:0"><b>${esc(mk[ids[0]].title || u)}</b><span>${esc(crumbs(u))} · ${esc(fmtDate(new Date(Math.max(...ids.map(i => mk[i].ts)))))}</span></div></a>
      ${ids.map(i => `<div class="mki"><p>${esc(mk[i].text)}</p><button class="ib" data-cp="${i}" title="Copiar">${ICON.copy || "⧉"}</button><button class="ib" data-del="${i}" title="Quitar">${ICON.x}</button></div>`).join("")}</div>`).join("")
      || `<div class="dim" style="padding:20px 10px">${f ? "Nada coincide." : "Aún no has subrayado nada."}</div>`;
    $$("[data-del]").forEach(b => b.onclick = async () => { mk.splice(+b.dataset.del, 1); await API.set("marks", mk); draw(); });
    $$("[data-cp]").forEach(b => b.onclick = () => copyText(mk[+b.dataset.cp].text));
  };
  $("#mf").oninput = draw; draw(); paintRev();
  if (location.hash === "#subrayados/repasar") $("#mrev").click();
  $("#mcopy").onclick = () => {
    const by = new Map(); mk.forEach(m => { if (!by.has(m.url)) by.set(m.url, { t: m.title, l: [] }); by.get(m.url).l.push(m.text); });
    const txt = [...by.entries()].map(([u, g]) => `${g.t}\n${u}\n${g.l.map(x => "  · " + x).join("\n")}`).join("\n\n");
    copyText(txt);
  };
}
async function pageDownloads() {
  document.title = "Descargas";
  document.body.innerHTML = `<div class="page"><h1>descargas</h1><p class="lead">Lo que has descargado en esta sesión de Limbo.</p><div class="list" id="dl"></div></div>`;
  const draw = async () => {
    const d = await API.downloads();
    $("#dl").innerHTML = d.map(x => `<div class="it"><span class="fav">${ICON.dl}</span><div class="tt"><b>${esc(x.name)}</b><span>${x.state === "completed" ? "completada" : x.state === "progressing" ? (x.total ? Math.round(100 * x.got / x.total) + "% de " + fmtNum(Math.round(x.total / 1024)) + " KB" : fmtNum(Math.round(x.got / 1024)) + " KB") : x.state === "cancelled" ? "cancelada" : "falló"}</span>${x.state === "progressing" && x.total ? `<div class="prog"><i style="width:${100 * x.got / x.total}%"></i></div>` : ""}</div>${x.state === "completed" ? `<button class="btn ghost" data-open="${esc(x.path)}">Abrir</button><button class="btn ghost" data-show="${esc(x.path)}">Mostrar en carpeta</button>` : ""}</div>`).join("") || `<div class="dim" style="padding:20px 10px">No hay descargas todavía.</div>`;
    $$("[data-open]").forEach(b => b.onclick = () => API.openFile(b.dataset.open));
    $$("[data-show]").forEach(b => b.onclick = () => API.showFile(b.dataset.show));
    if (d.some(x => x.state === "progressing") && location.hash === "#descargas") setTimeout(draw, 800);
  };
  draw();
}
