"use strict";
/* Fuentes de resultados. Cada una devuelve datos limpios, nunca HTML de terceros. */

const LENSES = {
  foros: { name: "Foros", q: "(site:reddit.com OR site:forocoches.com OR site:stackexchange.com OR site:quora.com OR site:mediavida.com OR site:news.ycombinator.com)" },
  code: { name: "Programación", q: "(site:stackoverflow.com OR site:github.com OR site:developer.mozilla.org OR site:docs.python.org OR site:learn.microsoft.com OR site:dev.to OR site:geeksforgeeks.org)" },
  acad: { name: "Académico", q: "(site:arxiv.org OR site:scholar.archive.org OR site:researchgate.net OR site:dialnet.unirioja.es OR site:scielo.org OR site:nature.com OR site:ncbi.nlm.nih.gov OR site:.edu)" },
  exam: { name: "Exámenes y ejercicios resueltos", q: "(site:physicsandmathstutor.com OR site:savemyexams.com OR site:qualifications.pearson.com OR site:mathsgenie.co.uk OR site:examsolutions.net OR site:emestrada.org OR site:fisicalab.com OR site:matesfacil.com OR site:vitutor.com)" },
  pdf: { name: "Documentos PDF", q: "filetype:pdf" },
  noai: { name: "Sin granjas de contenido", q: "-site:pinterest.com -site:pinterest.es -site:quora.com -site:medium.com" },
  small: { name: "Web pequeña", small: true },
};

