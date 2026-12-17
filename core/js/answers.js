"use strict";
/* Respuestas instantáneas: se muestran encima de los resultados cuando la búsqueda lo pide. */

const card = (lbl, body, right = "") => `<div class="ans"><div class="lbl"><span>${lbl}</span>${right}</div>${body}</div>`;
const num = s => { s = String(s).trim().replace(/\s/g, ""); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(",", "."); return parseFloat(s); };
const fmt = (n, d = 10) => { if (!isFinite(n)) return String(n); const a = Math.abs(n); if (a !== 0 && (a >= 1e15 || a < 1e-6)) return n.toExponential(6).replace(/\.?0+e/, "e").replace(".", ","); return Number(n.toPrecision(d)).toLocaleString("es-ES", { maximumFractionDigits: 10 }); };

/* ---------- calculadora ---------- */
function calc(expr) {
  let s = expr.toLowerCase().replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/\s+/g, "")
    .replace(/raiz(cuadrada)?(de)?/g, "sqrt").replace(/\bmod\b/g, "%").replace(/(\d),(\d)/g, "$1.$2").replace(/\*\*/g, "^");
  const tk = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[\d.]/.test(c)) { let j = i; while (j < s.length && /[\d.e]/.test(s[j]) && !(s[j] === "e" && !/[\d+-]/.test(s[j + 1] || ""))) { if (s[j] === "e" && /[+-]/.test(s[j + 1])) j++; j++; } tk.push({ n: parseFloat(s.slice(i, j)) }); i = j; continue; }
    if (/[a-z]/.test(c)) { let j = i; while (j < s.length && /[a-z]/.test(s[j])) j++; tk.push({ f: s.slice(i, j) }); i = j; continue; }
    if ("+-*/^%()!".includes(c)) { tk.push({ o: c }); i++; continue; }
    throw new Error("símbolo no válido");
  }
  let p = 0;
  const peek = () => tk[p], eat = o => { if (tk[p] && tk[p].o === o) { p++; return true; } return false; };
  const FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, sen: Math.sin, asin: Math.asin, acos: Math.acos, atan: Math.atan, log: Math.log10, ln: Math.log, abs: Math.abs, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil, redondear: Math.round, cbrt: Math.cbrt };
  const CONST = { pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, tau: 2 * Math.PI };
  const fact = n => { if (n < 0 || n > 170 || n % 1) throw new Error("factorial"); let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; };
  function prim() {
    const t = peek(); if (!t) throw new Error("incompleto");
    if (t.n !== undefined) { p++; return t.n; }
    if (t.f) { p++; if (t.f in CONST) return CONST[t.f]; if (t.f in FN) { const v = eat("(") ? (() => { const x = add(); if (!eat(")")) throw new Error(")"); return x; })() : unary(); return FN[t.f](v); } throw new Error("función desconocida"); }
    if (eat("(")) { const v = add(); if (!eat(")")) throw new Error(")"); return v; }
    throw new Error("inesperado");
  }
  function post() { let v = prim(); for (;;) { if (eat("!")) v = fact(v); else if (peek() && peek().o === "%" && !(tk[p + 1] && (tk[p + 1].n !== undefined || tk[p + 1].f || tk[p + 1].o === "("))) { p++; v = v / 100; } else break; } return v; }
  function pow() { const b = post(); if (eat("^")) return Math.pow(b, unary()); return b; }
  function unary() { if (eat("-")) return -unary(); if (eat("+")) return unary(); return pow(); }
  function mul() { let v = unary(); for (;;) { if (eat("*")) v *= unary(); else if (eat("/")) v /= unary(); else if (eat("%")) v %= unary(); else if (peek() && (peek().n !== undefined || peek().f || peek().o === "(")) v *= unary(); else return v; } }
  function add() { let v = mul(); for (;;) { if (eat("+")) v += mul(); else if (eat("-")) v -= mul(); else return v; } }
  const r = add(); if (p < tk.length) throw new Error("sobra algo"); return r;
}
const looksMath = q => {
  const s = q.replace(/^(calcula(r)?|cu[aá]nto es|resultado de)\s+/i, "").trim();
  if (!/\d/.test(s) && !/^(pi|π)$/i.test(s)) return null;
  if (!/^[\d\s.,+\-*/^%()×÷π√!e]+$|^.*\b(sqrt|raiz|sin|cos|tan|sen|log|ln|abs|pi)\b.*$/i.test(s)) return null;
  if (!/[+\-*/^%×÷√!]|\b(sqrt|raiz|sin|cos|tan|sen|log|ln|abs)\b/i.test(s.replace(/^-/, ""))) return null;
  if (/^\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?$/.test(s)) return null; // fechas
  try { const v = calc(s); return isFinite(v) ? { s, v } : null; } catch { return null; }
};

/* ---------- unidades ---------- */
const UNITS = {
  longitud: { m: 1, metro: 1, km: 1e3, kilometro: 1e3, cm: .01, centimetro: .01, mm: .001, milimetro: .001, um: 1e-6, micra: 1e-6, nm: 1e-9, nanometro: 1e-9, mi: 1609.344, milla: 1609.344, mile: 1609.344, yd: .9144, yarda: .9144, ft: .3048, pie: .3048, foot: .3048, feet: .3048, in: .0254, pulgada: .0254, inch: .0254, "milla nautica": 1852, nmi: 1852, "ano luz": 9.4607304725808e15, "light year": 9.4607304725808e15, ua: 1.495978707e11, au: 1.495978707e11, parsec: 3.0857e16, dm: .1, hm: 100, dam: 10 },
  masa: { kg: 1, kilo: 1, kilogramo: 1, g: .001, gramo: .001, mg: 1e-6, miligramo: 1e-6, t: 1e3, tonelada: 1e3, lb: .45359237, libra: .45359237, pound: .45359237, oz: .028349523125, onza: .028349523125, ounce: .028349523125, st: 6.35029318, stone: 6.35029318, quilate: 2e-4, ct: 2e-4, arroba: 11.5 },
  volumen: { l: 1, litro: 1, ml: .001, mililitro: .001, cl: .01, centilitro: .01, dl: .1, decilitro: .1, m3: 1e3, "metro cubico": 1e3, cm3: .001, gal: 3.785411784, galon: 3.785411784, gallon: 3.785411784, pinta: .473176473, pint: .473176473, taza: .2365882365, cup: .2365882365, "onza liquida": .0295735295625, floz: .0295735295625, cucharada: .0147867648, cucharadita: .00492892159 },
  superficie: { m2: 1, "metro cuadrado": 1, km2: 1e6, "kilometro cuadrado": 1e6, cm2: 1e-4, ha: 1e4, hectarea: 1e4, acre: 4046.8564224, ft2: .09290304, "pie cuadrado": .09290304, mi2: 2589988.110336, "milla cuadrada": 2589988.110336, area: 100, fanega: 6439.56 },
  velocidad: { "m/s": 1, mps: 1, "km/h": 1 / 3.6, kmh: 1 / 3.6, kph: 1 / 3.6, mph: .44704, "millas por hora": .44704, nudo: .514444, knot: .514444, kt: .514444, mach: 343, "kilometro por hora": 1 / 3.6 },
  tiempo: { s: 1, seg: 1, segundo: 1, second: 1, ms: .001, milisegundo: .001, min: 60, minuto: 60, minute: 60, h: 3600, hora: 3600, hour: 3600, dia: 86400, day: 86400, semana: 604800, week: 604800, mes: 2629800, month: 2629800, ano: 31557600, year: 31557600, siglo: 3155760000, decada: 315576000 },
  datos: { bit: .125, byte: 1, B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, PB: 1e15, KiB: 1024, MiB: 1048576, GiB: 1073741824, TiB: 1099511627776, kb: 125, Mb: 125e3, Gb: 125e6, megabyte: 1e6, gigabyte: 1e9, terabyte: 1e12, kilobyte: 1e3 },
  energía: { j: 1, julio: 1, joule: 1, kj: 1e3, cal: 4.184, caloria: 4.184, kcal: 4184, kilocaloria: 4184, wh: 3600, kwh: 3.6e6, ev: 1.602176634e-19, btu: 1055.06 },
  presión: { pa: 1, pascal: 1, kpa: 1e3, hpa: 100, bar: 1e5, mbar: 100, atm: 101325, atmosfera: 101325, psi: 6894.757, mmhg: 133.322, torr: 133.322 },
  potencia: { w: 1, vatio: 1, watt: 1, kw: 1e3, kilovatio: 1e3, mw: 1e6, cv: 735.49875, caballo: 735.49875, hp: 745.699872 },
  ángulo: { grado: Math.PI / 180, deg: Math.PI / 180, rad: 1, radian: 1, grad: Math.PI / 200, vuelta: 2 * Math.PI },
};
const TEMPS = { c: "C", celsius: "C", centigrado: "C", "°c": "C", f: "F", fahrenheit: "F", "°f": "F", k: "K", kelvin: "K" };
function unitKey(raw) {
  let u = raw.trim().replace(/\.$/, "").replace(/²/g, "2").replace(/³/g, "3").replace(/µ/g, "u");
  if (/^(bit|B|kB|KB|MB|GB|TB|PB|KiB|MiB|GiB|TiB|kb|Mb|Gb)s?$/.test(u)) { u = u.replace(/s$/, "").replace(/^bits?$/, "bit"); for (const [dim, t] of Object.entries(UNITS)) if (u in t && dim === "datos") return { dim, k: u }; }
  let n = norm(u.replace(/\//g, " por ")).replace(/ por /g, "/");
  n = n.replace(/ por /g, "/");
  if (TEMPS[n] || TEMPS[n.replace(/^grados? /, "")]) return { dim: "temp", k: TEMPS[n] || TEMPS[n.replace(/^grados? /, "")] };
  const cands = [n, n.replace(/es$/, ""), n.replace(/s$/, ""), n.replace(/s\b/g, ""), n.replace(/es\b/g, "").replace(/s\b/g, ""), n.replace(/^anos?/, "ano")];
  for (const c of cands) for (const [dim, t] of Object.entries(UNITS)) if (c in t) return { dim, k: c };
  return null;
}
function convTemp(v, a, b) { const c = a === "C" ? v : a === "F" ? (v - 32) * 5 / 9 : v - 273.15; return b === "C" ? c : b === "F" ? c * 9 / 5 + 32 : c + 273.15; }
const unitRe = /^(?:convertir\s+|pasar\s+)?(-?[\d.,]+)\s*([a-zA-Zµ°²³/ áéíóúñ]+?)\s+(?:a|en|to|in|=)\s+([a-zA-Zµ°²³/ áéíóúñ]+)$/i;

/* ---------- divisas ---------- */
const CUR = { usd: "USD", dolar: "USD", dolares: "USD", "$": "USD", eur: "EUR", euro: "EUR", euros: "EUR", "€": "EUR", gbp: "GBP", libra: "GBP", libras: "GBP", "libra esterlina": "GBP", "libras esterlinas": "GBP", "£": "GBP", jpy: "JPY", yen: "JPY", yenes: "JPY", "¥": "JPY", chf: "CHF", "franco suizo": "CHF", "francos suizos": "CHF", mxn: "MXN", "peso mexicano": "MXN", "pesos mexicanos": "MXN", brl: "BRL", real: "BRL", reales: "BRL", cny: "CNY", yuan: "CNY", yuanes: "CNY", cad: "CAD", "dolar canadiense": "CAD", aud: "AUD", "dolar australiano": "AUD", sek: "SEK", nok: "NOK", dkk: "DKK", pln: "PLN", zloty: "PLN", czk: "CZK", huf: "HUF", try: "TRY", "lira turca": "TRY", inr: "INR", rupia: "INR", rupias: "INR", krw: "KRW", won: "KRW", ars: "ARS", "peso argentino": "ARS", clp: "CLP", cop: "COP", hkd: "HKD", sgd: "SGD", nzd: "NZD", zar: "ZAR", rand: "ZAR", ils: "ILS", thb: "THB", isk: "ISK", ron: "RON", bgn: "BGN", idr: "IDR", php: "PHP", myr: "MYR" };
const curKey = s => CUR[norm(s)] || CUR[s.trim().toLowerCase()] || null;
const curRe = /^(?:cambio\s+(?:de\s+)?)?(-?[\d.,]+)?\s*([a-zA-Z€$£¥ áéíóúñ]+?)\s+(?:a|en|to|=|vs)\s+([a-zA-Z€$£¥ áéíóúñ]+)$/i;

/* ---------- tiempo (meteorología) ---------- */
const WMO = { 0: ["Despejado", "☀︎"], 1: ["Mayormente despejado", "☀︎"], 2: ["Parcialmente nublado", "⛅︎"], 3: ["Nublado", "☁︎"], 45: ["Niebla", "≋"], 48: ["Niebla helada", "≋"], 51: ["Llovizna débil", "☂︎"], 53: ["Llovizna", "☂︎"], 55: ["Llovizna intensa", "☂︎"], 56: ["Llovizna helada", "☂︎"], 57: ["Llovizna helada", "☂︎"], 61: ["Lluvia débil", "☂︎"], 63: ["Lluvia", "☂︎"], 65: ["Lluvia fuerte", "☂︎"], 66: ["Lluvia helada", "☂︎"], 67: ["Lluvia helada", "☂︎"], 71: ["Nieve débil", "❄︎"], 73: ["Nieve", "❄︎"], 75: ["Nieve fuerte", "❄︎"], 77: ["Granizo fino", "❄︎"], 80: ["Chubascos", "☂︎"], 81: ["Chubascos", "☂︎"], 82: ["Chubascos fuertes", "☂︎"], 85: ["Chubascos de nieve", "❄︎"], 86: ["Chubascos de nieve", "❄︎"], 95: ["Tormenta", "ϟ"], 96: ["Tormenta con granizo", "ϟ"], 99: ["Tormenta con granizo", "ϟ"] };
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
async function geocode(name) {
  const j = await net("https://geocoding-api.open-meteo.com/v1/search?" + new URLSearchParams({ name, count: "1", language: "es", format: "json" }), { json: true, cloud: false });
  const r = j.results?.[0]; if (!r) throw new Error("No encuentro «" + name + "»");
  return { name: r.name, lat: r.latitude, lon: r.longitude, tz: r.timezone, where: [r.admin1, r.country].filter(Boolean).join(", "), cc: r.country_code };
}

/* ---------- traductor ---------- */
const LANGS = { ingles: "en", english: "en", frances: "fr", aleman: "de", italiano: "it", portugues: "pt", espanol: "es", castellano: "es", catalan: "ca", gallego: "gl", euskera: "eu", vasco: "eu", chino: "zh-CN", japones: "ja", coreano: "ko", ruso: "ru", arabe: "ar", holandes: "nl", neerlandes: "nl", sueco: "sv", noruego: "no", danes: "da", polaco: "pl", griego: "el", turco: "tr", hindi: "hi", latin: "la", rumano: "ro", ucraniano: "uk", checo: "cs", finlandes: "fi", hebreo: "he" };
const LNAME = Object.fromEntries(Object.entries({ en: "inglés", fr: "francés", de: "alemán", it: "italiano", pt: "portugués", es: "español", ca: "catalán", gl: "gallego", eu: "euskera", "zh-CN": "chino", ja: "japonés", ko: "coreano", ru: "ruso", ar: "árabe", nl: "neerlandés", sv: "sueco", no: "noruego", da: "danés", pl: "polaco", el: "griego", tr: "turco", hi: "hindi", la: "latín", ro: "rumano", uk: "ucraniano", cs: "checo", fi: "finés", he: "hebreo" }));
async function translate(text, to, from) {
  from = from || (to === "es" ? "en" : "es");
  const j = await net("https://api.mymemory.translated.net/get?" + new URLSearchParams({ q: text, langpair: from + "|" + to }), { json: true, cloud: false });
  let t = j.responseData?.translatedText || "";
  if (/MYMEMORY WARNING|INVALID/i.test(t)) throw new Error("El traductor gratuito ha llegado a su límite por hoy");
  return t.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

/* ---------- diccionario (Wikcionario en español) ---------- */
async function define(word) {
  const j = await net("https://es.wiktionary.org/w/api.php?" + new URLSearchParams({ action: "parse", page: word.toLowerCase(), prop: "wikitext", format: "json", formatversion: "2", redirects: "1", origin: "*" }), { json: true, cloud: false });
  const wt = j.parse?.wikitext || ""; if (!wt) return null;
  const sec = (wt.split(/==\s*\{\{lengua\|es\}\}\s*==/)[1] || "").split(/\n==\s*\{\{lengua\|/)[0];
  if (!sec) return null;
  const clean = s => s.replace(/\{\{(?:plm|l|l\+|csem|uso|ámbito|ambito|sinónimo|sinónimos|antónimo|antónimos|hipónimo|hiperónimo|relacionado|ejemplo|impropia|f\.v|f\.adj2|f\.s\.p|forma)[^}]*\}\}/gi, m => {
      const parts = m.slice(2, -2).split("|"); const name = parts[0].trim().toLowerCase();
      if (/^(plm|l|l\+)$/.test(name)) return parts.slice(name === "l" || name === "l+" ? 2 : 1).filter(p => !p.includes("=")).pop() || "";
      if (name === "impropia") return parts.slice(1).join(" ");
      return "";
    }).replace(/\{\{[^}]*\}\}/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/'''?/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  const defs = []; let pos = "";
  for (const line of sec.split("\n")) {
    const h = line.match(/^===+\s*\{\{([^|}]+)/); if (h) pos = h[1].replace(/ de$/, "");
    const m = line.match(/^;\d+[^:]*:\s*(.+)$/);
    if (m) { const d = clean(m[1]); if (d.length > 2) defs.push({ pos, d }); }
    if (defs.length >= 8) break;
  }
  return defs.length ? defs : null;
}

/* ---------- utilidades varias ---------- */
function password(len = 18, sym = true) {
  const sets = "abcdefghijkmnopqrstuvwxyz" + "ABCDEFGHJKLMNPQRSTUVWXYZ" + "23456789" + (sym ? "!@#$%&*?-_=+" : "");
  const a = new Uint32Array(len); crypto.getRandomValues(a);
  return [...a].map(x => sets[x % sets.length]).join("");
}
const rnd = (a, b) => { const r = new Uint32Array(1); crypto.getRandomValues(r); return a + (r[0] % (b - a + 1)); };
function hexToRgb(h) { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbToHsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]; }
function lum([r, g, b]) { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }
const contrast = (a, b) => { const x = lum(a), y = lum(b); return ((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2).replace(".", ","); };
const HOLIDAYS = { navidad: [12, 25], nochebuena: [12, 24], nochevieja: [12, 31], "ano nuevo": [1, 1], reyes: [1, 6], "san valentin": [2, 14], halloween: [10, 31], "dia de la hispanidad": [10, 12], verano: [6, 21], invierno: [12, 21], primavera: [3, 20], otono: [9, 22] };
function nextDate(m, d) { const now = new Date(); let t = new Date(now.getFullYear(), m - 1, d); if (t < new Date(now.getFullYear(), now.getMonth(), now.getDate())) t = new Date(now.getFullYear() + 1, m - 1, d); return t; }
let timerState = null;
function beep() { try { const c = new AudioContext(); [0, .35, .7].forEach(t => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(.18, c.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + t + .3); o.start(c.currentTime + t); o.stop(c.currentTime + t + .32); }); } catch {} }
const COINS = { bitcoin: "bitcoin", btc: "bitcoin", ethereum: "ethereum", eth: "ethereum", ether: "ethereum", solana: "solana", sol: "solana", dogecoin: "dogecoin", doge: "dogecoin", cardano: "cardano", ada: "cardano", xrp: "ripple", ripple: "ripple", litecoin: "litecoin", ltc: "litecoin", bnb: "binancecoin", polkadot: "polkadot", dot: "polkadot", tether: "tether", usdt: "tether", monero: "monero", xmr: "monero", tron: "tron", trx: "tron", toncoin: "the-open-network", ton: "the-open-network", avalanche: "avalanche-2", avax: "avalanche-2", chainlink: "chainlink", link: "chainlink", shiba: "shiba-inu", pepe: "pepe" };
const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.";

/* =========================================================
   Lista de respuestas. test() devuelve datos si la búsqueda encaja; run() pinta la tarjeta.
   ========================================================= */
const ANSWERS = [
  { id: "calc", test: q => looksMath(q), run: (m, el) => {
    el.innerHTML = card("calculadora", `<div class="row" style="margin-top:0"><input id="cx" value="${esc(m.s)}" style="flex:1;font:16px var(--mono)" spellcheck="false"></div><div class="big" id="cr" style="margin-top:14px">= ${fmt(m.v)}</div><div class="sm" id="ce"></div>`, `<button class="copy" id="cc">copiar</button>`);
    const upd = () => { try { const v = calc($("#cx", el).value); $("#cr", el).textContent = "= " + fmt(v); $("#ce", el).textContent = ""; } catch { $("#ce", el).textContent = "Expresión incompleta"; } };
    $("#cx", el).oninput = upd; $("#cc", el).onclick = () => copyText($("#cr", el).textContent.replace("= ", ""));
  } },

  { id: "units", test: q => {
    const m = q.trim().match(unitRe); if (!m) return null;
    const a = unitKey(m[2]), b = unitKey(m[3]); if (!a || !b || a.dim !== b.dim) return null;
    return { v: num(m[1]), a, b, ra: m[2].trim(), rb: m[3].trim() };
  }, run: (m, el) => {
    const dim = m.a.dim, list = dim === "temp" ? ["C", "F", "K"] : Object.keys(UNITS[dim]);
    const conv = (v, a, b) => dim === "temp" ? convTemp(v, a, b) : v * UNITS[dim][a] / UNITS[dim][b];
    const opts = sel => list.map(u => `<option ${u === sel ? "selected" : ""} value="${esc(u)}">${esc(dim === "temp" ? "°" + u : u)}</option>`).join("");
    el.innerHTML = card("conversor · " + (dim === "temp" ? "temperatura" : dim), `<div class="big" id="ur"></div>
      <div class="row"><input id="uv" value="${esc(String(m.v).replace(".", ","))}" style="width:140px;font-family:var(--mono)"><select id="ua">${opts(m.a.k)}</select><span class="dim">=</span><input id="uo" readonly style="width:170px;font-family:var(--mono)"><select id="ub">${opts(m.b.k)}</select></div>`);
    const upd = () => { const v = num($("#uv", el).value), r = conv(v, $("#ua", el).value, $("#ub", el).value); const u = x => dim === "temp" ? "°" + x : x; $("#uo", el).value = fmt(r); $("#ur", el).innerHTML = `${fmt(v)} <small>${esc(u($("#ua", el).value))}</small> = ${fmt(r)} <small>${esc(u($("#ub", el).value))}</small>`; };
    ["uv", "ua", "ub"].forEach(i => $("#" + i, el).oninput = upd); upd();
  } },

  { id: "currency", test: q => {
    const m = q.trim().match(curRe); if (!m) return null;
    const a = curKey(m[2]), b = curKey(m[3]); if (!a || !b || a === b) return null;
    return { v: m[1] ? num(m[1]) : 1, a, b };
  }, run: async (m, el) => {
    const j = await net(`https://api.frankfurter.app/latest?from=${m.a}&to=${m.b}`, { json: true, cloud: false });
    const rate = j.rates?.[m.b]; if (!rate) throw new Error("divisa no disponible");
    const all = ["EUR", "USD", "GBP", "JPY", "CHF", "MXN", "BRL", "CNY", "CAD", "AUD", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "TRY", "INR", "KRW", "HKD", "SGD", "NZD", "ZAR", "ILS", "THB", "ISK", "RON", "BGN", "IDR", "PHP", "MYR"];
    const opts = s => all.map(c => `<option ${c === s ? "selected" : ""}>${c}</option>`).join("");
    el.innerHTML = card("divisas · BCE " + esc(j.date), `<div class="big" id="xr"></div><div class="row"><input id="xv" value="${esc(String(m.v).replace(".", ","))}" style="width:140px;font-family:var(--mono)"><select id="xa">${opts(m.a)}</select><span class="dim">=</span><input id="xo" readonly style="width:170px;font-family:var(--mono)"><select id="xb">${opts(m.b)}</select></div><div class="sm" id="xs"></div>`);
    let cur = { a: m.a, b: m.b, rate };
    const draw = () => { const v = num($("#xv", el).value), r = v * cur.rate; $("#xo", el).value = fmt(r, 8); $("#xr", el).innerHTML = `${fmt(v)} <small>${cur.a}</small> = ${r.toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} <small>${cur.b}</small>`; $("#xs", el).textContent = `1 ${cur.a} = ${fmt(cur.rate, 6)} ${cur.b} · tipos de referencia del Banco Central Europeo`; };
    const refetch = async () => { const a = $("#xa", el).value, b = $("#xb", el).value; if (a === b) { cur = { a, b, rate: 1 }; return draw(); } const k = await net(`https://api.frankfurter.app/latest?from=${a}&to=${b}`, { json: true, cloud: false }); cur = { a, b, rate: k.rates[b] }; draw(); };
    $("#xv", el).oninput = draw; $("#xa", el).onchange = refetch; $("#xb", el).onchange = refetch; draw();
  } },

  { id: "weather", test: q => {
    const s = q.trim().replace(/[¿?]/g, "");
    let m = s.match(/^(?:(?:el|qu[eé])\s+)?(?:tiempo|clima|temperatura|previsi[oó]n|pron[oó]stico|meteo|weather|lluvia|llover[aá])(?:\s+(?:hace\s+)?(?:hoy|mañana|esta semana))?(?:\s+(?:en|de|para|in)\s+(.+))?$/i);
    if (m) return { city: (m[1] || "").replace(/\s+(hoy|mañana)$/i, "").trim() };
    m = s.match(/^(.+?)\s+(?:tiempo|clima|temperatura|weather)$/i);
    if (m && m[1].split(" ").length <= 4) return { city: m[1] };
    return null;
  }, run: async (m, el) => {
    const g = await geocode(m.city || SET.city || "Madrid");
    const p = new URLSearchParams({ latitude: g.lat, longitude: g.lon, current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,precipitation,is_day", hourly: "temperature_2m,precipitation_probability", daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max", timezone: "auto", forecast_days: "7" });
    const w = await net("https://api.open-meteo.com/v1/forecast?" + p, { json: true, cloud: false });
    const c = w.current, d = w.daily, [txt, ic] = WMO[c.weather_code] || ["—", "·"];
    const hNow = w.hourly.time.findIndex(t => t >= c.time.slice(0, 13));
    const hrs = w.hourly.time.slice(hNow, hNow + 24).map((t, i) => ({ h: t.slice(11, 13), t: w.hourly.temperature_2m[hNow + i], p: w.hourly.precipitation_probability[hNow + i] }));
    const tmin = Math.min(...hrs.map(x => x.t)), tmax = Math.max(...hrs.map(x => x.t));
    el.innerHTML = card(`el tiempo · ${esc(g.name)}${g.where ? ", " + esc(g.where) : ""}`, `
      <div style="display:flex;align-items:center;gap:22px;flex-wrap:wrap">
        <div style="font-size:46px;line-height:1">${ic}</div>
        <div><div class="big">${Math.round(c.temperature_2m)}<small>°C</small></div><div class="sm" style="margin:2px 0 0">${txt} · sensación ${Math.round(c.apparent_temperature)}°</div></div>
        <div class="sm" style="margin:0 0 0 auto;text-align:right;font-family:var(--mono);font-size:12.5px;line-height:1.8">humedad ${c.relative_humidity_2m}%<br>viento ${Math.round(c.wind_speed_10m)} km/h<br>☼ ${d.sunrise[0].slice(11)} · ☾ ${d.sunset[0].slice(11)}</div>
      </div>
      <div class="hours">${hrs.map(x => `<div>${x.h}h<div class="bar"><span style="height:${8 + 30 * (x.t - tmin) / ((tmax - tmin) || 1)}px;${x.p > 40 ? "background:#7d8fa3" : ""}"></span></div><b>${Math.round(x.t)}°</b>${x.p ? `<span style="color:#7d8fa3">${x.p}%</span>` : ""}</div>`).join("")}</div>
      <div class="wx">${d.time.map((t, i) => { const dt = new Date(t + "T12:00"); return `<div>${i ? DIAS[dt.getDay()] : "hoy"}<i>${(WMO[d.weather_code[i]] || ["", "·"])[1]}</i><b>${Math.round(d.temperature_2m_max[i])}°</b>${Math.round(d.temperature_2m_min[i])}°</div>`; }).join("")}</div>`,
      `<span>open-meteo</span>`);
  } },

  { id: "time", test: q => {
    const s = q.trim().replace(/[¿?]/g, "");
    const m = s.match(/^(?:qu[eé]\s+)?hora\s+(?:es\s+)?(?:en|de)\s+(.+)$/i) || s.match(/^(.+?)\s+hora$/i) || s.match(/^time in (.+)$/i);
    if (m && m[1].split(" ").length <= 4) return { city: m[1] };
    if (/^(qu[eé] hora es|hora|hora actual|qu[eé] d[ií]a es hoy|fecha de hoy|fecha|qu[eé] fecha es)$/i.test(s)) return { city: "" };
    return null;
  }, run: async (m, el) => {
    let tz = Intl.DateTimeFormat().resolvedOptions().timeZone, name = "Aquí";
    if (m.city) { const g = await geocode(m.city); tz = g.tz; name = g.name + (g.where ? ", " + g.where : ""); }
    const draw = () => {
      const now = new Date();
      const t = now.toLocaleTimeString("es-ES", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const d = now.toLocaleDateString("es-ES", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" });
      const off = (() => { const a = new Date(now.toLocaleString("en-US", { timeZone: tz })), b = new Date(now.toLocaleString("en-US")); const h = Math.round((a - b) / 36e5 * 2) / 2; return h === 0 ? "misma hora que aquí" : (h > 0 ? "+" : "") + String(h).replace(".", ",") + " h respecto a ti"; })();
      el.innerHTML = card("hora · " + esc(name), `<div class="clockface">${t}</div><div class="sm">${d} · ${esc(tz.replace(/_/g, " "))} · ${off}</div>`);
    };
    draw(); const iv = setInterval(() => { if (!document.body.contains(el)) return clearInterval(iv); draw(); }, 1000);
  } },

  { id: "translate", test: q => {
    const s = q.trim();
    let m = s.match(/^(?:traduc(?:ir|e|ci[oó]n de)|translate)\s+["«]?(.+?)["»]?\s+(?:al|a|en|to)\s+([a-záéíóúñ]+)$/i);
    if (!m) { m = s.match(/^["«]?(.+?)["»]?\s+en\s+([a-záéíóúñ]+)$/i); if (m && (m[1].split(" ").length > 6 || !LANGS[norm(m[2])])) m = null; }
    if (!m) { const k = s.match(/^(?:traduc(?:ir|e)|translate)\s+(.+)$/i); if (k) return { text: k[1], to: /[ñáéíóú¿¡]|\b(el|la|los|las|de|que|y|es)\b/i.test(k[1]) ? "en" : "es" }; return null; }
    const to = LANGS[norm(m[2])]; if (!to) return null;
    return { text: m[1], to };
  }, run: async (m, el) => {
    const opts = s => Object.entries(LNAME).map(([k, v]) => `<option value="${k}" ${k === s ? "selected" : ""}>${v}</option>`).join("");
    const from0 = m.to === "es" ? "en" : "es";
    el.innerHTML = card("traductor", `<div class="row" style="margin-top:0"><select id="tf">${opts(from0)}</select><button class="btn ghost" id="tsw" title="Intercambiar">⇄</button><select id="tt">${opts(m.to)}</select></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px"><textarea id="ti" rows="3" style="resize:vertical;border-radius:10px;border:1px solid var(--line2);background:var(--bg);padding:10px 12px;outline:0;font-size:16px">${esc(m.text)}</textarea><div id="to" style="border-radius:10px;border:1px solid var(--line);background:var(--raise);padding:10px 12px;font-size:16px;min-height:80px;white-space:pre-wrap"></div></div>
      <div class="row"><button class="copy" id="tcp">copiar traducción</button><span class="sm" id="te" style="margin:0"></span></div>`, `<span>mymemory</span>`);
    let tmo; const go = async () => { const t = $("#ti", el).value.trim(); if (!t) return; $("#to", el).style.opacity = .5; try { $("#to", el).textContent = await translate(t, $("#tt", el).value, $("#tf", el).value); $("#te", el).textContent = ""; } catch (e) { $("#te", el).textContent = e.message; } $("#to", el).style.opacity = 1; };
    $("#ti", el).oninput = () => { clearTimeout(tmo); tmo = setTimeout(go, 600); };
    $("#tf", el).onchange = go; $("#tt", el).onchange = go;
    $("#tsw", el).onclick = () => { const a = $("#tf", el).value; $("#tf", el).value = $("#tt", el).value; $("#tt", el).value = a; const o = $("#to", el).textContent; if (o) $("#ti", el).value = o; go(); };
    $("#tcp", el).onclick = () => copyText($("#to", el).textContent);
    await go();
  } },

  { id: "define", test: q => {
    const m = q.trim().replace(/[¿?]/g, "").match(/^(?:definici[oó]n\s+(?:de\s+)?|define\s+|qu[eé]\s+significa\s+|significado\s+(?:de\s+)?|sin[oó]nimos?\s+(?:de\s+)?)["«]?([a-záéíóúüñ-]+)["»]?$/i);
    return m ? { w: m[1], syn: /^sin[oó]nimo/i.test(q.trim()) } : null;
  }, run: async (m, el) => {
    const defs = await define(m.w); if (!defs) throw new Error("sin definición");
    el.innerHTML = card("diccionario · wikcionario", `<div class="defs"><div class="w">${esc(m.w.toLowerCase())}</div><div class="sm" style="margin:0">${esc([...new Set(defs.map(d => d.pos).filter(Boolean))].join(" · "))}</div><ol>${defs.map(d => `<li>${esc(d.d)}</li>`).join("")}</ol></div>
      <div class="row"><a class="btn ghost" href="https://dle.rae.es/${encodeURIComponent(m.w.toLowerCase())}">Ver en la RAE ↗</a><a class="btn ghost" href="https://es.wiktionary.org/wiki/${encodeURIComponent(m.w.toLowerCase())}">Wikcionario ↗</a><a class="btn ghost" href="https://www.wordreference.com/sinonimos/${encodeURIComponent(m.w.toLowerCase())}">Sinónimos ↗</a></div>`);
  } },

  { id: "color", test: q => {
    const s = q.trim().replace(/^(color|colour)\s+/i, "");
    let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); if (m) return { rgb: hexToRgb(m[1]) };
    if (/^(color|colour)\s+/i.test(q.trim()) && (m = s.match(/^([0-9a-f]{6})$/i))) return { rgb: hexToRgb(m[1]) };
    m = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i); if (m) return { rgb: [+m[1], +m[2], +m[3]].map(x => Math.min(255, x)) };
    if (/^(selector de colou?r|color picker|elegir colou?r|paleta de colores)$/i.test(q.trim())) return { rgb: [201, 191, 166] };
    return null;
  }, run: (m, el) => {
    const draw = rgb => {
      const hex = "#" + rgb.map(x => x.toString(16).padStart(2, "0")).join(""), [h, s, l] = rgbToHsl(...rgb);
      el.innerHTML = card("color", `<div class="swatch" style="background:${hex}"></div><div class="kv">
        <span>hex</span><span>${hex}</span><button class="copy" data-c="${hex}">copiar</button>
        <span>rgb</span><span>rgb(${rgb.join(", ")})</span><button class="copy" data-c="rgb(${rgb.join(", ")})">copiar</button>
        <span>hsl</span><span>hsl(${h}, ${s}%, ${l}%)</span><button class="copy" data-c="hsl(${h}, ${s}%, ${l}%)">copiar</button>
        <span>contraste</span><span>${contrast(rgb, [255, 255, 255])}:1 sobre blanco · ${contrast(rgb, [0, 0, 0])}:1 sobre negro</span><span></span></div>
        <div class="row"><input type="color" id="cp" value="${hex}" style="width:60px;padding:2px"><span class="sm" style="margin:0">elige otro color</span></div>`);
      $$(".copy", el).forEach(b => b.onclick = () => copyText(b.dataset.c));
      $("#cp", el).oninput = e => draw(hexToRgb(e.target.value));
    };
    draw(m.rgb);
  } },

  { id: "coin", test: q => /^(lanzar|tirar)?\s*(una\s+)?moneda$|^cara o cruz$|^flip a coin$/i.test(q.trim()) ? {} : null, run: (_m, el) => {
    const flip = () => { const r = rnd(0, 1); el.innerHTML = card("moneda", `<div class="big" style="font-family:var(--serif);font-weight:600">${r ? "Cara" : "Cruz"}</div><div class="row"><button class="btn" id="again">Volver a lanzar</button></div>`); $("#again", el).onclick = flip; };
    flip();
  } },

  { id: "dice", test: q => { const m = q.trim().match(/^(?:lanzar|tirar)\s+(?:un\s+|(\d+)\s+)?dados?(?:\s+de\s+(\d+)(?:\s+caras)?)?$|^roll(?: a)? dice$|^dados?$/i); return m ? { n: Math.min(+m[1] || 1, 10), sides: +m[2] || 6 } : null; }, run: (m, el) => {
    const FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
    const roll = () => { const r = Array.from({ length: m.n }, () => rnd(1, m.sides)); el.innerHTML = card(`${m.n > 1 ? m.n + " dados" : "dado"} de ${m.sides} caras`, `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${r.map(x => m.sides === 6 ? `<span class="dice">${FACES[x - 1]}</span>` : `<span class="big">${x}</span>`).join("")}${m.n > 1 ? `<span class="sm" style="margin-left:8px">total ${r.reduce((a, b) => a + b, 0)}</span>` : ""}</div><div class="row"><button class="btn" id="again">Volver a tirar</button></div>`); $("#again", el).onclick = roll; };
    roll();
  } },

  { id: "random", test: q => { const m = q.trim().match(/^(?:n[uú]mero\s+)?aleatorio(?:\s+(?:entre|del|de)\s+(-?\d+)\s+(?:y|al|a)\s+(-?\d+))?$|^random number$/i); return m ? { a: m[1] !== undefined ? +m[1] : 1, b: m[2] !== undefined ? +m[2] : 100 } : null; }, run: (m, el) => {
    const go = () => { const a = Math.min(m.a, m.b), b = Math.max(m.a, m.b); el.innerHTML = card(`número aleatorio entre ${a} y ${b}`, `<div class="big">${rnd(a, b)}</div><div class="row"><button class="btn" id="again">Otro</button></div>`); $("#again", el).onclick = go; };
    go();
  } },

  { id: "pick", test: q => { const m = q.trim().match(/^(?:elige|elegir|escoge|sorteo|sortear|elige entre|decide entre)\s*(?:entre\s+)?:?\s*(.+)$/i); if (!m) return null; const opts = m[1].split(/\s*,\s*|\s+o\s+|\s+y\s+/).map(s => s.trim()).filter(Boolean); return opts.length >= 2 ? { opts } : null; }, run: (m, el) => {
    const go = () => { el.innerHTML = card("sorteo entre " + m.opts.length, `<div class="big" style="font-family:var(--serif);font-weight:600;word-break:normal">${esc(m.opts[rnd(0, m.opts.length - 1)])}</div><div class="sm">${m.opts.map(esc).join(" · ")}</div><div class="row"><button class="btn" id="again">Repetir sorteo</button></div>`); $("#again", el).onclick = go; };
    go();
  } },

  { id: "password", test: q => { const m = q.trim().match(/^(?:generar\s+|generador\s+de\s+|crear\s+)?contrase[ñn]as?(?:\s+seguras?)?(?:\s+(?:de\s+)?(\d+)(?:\s+caracteres)?)?$|^password(?: generator)?$/i); return m ? { len: Math.min(Math.max(+m[1] || 20, 6), 128) } : null; }, run: (m, el) => {
    el.innerHTML = card("contraseña segura · generada en tu equipo", `<div class="big" id="pw" style="font-size:24px"></div><div class="row"><input type="range" id="pl" min="8" max="64" value="${m.len}"><span class="sm" id="pn" style="margin:0"></span><label class="sm" style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" id="ps" checked style="height:auto"> símbolos</label><button class="btn" id="pg">Otra</button><button class="btn" id="pc">Copiar</button></div>`);
    const go = () => { $("#pn", el).textContent = $("#pl", el).value + " caracteres"; $("#pw", el).textContent = password(+$("#pl", el).value, $("#ps", el).checked); };
    $("#pl", el).oninput = go; $("#ps", el).onchange = go; $("#pg", el).onclick = go; $("#pc", el).onclick = () => copyText($("#pw", el).textContent); go();
  } },

  { id: "timer", test: q => {
    const s = q.trim().toLowerCase();
    if (/^(cron[oó]metro|stopwatch)$/.test(s)) return { sw: true };
    const m = s.match(/^(?:temporizador|timer|alarma|cuenta atr[aá]s)(?:\s+(?:de\s+)?(.+))?$/) || s.match(/^(.+?)\s+(?:temporizador|timer)$/);
    if (!m) return null;
    let secs = 0; const t = m[1] || "5 min";
    for (const x of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(h|hora|horas|m|min|minutos?|s|seg|segundos?)\b/g)) { const v = num(x[1]); secs += /^h/.test(x[2]) ? v * 3600 : /^m/.test(x[2]) ? v * 60 : v; }
    if (!secs && /^\d+$/.test(t)) secs = +t * 60;
    return secs ? { secs } : null;
  }, run: (m, el) => {
    const f = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60; return (h ? h + ":" + String(mi).padStart(2, "0") : String(mi).padStart(2, "0")) + ":" + String(se).padStart(2, "0"); };
    const fm = ms => { const s = ms / 1000; return String(Math.floor(s / 60)).padStart(2, "0") + ":" + (s % 60).toFixed(2).padStart(5, "0").replace(".", ","); };
    if (timerState) clearInterval(timerState.iv);
    const st = timerState = { left: (m.secs || 0) * 1000, run: true, last: Date.now(), elapsed: 0, laps: [] };
    el.innerHTML = card(m.sw ? "cronómetro" : "temporizador", `<div class="clockface" id="tv"></div><div class="row"><button class="btn" id="tp">Pausa</button><button class="btn ghost" id="tr">Reiniciar</button>${m.sw ? `<button class="btn ghost" id="tl">Vuelta</button>` : ""}</div><div class="sm" id="tlaps" style="font-family:var(--mono)"></div>`);
    const draw = () => {
      const now = Date.now(), dt = now - st.last; st.last = now;
      if (st.run) { if (m.sw) st.elapsed += dt; else st.left -= dt; }
      $("#tv", el).textContent = m.sw ? fm(st.elapsed) : f(st.left / 1000);
      if (!m.sw && st.left <= 0 && st.run) { st.run = false; beep(); $("#tv", el).style.color = "var(--acc)"; document.title = "⏰ ¡Tiempo!"; toast("¡Se acabó el tiempo!"); }
    };
    $("#tp", el).onclick = () => { st.run = !st.run; st.last = Date.now(); $("#tp", el).textContent = st.run ? "Pausa" : "Seguir"; };
    $("#tr", el).onclick = () => { st.left = (m.secs || 0) * 1000; st.elapsed = 0; st.laps = []; st.run = true; st.last = Date.now(); $("#tv", el).style.color = ""; $("#tlaps", el).textContent = ""; $("#tp", el).textContent = "Pausa"; };
    if (m.sw) $("#tl", el).onclick = () => { st.laps.push(st.elapsed); $("#tlaps", el).innerHTML = st.laps.map((x, i) => `vuelta ${i + 1} · ${fm(x)}`).reverse().join("<br>"); };
    st.iv = setInterval(() => { if (!document.body.contains(el)) return clearInterval(st.iv); draw(); }, m.sw ? 47 : 250); draw();
  } },

  { id: "countdown", test: q => {
    const s = norm(q.replace(/[¿?]/g, ""));
    const m = s.match(/^(?:cuantos\s+)?(?:dias|cuanto)\s+(?:falta[n]?\s+)?(?:hasta|para)\s+(?:el\s+|la\s+)?(.+)$/) || s.match(/^(?:cuenta atras|countdown)\s+(?:para\s+|a\s+)?(.+)$/);
    if (!m) return null;
    const t = m[1].trim();
    if (HOLIDAYS[t]) return { date: nextDate(...HOLIDAYS[t]), name: t };
    const d = t.match(/^(\d{1,2})\s*[\/\- ]\s*(\d{1,2})(?:\s*[\/\- ]\s*(\d{2,4}))?$/);
    if (d) { const y = d[3] ? (+d[3] < 100 ? 2000 + +d[3] : +d[3]) : null; return { date: y ? new Date(y, +d[2] - 1, +d[1]) : nextDate(+d[2], +d[1]), name: t }; }
    const n = t.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)(?:\s+(?:de\s+)?(\d{4}))?$/);
    const MM = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
    if (n && MM[n[2]]) return { date: n[3] ? new Date(+n[3], MM[n[2]] - 1, +n[1]) : nextDate(MM[n[2]], +n[1]), name: t };
    return null;
  }, run: (m, el) => {
    const draw = () => {
      const ms = m.date - Date.now(), days = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), mi = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
      el.innerHTML = card("cuenta atrás · " + esc(m.date.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" })),
        ms < 0 ? `<div class="big">Hace ${Math.abs(Math.ceil(ms / 864e5))} días</div>` : `<div class="big">${days} <small>días</small> ${h} <small>h</small> ${mi} <small>min</small> ${s} <small>s</small></div><div class="sm">${Math.ceil(ms / 864e5)} días naturales · ${Math.ceil(ms / 6048e5)} semanas</div>`);
    };
    draw(); const iv = setInterval(() => { if (!document.body.contains(el)) return clearInterval(iv); draw(); }, 1000);
  } },

  { id: "ip", test: q => /^(cu[aá]l es\s+)?mi\s+(ip|direcci[oó]n ip)$|^what(?:'s| is) my ip$|^my ip$/i.test(q.trim().replace(/[¿?]/g, "")) ? {} : null, run: async (_m, el) => {
    const j = await net("https://api.ipify.org?format=json", { json: true, cloud: false });
    let loc = ""; try { const k = await net("https://ipapi.co/" + j.ip + "/json/", { json: true, cloud: false }); loc = [k.city, k.region, k.country_name].filter(Boolean).join(", ") + (k.org ? " · " + k.org : ""); } catch {}
    el.innerHTML = card("tu dirección IP pública", `<div class="big">${esc(j.ip)}</div><div class="sm">${esc(loc)}</div><div class="row"><button class="copy" id="ipc">copiar</button></div>`);
    $("#ipc", el).onclick = () => copyText(j.ip);
  } },

  { id: "crypto", test: q => { const m = norm(q).match(/^(?:precio\s+(?:de(?:l)?\s+)?|cotizacion\s+(?:de(?:l)?\s+)?)?([a-z]+)(?:\s+(?:precio|price|hoy|en euros|cotizacion))?$/); if (!m || !COINS[m[1]] || (!/precio|price|cotiz|hoy|euro/.test(norm(q)) && m[1].length < 4)) return null; return { id: COINS[m[1]] }; }, run: async (m, el) => {
    const j = await net(`https://api.coingecko.com/api/v3/simple/price?ids=${m.id}&vs_currencies=eur,usd&include_24hr_change=true&include_market_cap=true`, { json: true, cloud: false });
    const d = j[m.id]; if (!d) throw new Error("sin datos");
    const ch = d.eur_24h_change || 0;
    el.innerHTML = card(m.id.replace(/-/g, " ") + " · coingecko", `<div class="big">${d.eur.toLocaleString("es-ES", { maximumFractionDigits: d.eur < 1 ? 6 : 2 })} <small>€</small></div><div class="sm"><span style="color:${ch >= 0 ? "var(--ok)" : "var(--bad)"}">${ch >= 0 ? "▲" : "▼"} ${Math.abs(ch).toFixed(2).replace(".", ",")}% en 24 h</span> · ${d.usd.toLocaleString("en-US", { maximumFractionDigits: d.usd < 1 ? 6 : 2 })} $ · capitalización ${fmtNum(d.eur_market_cap || 0)} €</div>`);
  } },

  { id: "npm", test: q => { const m = q.trim().match(/^(npm|pip|pypi)\s+(?:install\s+|i\s+)?(@?[\w.\-/]+)$/i); return m ? { reg: /npm/i.test(m[1]) ? "npm" : "pypi", name: m[2] } : null; }, run: async (m, el) => {
    if (m.reg === "npm") {
      const j = await net("https://registry.npmjs.org/" + m.name.replace("/", "%2f") + "/latest", { json: true, cloud: false });
      if (!j.name) throw new Error("no existe");
      let dl = ""; try { const k = await net("https://api.npmjs.org/downloads/point/last-week/" + m.name, { json: true, cloud: false }); dl = fmtNum(k.downloads || 0) + " descargas/semana"; } catch {}
      const lic = typeof j.license === "string" ? j.license : j.license?.type || "—";
      el.innerHTML = card("npm", `<div class="big" style="font-size:24px">${esc(j.name)} <small>v${esc(j.version)}</small></div><div class="sm">${esc(j.description || "")}</div><div class="kv" style="margin-top:12px"><span>instalar</span><span>npm i ${esc(j.name)}</span><button class="copy" data-c="npm i ${esc(j.name)}">copiar</button><span>licencia</span><span>${esc(lic)}</span><span></span><span>uso</span><span>${esc(dl || "—")}</span><span></span><span>dependencias</span><span>${Object.keys(j.dependencies || {}).length}</span><span></span></div><div class="row">${j.homepage ? `<a class="btn ghost" href="${esc(j.homepage)}">Web ↗</a>` : ""}<a class="btn ghost" href="https://www.npmjs.com/package/${esc(j.name)}">npmjs.com ↗</a></div>`);
    } else {
      const j = await net("https://pypi.org/pypi/" + encodeURIComponent(m.name) + "/json", { json: true, cloud: false });
      const i = j.info; if (!i) throw new Error("no existe");
      el.innerHTML = card("pypi", `<div class="big" style="font-size:24px">${esc(i.name)} <small>v${esc(i.version)}</small></div><div class="sm">${esc(i.summary || "")}</div><div class="kv" style="margin-top:12px"><span>instalar</span><span>pip install ${esc(i.name)}</span><button class="copy" data-c="pip install ${esc(i.name)}">copiar</button><span>licencia</span><span>${esc((i.license || "—").slice(0, 40))}</span><span></span><span>python</span><span>${esc(i.requires_python || "—")}</span><span></span></div><div class="row"><a class="btn ghost" href="https://pypi.org/project/${esc(i.name)}/">pypi.org ↗</a>${i.home_page ? `<a class="btn ghost" href="${esc(i.home_page)}">Web ↗</a>` : ""}</div>`);
    }
    $$(".copy", el).forEach(b => b.onclick = () => copyText(b.dataset.c));
  } },

  { id: "github", test: q => { const m = q.trim().match(/^(?:github|gh)\s+(.+)$/i); return m ? { q: m[1] } : null; }, run: async (m, el) => {
    const j = await net("https://api.github.com/search/repositories?" + new URLSearchParams({ q: m.q, per_page: "4", sort: "stars" }), { json: true, cloud: false });
    if (!j.items?.length) throw new Error("sin repos");
    el.innerHTML = card("github · repositorios", j.items.map(r => `<a href="${esc(r.html_url)}" style="display:block;padding:10px 0;border-bottom:1px solid var(--line)"><div style="font:500 15px var(--mono)">${esc(r.full_name)}</div><div class="sm" style="margin:2px 0 4px">${esc(r.description || "")}</div><div style="font:11.5px var(--mono);color:var(--dim)">★ ${fmtNum(r.stargazers_count)} · ${esc(r.language || "—")} · actualizado ${esc(fmtDate(new Date(r.pushed_at)))}</div></a>`).join(""));
  } },

  { id: "qr", test: q => { const m = q.trim().match(/^(?:c[oó]digo\s+)?qr\s+(?:de\s+|para\s+)?(.+)$/i); return m ? { t: m[1] } : null; }, run: (m, el) => {
    if (typeof qrcode !== "function") throw new Error("sin generador");
    const qr = qrcode(0, "M"); qr.addData(m.t); qr.make();
    el.innerHTML = card("código QR", `<div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><div style="background:#fff;padding:12px;border-radius:10px;line-height:0">${qr.createSvgTag({ cellSize: 5, margin: 0, scalable: false })}</div><div><div class="sm" style="word-break:break-all;max-width:360px">${esc(m.t)}</div><div class="row"><button class="btn" id="qd">Guardar como imagen</button></div></div></div>`);
    $("#qd", el).onclick = () => { const a = document.createElement("a"); a.href = qr.createDataURL(8, 16); a.download = "qr.gif"; a.click(); };
  } },

  { id: "map", test: q => { const m = q.trim().replace(/[¿?]/g, "").match(/^(?:mapa\s+(?:de\s+)?|d[oó]nde\s+est[aá]\s+|ubicaci[oó]n\s+de\s+|c[oó]mo\s+llegar\s+a\s+)(.+)$/i) || q.trim().match(/^(.+?)\s+mapa$/i); return m && m[1].split(" ").length <= 5 ? { place: m[1] } : null; }, run: async (m, el) => {
    const g = await geocode(m.place); const d = .06;
    const bbox = [g.lon - d * 1.6, g.lat - d, g.lon + d * 1.6, g.lat + d].join(",");
    el.innerHTML = card("mapa · " + esc(g.name) + (g.where ? ", " + esc(g.where) : ""), `<iframe class="map" src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${g.lat},${g.lon}" loading="lazy"></iframe>
      <div class="row"><a class="btn ghost" href="https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=13/${g.lat}/${g.lon}">OpenStreetMap ↗</a><a class="btn ghost" href="https://www.google.com/maps/search/?api=1&query=${g.lat},${g.lon}">Google Maps ↗</a><a class="btn ghost" href="https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lon}">Cómo llegar ↗</a><span class="sm" style="margin:0;font-family:var(--mono)">${g.lat.toFixed(4)}, ${g.lon.toFixed(4)}</span></div>`);
  } },

  { id: "dev", test: q => {
    const s = q.trim(); let m;
    if (/^uuid(\s*v?4)?$|^generar uuid$/i.test(s)) return { k: "uuid" };
    if ((m = s.match(/^base64\s+(?:encode\s+|codificar\s+)?(.+)$/i))) return { k: "b64e", t: m[1] };
    if ((m = s.match(/^(?:decodificar|decode)\s+base64\s+(.+)$|^base64\s+decode\s+(.+)$/i))) return { k: "b64d", t: m[1] || m[2] };
    if ((m = s.match(/^(sha-?1|sha-?256|sha-?384|sha-?512)\s+(.+)$/i))) return { k: "hash", alg: m[1].toUpperCase().replace(/^SHA-?/, "SHA-"), t: m[2] };
    if ((m = s.match(/^(?:url\s*encode|codificar url)\s+(.+)$/i))) return { k: "urle", t: m[1] };
    if (/^(timestamp|unix time|marca de tiempo|epoch)$/i.test(s)) return { k: "epoch" };
    if ((m = s.match(/^(?:timestamp|epoch)\s+(\d{9,13})$/i))) return { k: "epoch", t: m[1] };
    if (/^lorem ipsum$/i.test(s)) return { k: "lorem" };
    return null;
  }, run: async (m, el) => {
    let title = "", out = "";
    if (m.k === "uuid") { title = "uuid v4"; out = crypto.randomUUID(); }
    if (m.k === "b64e") { title = "base64"; out = btoa(unescape(encodeURIComponent(m.t))); }
    if (m.k === "b64d") { title = "base64 → texto"; try { out = decodeURIComponent(escape(atob(m.t.trim()))); } catch { out = "No es base64 válido"; } }
    if (m.k === "urle") { title = "url encode"; out = encodeURIComponent(m.t); }
    if (m.k === "hash") { title = m.alg.toLowerCase(); const b = await crypto.subtle.digest(m.alg, new TextEncoder().encode(m.t)); out = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
    if (m.k === "lorem") { title = "lorem ipsum"; out = LOREM; }
    if (m.k === "epoch") { const t = m.t ? new Date(+m.t * (m.t.length <= 10 ? 1000 : 1)) : new Date(); title = "marca de tiempo unix"; out = m.t ? t.toLocaleString("es-ES") + " · " + t.toISOString() : Math.floor(t / 1000) + "  ·  " + t.toISOString(); }
    el.innerHTML = card(title, `<div style="font:15px/1.6 var(--mono);word-break:break-all">${esc(out)}</div><div class="row"><button class="copy" id="dc">copiar</button>${m.k === "uuid" ? `<button class="copy" id="dn">otro</button>` : ""}</div>`);
    $("#dc", el).onclick = () => copyText(el.querySelector("div[style]").textContent);
    if (m.k === "uuid") $("#dn", el).onclick = () => ANSWERS.find(a => a.id === "dev").run(m, el);
  } },

  // Algunas sorpresas (en la línea de los guiños clásicos de los buscadores)
  { id: "fun", test: q => {
    const s = norm(q);
    if (/^(haz un barrel roll|do a barrel roll|barrel roll|da una vuelta)$/.test(s)) return { k: "roll" };
    if (/^(askew|torcido|inclinado)$/.test(s)) return { k: "askew" };
    if (/^(recursividad|recursion|recursivity)$/.test(s)) return { k: "rec", w: q.trim() };
    if (/^(limbo|que es limbo)$/.test(s)) return { k: "limbo" };
    if (/^(piedra papel (o )?tijera|piedra papel tijeras)$/.test(s)) return { k: "ppt" };
    if (/^(respira|respirar|ejercicio de respiracion|breathe)$/.test(s)) return { k: "breathe" };
    return null;
  }, run: (m, el) => {
    if (m.k === "roll") { document.body.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], { duration: 1400, easing: "ease-in-out" }); el.remove(); return; }
    if (m.k === "askew") { document.body.style.transition = "transform 1s"; document.body.style.transform = "rotate(1.6deg)"; el.remove(); return; }
    if (m.k === "rec") { el.innerHTML = `<div class="fix">Quizá quisiste decir: <a data-q="${esc(m.w)}">${esc(m.w)}</a></div>`; return; }
    if (m.k === "limbo") { el.innerHTML = card("limbo", `<div class="big">limbo<span style="color:var(--acc)">_</span></div><div class="sm">El navegador de Mario. Motor propio, búsquedas directas, sin historial de búsqueda en ningún servidor y actualizaciones que llegan solas.</div>`); return; }
    if (m.k === "ppt") {
      const P = ["Piedra", "Papel", "Tijera"], G = ["✊︎", "✋︎", "✌︎"];
      el.innerHTML = card("piedra, papel o tijera", `<div class="row" style="margin-top:0">${P.map((p, i) => `<button class="btn" data-i="${i}">${G[i]} ${p}</button>`).join("")}</div><div class="big" id="pr" style="font-size:22px;margin-top:14px"></div>`);
      $$("button[data-i]", el).forEach(b => b.onclick = () => { const a = +b.dataset.i, c = rnd(0, 2); const r = a === c ? "Empate" : (a - c + 3) % 3 === 1 ? "Ganas tú" : "Gana Limbo"; $("#pr", el).textContent = `${G[a]} contra ${G[c]} · ${r}`; });
      return;
    }
    if (m.k === "breathe") {
      el.innerHTML = card("respira · 4 segundos dentro, 4 fuera", `<div style="display:grid;place-items:center;height:170px"><div id="br" style="width:60px;height:60px;border-radius:50%;border:1px solid var(--acc);background:#c9bfa61a"></div></div><div class="sm" id="bt" style="text-align:center">Inspira…</div>`);
      $("#br", el).animate([{ transform: "scale(1)" }, { transform: "scale(2.4)" }, { transform: "scale(1)" }], { duration: 8000, iterations: Infinity, easing: "ease-in-out" });
      const iv = setInterval(() => { if (!document.body.contains(el)) return clearInterval(iv); const t = $("#bt", el); t.textContent = t.textContent === "Inspira…" ? "Espira…" : "Inspira…"; }, 4000);
    }
  } },
];

async function runAnswers(q, box) {
  const hits = [];
  for (const a of ANSWERS) { let m = null; try { m = a.test(q); } catch {} if (m) hits.push([a, m]); if (hits.length >= 1) break; }
  for (const [a, m] of hits) {
    const el = document.createElement("div"); box.appendChild(el);
    el.innerHTML = `<div class="ans"><div class="sk" style="width:40%;height:12px;margin-bottom:14px"></div><div class="sk" style="width:60%;height:30px"></div></div>`;
    try { await a.run(m, el); } catch (e) { el.remove(); }
  }
  return hits.length > 0;
}