function terms(q) {
  return norm(q.replace(/\b(site|filetype|intitle|inurl):\S+/g, " ").replace(/[()"]/g, " ").replace(/\bOR\b/g, " "))
    .split(" ").filter(w => (w.length > 2 || /\d/.test(w)) && !/^(los|las|del|que|por|para|con|una|uno|the|and|for|como|qué|cómo)$/.test(w))
    .map(w => w.replace(/(es|s)$/, ""));
}
// ¿Los resultados tienen que ver con lo buscado? (Bing a veces devuelve cosas sin relación a programas automáticos)
function relevant(list, q) {
  const t = [...new Set(terms(q))]; if (!t.length) return list.length > 0;
  const res = t.map(w => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\w{0,3}\\b"));
  const need = Math.min(2, t.length);
  const hit = list.filter(r => { const s = norm(r.title + " " + r.snip.replace(/<[^>]+>/g, " ") + " " + r.url.replace(/[\/._-]+/g, " ")); return res.filter(re => re.test(s)).length >= need; }).length;
  return list.length < 4 ? hit >= Math.ceil(list.length / 2) : hit / list.length >= 0.4;   // con pocos resultados, al menos la mitad deben tener que ver
}
function cleanSnip(s) {
  return String(s || "").replace(/\s+/g, " ").replace(/^[\s·\-–—|]+/, "").replace(/\s*(Leer más|Read more|Más información)\s*$/i, "").trim();
}
function splitDate(snip) {
  const m = snip.match(/^((?:[A-Z][a-z]{2,8}\.? \d{1,2}, \d{4})|(?:\d{1,2} (?:de )?[a-zé]{3,}\.? (?:de )?\d{4})|(?:\d+ (?:minutes?|hours?|days?|weeks?|months?) ago)|(?:hace \d+ \w+))\s*[·\-—]\s*/i);
  if (!m) return { snip, date: null };
  return { snip: snip.slice(m[0].length), date: parseLooseDate(m[1]) };
}
function boldify(el) {
  // conserva solo las negritas del buscador (palabras buscadas)
  return [...el.childNodes].map(n => n.nodeType === 3 ? esc(n.textContent) : n.nodeType !== 1 ? "" : /^(B|STRONG)$/.test(n.nodeName) ? "<b>" + esc(n.textContent) + "</b>" : boldify(n)).join("");
}

// Bing envuelve los enlaces en bing.com/ck/a?…&u=a1<base64>: se saca la dirección real
function deMobile(u) {
  try { const x = new URL(u);
    if (/^([a-z-]+\.)?m\.(wikipedia|wiktionary|wikibooks|wikiquote|wikisource|wikivoyage)\.org$/.test(x.hostname)) x.hostname = x.hostname.replace(".m.", ".").replace(/^m\./, "");
    else if (/^(m|mobile)\.(youtube|facebook|twitter|x)\.com$/.test(x.hostname)) x.hostname = "www." + x.hostname.split(".").slice(1).join(".");
    return x.href; } catch { return u; }
}
function unBing(href) {
  try {
    const u = new URL(href, "https://www.bing.com"); const v = u.searchParams.get("u");
    if (/(^|\.)bing\.com$/.test(u.hostname) && v && v.startsWith("a1")) {
      const b = v.slice(2).replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
      const real = new TextDecoder().decode(Uint8Array.from(atob(b + "==".slice(0, (4 - b.length % 4) % 4)), c => c.charCodeAt(0)));
      if (/^https?:\/\//.test(real)) return real;
    }
  } catch {}
  return href;
}

/* ---------------- Web ---------------- */
const WEB = {
  yahoo(q, page, f, alt) {
    const es = SET.region === "es" ? !alt : !!alt;
    const base = es ? "https://es.search.yahoo.com/search" : "https://search.yahoo.com/search";
    const p = new URLSearchParams({ p: q, ei: "UTF-8", b: String((page - 1) * 10 + 1), pz: "10" });
    if (f.time && f.time !== "y") p.set("btf", f.time);
    p.set("vm", SET.safe === "estricto" ? "r" : SET.safe === "desactivado" ? "i" : "p");
    return { url: base + "?" + p, parse: t => {
      const d = parseHTML(t), out = [];
      for (const a of $$("div.algo-sr, #web li div.algo", d)) {
        const link = $(".compTitle a[href]", a), h3 = $("h3", a);
        if (!link || !h3) continue;
        let title = (link.getAttribute("aria-label") || "").replace(/<[^>]+>/g, "").trim();
        if (!title) { const c = h3.cloneNode(true); $$("span.p-abs", c).forEach(x => x.remove()); title = c.textContent; }
        let href = link.getAttribute("href");
        const ru = href.match(/\/RU=([^/]+)\//); if (ru) href = decodeURIComponent(ru[1]);
        if (!/^https?:/.test(href) || /(^|\.)yahoo\.com\//.test(href.replace(/^https?:\/\//, ""))) continue;
        const p = $(".compText p", a) || $(".compText", a);
        let date = null, snip = "";
        if (p) {
          const ds = $("span.fc-smoke, span.fc-2nd", p);
          if (ds && /\d/.test(ds.textContent) && ds.textContent.length < 40) { date = parseLooseDate(ds.textContent.replace(/·/g, "")); ds.remove(); }
          snip = cleanSnip(boldify(p));
        }
        const deep = $$(".compDlink a, ul.compDlink li a", a).slice(0, 4).map(x => {
          let u = x.getAttribute("href") || ""; const m = u.match(/\/RU=([^/]+)\//); if (m) u = decodeURIComponent(m[1]);
          return { title: x.textContent.trim(), url: u };
        }).filter(x => x.title && /^https?:/.test(x.url));
        out.push({ title: title.replace(/\s+/g, " ").trim(), url: href, snip, date, deep });
      }
      const fix = $(".compText.mt-6 a, ol.searchCenterTop .compTitle a b, .dd.SpellCorrection a, .dd.AlsoTry a", d);
      return { list: out, fix: fix && /Incluye resultados|Including results|Did you mean|Quizá/i.test((fix.closest(".dd") || d.body).textContent) ? fix.textContent.trim() : "" };
    } };
  },
  ddg(q, page, f) {
    const p = new URLSearchParams({ q, kl: SET.region === "es" ? "es-es" : "wt-wt" });
    if (f.time) p.set("df", f.time);
    p.set("kp", SET.safe === "estricto" ? "1" : SET.safe === "desactivado" ? "-2" : "-1");
    if (page > 1) { p.set("s", String((page - 1) * 30 - 5)); p.set("dc", String((page - 1) * 30 - 4)); }
    return { url: "https://html.duckduckgo.com/html/?" + p, parse: t => {
      const d = parseHTML(t), out = [];
      for (const r of $$(".result", d)) {
        if (r.classList.contains("result--ad")) continue;
        const a = $("a.result__a", r); if (!a) continue;
        let href = a.getAttribute("href") || "";
        try { const u = new URL(href, "https://duckduckgo.com"); href = u.searchParams.get("uddg") || u.href; } catch {}
        if (!/^https?:/.test(href) || /duckduckgo\.com\/y\.js/.test(href)) continue;
        const s = $(".result__snippet", r);
        const { snip, date } = splitDate(cleanSnip(s ? boldify(s) : ""));
        out.push({ title: a.textContent.trim(), url: href, snip, date, deep: [] });
      }
      return { list: out };
    } };
  },
  bing(q, page, f) {
    const p = new URLSearchParams({ q, setlang: "es", first: String((page - 1) * 10 + 1) });
    if (SET.region === "es") p.set("cc", "ES");
    p.set("adlt", SET.safe === "estricto" ? "strict" : SET.safe === "desactivado" ? "off" : "moderate");
    if (f.time) p.set("filters", `ex1:"ez${{ d: 1, w: 2, m: 3, y: 5 }[f.time]}"`);
    return { url: "https://www.bing.com/search?" + p, parse: t => {
      const d = parseHTML(t), out = [];
      for (const li of $$("#b_results > li.b_algo", d)) {
        const a = $("h2 a", li); if (!a) continue;
        let href = a.getAttribute("href") || "";
        href = unBing(href);
        const cap = $(".b_caption p, .b_lineclamp2, .b_lineclamp3, .b_lineclamp4, .b_paractl", li);
        let date = null;
        if (cap) { const dt = $(".news_dt", cap); if (dt) { date = parseLooseDate(dt.textContent); dt.remove(); } }
        out.push({ title: a.textContent.trim(), url: href, snip: cleanSnip(cap ? boldify(cap).replace(/^\s*·\s*/, "") : ""), date, deep: [] });
      }
      return { list: out };
    } };
  },
};

async function webSearch(q, page = 1, f = {}) {
  let query = q;
  const lens = LENSES[f.lens];
  if (lens && lens.small) return smallWeb(q);
  if (f.exact && !/^".*"$/.test(q.trim())) query = '"' + q.trim().replace(/"/g, "") + '"';
  if (lens && lens.q) query = query + " " + lens.q;
  const attempt = async (name, cloud, alt, ms) => {
    const src = WEB[name](query, page, f, alt);
    const t = await Promise.race([net(src.url, { cloud: !!cloud, noCloud: !cloud }), sleep(ms).then(() => { throw new Error("tiempo agotado"); })]);
    const r = src.parse(t);
    // versiones móviles → normales (es.m.wikipedia.org → es.wikipedia.org) y sin repetidos
    const seenU = new Set();
    r.list = r.list.map(x => ({ ...x, url: deMobile(x.url) })).filter(x => { const k = x.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""); if (seenU.has(k)) return false; seenU.add(k); return true; });
    if (r.list.length && relevant(r.list, query)) return { ...r, via: name + (cloud ? " · nube" : "") };
    throw new Error("sin resultados útiles de " + name);
  };
  if (SET.source === "nube") {
    try { return await attempt("yahoo", true, false, 20000); } catch {}
    return attempt("bing", true, false, 20000);
  }
  // Yahoo, DuckDuckGo y Bing a la vez: gana el primero que dé resultados con sentido
  try { return await Promise.any([attempt("yahoo", false, false, 7000), sleep(250).then(() => attempt("ddg", false, false, 7000)), sleep(900).then(() => attempt("bing", false, false, 7000))]); } catch {}
  // respaldo: Yahoo internacional directo y Yahoo/Bing por la nube, también a la vez
  try { return await Promise.any([attempt("yahoo", false, true, 6000), sleep(200).then(() => attempt("yahoo", true, false, 12000)), sleep(1500).then(() => attempt("bing", true, false, 12000))]); } catch (e) { var lastErr = e.errors ? e.errors[e.errors.length - 1] : e; }
  // último recurso: artículos de Wikipedia, mejor que una página vacía
  if (page === 1) try { const w = await wikiResults(q); if (w.list.length) return w; } catch {}
  throw lastErr || new Error("sin resultados");
}
async function wikiResults(q) {
  const lang = SET.region === "es" || /[ñáéíóú¿]/i.test(q) ? "es" : "en";
  const j = await net(`https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: "query", list: "search", srsearch: q.replace(/"/g, ""), srlimit: "10", format: "json", utf8: "1", origin: "*" }), { json: true });
  const list = (j.query?.search || []).map(x => ({ title: x.title + " — Wikipedia", url: `https://${lang}.wikipedia.org/wiki/` + encodeURIComponent(x.title.replace(/ /g, "_")), snip: cleanSnip(parseHTML(x.snippet.replace(/<span class="searchmatch">(.*?)<\/span>/g, "\u0001$1\u0002")).body.textContent).split("\u0001").map((p, i) => i ? "<b>" + esc(p.split("\u0002")[0]) + "</b>" + esc(p.split("\u0002")[1] || "") : esc(p)).join("") + "…", date: null, deep: [] }));
  return { list, via: "wikipedia (respaldo)" };
}

// "Web pequeña": webs personales y sitios independientes (wiby.me)
async function smallWeb(q) {
  const j = await net("https://wiby.me/json/?q=" + encodeURIComponent(q), { json: true });
  return { list: (j || []).map(x => ({ title: (x.Title || "").trim() || host(x.URL), url: x.URL, snip: cleanSnip(esc(x.Snippet || "")), date: null, deep: [] })), via: "wiby (web pequeña)" };
}

/* ---------------- Imágenes (Bing) ---------------- */
async function imageSearch(q, page = 1, f = {}) {
  const qft = [];
  if (f.size) qft.push("+filterui:imagesize-" + f.size);
  if (f.color) qft.push("+filterui:color2-" + f.color);
  if (f.itype) qft.push("+filterui:photo-" + f.itype);
  if (f.time) qft.push("+filterui:age-lt" + { d: 1440, w: 10080, m: 43200, y: 525600 }[f.time]);
  if (f.license) qft.push("+filterui:license-" + f.license);
  const p = new URLSearchParams({ q, first: String((page - 1) * 35), count: "35", mmasync: "1", setlang: "es" });
  if (SET.region === "es") p.set("cc", "ES");
  p.set("adlt", SET.safe === "estricto" ? "strict" : SET.safe === "desactivado" ? "off" : "moderate");
  if (qft.length) p.set("qft", qft.join(""));
  const t = await net("https://www.bing.com/images/async?" + p);
  const d = parseHTML("<body>" + t + "</body>"), out = [];
  for (const a of $$("a.iusc", d)) {
    try {
      const m = JSON.parse(a.getAttribute("m"));
      const st = a.getAttribute("style") || "";
      const w = +(st.match(/width:(\d+)/) || [])[1] || 200, h = +(st.match(/height:(\d+)/) || [])[1] || 200;
      const box = a.closest(".imgpt") || a.parentElement;
      const info = box ? ($(".img_info span.nowrap", box) || {}).textContent || "" : "";
      out.push({ thumb: m.turl, full: m.murl, page: m.purl, title: (m.t || "").replace(/\s+/g, " ").trim(), desc: m.desc || "", w, h, info: info.trim() });
    } catch {}
  }
  return out;
}

/* ---------------- Vídeos (YouTube) ---------------- */
const YT_SP = { short: "EgIYAQ%3D%3D", medium: "EgIYAw%3D%3D", long: "EgIYAg%3D%3D", d: "EgIIAg%3D%3D", w: "EgIIAw%3D%3D", m: "EgIIBA%3D%3D", y: "EgIIBQ%3D%3D" };
async function videoSearch(q, f = {}) {
  let url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(q) + "&hl=es&gl=" + (SET.region === "es" ? "ES" : "US");
  const sp = YT_SP[f.dur] || YT_SP[f.time]; if (sp) url += "&sp=" + sp;
  const grab = t => t.match(/var ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s) || t.match(/ytInitialData"\]\s*=\s*(\{.*?\});/s);
  let m = grab(await net(url, { cloud: false }));
  // si YouTube pide aceptar cookies (Europa) se intenta por la nube
  if (!m) m = grab(await net(url, { cloud: true }).catch(() => ""));
  if (!m) throw new Error("YouTube no ha devuelto vídeos");
  const data = JSON.parse(m[1]), out = [];
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (o.videoRenderer) { out.push(o.videoRenderer); return; }
    for (const k in o) walk(o[k]);
  })(data);
  const txt = x => x ? (x.simpleText || (x.runs || []).map(r => r.text).join("")) : "";
  return out.map(v => ({
    id: v.videoId, url: "https://www.youtube.com/watch?v=" + v.videoId,
    title: txt(v.title), channel: txt(v.ownerText), dur: txt(v.lengthText), views: txt(v.shortViewCountText) || txt(v.viewCountText),
    ago: txt(v.publishedTimeText), live: (v.badges || []).some(b => /LIVE/.test(JSON.stringify(b))) || /directo|live/i.test(txt(v.viewCountText)) && !v.lengthText,
    thumb: "https://i.ytimg.com/vi/" + v.videoId + "/mqdefault.jpg",
    moving: v.richThumbnail?.movingThumbnailRenderer?.movingThumbnailDetails?.thumbnails?.[0]?.url || "",
    desc: (v.detailedMetadataSnippets?.[0]?.snippetText?.runs || []).map(r => r.text).join(""),
  })).filter(v => v.id);
}

/* ---------------- Noticias (Bing News + Google News) ---------------- */
async function newsSearch(q, f = {}) {
  const tag = (el, n) => (el.getElementsByTagNameNS("*", n)[0] || el.getElementsByTagName(n)[0] || {}).textContent || "";
  const bing = (async () => {
    let qft = ""; if (f.time) qft = `interval="${{ d: 7, w: 8, m: 9 }[f.time] || 9}"`;
    if (f.sort === "date") qft += (qft ? "+" : "") + 'sortbydate="1"';
    const p = new URLSearchParams({ q, format: "rss", setlang: "es" }); if (SET.region === "es") p.set("cc", "ES"); if (qft) p.set("qft", qft);
    const x = parseXML(await net("https://www.bing.com/news/search?" + p));
    return [...x.getElementsByTagName("item")].map(it => {
      let link = tag(it, "link"); try { const u = new URL(link); link = u.searchParams.get("url") || link; } catch {}
      const img = tag(it, "Image");
      return { title: tag(it, "title"), url: link, desc: tag(it, "description").replace(/\s*\.\.\.\s*$/, "…"), date: new Date(tag(it, "pubDate")), source: tag(it, "Source").replace(/ on MSN$/, "").replace(/[\s|·–-]+$/, ""), image: img ? img.replace(/^http:/, "https:") + "&w=240&h=160&c=14" : "", via: "bing" };
    });
  })().catch(() => []);
  const google = (async () => {
    const x = parseXML(await net(`https://news.google.com/rss/search?q=${encodeURIComponent(q + (f.time ? " when:" + { d: "1d", w: "7d", m: "30d" }[f.time] : ""))}&hl=es&gl=ES&ceid=ES:es`));
    return [...x.getElementsByTagName("item")].slice(0, 30).map(it => {
      const src = tag(it, "source"); let title = tag(it, "title"); if (src && title.endsWith(" - " + src)) title = title.slice(0, -(src.length + 3));
      const site = (it.getElementsByTagName("source")[0] || { getAttribute: () => "" }).getAttribute("url") || "";
      return { title, url: tag(it, "link"), site, desc: "", date: new Date(tag(it, "pubDate")), source: src.replace(/[\s|·–-]+$/, ""), image: "", via: "google" };
    });
  })().catch(() => []);
  const [a, b] = await Promise.all([bing, google]);
  // se intercalan las dos fuentes y se quitan duplicados por título
  const out = [], seen = new Set();
  for (let i = 0; i < Math.max(a.length, b.length); i++) for (const n of [a[i], b[i]]) {
    if (!n || !n.title || !n.url) continue; const k = norm(n.title).slice(0, 60); if (seen.has(k)) continue; seen.add(k); out.push(n);
  }
  if (f.sort === "date") out.sort((x, y) => y.date - x.date);
  return out;
}

/* ---------------- Wikipedia ---------------- */
const WLANG = () => SET.region === "es" ? "es" : "es";
async function wikiSearch(q, lang = WLANG()) {
  const p = new URLSearchParams({ action: "query", generator: "search", gsrsearch: q, gsrlimit: "16", prop: "pageimages|extracts|info", exintro: "1", explaintext: "1", exsentences: "2", exlimit: "max", piprop: "thumbnail", pithumbsize: "200", inprop: "url", format: "json", origin: "*" });
  const j = await net(`https://${lang}.wikipedia.org/w/api.php?` + p, { json: true, cloud: false });
  const pages = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index);
  return { list: pages.map(x => ({ title: x.title, url: x.fullurl, extract: x.extract || "", thumb: x.thumbnail?.source || "" })), total: j.query ? pages.length : 0 };
}
function similar(a, b) {
  const A = norm(a).split(" ").map(w => w.replace(/(es|s)$/, "")).filter(Boolean), B = norm(b).split(" ").map(w => w.replace(/(es|s)$/, "")).filter(Boolean);
  if (!A.length || !B.length) return 0;
  const hit = A.filter(w => B.includes(w)).length;
  return hit / Math.max(A.length, B.length);
}
async function knowledge(q) {
  try { return await knowledgeWiki(q); } catch {}
  return knowledgeDDG(q);
}
// Respaldo: respuesta instantánea de DuckDuckGo (resumen de Wikipedia)
async function knowledgeDDG(q) {
  const d = await net("https://api.duckduckgo.com/?" + new URLSearchParams({ q, format: "json", no_html: "1", skip_disambig: "1", kl: "es-es" }), { json: true, cloud: false });
  if (!d.AbstractText || similar(d.Heading || "", q) < 0.5) return null;
  return { title: d.Heading, desc: d.AbstractSource || "", text: d.AbstractText, img: d.Image ? (d.Image.startsWith("http") ? d.Image : "https://duckduckgo.com" + d.Image) : "", url: d.AbstractURL, facts: (d.Infobox?.content || []).filter(x => typeof x.value === "string" && x.value.length < 80).slice(0, 6).map(x => ({ label: x.label, value: x.value })) };
}
async function knowledgeWiki(q) {
  const clean = q.replace(/^(qu[ié]n es|qu[ée] es|qui[ée]n fue|qu[ée] son|wikipedia|definici[oó]n de)\s+/i, "").replace(/[¿?]/g, "").trim();
  if (clean.length < 2 || clean.split(" ").length > 6) return null;
  const s = await net("https://es.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", list: "search", srsearch: clean, srlimit: "3", format: "json", origin: "*" }), { json: true, cloud: false });
  const hit = (s.query?.search || []).find(h => similar(h.title.replace(/\s*\(.*\)$/, ""), clean) >= 0.6);
  if (!hit) return null;
  const sm = await net("https://es.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(hit.title.replace(/ /g, "_")), { json: true, cloud: false });
  if (!sm || sm.type === "disambiguation" || !sm.extract) return null;
  let facts = [];
  try { if (sm.wikibase_item) facts = await wikidataFacts(sm.wikibase_item); } catch {}
  return { title: sm.title, desc: sm.description || "", text: sm.extract, img: sm.originalimage?.source && sm.thumbnail ? sm.thumbnail.source.replace(/\/\d+px-/, "/640px-") : sm.thumbnail?.source || "", url: sm.content_urls?.desktop?.page, facts, item: sm.wikibase_item };
}
// Datos rápidos de Wikidata (nacimiento, capital, población, web oficial…)
const WD_PROPS = { P569: "Nacimiento", P570: "Fallecimiento", P19: "Lugar de nacimiento", P27: "Nacionalidad", P106: "Ocupación", P36: "Capital", P1082: "Población", P2046: "Superficie", P38: "Moneda", P37: "Idioma oficial", P571: "Fundación", P159: "Sede", P169: "Director ejecutivo", P112: "Fundador", P577: "Publicación", P57: "Dirección", P50: "Autor", P136: "Género", P2048: "Altura", P856: "Web oficial", P2067: "Masa", P176: "Fabricante", P178: "Desarrollador", P348: "Versión", P17: "País", P131: "Ubicación" };
async function wikidataFacts(id) {
  const j = await net(`https://www.wikidata.org/wiki/Special:EntityData/${id}.json`, { json: true, cloud: false });
  const e = j.entities?.[id]; if (!e) return [];
  const facts = [], need = new Set();
  for (const [pid, label] of Object.entries(WD_PROPS)) {
    const all = (e.claims?.[pid] || []).filter(x => x.rank !== "deprecated");
    const pref = all.filter(x => x.rank === "preferred");
    // nacionalidades: la más reciente suele ser la que interesa; si hay preferente, esa
    const c = (pref.length ? pref : pid === "P27" ? all.slice(-2) : all).slice(0, pid === "P106" || pid === "P27" ? 2 : 1);
    const vals = c.map(x => x.mainsnak?.datavalue).filter(Boolean);
    if (!vals.length) continue;
    facts.push({ pid, label, vals });
    vals.forEach(v => { if (v.type === "wikibase-entityid") need.add(v.value.id); if (v.type === "quantity" && v.value.unit !== "1") need.add(v.value.unit.split("/").pop()); });
  }
  let labels = {};
  if (need.size) {
    const l = await net("https://www.wikidata.org/w/api.php?" + new URLSearchParams({ action: "wbgetentities", ids: [...need].slice(0, 45).join("|"), props: "labels", languages: "es|en", format: "json", origin: "*" }), { json: true, cloud: false });
    for (const [k, v] of Object.entries(l.entities || {})) labels[k] = v.labels?.es?.value || v.labels?.en?.value || k;
  }
  const show = v => {
    if (v.type === "time") { const t = v.value.time.replace(/^\+/, ""); const [y, mo, da] = t.split("T")[0].split("-").map(Number); return v.value.precision >= 11 ? `${da} ${MES[mo - 1]} ${y}` : v.value.precision === 10 ? `${MES[mo - 1]} ${y}` : String(y); }
    if (v.type === "wikibase-entityid") return labels[v.value.id] || "";
    if (v.type === "quantity") { const n = Number(v.value.amount); const u = v.value.unit === "1" ? "" : (labels[v.value.unit.split("/").pop()] || ""); return n.toLocaleString("es-ES") + (u ? " " + u.replace(/^kilómetro cuadrado$/, "km²").replace(/^metro$/, "m").replace(/^kilogramo$/, "kg") : ""); }
    if (v.type === "string") return v.value;
    if (v.type === "monolingualtext") return v.value.text;
    return "";
  };
  return facts.slice(0, 7).map(f => ({ label: f.label, value: f.vals.map(show).filter(Boolean).join(", "), link: f.pid === "P856" })).filter(f => f.value);
}

/* ---------------- Sugerencias ---------------- */
async function suggest(q, market = "es-ES") {
  const j = await net("https://api.bing.com/osjson.aspx?query=" + encodeURIComponent(q) + "&market=" + market, { json: true, cloud: false });
  return (j[1] || []).slice(0, 8);
}

/* ---------------- Stack Overflow (dudas de programación) ---------------- */
const CODE_WORDS = /\b(javascript|js|typescript|python|java|kotlin|swift|c\+\+|c#|csharp|php|ruby|rust|golang|go lang|sql|mysql|postgres|sqlite|mongodb|html|css|sass|tailwind|react|vue|angular|svelte|node|nodejs|npm|yarn|pip|django|flask|fastapi|spring|dotnet|\.net|git|github|docker|kubernetes|bash|powershell|linux|ubuntu|regex|json|yaml|api|electron|webpack|vite|pandas|numpy|matplotlib|excel vba|vba|arduino|unity|godot|android|ios|flutter|dart|error|exception|undefined|null pointer|segmentation fault|stack trace|traceback|syntaxerror|typeerror|function|funci[oó]n|array|arreglo|bucle|loop|variable|clase|class|m[eé]todo|compilar|compile)\b/i;
const looksCode = q => CODE_WORDS.test(q) || /[{}();<>]|=>|::|\.\w+\(/.test(q);
async function stackAnswer(q) {
  const ask = async site => {
    const j = await net("https://api.stackexchange.com/2.3/search/advanced?" + new URLSearchParams({ order: "desc", sort: "relevance", q, accepted: "True", site, pagesize: "3", filter: "default" }), { json: true });
    const it = (j.items || []).find(x => x.accepted_answer_id && x.score >= 0);
    if (!it) return null;
    const a = await net(`https://api.stackexchange.com/2.3/answers/${it.accepted_answer_id}?` + new URLSearchParams({ site, filter: "withbody" }), { json: true });
    const ans = a.items?.[0]; if (!ans) return null;
    const t = document.createElement("textarea"); t.innerHTML = it.title;
    return { site, title: t.value, url: it.link, score: ans.score, votes: it.score, tags: it.tags || [], body: ans.body, answers: it.answer_count, date: new Date(ans.creation_date * 1000) };
  };
  const es = /[ñáéíóú¿]|\b(c[oó]mo|qu[eé]|por qu[eé]|error al|no funciona)\b/i.test(q);
  return (es ? await ask("es.stackoverflow").catch(() => null) : null) || await ask("stackoverflow");
}

/* ---------------- Lugares (OpenStreetMap · Nominatim) ---------------- */
const PLACE_CATS = /^(farmacias?|restaurantes?|bares?|cafeter[ií]as?|caf[eé]s?|hoteles?|hostales?|gasolineras?|supermercados?|hospitales?|centros? de salud|urgencias|parques?|museos?|bancos?|cajeros?|gimnasios?|colegios?|institutos?|universidades?|tiendas?|panader[ií]as?|pasteler[ií]as?|peluquer[ií]as?|barber[ií]as?|dentistas?|cl[ií]nicas?|veterinari[oa]s?|librer[ií]as?|cines?|pizzer[ií]as?|hamburgueser[ií]as?|parkings?|aparcamientos?|playas?|iglesias?|mercados?|estaciones?|helader[ií]as?|ferreter[ií]as?|discotecas?|pubs?|[oó]pticas?|polideportivos?|piscinas?|bibliotecas?|teatros?|correos|comisar[ií]as?|kebabs?|sushi|mcdonald'?s|burger king|mercadona|lidl|carrefour|zara|primark|decathlon|ikea)(?![\p{L}])/iu;
const NEAR_RE = /\s+(cerca de m[ií]|cerca de aqu[ií]|cerca|por aqu[ií]|near me|nearby)\s*$/i;
function placeQuery(q) {
  let s = q.trim().replace(/[¿?]/g, "").replace(/^(d[oó]nde (est[aá]n?|hay|queda|comer|dormir)|busco|buscar)\s+/i, "").trim();
  const near = NEAR_RE.test(s); s = s.replace(NEAR_RE, "").trim();
  const m = s.match(/^(.+?)\s+(?:en|de|del|cerca de|junto a|in|near)\s+(.+)$/i);
  if (m && PLACE_CATS.test(m[1])) return { what: m[1], where: m[2], cat: true };
  if (PLACE_CATS.test(s) && s.split(/\s+/).length <= 3) return { what: s, where: SET.city || "", cat: true, near: true };
  return { what: s, where: "", cat: false };
}
const OSM_TYPE = { pharmacy: "Farmacia", restaurant: "Restaurante", cafe: "Cafetería", bar: "Bar", pub: "Pub", fast_food: "Comida rápida", ice_cream: "Heladería", hotel: "Hotel", hostel: "Albergue", guest_house: "Pensión", fuel: "Gasolinera", supermarket: "Supermercado", convenience: "Tienda", hospital: "Hospital", clinic: "Clínica", doctors: "Consulta médica", dentist: "Dentista", veterinary: "Veterinario", school: "Colegio", university: "Universidad", college: "Instituto", park: "Parque", museum: "Museo", bank: "Banco", atm: "Cajero", cinema: "Cine", theatre: "Teatro", library: "Biblioteca", place_of_worship: "Templo", cathedral: "Catedral", church: "Iglesia", city: "Ciudad", town: "Pueblo", village: "Pueblo", hamlet: "Aldea", suburb: "Barrio", neighbourhood: "Barrio", administrative: "Zona", attraction: "Atracción turística", viewpoint: "Mirador", parking: "Aparcamiento", bakery: "Panadería", hairdresser: "Peluquería", station: "Estación", bus_station: "Estación de autobuses", bus_stop: "Parada de autobús", fitness_centre: "Gimnasio", sports_centre: "Polideportivo", swimming_pool: "Piscina", beach: "Playa", marketplace: "Mercado", post_office: "Correos", police: "Policía", optician: "Óptica", books: "Librería", clothes: "Ropa", nightclub: "Discoteca", castle: "Castillo", monument: "Monumento", stadium: "Estadio", mall: "Centro comercial", department_store: "Grandes almacenes", hardware: "Ferretería", pastry: "Pastelería", residential: "Calle", primary: "Calle", secondary: "Calle", tertiary: "Calle", pedestrian: "Calle peatonal", house: "Dirección", yes: "Edificio" };
function osmAddr(a = {}) {
  const street = [a.road || a.pedestrian || a.square || a.footway, a.house_number].filter(Boolean).join(", ");
  return [street, a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.municipality].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join(" · ");
}
// OpenStreetMap pide como mucho una petición por segundo: cola + caché
let nomQ = Promise.resolve(), nomLast = 0;
const nomCache = new Map();
function nominatim(params) {
  const p = new URLSearchParams({ format: "jsonv2", addressdetails: "1", extratags: "1", "accept-language": "es", ...params }), key = p.toString();
  if (nomCache.has(key)) return nomCache.get(key);
  const job = nomQ.then(async () => {
    const w = nomLast + 1050 - Date.now(); if (w > 0) await sleep(w);
    // la política de OpenStreetMap pide que la aplicación se identifique
    try { return await net("https://nominatim.openstreetmap.org/search?" + p, { json: true, noCloud: true, headers: { "User-Agent": "Limbo (navegador personal; https://github.com/EternalKronos/limbo)" } }); }
    finally { nomLast = Date.now(); }
  });
  nomQ = job.catch(() => {});
  nomCache.set(key, job); job.catch(() => nomCache.delete(key)); setTimeout(() => nomCache.delete(key), 15 * 60e3);
  return job;
}
const kmBetween = (a, b) => { const R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
function fromNominatim(x) {
  const t = x.extratags || {}, lat = +x.lat, lon = +x.lon;
  const label = OSM_TYPE[t.building === "cathedral" ? "cathedral" : x.type] || OSM_TYPE[x.category] || (x.type || "").replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
  return { name: x.name || label || (x.display_name || "").split(",")[0], type: label, addr: osmAddr(x.address) || (x.display_name || "").split(",").slice(0, 3).join(","), lat, lon,
    hours: t.opening_hours || "", phone: t.phone || t["contact:phone"] || "", web: t.website || t["contact:website"] || "", wiki: t.wikipedia || "", cuisine: t.cuisine || "",
    osm: `https://www.openstreetmap.org/${x.osm_type}/${x.osm_id}`, bbox: (x.boundingbox || []).map(Number) };
}
// Photon (Komoot): buscador de lugares sobre OpenStreetMap, de respaldo
async function photon(q, { limit = 20, bbox, near } = {}) {
  const p = new URLSearchParams({ q, limit: String(limit) });
  if (bbox) p.set("bbox", bbox.join(","));
  if (near) { p.set("lat", near.lat); p.set("lon", near.lon); }
  const j = await net("https://photon.komoot.io/api/?" + p, { json: true, noCloud: true });
  return (j.features || []).map(f => {
    const pr = f.properties || {}, [lon, lat] = f.geometry?.coordinates || [];
    const label = OSM_TYPE[pr.osm_value] || (pr.osm_value || "").replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
    const e = pr.extent; // [oeste, norte, este, sur]
    return { name: pr.name || label, type: label, addr: [[pr.street, pr.housenumber].filter(Boolean).join(", "), pr.district || pr.locality, pr.city || pr.county].filter(Boolean).join(" · "), lat: +lat, lon: +lon,
      hours: "", phone: "", web: "", wiki: "", cuisine: "", osm: `https://www.openstreetmap.org/${{ N: "node", W: "way", R: "relation" }[pr.osm_type] || "node"}/${pr.osm_id}`, bbox: e ? [e[3], e[1], e[0], e[2]] : [] };
  }).filter(x => isFinite(x.lat) && isFinite(x.lon));
}
async function placeSearch(q, limit = 20) {
  const pq = placeQuery(q);
  const cc = SET.region === "es" ? { countrycodes: "es" } : {};
  let center = null, list = null, via = "OpenStreetMap";
  try {
    if (pq.cat && pq.where) {
      let g = await nominatim({ q: pq.where, limit: "1", featureType: "settlement", ...cc }).catch(() => []);
      if (!g.length) g = await nominatim({ q: pq.where, limit: "1", ...cc });
      if (g[0]) {
        const b = g[0].boundingbox.map(Number); // [sur, norte, oeste, este]
        center = { lat: +g[0].lat, lon: +g[0].lon, name: g[0].name || pq.where, bbox: [b[2], b[0], b[3], b[1]] };
        // primero cerca del centro (unos 2,5 km); si hay pocos, todo el término municipal
        const d = 0.025, near = `${center.lon - d * 1.25},${center.lat + d},${center.lon + d * 1.25},${center.lat - d}`;
        list = await nominatim({ q: pq.what, limit: String(limit), viewbox: near, bounded: "1" }).catch(() => []);
        if (list.length < 6) { const more = await nominatim({ q: pq.what, limit: String(limit), viewbox: `${b[2]},${b[1]},${b[3]},${b[0]}`, bounded: "1" }).catch(() => []); list = list.concat(more); }
      }
    }
    if (!list) list = await nominatim({ q: pq.what + (pq.where && !pq.cat ? " " + pq.where : ""), limit: String(limit), ...(pq.cat ? cc : {}) });
    list = list.map(fromNominatim);
  } catch (e) {
    // si Nominatim no responde, Photon
    via = "Photon · OpenStreetMap";
    if (pq.cat && pq.where && !center) { const g = (await photon(pq.where, { limit: 1 }).catch(() => []))[0]; if (g) center = { lat: g.lat, lon: g.lon, name: g.name, bbox: g.bbox.length === 4 ? [g.bbox[2], g.bbox[0], g.bbox[3], g.bbox[1]] : null }; }
    list = await photon(pq.cat ? pq.what : q, { limit, bbox: center?.bbox || undefined, near: center || undefined });
  }
  const out = list.map(x => ({ ...x, dist: center ? kmBetween(center, x) : null }))
    .filter((x, i, l) => l.findIndex(y => y.name === x.name && Math.abs(y.lat - x.lat) < 1e-4) === i);
  if (center) out.sort((a, b) => a.dist - b.dist);
  return { list: out, center, pq, via };
}
// ¿Está abierto ahora? (formato opening_hours de OpenStreetMap, casos comunes)
function openNow(oh, d = new Date()) {
  if (!oh) return null; if (/24\/7/.test(oh)) return true;
  const D = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"], today = D[d.getDay()], mins = d.getHours() * 60 + d.getMinutes();
  let res = null, parsed = false;
  for (const rule of oh.split(";").map(x => x.trim()).filter(Boolean)) {
    if (/^PH\b/.test(rule)) continue;
    const m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?\s*)+)\s+(.+)$/);
    let days, times;
    if (m) { days = m[1].replace(/\s/g, ""); times = m[2]; } else if (/^\d\d:\d\d/.test(rule)) { days = "Mo-Su"; times = rule; } else return null;
    parsed = true;
    const inDays = days.split(",").filter(Boolean).some(part => { const [a, b] = part.split("-"); if (!b) return a === today; const i = D.indexOf(a), j = D.indexOf(b), t = D.indexOf(today); return i <= j ? t >= i && t <= j : t >= i || t <= j; });
    if (!inDays) continue;
    if (/\b(off|closed)\b/.test(times)) { res = false; continue; }
    res = times.split(",").some(r => { const x = r.match(/(\d\d):(\d\d)\s*-\s*(\d\d):(\d\d)/); if (!x) return false; const s = +x[1] * 60 + +x[2], e = +x[3] * 60 + +x[4]; return e > s ? mins >= s && mins < e : mins >= s || mins < e; });
  }
  return parsed ? !!res : null;
}
const ohES = oh => oh.replace(/\bMo\b/g, "L").replace(/\bTu\b/g, "M").replace(/\bWe\b/g, "X").replace(/\bTh\b/g, "J").replace(/\bFr\b/g, "V").replace(/\bSa\b/g, "S").replace(/\bSu\b/g, "D").replace(/\bPH\b/g, "festivos").replace(/\boff\b/g, "cerrado").replace(/24\/7/, "24 h todos los días").replace(/;\s*/g, " · ");

/* ---------------- Académico (OpenAlex: artículos científicos) ---------------- */
async function scholarSearch(q, page = 1, f = {}) {
  const p = new URLSearchParams({ per_page: "20", page: String(page), select: "id,display_name,publication_year,cited_by_count,authorships,primary_location,open_access,doi,abstract_inverted_index,type" });
  const flt = [];
  // por relevancia se busca en todo; si se ordena por citas o fecha, solo en título y resumen (si no, salen artículos famosos sin relación)
  if (f.sort === "cites" || f.sort === "date") { flt.push("title_and_abstract.search:" + q.replace(/[,:|]/g, " ")); p.set("sort", f.sort === "cites" ? "cited_by_count:desc" : "publication_date:desc"); }
  else p.set("search", q);
  if (f.oa) flt.push("is_oa:true"); if (f.since) flt.push("publication_year:>" + (+f.since - 1)); if (flt.length) p.set("filter", flt.join(","));
  const j = await net("https://api.openalex.org/works?" + p, { json: true });
  const abs = inv => { if (!inv) return ""; const w = []; for (const [k, pos] of Object.entries(inv)) for (const i of pos) w[i] = k; return w.filter(Boolean).join(" "); };
  return { total: j.meta?.count || 0, list: (j.results || []).map(w => {
    const loc = w.primary_location || {}, src = loc.source || {};
    return { title: (w.display_name || "").replace(/<[^>]+>/g, "").replace(/\$\$?([^$]+)\$\$?/g, "$1").replace(/\s+/g, " ").trim(), year: w.publication_year, cites: w.cited_by_count || 0, type: w.type,
      authors: (w.authorships || []).map(a => a.author?.display_name).filter(Boolean), venue: src.display_name || "",
      url: w.doi || loc.landing_page_url || w.id, doi: (w.doi || "").replace(/^https?:\/\/doi\.org\//, ""), pdf: w.open_access?.oa_url || "", oa: !!w.open_access?.is_oa, abstract: abs(w.abstract_inverted_index) };
  }) };
}
// Cita en formato APA (7.ª ed.) a partir de los datos del artículo
function apaPaper(x) {
  const ini = n => { const p = n.trim().split(/\s+/); const last = p.pop(); return last + (p.length ? ", " + p.map(s => s[0] + ".").join(" ") : ""); };
  const au = x.authors.slice(0, 20).map(ini), list = au.length <= 1 ? au.join("") : au.length === 2 ? au.join(", & ") : au.slice(0, -1).join(", ") + ", & " + au.at(-1);
  return `${list}${list ? " " : ""}(${x.year || "s. f."}). ${x.title}.${x.venue ? " " + x.venue + "." : ""}${x.doi ? " https://doi.org/" + x.doi : x.url ? " " + x.url : ""}`;
}

/* ---------------- Libros (Open Library) ---------------- */
async function bookSearch(q, page = 1, f = {}) {
  const p = new URLSearchParams({ q: q + (f.blang ? " language:" + f.blang : ""), page: String(page), limit: "24", fields: "key,title,subtitle,author_name,first_publish_year,cover_i,edition_count,ebook_access,ia,number_of_pages_median,subject" });
  if (f.free) p.set("has_fulltext", "true");
  const j = await net("https://openlibrary.org/search.json?" + p, { json: true });
  return { total: j.numFound || 0, list: (j.docs || []).map(b => ({ title: b.title + (b.subtitle ? ": " + b.subtitle : ""), authors: b.author_name || [], year: b.first_publish_year, editions: b.edition_count || 0, pages: b.number_of_pages_median || 0,
    cover: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg` : "", url: "https://openlibrary.org" + b.key, access: b.ebook_access || "no_ebook", ia: (b.ia || [])[0] || "", subjects: (b.subject || []).slice(0, 3) })) };
}
