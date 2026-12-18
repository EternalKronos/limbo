"use strict";
/* Respuestas instantáneas: se muestran encima de los resultados cuando la búsqueda lo pide. */

const card = (lbl, body, right = "") => `<div class="ans"><div class="lbl"><span>${lbl}</span>${right}</div>${body}</div>`;
const num = s => { s = String(s).trim().replace(/\s/g, ""); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(",", "."); return parseFloat(s); };
const fmtSci = n => { const s = fmt(n); const m = s.match(/^(-?[\d,]+)e([+-]?\d+)$/); if (!m) return s; const SUP = { "-": "⁻", "+": "", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" }; return m[1] + " × 10" + m[2].replace(/^\+/, "").split("").map(c => SUP[c]).join(""); };
const fmt = (n, d = 10) => { if (!isFinite(n)) return String(n); const a = Math.abs(n); if (a !== 0 && (a >= 1e15 || a < 1e-6)) return n.toExponential(6).replace(/\.?0+e/, "e").replace(".", ","); return Number(n.toPrecision(d)).toLocaleString("es-ES", { maximumFractionDigits: 10 }); };

/* ---------- calculadora (también sirve para graficar y resolver ecuaciones) ---------- */
// log en otra base: log2(8), log_3(81), log en base 2 de 8, logaritmo de 8 en base 2 → (ln(x)/ln(b))
function logBase(s) {
  s = s.replace(/\blog(?:aritmo)?\s+(?:en\s+)?base\s+([\d.,]+)\s+de\s+([\d.,]+)/g, "(ln($2)/ln($1))").replace(/\blog(?:aritmo)?\s+de\s+([\d.,]+)\s+en\s+base\s+([\d.,]+)/g, "(ln($1)/ln($2))");
  for (let k = 0; k < 6; k++) {
    const m = s.match(/\blog_?(\d+(?:[.,]\d+)?)\s*(\(|[\d.,]+)/); if (!m) break;
    const st = m.index, b = m[1];
    if (m[2] !== "(") { s = s.slice(0, st) + `(ln(${m[2]})/ln(${b}))` + s.slice(st + m[0].length); continue; }
    let d = 0, j = st + m[0].length - 1; for (; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")" && !--d) break; }
    if (j >= s.length) break;
    s = s.slice(0, st) + `(ln(${s.slice(st + m[0].length, j)})/ln(${b}))` + s.slice(j + 1);
  }
  return s;
}
function prep(expr) {
  return logBase(expr.toLowerCase()).replace(/×|·/g, "*").replace(/÷|:/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:%|por\s*ciento)\s+de(?:l)?\s+/g, "($1/100)*")
    .replace(/(\d+(?:[.,]\d+)?)\s*([+\-])\s*(\d+(?:[.,]\d+)?)\s*%(?!\s*\d)/g, "$1*(1$2$3/100)")
    .replace(/raiz(\s*cuadrada)?(\s*de)?/g, "sqrt").replace(/\bmod\b/g, "%").replace(/(\d),(\d)/g, "$1.$2").replace(/\*\*/g, "^")
    .replace(/(\d)\s+(?=\d)/g, "$1#").replace(/\s+/g, "").replace(/#/g, "*");
}
function compile(expr) {
  const s = prep(expr);
  const tk = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[\d.]/.test(c)) { let j = i; while (j < s.length && (/[\d.]/.test(s[j]) || (s[j] === "e" && /[\d+-]/.test(s[j + 1] || "") && /\d/.test(s[j + (/[+-]/.test(s[j + 1]) ? 2 : 1)] || "")))) { if (s[j] === "e" && /[+-]/.test(s[j + 1])) j++; j++; } tk.push({ n: parseFloat(s.slice(i, j)) }); i = j; continue; }
    if (/[a-z]/.test(c)) { let j = i; while (j < s.length && /[a-z]/.test(s[j])) j++; let w = s.slice(i, j);
      // "2x", "xy", "sinx" → se separan las variables sueltas
      if (!(w in FN) && !(w in CONST) && w.length > 1) { const f = Object.keys(FN).sort((a, b) => b.length - a.length).find(k => w.startsWith(k)); if (f) { tk.push({ f }); i += f.length; continue; } tk.push({ f: w[0] }); i++; continue; }
      tk.push({ f: w }); i = j; continue; }
    if ("+-*/^%()!".includes(c)) { tk.push({ o: c }); i++; continue; }
    throw new Error("símbolo no válido");
  }
  let p = 0;
  const peek = () => tk[p], eat = o => { if (tk[p] && tk[p].o === o) { p++; return true; } return false; };
  const fact = n => { if (n < 0 || n > 170 || n % 1) return NaN; let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; };
  const startsTerm = t => t && (t.n !== undefined || t.f || t.o === "(");
  function prim() {
    const t = peek(); if (!t) throw new Error("incompleto");
    if (t.n !== undefined) { p++; const v = t.n; return () => v; }
    if (t.f) { p++;
      if (t.f in FN) { const fn = FN[t.f]; let a; if (eat("(")) { a = add(); if (!eat(")")) throw new Error(")"); } else a = unary(); return V => fn(a(V)); }
      if (t.f in CONST) { const v = CONST[t.f]; return () => v; }
      const name = t.f; return V => { if (!(name in V)) throw new Error("variable"); return V[name]; };
    }
    if (eat("(")) { const v = add(); if (!eat(")")) throw new Error(")"); return v; }
    throw new Error("inesperado");
  }
  function post() { let v = prim(); for (;;) { if (eat("!")) { const a = v; v = V => fact(a(V)); } else if (peek() && peek().o === "%" && !startsTerm(tk[p + 1])) { p++; const a = v; v = V => a(V) / 100; } else break; } return v; }
  function pow() { const b = post(); if (eat("^")) { const e = unary(); return V => Math.pow(b(V), e(V)); } return b; }
  function unary() { if (eat("-")) { const a = unary(); return V => -a(V); } if (eat("+")) return unary(); return pow(); }
  function mul() { let v = unary(); for (;;) { const a = v; if (eat("*")) { const b = unary(); v = V => a(V) * b(V); } else if (eat("/")) { const b = unary(); v = V => a(V) / b(V); } else if (eat("%")) { const b = unary(); v = V => a(V) % b(V); } else if (startsTerm(peek())) { const b = unary(); v = V => a(V) * b(V); } else return v; } }
  function add() { let v = mul(); for (;;) { const a = v; if (eat("+")) { const b = mul(); v = V => a(V) + b(V); } else if (eat("-")) { const b = mul(); v = V => a(V) - b(V); } else return v; } }
  const r = add(); if (p < tk.length) throw new Error("sobra algo"); return r;
}
const FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, sen: Math.sin, tg: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, log: Math.log10, ln: Math.log, abs: Math.abs, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil, cbrt: Math.cbrt };
const CONST = { pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, tau: 2 * Math.PI };
function calc(expr) { return compile(expr)({}); }
// polinomio en x con coeficientes racionales → [a_n, …, a_0] (o null si no lo es)
function holReg(s) {
  s = norm(String(s || "").split(",")[0]).replace(/\b(de|del|la|el|comunidad|region|provincia)\b/g, " ").replace(/\s+/g, " ").trim(); if (!s) return null;
  const R = [["ES-AN", "Andalucía", "andalucía", "andalucia almeria cadiz cordoba granada huelva jaen malaga sevilla marbella jerez frontera"], ["ES-AR", "Aragón", "aragón", "aragon huesca teruel zaragoza"], ["ES-AS", "Asturias", "asturias", "asturias oviedo gijon aviles"], ["ES-IB", "Illes Balears", "baleares", "baleares islas baleares illes balears mallorca menorca ibiza palma"], ["ES-CN", "Canarias", "canarias", "canarias islas canarias las palmas tenerife santa cruz tenerife gran canaria lanzarote fuerteventura"], ["ES-CB", "Cantabria", "cantabria", "cantabria santander"], ["ES-CL", "Castilla y León", "castilla y león", "castilla y leon avila burgos leon palencia salamanca segovia soria valladolid zamora"], ["ES-CM", "Castilla-La Mancha", "castilla-la mancha", "castilla mancha albacete ciudad real cuenca guadalajara toledo"], ["ES-CT", "Cataluña", "cataluña", "cataluna catalunya barcelona girona gerona lleida lerida tarragona"], ["ES-VC", "Comunitat Valenciana", "valencia", "valenciana comunitat valenciana valencia alicante castellon elche benidorm"], ["ES-EX", "Extremadura", "extremadura", "extremadura badajoz caceres merida"], ["ES-GA", "Galicia", "galicia", "galicia a coruna coruna lugo ourense pontevedra vigo santiago compostela"], ["ES-MD", "Comunidad de Madrid", "madrid", "madrid alcala henares getafe mostoles"], ["ES-MC", "Región de Murcia", "murcia", "murcia cartagena lorca molina segura"], ["ES-NC", "Navarra", "navarra", "navarra pamplona"], ["ES-PV", "País Vasco", "país vasco", "pais vasco euskadi alava vitoria guipuzcoa gipuzkoa san sebastian donostia vizcaya bizkaia bilbao"], ["ES-RI", "La Rioja", "la rioja", "rioja logrono"], ["ES-CE", "Ceuta", "ceuta", "ceuta"], ["ES-ML", "Melilla", "melilla", "melilla"]];
  return R.find(r => s.length > 2 && (" " + r[3] + " ").includes(" " + s + " ")) || null;
}
function polyParse(s) {
  s = String(s).replace(/\s+/g, "").replace(/\*/g, "").replace(/,/g, ".");
  if (!/x/.test(s) || /[^0-9x^+\-./()]/.test(s) || /[()]/.test(s)) return null;
  const terms = s.replace(/-/g, "+-").split("+").filter(Boolean), co = {};
  for (const t of terms) {
    const m = t.match(/^(-?)([\d./]*)(x(?:\^(\d+))?)?$/); if (!m || (!m[2] && !m[3])) return null;
    const e = m[3] ? (m[4] ? +m[4] : 1) : 0; if (e > 12) return null;
    let k; try { k = m[2] ? CAS.fromDec(m[2]) : [1, 1]; } catch { return null; }
    if (m[1]) k = [-k[0], k[1]]; co[e] = co[e] ? CAS.rAdd(co[e], k) : k;
  }
  const d = Math.max(...Object.keys(co).map(Number)); if (!(d >= 1)) return null;
  const out = []; for (let e = d; e >= 0; e--) out.push(co[e] || [0, 1]);
  if (out[0][0] === 0) return null;
  return out;
}
// propagación de incertidumbres al estilo A-level: { v, u } con u absoluta
const UNC = (() => {
  function run(src) {
    const t = src.match(/\d+(?:\.\d+)?|±|[-+*/^()%]/g) || []; if (t.join("") !== src) return null;
    let p = 0; const items = [], steps = [], peek = () => t[p], next = () => t[p++];
    const pct = x => x.v === 0 ? 0 : x.u / Math.abs(x.v) * 100, f = x => fmt(Number(x.toPrecision(3)));
    const prim = () => {
      const k = next();
      if (k === "(") { const e = add(); if (next() !== ")") throw 0; if (peek() === "±") { next(); const u = +next(); if (e.u) throw 0; const it = { v: e.v, u }; if (peek() === "%") { next(); it.u = Math.abs(e.v) * u / 100; } items.push(it); return it; } return e; }
      if (k === "-") { const e = pow(); return { v: -e.v, u: e.u }; }
      if (/^\d/.test(k)) { const v = +k; if (peek() === "±") { next(); let u = +next(); if (peek() === "%") { next(); u = Math.abs(v) * u / 100; } const it = { v, u }; items.push(it); return it; } return { v, u: 0 }; }
      throw 0;
    };
    const pow = () => { const b = prim(); if (peek() === "^") { next(); const neg = peek() === "-" ? (next(), -1) : 1; const n = neg * +next(); const v = b.v ** n, pc = pct(b) * Math.abs(n); if (b.u) steps.push(`potencia ${n}: ${f(pct(b))} % × ${Math.abs(n)} = ${f(pc)} %`); return { v, u: Math.abs(v) * pc / 100 }; } return b; };
    const mul = () => { let a = pow(); while (peek() === "*" || peek() === "/") { const o = next(), b = pow(); const v = o === "*" ? a.v * b.v : a.v / b.v, pc = pct(a) + pct(b);
        if (a.u || b.u) steps.push(`${o === "*" ? "producto" : "cociente"}: se suman los porcentajes ${f(pct(a))} % + ${f(pct(b))} % = ${f(pc)} %`); a = { v, u: Math.abs(v) * pc / 100 }; } return a; };
    const add = () => { let a = mul(); while (peek() === "+" || peek() === "-") { const o = next(), b = mul(); const v = o === "+" ? a.v + b.v : a.v - b.v, u = a.u + b.u;
        if (a.u || b.u) steps.push(`${o === "+" ? "suma" : "resta"}: se suman las absolutas ${f(a.u)} + ${f(b.u)} = ${f(u)}`); a = { v, u }; } return a; };
    const r = add(); if (p < t.length || !items.length) return null;
    return { ...r, items, steps };
  }
  return { run };
})();
const looksMath = q => {
  let s = q.replace(/^(calcula(r)?|cu[aá]nto es|resultado de|simplifica(r)?|reduc(e|ir)|simplify)\s+(la\s+|the\s+)?(fracci[oó]n\s+|fraction\s+)?/i, "").trim()
    .replace(/^(?:el\s+)?factorial\s+(?:de\s+|of\s+)?(\d+)$/i, "$1!").replace(/^(\d+)\s+factorial$/i, "$1!");
  const tw = s.toLowerCase().match(/^(seno|coseno|tangente|sine|cosine|tangent)\s+(?:de\s+|of\s+)?(-?[\d.,]+)\s*(?:°|º|grados|degrees)?$/);
  if (tw) s = { seno: "sin", sine: "sin", coseno: "cos", cosine: "cos", tangente: "tan", tangent: "tan" }[tw[1]] + "(" + tw[2] + ")";
  if (/^(pi|π)$/i.test(s)) return { s: "π", v: Math.PI };
  s = s.replace(/ra[ií]z\s+c[uú]bica\s+(?:de\s+)?(-?[\d.,]+)/gi, "cbrt($1)").replace(/ra[ií]z\s+(cuarta|quinta|sexta)\s+(?:de\s+)?([\d.,]+)/gi, (a, k, n) => `${n}^(1/${{ cuarta: 4, quinta: 5, sexta: 6 }[k.toLowerCase()]})`);
  if (!/\d/.test(s) && !/^(pi|π)$/i.test(s)) return null;
  if (!/^[\d\s.,+\-*/^%()×÷π√!e²³]+$|^.*\b(sqrt|cbrt|raiz|sin|cos|tan|sen|log\d*|log_\d+|logaritmo|ln|abs|pi)\b.*$|^[\d.,]+\s*(%|por ?ciento)\s+de(l)?\s+[\d.,]+$/i.test(s)) return null;
  if (!/[+\-*/^%×÷√!²³]|\b(sqrt|cbrt|raiz|sin|cos|tan|sen|log\d*|log_\d+|logaritmo|ln|abs)\b|por ?ciento/i.test(s.replace(/^-/, ""))) return null;
  if (/^\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?$/.test(s) && !/^(simplifica|reduc|simplify|calcula|cu[aá]nto es)/i.test(q.trim())) return null; // fechas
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
// Verbos irregulares en inglés (los 155 más usados), sin internet
const IRV = "arise|arose|arisen|surgir;awake|awoke|awoken|despertar(se);be|was/were|been|ser, estar;bear|bore|borne|soportar, dar a luz;beat|beat|beaten|golpear, vencer;become|became|become|llegar a ser, volverse;begin|began|begun|empezar;bend|bent|bent|doblar;bet|bet|bet|apostar;bind|bound|bound|atar, encuadernar;bite|bit|bitten|morder;bleed|bled|bled|sangrar;blow|blew|blown|soplar;break|broke|broken|romper;breed|bred|bred|criar;bring|brought|brought|traer;broadcast|broadcast|broadcast|emitir, retransmitir;build|built|built|construir;burn|burnt/burned|burnt/burned|quemar;burst|burst|burst|estallar, reventar;buy|bought|bought|comprar;cast|cast|cast|lanzar, repartir papeles;catch|caught|caught|coger, atrapar;choose|chose|chosen|elegir;cling|clung|clung|aferrarse;come|came|come|venir;cost|cost|cost|costar;creep|crept|crept|arrastrarse, deslizarse;cut|cut|cut|cortar;deal|dealt|dealt|tratar, repartir;dig|dug|dug|cavar;do|did|done|hacer;draw|drew|drawn|dibujar, sacar;dream|dreamt/dreamed|dreamt/dreamed|soñar;drink|drank|drunk|beber;drive|drove|driven|conducir;eat|ate|eaten|comer;fall|fell|fallen|caer;feed|fed|fed|alimentar;feel|felt|felt|sentir;fight|fought|fought|luchar, pelear;find|found|found|encontrar;flee|fled|fled|huir;fly|flew|flown|volar;forbid|forbade|forbidden|prohibir;forecast|forecast|forecast|pronosticar;forget|forgot|forgotten|olvidar;forgive|forgave|forgiven|perdonar;freeze|froze|frozen|congelar;get|got|got/gotten|conseguir, obtener, llegar;give|gave|given|dar;go|went|gone|ir;grind|ground|ground|moler;grow|grew|grown|crecer, cultivar;hang|hung|hung|colgar;have|had|had|tener, haber;hear|heard|heard|oír;hide|hid|hidden|esconder;hit|hit|hit|golpear;hold|held|held|sostener, celebrar;hurt|hurt|hurt|herir, doler;keep|kept|kept|guardar, mantener;kneel|knelt|knelt|arrodillarse;know|knew|known|saber, conocer;lay|laid|laid|poner, colocar;lead|led|led|guiar, dirigir;lean|leant/leaned|leant/leaned|apoyarse, inclinarse;leap|leapt/leaped|leapt/leaped|saltar;learn|learnt/learned|learnt/learned|aprender;leave|left|left|dejar, irse;lend|lent|lent|prestar;let|let|let|dejar, permitir;lie|lay|lain|tumbarse, yacer;light|lit|lit|encender, iluminar;lose|lost|lost|perder;make|made|made|hacer, fabricar;mean|meant|meant|significar, querer decir;meet|met|met|conocer, quedar con;mislead|misled|misled|engañar, despistar;mistake|mistook|mistaken|confundir;misunderstand|misunderstood|misunderstood|malinterpretar;overcome|overcame|overcome|superar;oversleep|overslept|overslept|quedarse dormido;overtake|overtook|overtaken|adelantar;pay|paid|paid|pagar;prove|proved|proven/proved|demostrar;put|put|put|poner;quit|quit|quit|dejar, abandonar;read|read|read|leer;ride|rode|ridden|montar;ring|rang|rung|sonar, llamar por teléfono;rise|rose|risen|subir, elevarse;run|ran|run|correr;say|said|said|decir;see|saw|seen|ver;seek|sought|sought|buscar;sell|sold|sold|vender;send|sent|sent|enviar;set|set|set|poner, fijar;sew|sewed|sewn|coser;shake|shook|shaken|agitar, temblar;shine|shone|shone|brillar;shoot|shot|shot|disparar;show|showed|shown|mostrar;shrink|shrank|shrunk|encoger;shut|shut|shut|cerrar;sing|sang|sung|cantar;sink|sank|sunk|hundir(se);sit|sat|sat|sentarse;sleep|slept|slept|dormir;slide|slid|slid|deslizar(se);smell|smelt/smelled|smelt/smelled|oler;speak|spoke|spoken|hablar;speed|sped|sped|ir a toda velocidad;spell|spelt/spelled|spelt/spelled|deletrear;spend|spent|spent|gastar, pasar (tiempo);spill|spilt/spilled|spilt/spilled|derramar;spin|spun|spun|girar, hilar;spit|spat|spat|escupir;split|split|split|partir, dividir;spoil|spoilt/spoiled|spoilt/spoiled|estropear, mimar;spread|spread|spread|extender, propagar;spring|sprang|sprung|saltar, brotar;stand|stood|stood|estar de pie;steal|stole|stolen|robar;stick|stuck|stuck|pegar, clavar;sting|stung|stung|picar;stink|stank|stunk|apestar;strike|struck|struck|golpear, hacer huelga;strive|strove|striven|esforzarse;swear|swore|sworn|jurar, decir palabrotas;sweep|swept|swept|barrer;swell|swelled|swollen|hincharse;swim|swam|swum|nadar;swing|swung|swung|balancear(se);take|took|taken|tomar, coger, llevar;teach|taught|taught|enseñar;tear|tore|torn|rasgar, romper;tell|told|told|decir, contar;think|thought|thought|pensar;throw|threw|thrown|lanzar, tirar;tread|trod|trodden|pisar;understand|understood|understood|entender;undertake|undertook|undertaken|emprender;undo|undid|undone|deshacer;upset|upset|upset|disgustar, alterar;wake|woke|woken|despertar(se);wear|wore|worn|llevar puesto;weave|wove|woven|tejer;weep|wept|wept|llorar;win|won|won|ganar;wind|wound|wound|enrollar, dar cuerda;withdraw|withdrew|withdrawn|retirar(se);wring|wrung|wrung|escurrir, retorcer;write|wrote|written|escribir".split(";").map(l => { const [b, p, pp, es] = l.split("|"); return { b, p, pp, es }; });
const irvFind = w => { w = w.toLowerCase(); return IRV.find(v => v.b === w) || IRV.find(v => v.p.split("/").includes(w) || v.pp.split("/").includes(w)); };
function sayEN(text) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = "en-GB"; const v = speechSynthesis.getVoices().find(x => /^en-GB/i.test(x.lang)) || speechSynthesis.getVoices().find(x => /^en/i.test(x.lang)); if (v) u.voice = v; u.rate = 0.9; speechSynthesis.speak(u); } catch {} }
// Conjugación completa de un verbo (tablas de Wikcionario), con las letras irregulares marcadas
async function conjugate(verb) {
  for (const page of [...new Set([verb, verb.replace(/se$/, "")])]) {
    const j = await net("https://es.wiktionary.org/w/api.php?" + new URLSearchParams({ action: "parse", page, prop: "text", format: "json", formatversion: "2", redirects: "1", origin: "*" }), { json: true, cloud: false }).catch(() => null);
    const html = j && j.parse && j.parse.text; if (!html) continue;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const tab = [...doc.querySelectorAll("table")].find(t => /Modo indicativo/.test(t.textContent)); if (!tab) continue;
    const cell = td => { td.querySelectorAll(".movil, sup").forEach(x => x.remove()); let out = ""; const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) out += esc(c.textContent); else if (c.nodeType === 1 && c.tagName === "SPAN" && /bold/.test(c.getAttribute("style") || "")) out += `<b>${esc(c.textContent)}</b>`; else if (c.nodeType === 1) walk(c); } }; walk(td); return out.replace(/\s+/g, " ").replace(/\u2002/g, " ").trim(); };
    const np = {}, moods = []; let mood = null;
    for (const tr of tab.querySelectorAll("tr")) {
      const ths = tr.querySelectorAll("th"), tds = tr.querySelectorAll("td"), h = (ths[0] ? ths[0].textContent : "").trim();
      if (!tds.length && ths.length === 1 && /^Modo /.test(h)) { mood = { name: h.replace(/^Modo /, ""), tenses: [] }; moods.push(mood); continue; }
      if (/^(Infinitivo|Gerundio|Participio)$/.test(h) && tds.length) { np[h] = cell(tds[0]); continue; }
      if (!mood || tds.length < 6 || !h) continue;
      const forms = [...tds].map(cell).filter((_, i) => i !== 2);   // sin «vos»
      mood.tenses.push({ name: h.replace(/†/g, "").trim(), old: /†/.test(h), forms: mood.name === "imperativo" ? forms.slice(1) : forms });
    }
    if (!moods.length) continue;
    const ind = moods.find(m => m.name === "indicativo"), cond = moods.find(m => m.name === "condicional");
    if (ind) ind.tenses.forEach(t => { if (t.name === "Pretérito perfecto") t.name = "Pretérito perfecto simple"; });
    if (ind && cond) { ind.tenses.push(...cond.tenses); moods.splice(moods.indexOf(cond), 1); }
    return { verb: page, np, moods };
  }
  return null;
}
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


/* ---------- graficador ---------- */
function plot(el, exprs) {
  const fns = exprs.map(e => { const f = compile(e.replace(/^(y|f\(x\))\s*=\s*/i, "")); f({ x: 1 }); return { e, f }; });
  const COL = ["#e6e4df", "#c9bfa6", "#7d8fa3", "#8aa384", "#b98a7e"];
  const cv = $("canvas", el), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
  let cx = 0, cy = 0, sc = W / 20, mx = null, my = null;
  // puntos clave: cortes con los ejes, máximos y mínimos, y cortes entre curvas
  const KP = [], ev = (o, x) => { try { const y = o.f({ x }); return Number.isFinite(y) ? y : NaN; } catch { return NaN; } };
  const addKP = (x, y, t, k) => { if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y) > 1e6) return; x = Math.abs(x) < 1e-9 ? 0 : x; y = Math.abs(y) < 1e-9 ? 0 : y; if (!KP.some(p => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)) KP.push({ x, y, t, k }); };
  const roots = (h, lo, hi, step) => { const out = []; let px = lo, pv = h(px); for (let x = lo + step; x <= hi; x += step) { const v = h(x); if (Number.isFinite(v) && Number.isFinite(pv) && (v === 0 || pv * v < 0)) { let a = px, b = x; for (let i = 0; i < 60; i++) { const m = (a + b) / 2, hm = h(m); if (!Number.isFinite(hm)) break; if (h(a) * hm <= 0) b = m; else a = m; } const r = (a + b) / 2; if (Math.abs(h(r)) < 1e-6) out.push(r); } px = x; pv = v; } return out; };
  fns.forEach((o, k) => {
    const f = x => ev(o, x);
    addKP(0, f(0), "corte con el eje y", k);
    roots(f, -60, 60, 0.01).forEach(r => addKP(r, 0, "corte con el eje x", k));
    const s = x => (f(x + 1e-5) - f(x - 1e-5)) / 2e-5;
    let px = -60, ps = s(px);
    for (let x = -60 + 0.01; x <= 60; x += 0.01) { const v = s(x); if (Number.isFinite(v) && Number.isFinite(ps) && ps * v < 0 && Math.abs(ps - v) < 50) { let a = px, b = x; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (s(a) * s(m) <= 0) b = m; else a = m; } const r = (a + b) / 2; addKP(r, f(r), ps < 0 ? "mínimo" : "máximo", k); } px = x; ps = v; }
  });
  for (let i = 0; i < fns.length; i++) for (let j = i + 1; j < fns.length; j++) roots(x => ev(fns[i], x) - ev(fns[j], x), -60, 60, 0.01).forEach(r => addKP(r, ev(fns[i], r), "corte entre curvas", i));
  const r4 = v => fmt(Math.round(v * 1e4) / 1e4, 8);
  const draw = () => {
    g.clearRect(0, 0, W, H);
    const X = x => W / 2 + (x - cx) * sc, Y = y => H / 2 - (y - cy) * sc;
    const step = Math.pow(10, Math.floor(Math.log10(80 / sc))) * ([1, 2, 5].find(k => Math.pow(10, Math.floor(Math.log10(80 / sc))) * k * sc >= 40) || 10);
    g.lineWidth = 1; g.font = "10px IBM Plex Mono, Consolas, monospace"; g.fillStyle = "#62626a";
    for (let x = Math.ceil((cx - W / 2 / sc) / step) * step; X(x) < W; x += step) { g.strokeStyle = Math.abs(x) < step / 2 ? "#3f3f46" : "#1d1d22"; g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), H); g.stroke(); if (Math.abs(x) > step / 2) g.fillText(+x.toPrecision(6) + "", X(x) + 3, Math.min(H - 4, Math.max(12, Y(0) + 12))); }
    for (let y = Math.ceil((cy - H / 2 / sc) / step) * step; Y(y) > 0; y += step) { g.strokeStyle = Math.abs(y) < step / 2 ? "#3f3f46" : "#1d1d22"; g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); g.stroke(); if (Math.abs(y) > step / 2) g.fillText(+y.toPrecision(6) + "", Math.min(W - 30, Math.max(3, X(0) + 4)), Y(y) - 3); }
    fns.forEach((o, k) => {
      g.strokeStyle = COL[k % COL.length]; g.lineWidth = 1.8; g.beginPath(); let pen = false, last;
      for (let px = 0; px <= W; px += 1) { const x = cx + (px - W / 2) / sc; let y; try { y = o.f({ x }); } catch { y = NaN; }
        if (!isFinite(y) || (last !== undefined && Math.abs(Y(y) - last) > H * 2)) { pen = false; last = undefined; continue; }
        const py = Y(y); pen ? g.lineTo(px, py) : g.moveTo(px, py); pen = true; last = py; }
      g.stroke();
    });
    let near = null;
    for (const p of KP) { const qx = X(p.x), qy = Y(p.y); if (qx < -5 || qx > W + 5 || qy < -5 || qy > H + 5) continue; const hot = mx !== null && Math.hypot(qx - mx, qy - my) < 9; if (hot && !near) near = p;
      g.fillStyle = "#0b0b0d"; g.strokeStyle = hot ? "#e6e4df" : "#8a8a92"; g.lineWidth = 1.5; g.beginPath(); g.arc(qx, qy, hot ? 5 : 3.5, 0, 7); g.fill(); g.stroke(); }
    if (near) { $(".pcoord", el).textContent = `${near.t}: (${r4(near.x)}, ${r4(near.y)})`; return; }
    if (mx !== null) { const x = cx + (mx - W / 2) / sc; g.strokeStyle = "#2e2e35"; g.beginPath(); g.moveTo(mx, 0); g.lineTo(mx, H); g.stroke();
      const vals = fns.map((o, k) => { let y; try { y = o.f({ x }); } catch {} if (isFinite(y)) { g.fillStyle = COL[k % COL.length]; g.beginPath(); g.arc(mx, Y(y), 3.5, 0, 7); g.fill(); } return isFinite(y) ? fmt(y, 6) : "—"; });
      $(".pcoord", el).textContent = `x = ${fmt(x, 6)}   ` + vals.map((v, k) => (fns.length > 1 ? `y${k + 1}` : "y") + " = " + v).join("   "); }
  };
  let drag = null;
  cv.onmousedown = e => drag = { x: e.clientX, y: e.clientY, cx, cy };
  window.addEventListener("mouseup", () => drag = null);
  cv.onmousemove = e => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; if (drag) { cx = drag.cx - (e.clientX - drag.x) / sc; cy = drag.cy + (e.clientY - drag.y) / sc; } draw(); };
  cv.onmouseleave = () => { mx = null; $(".pcoord", el).textContent = "arrastra para moverte · rueda para hacer zoom"; draw(); };
  cv.onwheel = e => { e.preventDefault(); const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; const wx = cx + (px - W / 2) / sc, wy = cy - (py - H / 2) / sc; sc *= e.deltaY < 0 ? 1.15 : 1 / 1.15; sc = Math.min(Math.max(sc, 0.5), 5000); cx = wx - (px - W / 2) / sc; cy = wy + (py - H / 2) / sc; draw(); };
  $(".preset", el).onclick = () => { cx = 0; cy = 0; sc = W / 20; draw(); };
  draw();
}

/* ---------- fútbol: clasificación, resultados y próximo partido (datos públicos de ESPN) ---------- */
const LEAGUES = { "esp.1": "LaLiga", "esp.2": "LaLiga Hypermotion", "eng.1": "Premier League", "ita.1": "Serie A", "ger.1": "Bundesliga", "fra.1": "Ligue 1" };
const LEAGUE_Q = [[/^(la ?liga( ea sports)?|liga espanola|primera division|liga santander)$/, "esp.1"], [/^(la ?liga 2|la ?liga hypermotion|segunda division|liga smartbank)$/, "esp.2"], [/^(premier( league)?|liga inglesa)$/, "eng.1"], [/^(serie a|calcio|liga italiana)$/, "ita.1"], [/^(bundesliga|liga alemana)$/, "ger.1"], [/^(ligue 1|liga francesa)$/, "fra.1"]];
// nombres que solo pueden ser un club (los que coinciden con una ciudad necesitan «partido», «resultado»…)
const CLUBS = { "real madrid": "real madrid", "el madrid": "real madrid", "atletico de madrid": "atletico madrid", "atletico madrid": "atletico madrid", "atleti": "atletico madrid", "barca": "barcelona", "fc barcelona": "barcelona", "barcelona fc": "barcelona", "real sociedad": "real sociedad", "la real": "real sociedad", "real betis": "real betis", "betis": "real betis", "athletic club": "athletic club", "athletic bilbao": "athletic club", "athletic de bilbao": "athletic club", "rayo vallecano": "rayo vallecano", "celta": "celta vigo", "celta de vigo": "celta vigo", "osasuna": "osasuna", "espanyol": "espanyol", "rcd espanyol": "espanyol", "alaves": "alaves", "deportivo alaves": "alaves", "sevilla fc": "sevilla", "valencia cf": "valencia", "villarreal cf": "villarreal", "getafe cf": "getafe", "girona fc": "girona", "rcd mallorca": "mallorca", "levante ud": "levante", "elche cf": "elche", "real oviedo": "real oviedo", "deportivo de la coruna": "deportivo la coruna", "depor": "deportivo la coruna", "racing de santander": "racing santander", "real valladolid": "real valladolid", "real zaragoza": "real zaragoza", "sporting de gijon": "sporting gijon", "cd leganes": "leganes", "ud las palmas": "las palmas", "real murcia": "real murcia",
  "manchester united": "manchester united", "man united": "manchester united", "man utd": "manchester united", "manchester city": "manchester city", "man city": "manchester city", "liverpool fc": "liverpool", "arsenal": "arsenal", "chelsea fc": "chelsea", "tottenham": "tottenham hotspur", "spurs": "tottenham hotspur", "juventus": "juventus", "juve": "juventus", "inter de milan": "internazionale", "inter milan": "internazionale", "ac milan": "ac milan", "napoles": "napoli", "ssc napoli": "napoli", "as roma": "as roma", "bayern": "bayern munich", "bayern de munich": "bayern munich", "bayern munich": "bayern munich", "borussia dortmund": "borussia dortmund", "dortmund": "borussia dortmund", "psg": "paris saint germain", "paris saint germain": "paris saint germain" };
const SPORT_WORDS = /^(resultados?|partido|partidos|proximo partido|proximos partidos|cuando juega|calendario|clasificacion|como va|como quedo|marcador)\s+(?:de(?:l)?\s+|la\s+|el\s+)?|\s+(hoy|ayer|resultado|resultados|partido|en directo|clasificacion|calendario|fc|cf|cd|ud)$/g;
function footballQuery(q) {
  const n0 = norm(q), sporty = SPORT_WORDS.test(n0); SPORT_WORDS.lastIndex = 0;
  const n = n0.replace(SPORT_WORDS, " ").replace(SPORT_WORDS, " ").replace(/\s+/g, " ").trim(); SPORT_WORDS.lastIndex = 0;
  const lg = LEAGUE_Q.find(([re]) => re.test(n)); if (lg) return { league: lg[1] };
  if (/^clasificacion (de )?(la )?liga$/.test(n0)) return { league: "esp.1" };
  if (CLUBS[n]) return { team: CLUBS[n] };
  if (sporty && n.length >= 4 && n.split(" ").length <= 4) return { team: n, loose: true };
  return null;
}
async function espn(path, ttl = 60e3) {
  const k = "espn:" + path; try { const c = JSON.parse(localStorage.getItem(k) || "null"); if (c && Date.now() - c.t < ttl) return c.d; } catch {}
  const d = await net("https://site.api.espn.com/apis/" + path, { json: true, cloud: false });
  try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), d })); } catch {}
  return d;
}
async function findTeam(name) {
  for (const lg of Object.keys(LEAGUES)) {
    const d = await espn(`site/v2/sports/soccer/${lg}/teams`, 7 * 864e5).catch(() => null); if (!d) continue;
    const ts = d.sports[0].leagues[0].teams.map(x => x.team);
    const hit = ts.find(t => [t.displayName, t.shortDisplayName, t.name, t.location].some(v => norm(v) === name)) || ts.find(t => norm(t.displayName).includes(name) && name.length >= 5);
    if (hit) return { lg, t: hit };
  }
  return null;
}
const kickoff = iso => { const d = new Date(iso); return d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); };
const logo = (t, s = 18) => t && t.logo ? `<img src="${esc(t.logo)}" alt="" width="${s}" height="${s}" style="object-fit:contain;flex:none" loading="lazy">` : `<span style="width:${s}px;flex:none"></span>`;
function matchRow(e) {
  const c = e.competitions[0], st = c.status.type, cs = c.competitors.slice().sort((p, q) => (p.homeAway === "home" ? -1 : 1));
  const tm = x => ({ name: x.team.shortDisplayName || x.team.displayName, logo: x.team.logo || (x.team.logos && x.team.logos[0] && x.team.logos[0].href), score: typeof x.score === "object" ? x.score.displayValue : x.score, win: x.winner });
  const [h, a2] = cs.map(tm), live = st.state === "in", done = st.completed;
  const mid = done || live ? `<b class="fbs${live ? " live" : ""}">${esc(h.score ?? "")}–${esc(a2.score ?? "")}</b>` : `<span class="fbk">${esc(kickoff(e.date).split(" · ")[1])}</span>`;
  return `<div class="fbm"><span class="fbd">${live ? `<i class="fbl">EN DIRECTO ${esc(c.status.displayClock || "")}</i>` : esc(done ? new Date(e.date).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : kickoff(e.date).split(" · ")[0])}</span><span class="fbt fbh${h.win ? " w" : ""}">${esc(h.name)} ${logo(h)}</span>${mid}<span class="fbt${a2.win ? " w" : ""}">${logo(a2)} ${esc(a2.name)}</span></div>`;
}

/* ---------- ecuaciones ---------- */
// coeficientes racionales de un polinomio de grado ≤ 2 en x (o null)
function quadCo(expr) {
  let P; try { P = CAS.expand(CAS.simp(CAS.parse(expr)), true); } catch { return null; }
  const co = { 0: [0, 1], 1: [0, 1], 2: [0, 1] };
  for (const t of P.k === "+" ? P.a : [P]) {
    const [c, rest] = CAS.split(t); let n;
    if (rest.k === "n") n = 0; else if (rest.k === "x") n = 1; else if (rest.k === "^" && rest.b.k === "x" && rest.e.k === "n" && rest.e.r[1] === 1) n = rest.e.r[0]; else return null;
    if (n < 0 || n > 2) return null; co[n] = CAS.rAdd(co[n], c);
  }
  return { a: co[2], b: co[1], c: co[0], P };
}
const qRoots = ({ a, b, c }) => { const A = CAS.rVal(a), B = CAS.rVal(b), C = CAS.rVal(c); if (!A) return B ? [-C / B] : []; const D = B * B - 4 * A * C; if (D < -1e-12) return []; const s = Math.sqrt(Math.max(0, D)); return s < 1e-12 ? [-B / (2 * A)] : [(-B - s) / (2 * A), (-B + s) / (2 * A)].sort((p, q) => p - q); };
// Sistemas de dos ecuaciones con x e y: dos lineales (exacto) o una lineal y otra de segundo grado (por sustitución)
function toRat(v) { if (!Number.isFinite(v)) return null; let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = v; for (let i = 0; i < 20; i++) { const a = Math.floor(x); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1]; if (k1 > 100000) return null; if (Math.abs(v - h1 / k1) < 1e-9) return CAS.R(h1, k1); x = 1 / (x - a); if (!Number.isFinite(x)) break; } return Math.abs(v - h1 / k1) < 1e-9 ? CAS.R(h1, k1) : null; }
function solveSystem(e1, e2) {
  const mk = e => { const [l, r] = e.split("="); const f = compile("(" + l + ")-(" + r + ")"); return (x, y) => f({ x, y }); };
  const f1 = mk(e1), f2 = mk(e2), pts = [[0, 0], [1, 0], [0, 1], [2, 3], [-1.5, 2.5], [3, -2]];
  const lin = f => { const c = f(0, 0), a = f(1, 0) - c, b = f(0, 1) - c; return pts.every(([x, y]) => Math.abs(f(x, y) - (a * x + b * y + c)) < 1e-7 * Math.max(1, Math.abs(f(x, y)))) ? { a, b, c } : null; };
  let L1 = lin(f1), L2 = lin(f2), Q = null;
  const rH = CAS.rH, F = CAS.frac, lines = [], line = (l, x) => lines.push(`<div class="cl"><span>${l}</span><b>${x}</b></div>`);
  const rat = v => toRat(v), num = v => { const r = rat(v); return r ? rH(r) : CAS.numH(v); };
  const term = (k, v, first) => { if (Math.abs(k) < 1e-12) return ""; const r = rat(Math.abs(k)), co = r && r[0] === r[1] ? "" : (r ? rH(r) : CAS.numH(Math.abs(k))); return (k < 0 ? (first ? "−" : " − ") : first ? "" : " + ") + co + "<i>" + v + "</i>"; };
  const linH = (a, b, c) => { const t1 = term(a, "x", true), t2 = term(b, "y", !t1); return (t1 + t2 || "0") + " = " + num(-c); };
  if (L1 && L2) {
    const D = L1.a * L2.b - L2.a * L1.b;
    line("(1)", linH(L1.a, L1.b, L1.c)); line("(2)", linH(L2.a, L2.b, L2.c));
    if (Math.abs(D) < 1e-12) return { lines, kind: "sistema lineal", sols: [], text: "No tiene solución única (las rectas son paralelas o la misma)" };
    const x = (-L1.c * L2.b + L2.c * L1.b) / D, yy = (L1.a * -L2.c - L2.a * -L1.c) / D;
    line("Δ = <i>a</i>₁<i>b</i>₂ − <i>a</i>₂<i>b</i>₁ =", num(D));
    const xn = -L1.c * L2.b + L2.c * L1.b, yn = L1.a * -L2.c - L2.a * -L1.c, Dd = D;
    line("<i>x</i> = " + F("<i>c</i>₁<i>b</i>₂ − <i>c</i>₂<i>b</i>₁", "Δ") + " =", Dd === 1 ? num(xn) : F(num(xn), num(Dd)) + " = " + num(x));
    line("<i>y</i> = " + F("<i>a</i>₁<i>c</i>₂ − <i>a</i>₂<i>c</i>₁", "Δ") + " =", Dd === 1 ? num(yn) : F(num(yn), num(Dd)) + " = " + num(yy));
    return { lines, kind: "sistema lineal", sols: [[num(x), num(yy)]] };
  }
  // una lineal y otra no: despejar en la lineal y sustituir
  if (!L1 && !L2) return null;
  const L = L1 || L2, G = L1 ? f2 : f1;
  line("lineal:", linH(L.a, L.b, L.c));
  let solveFor = Math.abs(L.b) > 1e-12 ? "y" : "x";
  const yOf = x => -(L.a * x + L.c) / L.b, xOf = y => -(L.b * y + L.c) / L.a;
  const g = solveFor === "y" ? (t => G(t, yOf(t))) : (t => G(xOf(t), t));
  const c = g(0), A = (g(1) + g(-1)) / 2 - c, B = (g(1) - g(-1)) / 2;
  if (![2, -3, 0.5, 4].every(t => Math.abs(g(t) - (A * t * t + B * t + c)) < 1e-7 * Math.max(1, Math.abs(g(t))))) return null;
  const v = solveFor === "y" ? "x" : "y", other = solveFor;
  if (solveFor === "y") line("despejando:", `<i>y</i> = ${CAS.H(CAS.simp(CAS.add(CAS.mul(CAS.N(rat(-L.a / L.b) || [0, 1]), CAS.X), CAS.N(rat(-L.c / L.b) || [0, 1]))))}`);
  else line("despejando:", `<i>x</i> = ${num(-L.c / L.a)}`);
  const ra = rat(A), rb = rat(B), rc = rat(c); if (!ra || !rb || !rc) return null;
  const quad = CAS.simp(CAS.add(CAS.mul(CAS.N(ra), CAS.pw(CAS.X, CAS.N(2))), CAS.mul(CAS.N(rb), CAS.X), CAS.N(rc)));
  line("sustituyendo:", CAS.H(quad).replace(/<i>x<\/i>/g, "<i>" + v + "</i>") + " = 0");
  let dA = A, dB = B, dC = c;
  if ([ra, rb, rc].every(r => r[1] === 1)) { let g = CAS.gcd(CAS.gcd(ra[0], rb[0]), rc[0]); if (ra[0] < 0) g = -g; if (g !== 1) { dA = A / g; dB = B / g; dC = c / g; const q2 = CAS.simp(CAS.add(CAS.mul(CAS.N([ra[0] / g, 1]), CAS.pw(CAS.X, CAS.N(2))), CAS.mul(CAS.N([rb[0] / g, 1]), CAS.X), CAS.N([rc[0] / g, 1]))); line("dividiendo entre " + String(g).replace("-", "−") + ":", CAS.H(q2).replace(/<i>x<\/i>/g, "<i>" + v + "</i>") + " = 0"); } }
  const roots = [];
  if (Math.abs(A) < 1e-12) { if (Math.abs(B) > 1e-12) roots.push(-c / B); }
  else { const Dq = B * B - 4 * A * c; if (Dq >= -1e-12) { const s = Math.sqrt(Math.max(Dq, 0)); roots.push((-B - s) / (2 * A)); if (s > 1e-12) roots.push((-B + s) / (2 * A)); } line("Δ = <i>b</i><sup>2</sup> − 4<i>ac</i> =", num(dB * dB - 4 * dA * dC)); }
  roots.sort((p, q) => p - q);
  if (!roots.length) return { lines, kind: "sistema", sols: [], text: "No hay puntos de corte reales" };
  const sols = roots.map(t => { const o = solveFor === "y" ? yOf(t) : xOf(t); return v === "x" ? [num(t), num(o)] : [num(o), num(t)]; });
  return { lines, kind: "sistema (sustitución)", sols };
}
// Ecuaciones de grado 1 y 2 con coeficientes racionales: pasos exactos, con fracciones y raíces simplificadas
function exactSolve(eq) {
  const [l, r] = eq.split("="); if (r === undefined) return null;
  let P; try { P = CAS.expand(CAS.simp(CAS.add(CAS.parse(l), CAS.mul(CAS.N(-1), CAS.parse(r)))), true); } catch { return null; }
  const co = { 0: [0, 1], 1: [0, 1], 2: [0, 1] };
  for (const t of P.k === "+" ? P.a : [P]) {
    const [c, rest] = CAS.split(t); let n;
    if (rest.k === "n") n = 0; else if (rest.k === "x") n = 1; else if (rest.k === "^" && rest.b.k === "x" && rest.e.k === "n" && rest.e.r[1] === 1) n = rest.e.r[0]; else return null;
    if (n < 0 || n > 2) return null; co[n] = CAS.rAdd(co[n], c);
  }
  const [c, b, a] = [co[0], co[1], co[2]], rH = CAS.rH, z = x => x[0] === 0, F = CAS.frac, R = CAS.R, mul = CAS.rMul, neg = CAS.rNeg, add = CAS.rAdd;
  const P2 = P.k === "n" ? null : P, L = [], line = (l, x) => L.push(`<div class="cl"><span>${l}</span><b>${x}</b></div>`);
  if (P2) line("", CAS.H(P2) + " = 0");
  if (z(a)) {
    if (z(b)) return { kind: z(c) ? "identidad" : "sin solución", lines: L, sols: [], text: z(c) ? "Se cumple para todo <i>x</i>" : "No tiene solución" };
    const x = mul(neg(c), R(b[1], b[0]));
    if (!(b[0] === 1 && b[1] === 1)) { line("", `${b[0] === -1 && b[1] === 1 ? "−" : rH(b)}<i>x</i> = ${rH(neg(c))}`); if (b[1] === 1 && c[1] === 1 && x[1] === 1 && Math.abs(b[0]) !== 1) line("", `<i>x</i> = ${F(rH(neg(c)), rH(b))}`); }
    return { kind: "primer grado", lines: L, sols: [rH(x)], approx: x[1] !== 1 ? [x[0] / x[1]] : null };
  }
  const D = add(mul(b, b), neg(mul([4, 1], mul(a, c))));
  line("<i>a</i> = " + rH(a) + ", <i>b</i> = " + rH(b) + ", <i>c</i> = " + rH(c), "");
  const par = x => x[0] < 0 ? "(" + rH(x) + ")" : rH(x);
  line("Δ = <i>b</i><sup>2</sup> − 4<i>ac</i> =", `${par(b)}<sup>2</sup> − 4·${par(a)}·${par(c)} = ${rH(D)}`);
  const twoA = mul([2, 1], a), A = mul(neg(b), R(twoA[1], twoA[0]));
  line("<i>x</i> =", `${F("−<i>b</i> ± √Δ", "2<i>a</i>")} = ${F(`${rH(neg(b))} ± √${D[1] === 1 ? (D[0] < 0 ? "(" + rH(D) + ")" : rH(D)) : "(" + rH(D) + ")"}`, rH(twoA))}`);
  if (z(D)) return { kind: "segundo grado", lines: L, sols: [rH(A)], note: "Δ = 0 → una solución doble" };
  // √|Δ| = (k/q)·√m
  const absD = D[0] < 0 ? neg(D) : D, exact = CAS.rRoot(absD, [1, 2]);
  let k = 1, m = absD[0] * absD[1], q = absD[1];
  if (exact) m = 1; else { for (let f = Math.floor(Math.sqrt(m)); f > 1; f--) if (m % (f * f) === 0) { k = f; m /= f * f; break; } }
  const Bcoef = exact ? mul(exact, R(Math.abs(twoA[1]), Math.abs(twoA[0]))) : mul(R(k, q), R(Math.abs(twoA[1]), Math.abs(twoA[0])));
  if (D[0] > 0) {
    if (exact) {
      const x1 = add(A, neg(Bcoef)), x2 = add(A, Bcoef);
      return { kind: "segundo grado", lines: L, sols: [rH(x1), rH(x2)], approx: [x1, x2].some(x => x[1] !== 1) ? [x1[0] / x1[1], x2[0] / x2[1]] : null };
    }
    const den = Bcoef[1] * A[1] / CAS.gcd(Bcoef[1], A[1]), An = A[0] * den / A[1], Bn = Bcoef[0] * den / Bcoef[1];
    const surd = (Bn === 1 ? "" : Bn) + "√" + m, num = (An ? An + " ± " : "±") + surd;
    if (k !== 1 || q !== 1) line("√" + rH(D) + " =", (q === 1 ? k : F(k, q)) + "√" + m);
    const v = Math.sqrt(m) * Bcoef[0] / Bcoef[1], a0 = A[0] / A[1];
    return { kind: "segundo grado", lines: L, exactForm: den === 1 ? num.replace(/-/g, "−") : F(num.replace(/-/g, "−"), den), sols: [CAS.numH(a0 - v), CAS.numH(a0 + v)], approxOnly: true };
  }
  const reH = z(A) ? "" : rH(A) + " ", imH = (Bcoef[0] === Bcoef[1] && m === 1 ? "" : Bcoef[1] === 1 ? Bcoef[0] : F(Bcoef[0], Bcoef[1])) + (m === 1 ? "" : "√" + m) + "<i>i</i>";
  return { kind: "segundo grado", lines: L, note: "Δ < 0 → no hay soluciones reales; las complejas son:", sols: [reH + "− " + imH, reH + "+ " + imH] };
}
function solveEq(eq) {
  const [l, r] = eq.split("="); const f = compile("(" + l + ")-(" + (r || "0") + ")");
  const F = x => f({ x });
  const c = F(0), a = (F(1) + F(-1)) / 2 - c, b = (F(1) - F(-1)) / 2;
  const poly = x => a * x * x + b * x + c, ok = [2, 3, -2.5, 7].every(x => Math.abs(F(x) - poly(x)) <= 1e-7 * Math.max(1, Math.abs(F(x))));
  const r6 = v => Math.abs(v) < 1e-12 ? 0 : +v.toPrecision(10);
  if (ok && Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return { kind: Math.abs(c) < 1e-12 ? "identidad" : "sin solución", steps: [], sols: [] };
    return { kind: "primer grado", steps: [`${fmt(b)}·x ${c >= 0 ? "+" : "−"} ${fmt(Math.abs(c))} = 0`, `x = ${fmt(-c)} / ${fmt(b)}`], sols: [r6(-c / b)] };
  }
  if (ok) {
    const D = b * b - 4 * a * c;
    const steps = [`${fmt(a)}·x² ${b >= 0 ? "+" : "−"} ${fmt(Math.abs(b))}·x ${c >= 0 ? "+" : "−"} ${fmt(Math.abs(c))} = 0`, `Δ = b² − 4ac = ${fmt(b * b)} ${4 * a * c >= 0 ? "−" : "+"} ${fmt(Math.abs(4 * a * c))} = ${fmt(D)}`];
    if (D < -1e-12) { const re = -b / (2 * a), im = Math.sqrt(-D) / (2 * a); steps.push("Δ < 0 → dos soluciones complejas"); return { kind: "segundo grado", steps, sols: [`${fmt(r6(re))} + ${fmt(Math.abs(r6(im)))}i`, `${fmt(r6(re))} − ${fmt(Math.abs(r6(im)))}i`] }; }
    steps.push(`x = (−b ± √Δ) / 2a = (${fmt(-b)} ± ${fmt(Math.sqrt(Math.max(D, 0)))}) / ${fmt(2 * a)}`);
    const s1 = r6((-b + Math.sqrt(Math.max(D, 0))) / (2 * a)), s2 = r6((-b - Math.sqrt(Math.max(D, 0))) / (2 * a));
    return { kind: "segundo grado", steps, sols: Math.abs(D) < 1e-12 ? [s1] : [s1, s2].sort((x, y) => x - y) };
  }
  // otras ecuaciones: búsqueda numérica de raíces
  const sols = []; let px = -200, pv = F(px);
  for (let i = 1; i <= 8000; i++) { const x = -200 + i * 0.05, v = F(x); if (isFinite(v) && isFinite(pv) && (v === 0 || pv * v < 0)) { let lo = px, hi = x; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (F(lo) * F(m) <= 0) hi = m; else lo = m; } const z = r6((lo + hi) / 2); if (Math.abs(F(z)) < 1e-6 && !sols.some(s => Math.abs(s - z) < 1e-6)) sols.push(z); } px = x; pv = v; }
  return { kind: "numérica", steps: ["Raíces encontradas entre −200 y 200"], sols: sols.slice(0, 12) };
}

const physNm = n => { const AC = { electron: "electrón", proton: "protón", neutron: "neutrón", numero: "número", gravitacion: "gravitación", aceleracion: "aceleración", especifico: "específico", fusion: "fusión", vaporizacion: "vaporización", presion: "presión", atmosferica: "atmosférica", atomica: "atómica", astronomica: "astronómica", vacio: "vacío", tierra: "Tierra", luna: "Luna", sol: "Sol", marte: "Marte", coulomb: "Coulomb", planck: "Planck", avogadro: "Avogadro", boltzmann: "Boltzmann", stefan: "Stefan", rydberg: "Rydberg", estandar: "estándar", electrica: "eléctrica", magnetica: "magnética" }; return n.split(" ").map(w => AC[w] || w).join(" "); };
/* ---------- constantes físicas (CODATA 2018) ---------- */
const PHYS = [
  [["velocidad de la luz", "speed of light"], "c", "299 792 458", "m/s", "exacta"],
  [["constante de gravitacion", "constante gravitacional", "constante de gravitacion universal", "g grande", "gravitational constant"], "G", "6,674 30 × 10⁻¹¹", "m³·kg⁻¹·s⁻²", ""],
  [["gravedad", "aceleracion de la gravedad", "gravedad terrestre", "gravedad estandar", "g", "g pequena", "gravedad en la tierra", "gravity", "acceleration due to gravity"], "g", "9,806 65", "m/s²", "valor estándar · en los problemas se usa 9,8 o 9,81"],
  [["gravedad en la luna", "gravedad lunar"], "g☾", "1,62", "m/s²", "superficie de la Luna"],
  [["gravedad en marte"], "g♂", "3,71", "m/s²", "superficie de Marte"],
  [["densidad del agua"], "ρ", "1 000", "kg/m³", "a 4 °C · a 25 °C son 997"],
  [["densidad del aire"], "ρ", "1,225", "kg/m³", "a nivel del mar y 15 °C"],
  [["velocidad del sonido", "velocidad del sonido en el aire", "speed of sound"], "v", "343", "m/s", "en aire a 20 °C · en agua ≈ 1 480"],
  [["calor especifico del agua", "capacidad calorifica del agua", "specific heat capacity of water"], "c", "4 186", "J·kg⁻¹·K⁻¹", "agua líquida"],
  [["calor latente de fusion del hielo", "calor latente de fusion del agua", "calor latente de fusion"], "L_f", "3,34 × 10⁵", "J/kg", "hielo a 0 °C"],
  [["calor latente de vaporizacion del agua", "calor latente de vaporizacion"], "L_v", "2,26 × 10⁶", "J/kg", "agua a 100 °C"],
  [["radio del sol", "radio solar"], "R☉", "696 340", "km", ""],
  [["radio de la luna", "radio lunar"], "R☾", "1 737", "km", "radio medio"],
  [["constante de planck", "planck"], "h", "6,626 070 15 × 10⁻³⁴", "J·s", "exacta"],
  [["constante de planck reducida", "h barra"], "ħ", "1,054 571 817 × 10⁻³⁴", "J·s", ""],
  [["carga del electron", "carga elemental"], "e", "1,602 176 634 × 10⁻¹⁹", "C", "exacta"],
  [["masa del electron"], "mₑ", "9,109 383 7015 × 10⁻³¹", "kg", ""],
  [["masa del proton"], "mₚ", "1,672 621 923 69 × 10⁻²⁷", "kg", ""],
  [["masa del neutron"], "mₙ", "1,674 927 498 04 × 10⁻²⁷", "kg", ""],
  [["numero de avogadro", "constante de avogadro"], "Nₐ", "6,022 140 76 × 10²³", "mol⁻¹", "exacta"],
  [["constante de boltzmann", "boltzmann"], "k_B", "1,380 649 × 10⁻²³", "J/K", "exacta"],
  [["constante de los gases", "constante universal de los gases", "r gases", "constante de los gases ideales"], "R", "8,314 462 618", "J·mol⁻¹·K⁻¹", ""],
  [["permitividad del vacio", "epsilon cero", "permitividad electrica del vacio"], "ε₀", "8,854 187 8128 × 10⁻¹²", "F/m", ""],
  [["permeabilidad del vacio", "mu cero", "permeabilidad magnetica del vacio"], "μ₀", "1,256 637 062 12 × 10⁻⁶", "N/A²", ""],
  [["constante de coulomb", "k de coulomb", "constante electrica"], "k", "8,987 551 7923 × 10⁹", "N·m²·C⁻²", ""],
  [["constante de stefan boltzmann", "stefan boltzmann"], "σ", "5,670 374 419 × 10⁻⁸", "W·m⁻²·K⁻⁴", ""],
  [["constante de rydberg", "rydberg"], "R∞", "10 973 731,568 160", "m⁻¹", ""],
  [["electronvoltio", "electron voltio"], "eV", "1,602 176 634 × 10⁻¹⁹", "J", "exacta"],
  [["unidad de masa atomica", "uma", "dalton"], "u", "1,660 539 066 60 × 10⁻²⁷", "kg", ""],
  [["cero absoluto"], "0 K", "−273,15", "°C", "exacta"],
  [["presion atmosferica", "atmosfera", "presion atmosferica normal"], "atm", "101 325", "Pa", "exacta"],
  [["radio de la tierra", "radio terrestre"], "R⊕", "6 371", "km", "radio medio"],
  [["masa de la tierra"], "M⊕", "5,972 × 10²⁴", "kg", ""],
  [["masa del sol", "masa solar"], "M☉", "1,989 × 10³⁰", "kg", ""],
  [["masa de la luna"], "M☾", "7,342 × 10²²", "kg", ""],
  [["distancia tierra luna", "distancia a la luna"], "d", "384 400", "km", "media"],
  [["unidad astronomica", "distancia tierra sol", "distancia al sol"], "UA", "149 597 870 700", "m", "exacta"],
  [["año luz"], "al", "9,460 730 472 5808 × 10¹⁵", "m", "exacta"],
  [["constante de estructura fina", "estructura fina"], "α", "7,297 352 5693 × 10⁻³ (≈ 1/137,036)", "", ""],
  [["constante de faraday", "faraday"], "F", "96 485,332 12", "C/mol", ""],
];
const PHYS_IDX = new Map(); PHYS.forEach(p => p[0].forEach(n => PHYS_IDX.set(n, p)));

/* ---------- tabla periódica ---------- */
const ELEM_ES = "Hidrógeno Helio Litio Berilio Boro Carbono Nitrógeno Oxígeno Flúor Neón Sodio Magnesio Aluminio Silicio Fósforo Azufre Cloro Argón Potasio Calcio Escandio Titanio Vanadio Cromo Manganeso Hierro Cobalto Níquel Cobre Zinc Galio Germanio Arsénico Selenio Bromo Kriptón Rubidio Estroncio Itrio Circonio Niobio Molibdeno Tecnecio Rutenio Rodio Paladio Plata Cadmio Indio Estaño Antimonio Telurio Yodo Xenón Cesio Bario Lantano Cerio Praseodimio Neodimio Prometio Samario Europio Gadolinio Terbio Disprosio Holmio Erbio Tulio Iterbio Lutecio Hafnio Tantalio Wolframio Renio Osmio Iridio Platino Oro Mercurio Talio Plomo Bismuto Polonio Astato Radón Francio Radio Actinio Torio Protactinio Uranio Neptunio Plutonio Americio Curio Berkelio Californio Einstenio Fermio Mendelevio Nobelio Lawrencio Rutherfordio Dubnio Seaborgio Bohrio Hasio Meitnerio Darmstadtio Roentgenio Copernicio Nihonio Flerovio Moscovio Livermorio Teneso Oganesón".split(" ");
const CAT_ES = { "diatomic nonmetal": ["no metal", "#7d8fa3"], "polyatomic nonmetal": ["no metal", "#7d8fa3"], "noble gas": ["gas noble", "#9a8fb0"], "alkali metal": ["metal alcalino", "#b98a7e"], "alkaline earth metal": ["metal alcalinotérreo", "#c4a46a"], "metalloid": ["metaloide", "#8aa384"], "post-transition metal": ["metal del bloque p", "#8b9396"], "transition metal": ["metal de transición", "#a39a86"], "lanthanide": ["lantánido", "#a38a99"], "actinide": ["actínido", "#9a7f8d"] };
const catEs = c => { for (const k in CAT_ES) if ((c || "").includes(k)) return CAT_ES[k]; return ["propiedades desconocidas", "#62626a"]; };
let PT = null;
async function periodic() { if (PT) return PT; const j = await net("https://raw.githubusercontent.com/Bowserinator/Periodic-Table-JSON/master/PeriodicTableJSON.json", { json: true }); PT = j.elements.filter(e => e.number <= 118); return PT; }
function findElement(q) {
  const n = norm(q);
  const i = ELEM_ES.findIndex(e => norm(e) === n); if (i >= 0) return { num: i + 1 };
  if (/^\d{1,3}$/.test(n) && +n >= 1 && +n <= 118) return { num: +n };
  if (/^[a-z]{1,2}$/i.test(q.trim())) return { sym: q.trim().charAt(0).toUpperCase() + q.trim().slice(1).toLowerCase() };
  return null;
}

/* ---------- fase lunar ---------- */
function moon(date = new Date()) {
  const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
  const age = ((date / 864e5 - ref) % syn + syn) % syn, p = age / syn, ill = (1 - Math.cos(2 * Math.PI * p)) / 2;
  const names = ["Luna nueva", "Luna creciente", "Cuarto creciente", "Gibosa creciente", "Luna llena", "Gibosa menguante", "Cuarto menguante", "Luna menguante"];
  const name = names[Math.floor((p * 8 + 0.5) % 8)];
  const next = target => new Date(+date + (((target - p) % 1 + 1) % 1) * syn * 864e5);
  return { age, p, ill, name, full: next(0.5), new: next(0) };
}
function moonSVG(p, size = 96) {
  const r = size / 2 - 2, c = size / 2, k = Math.cos(2 * Math.PI * p), waxing = p < 0.5;
  const rx = Math.abs(k) * r, lit = "#e6e4df", dark = "#1d1d22";
  // mitad iluminada + elipse del terminador
  const half = `M${c},${c - r} A${r},${r} 0 0 ${waxing ? 1 : 0} ${c},${c + r} Z`;
  const ell = `M${c},${c - r} A${rx},${r} 0 0 ${waxing === (k > 0) ? 0 : 1} ${c},${c + r} A${rx},${r} 0 0 ${waxing === (k > 0) ? 1 : 0} ${c},${c - r} Z`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="${dark}" stroke="#2e2e35"/><path d="${half}" fill="${lit}"/><path d="${ell}" fill="${k > 0 ? dark : lit}"/></svg>`;
}

/* ---------- fechas ---------- */
const DIAS_L = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
function parseDMY(s) { const m = s.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/); if (!m) return null; const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; const d = new Date(y, +m[2] - 1, +m[1]); return isNaN(d) ? null : d; }
const longDate = d => d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/* ---------- ayudas numéricas para respuestas ---------- */
// número escrito a la española o a la inglesa: "1.234,5" · "8,5" · "8.5"
const numES = t => { t = String(t).trim(); if (/,/.test(t)) t = t.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."); return parseFloat(t); };
// lista de números: "7 8,5 6" · "7; 8,5; 6" · "7, 8.5, 6" · "7,8,6"
function numList(t) {
  t = t.trim();
  let parts = /;/.test(t) ? t.split(/\s*;\s*/) : /,\s/.test(t) && !/\d,\d/.test(t) ? t.split(/,\s*/) : /\s/.test(t) ? t.split(/\s+/) : /,/.test(t) && !/\./.test(t) && (t.match(/,/g) || []).length >= 2 ? t.split(",") : t.split(/\s+/);
  return parts.map(x => x.replace(/,$/, "")).filter(Boolean).map(numES).filter(x => isFinite(x));
}
const ROMAN = { M: 1000, D: 500, C: 100, L: 50, X: 10, V: 5, I: 1 };
function toRoman(n) { let r = ""; for (const [s, v] of [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]]) while (n >= v) { r += s; n -= v; } return r; }
function fromRoman(r) { let n = 0; for (let i = 0; i < r.length; i++) { const a = ROMAN[r[i]], b = ROMAN[r[i + 1]] || 0; if (!a) return 0; n += a < b ? -a : a; } return n; }

/* =========================================================
   Lista de respuestas. test() devuelve datos si la búsqueda encaja; run() pinta la tarjeta.
   ========================================================= */
const ANSWERS = [
  { id: "surd", test: q => {
    if (!window.SURD) return null; const t = q.trim().replace(/[¿?]/g, "");
    const m = t.match(/^(?:(?:simplifica(?:r)?|simplify|racionaliza(?:r)?|rationali[sz]e|calcula(?:r)?|opera(?:r)?)(?: la expresi[oó]n| la ra[ií]z| el denominador de)?:?\s+)?(.+)$/i), ex = m[1];
    if (!/√|sqrt\s*\(|ra[ií]z(?: cuadrada)? de\s*\d|\^\s*\(?\s*-?\d+\s*\/\s*\d|\^\s*\(?\s*-\s*\d/i.test(ex) || /[a-zñ]/i.test(SURD.prep(ex).replace(/√/g, ""))) return null;
    try { const r = SURD.run(ex); return { ex, r }; } catch { return null; }
  }, run: (m, el) => {
    const r = m.r, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    el.innerHTML = card("matemáticas · raíces y potencias exactas", `<div class="cas">${r.steps.map(([h, x]) => hd(h) + line("", x)).join("")}${hd("resultado")}${line("", r.html + (r.v.size && ![...r.v.keys()].every(n => n === 1) ? ` <span style="color:var(--dim);font-size:.75em">≈ ${fmt(Math.round(r.val * 1e6) / 1e6)}</span>` : ""), true)}</div>`);
  } },
  { id: "complex", test: q => {
    const asked = /(m[oó]dulo|argumento|conjugado|forma (polar|bin[oó]mica|trigonom)|modulus|argument|conjugate|polar)/i.test(q);
    if (/^\s*i[3579]\b/i.test(q) && !/[+*/^()|√=]/.test(q.slice(2))) return null;   // procesadores (i5 12400), no complejos
    let t = q.trim().toLowerCase().replace(/[¿?]/g, "").replace(/^(calcula(r)?|simplifica(r)?|opera(r)?|resolver|el|la|forma (bin[oó]mica|polar|trigonom[eé]trica) de|m[oó]dulo( y argumento)? de|argumento de|conjugado de|modulus of|argument of|conjugate of|polar form of)\s+/g, "");
    t = t.replace(/^(?:del?|of)\s+/, "").replace(/\s+(en forma (polar|bin[oó]mica|trigonom[eé]trica)|en polar)$/, "");
    if (!/i/.test(t) && !/√\s*\(?\s*-|ra[ií]z de\s*-/.test(t)) return null;
    t = t.replace(/ra[ií]z(?: cuadrada)? de\s*/g, "√").replace(/sqrt\s*\(/g, "√(").replace(/[×·]/g, "*").replace(/−/g, "-").replace(/,/g, ".").replace(/\s+/g, "");
    if (/[a-hj-z]/.test(t) || !/\d|i/.test(t)) return null;
    if (/[^0-9i.+\-*/^()|√]/.test(t)) return null;
    if (!asked && !/[+\-*/^()|√]/.test(t)) return null;
    // ¿i aparece como unidad imaginaria? (2i, i, 3+i…)
    if (!/(^|[^a-z])i([^a-z]|$)/.test(t) && !/√\(?-/.test(t)) return null;
    try { const r = CPLX.run(t); return { t, r }; } catch { return null; }
  }, run: (m, el) => {
    const { r } = m, Z = CPLX, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const v = r.v, a = v[0][0] / v[0][1], bb = v[1][0] / v[1][1], mod = Math.hypot(a, bb), arg = Math.atan2(bb, a) * 180 / Math.PI, f = x => fmt(Math.round(x * 1000) / 1000).replace("-", "−");
    let H = r.steps.map(([h, x]) => hd(h) + line("", x)).join("") + hd("resultado (forma binómica)") + line("", Z.H(v), true);
    if (mod > 0) {
      H += hd("módulo y argumento") + line("|<i>z</i>| = √(<i>a</i><sup>2</sup> + <i>b</i><sup>2</sup>) =", `√(${Z.rH(v[0], true)}<sup>2</sup> + ${Z.rH(v[1], true)}<sup>2</sup>) = ${Z.modH(v)}${Z.modH(v).includes("√") ? " ≈ " + f(mod) : ""}`)
        + line("arg <i>z</i> =", `${f(arg)}°${a < 0 ? " (en el " + (bb >= 0 ? "2.º" : "3.er") + " cuadrante: arctg da otro ángulo, hay que sumar o restar 180°)" : ""} ≈ ${f(arg * Math.PI / 180)} rad`)
        + line("forma polar:", `${Z.modH(v)}<sub>${f(arg)}°</sub>`) + line("forma trigonométrica:", `${Z.modH(v)}(cos ${f(arg)}° + <i>i</i> sen ${f(arg)}°)`) + line("conjugado:", Z.H([v[0], [-v[1][0], v[1][1]]]));
    }
    el.innerHTML = card("números complejos", `<div style="display:grid;grid-template-columns:1fr 200px;gap:16px;align-items:start"><div class="cas">${H}</div><canvas style="width:200px;height:200px"></canvas></div>`);
    const cv = $("canvas", el), dpr = devicePixelRatio || 1; cv.width = 200 * dpr; cv.height = 200 * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const R = Math.max(1, Math.abs(a), Math.abs(bb)) * 1.25, X = x => 100 + x / R * 90, Y = y => 100 - y / R * 90;
    g.strokeStyle = "#2a2a30"; g.strokeRect(0.5, 0.5, 199, 199); g.strokeStyle = "#3a3a42"; g.beginPath(); g.moveTo(0, 100); g.lineTo(200, 100); g.moveTo(100, 0); g.lineTo(100, 200); g.stroke();
    g.fillStyle = "#62626a"; g.font = "10px IBM Plex Mono, Consolas, monospace"; g.fillText("Re", 182, 94); g.fillText("Im", 104, 12);
    g.strokeStyle = "#c9bfa6"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(100, 100); g.lineTo(X(a), Y(bb)); g.stroke();
    if (mod > 0) { g.beginPath(); g.arc(100, 100, 18, 0, -Math.atan2(bb, a), bb > 0); g.stroke(); }
    g.fillStyle = "#e6e4df"; g.beginPath(); g.arc(X(a), Y(bb), 4, 0, 7); g.fill(); g.fillText("z", X(a) + 6, Y(bb) - 6);
  } },
  { id: "calc", test: q => looksMath(q), run: (m, el) => {
    el.innerHTML = card("calculadora", `<div class="row" style="margin-top:0"><input id="cx" value="${esc(m.s)}" style="flex:1;font:16px var(--mono)" spellcheck="false"></div><div class="big" id="cr" style="margin-top:14px">= ${fmtSci(m.v)}</div><div class="sm cas" id="cxa" style="margin:6px 0 0;font-size:15px"></div><div class="sm" id="ce"></div>`, `<button class="copy" id="cc">copiar</button>`);
    // trigonometría en grados (lo normal en clase) y fracción exacta cuando la hay
    const TRIG = ["sin", "cos", "tan", "sen", "tg"], inDeg = s => { const keep = {}; TRIG.forEach(k => { keep[k] = FN[k]; const f0 = FN[k]; FN[k] = x => f0(x * Math.PI / 180); }); try { return calc(s); } finally { Object.assign(FN, keep); } };
    const extra = s => {
      let h = "";
      if (/\b(sin|cos|tan|sen|tg)\b/i.test(s)) { try {
        const d = inDeg(s), r = calc(s), radMode = /pi|π|rad/i.test(s);
        if (isFinite(d) && !radMode) { $("#cr", el).textContent = "= " + fmt(Math.round(d * 1e10) / 1e10); h += `ángulos en grados · en radianes daría ${fmt(r)}`; }
        else if (isFinite(r)) h += `ángulos en radianes · en grados daría ${fmt(Math.round(d * 1e10) / 1e10)}`;
      } catch {} }
      else if (/^\s*\d+\s*\^\s*\d+\s*$/.test(s) && Math.abs(calc(s)) >= 1e15) { const [bb, ee] = s.split("^").map(x => BigInt(x.trim())); if (ee <= 2000n) { const big = (bb ** ee).toString(); h += `exacto: <span style="font-family:var(--mono);word-break:break-all">${big.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}</span> (${big.length} cifras)`; } }
      else if (/\//.test(s) && /^[\d\s.,+\-*/^()]+$/.test(s)) { try { const r = CAS.evR(CAS.parse(s.replace(/,/g, ".")), [0, 1]); if (r && r[1] !== 1 && r[1] < 1e7) h += `fracción exacta: ${CAS.rH(r)}`; } catch {} }
      $("#cxa", el).innerHTML = h;
    };
    const upd = () => { const s = $("#cx", el).value; try { const v = calc(s); $("#cr", el).textContent = "= " + fmt(v); $("#ce", el).textContent = ""; extra(s); } catch { $("#ce", el).textContent = "Expresión incompleta"; } };
    $("#cx", el).oninput = upd; $("#cc", el).onclick = () => copyText($("#cr", el).textContent.replace("= ", "")); extra(m.s);
  } },

  /* ---------- herramientas de estudio y del día a día (sin conexión) ---------- */
  { id: "roman", test: q => {
    const s = q.trim().replace(/[¿?]/g, ""); let m;
    if ((m = s.match(/^(\d{1,4})\s+(?:en|a)\s+(?:n[uú]meros?\s+)?romanos?$|^(?:romano|n[uú]mero romano)\s+(?:de\s+)?(\d{1,4})$/i))) { const n = +(m[1] || m[2]); return n > 0 && n < 4000 ? { n } : null; }
    if ((m = s.match(/^([MDCLXVI]{3,15}|[mdclxvi]{2,15}\s+(?:en|a)\s+(?:n[uú]meros?|ar[aá]bigos?|decimal))$/))) { const r = m[1].split(/\s/)[0].toUpperCase(); const n = fromRoman(r); return n && toRoman(n) === r ? { n, r } : null; }
    if ((m = s.match(/^([MDCLXVI]{1,15})\s+(?:en|a)\s+(?:n[uú]meros?|ar[aá]bigos?|decimal)$/i))) { const r = m[1].toUpperCase(), n = fromRoman(r); return n && toRoman(n) === r ? { n, r } : null; }
    return null;
  }, run: (m, el) => {
    const r = toRoman(m.n);
    el.innerHTML = card("números romanos", `<div class="big">${m.r ? m.n : r}</div><div class="sm">${m.r ? `${esc(m.r)} = ${m.n}` : `${m.n} = ${r}`} · ${r.split("").map(c => `${c} ${ROMAN[c]}`).join(" · ")}</div>`);
  } },
  { id: "base", test: q => {
    const s = q.trim().toLowerCase(); let m;
    const BN = { binario: 2, bin: 2, octal: 8, decimal: 10, hexadecimal: 16, hex: 16 };
    if ((m = s.match(/^(0x[0-9a-f]+|0b[01]+|0o[0-7]+|-?\d+)\s+(?:en|a)\s+(binario|bin|octal|decimal|hexadecimal|hex|base\s*\d{1,2})$/))) {
      const t = m[1], from = /^0x/.test(t) ? 16 : /^0b/.test(t) ? 2 : /^0o/.test(t) ? 8 : 10, to = BN[m[2]] || +m[2].replace(/\D/g, "");
      const v = parseInt(t.replace(/^0[xbo]/, ""), from); return isFinite(v) && to >= 2 && to <= 36 ? { v, to } : null;
    }
    if ((m = s.match(/^([0-9a-f]+)\s+(?:en\s+|de\s+)?(binario|bin|octal|hexadecimal|hex)\s+(?:a|en)\s+(binario|bin|octal|decimal|hexadecimal|hex)$/))) {
      const from = BN[m[2]], v = parseInt(m[1], from); if (!isFinite(v) || v.toString(from) !== m[1].replace(/^0+(?=.)/, "")) return null; return { v, to: BN[m[3]] };
    }
    return null;
  }, run: (m, el) => {
    const v = m.v, name = { 2: "binario", 8: "octal", 10: "decimal", 16: "hexadecimal" };
    const out = v.toString(m.to).toUpperCase(), grp = x => x.replace(/\B(?=(\w{4})+(?!\w))/g, " ");
    el.innerHTML = card("cambio de base", `<div class="big" style="font-size:30px;word-break:break-all">${esc(m.to === 2 ? grp(out) : out)}<small> ${name[m.to] || "base " + m.to}</small></div>
      <div class="kv kv2" style="margin-top:12px"><span>decimal</span><span>${v}</span><span>binario</span><span>${grp(v.toString(2))}</span><span>octal</span><span>${v.toString(8)}</span><span>hexadecimal</span><span>${v.toString(16).toUpperCase()}</span></div>`);
  } },
  { id: "pct", test: q => {
    const s = q.trim().toLowerCase().replace(/[¿?]/g, ""), N = "(-?[\\d.,]+)"; let m;
    if ((m = s.match(new RegExp(`^qu[eé] (?:porcentaje|tanto por ciento|%) (?:es|representa|supone) ${N} (?:de|sobre) ${N}$`))) || (m = s.match(new RegExp(`^${N} (?:es|representa) qu[eé] (?:porcentaje|%) de ${N}$`))) || (m = s.match(new RegExp(`^(?:porcentaje|tanto por ciento) de ${N} (?:sobre|de|respecto a|entre) ${N}$`))) || (m = s.match(new RegExp(`^${N} (?:sobre|de|entre) ${N} en (?:porcentaje|%|tanto por ciento)$`))) || (m = s.match(new RegExp(`^${N} (?:out of|of) ${N} (?:as a |in )?(?:percentage|percent|%)$`)))) return { k: "of", a: numES(m[1]), b: numES(m[2]) };
    if ((m = s.match(new RegExp(`^(?:aumento|subida|bajada|variaci[oó]n|cambio|diferencia)(?: porcentual)?(?: de)? ${N} a ${N}$`))) || (m = s.match(new RegExp(`^de ${N} a ${N} (?:en )?(?:porcentaje|%|qu[eé] porcentaje)$`)))) return { k: "chg", a: numES(m[1]), b: numES(m[2]) };
    if ((m = s.match(new RegExp(`^${N} (?:con|menos) (?:un |el )?${N} ?% (?:de )?descuento$`))) || (m = s.match(new RegExp(`^descuento (?:del? )?${N} ?% (?:a|de|sobre) ${N}$`)))) { const x = /^descuento/.test(s) ? { p: numES(m[1]), a: numES(m[2]) } : { a: numES(m[1]), p: numES(m[2]) }; return { k: "off", ...x }; }
    return null;
  }, run: (m, el) => {
    const f2 = v => fmt(Math.round(v * 100) / 100);
    if (m.k === "of") el.innerHTML = card("porcentaje", `<div class="big">${f2(m.a / m.b * 100)} %</div><div class="sm">${fmt(m.a)} es el ${f2(m.a / m.b * 100)} % de ${fmt(m.b)} · (${fmt(m.a)} ÷ ${fmt(m.b)}) × 100</div>`);
    if (m.k === "chg") { const p = (m.b - m.a) / Math.abs(m.a) * 100; el.innerHTML = card("variación porcentual", `<div class="big">${p >= 0 ? "+" : "−"}${f2(Math.abs(p))} %</div><div class="sm">de ${fmt(m.a)} a ${fmt(m.b)}: ${p >= 0 ? "sube" : "baja"} ${fmt(Math.abs(m.b - m.a))} · ((${fmt(m.b)} − ${fmt(m.a)}) ÷ ${fmt(Math.abs(m.a))}) × 100</div>`); }
    if (m.k === "off") el.innerHTML = card("descuento", `<div class="big">${f2(m.a * (1 - m.p / 100))}</div><div class="sm">${fmt(m.a)} con un ${fmt(m.p)} % de descuento · te ahorras ${f2(m.a * m.p / 100)}</div>`);
  } },
  { id: "iva", test: q => {
    const s = q.trim().toLowerCase().replace(/[¿?€]/g, "").replace(/\s+euros?\b/, ""); let m, rate = 21;
    if (/superreducido/.test(s)) rate = 4; else if (/reducido/.test(s)) rate = 10;
    const r = s.match(/(\d{1,2}(?:[.,]\d+)?)\s?%/); if (r) rate = numES(r[1]);
    const t = s.replace(/\s*(?:al\s+)?\d{1,2}(?:[.,]\d+)?\s?%\s*/, " ").replace(/\b(super)?reducido\b/, "").replace(/\s+/g, " ").trim();
    if ((m = t.match(/^([\d.,]+)\s*(?:\+|con|más|mas)\s*(?:el\s+)?iva(?:\s+incluido)?$/)) || (m = t.match(/^(?:a[ñn]adir|sumar|calcular)?\s*iva (?:de|a)\s+([\d.,]+)$/))) return { k: "add", v: numES(m[1]), rate };
    if ((m = t.match(/^([\d.,]+)\s*(?:sin|-|menos)\s*(?:el\s+)?iva$/)) || (m = t.match(/^(?:quitar|restar|desglosar)\s+(?:el\s+)?iva (?:de|a)\s+([\d.,]+)$/)) || (m = t.match(/^base imponible (?:de\s+)?([\d.,]+)$/))) return { k: "sub", v: numES(m[1]), rate };
    return null;
  }, run: (m, el) => {
    const r2 = v => Math.round(v * 100) / 100, e = v => r2(v).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
    const base = m.k === "add" ? m.v : m.v / (1 + m.rate / 100), cuota = base * m.rate / 100, total = base + cuota;
    el.innerHTML = card(`IVA ${fmt(m.rate)} %`, `<div class="big">${m.k === "add" ? e(total) : e(base)}<small> ${m.k === "add" ? "con IVA" : "sin IVA"}</small></div>
      <div class="kv kv2" style="margin-top:12px"><span>base imponible</span><span>${e(base)}</span><span>IVA (${fmt(m.rate)} %)</span><span>${e(cuota)}</span><span>total</span><span>${e(total)}</span></div><div class="sm">Tipos en España: general 21 %, reducido 10 %, superreducido 4 %</div>`);
  } },
  { id: "dni", test: q => {
    const m = q.trim().replace(/[\s.-]/g, "").match(/^(?:letra(?:del)?(?:dni|nif|nie)|(?:dni|nif|nie)letra|(?:dni|nif|nie))([xyz]?\d{7,8})([a-z])?$/i);
    return m ? { num: m[1].toUpperCase(), given: (m[2] || "").toUpperCase() } : null;
  }, run: (m, el) => {
    const L = "TRWAGMYFPDXBNJZSQVHLCKE", n = +m.num.replace(/^X/, "0").replace(/^Y/, "1").replace(/^Z/, "2"), letter = L[n % 23];
    el.innerHTML = card("letra del DNI / NIE", `<div class="big">${esc(m.num)}<b style="color:var(--acc)">${letter}</b></div><div class="sm">${m.given ? (m.given === letter ? "La letra es correcta." : `La letra ${esc(m.given)} no es correcta: debería ser ${letter}.`) + " · " : ""}Se calcula como el resto de dividir el número entre 23 (${n} mod 23 = ${n % 23} → ${letter})</div>`);
  } },
  { id: "stats", test: q => {
    const s = q.trim().replace(/[¿?]/g, ""); let m;
    if ((m = s.match(/^(media(?: aritm[eé]tica)?|promedio|nota media|mediana|moda|desviaci[oó]n(?: t[ií]pica| est[aá]ndar)?|varianza|estad[ií]sticas?|average|mean|median)\s+(?:de\s+)?(?:las notas\s+|los n[uú]meros\s+)?(-?[\d.,;\s]+?(?:\s+(?:y|and)\s+-?[\d.,]+)?)$/i))) {
      const xs = numList(m[2].replace(/\s+(?:y|and)\s+/i, ", ")); return xs.length >= 2 ? { xs, what: m[1].toLowerCase() } : null;
    }
    return null;
  }, run: (m, el) => {
    const xs = m.xs, n = xs.length, sum = xs.reduce((a, b) => a + b, 0), mean = sum / n, srt = [...xs].sort((a, b) => a - b);
    const med = n % 2 ? srt[(n - 1) / 2] : (srt[n / 2 - 1] + srt[n / 2]) / 2;
    const cnt = new Map(); xs.forEach(x => cnt.set(x, (cnt.get(x) || 0) + 1)); const top = Math.max(...cnt.values()); const moda = top > 1 ? [...cnt].filter(([, c]) => c === top).map(([v]) => fmt(v)).join(", ") : "—";
    const vp = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / n, vs = n > 1 ? vp * n / (n - 1) : 0, r3 = v => fmt(Math.round(v * 1000) / 1000);
    const main = /mediana|median/.test(m.what) ? ["mediana", med] : /moda/.test(m.what) ? ["moda", moda] : /desv/.test(m.what) ? ["desviación típica", Math.sqrt(vp)] : /varianza/.test(m.what) ? ["varianza", vp] : ["media", mean];
    el.innerHTML = card(`estadística · ${n} datos`, `<div class="big">${typeof main[1] === "number" ? r3(main[1]) : esc(main[1])}<small> ${main[0]}</small></div>
      <div class="kv kv2" style="margin-top:12px"><span>media</span><span>${r3(mean)}</span><span>mediana</span><span>${r3(med)}</span><span>moda</span><span>${moda}</span><span>mínimo · máximo</span><span>${fmt(srt[0])} · ${fmt(srt[n - 1])}</span><span>suma</span><span>${r3(sum)}</span><span>desviación típica</span><span>${r3(Math.sqrt(vp))} (muestral ${r3(Math.sqrt(vs))})</span><span>varianza</span><span>${r3(vp)} (muestral ${r3(vs)})</span></div>
      <div class="sm">Datos ordenados: ${srt.map(v => fmt(v)).join(" · ")}</div>`);
  } },
  { id: "wavg", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    if (/^(calculadora de (notas|medias?)|media ponderada|nota media ponderada|weighted average|qu[eé] nota necesito( para aprobar| para sacar un \d+([.,]\d+)?)?|nota que necesito( para aprobar)?|cu[aá]nto necesito sacar( para aprobar)?)$/.test(t)) { const g = t.match(/sacar un (\d+(?:[.,]\d+)?)/); return { rows: [], target: g ? +g[1].replace(",", ".") : 5 }; }
    const m = t.match(/^(?:media ponderada|nota media ponderada|weighted average|media)\s+(?:de\s+)?(.+)$/);
    if (!m || !/%/.test(m[1])) return null;
    const rows = [...m[1].matchAll(/(\d+(?:[.,]\d+)?)\s*(?:\(|al|con|x|\*|·)?\s*(\d+(?:[.,]\d+)?)\s*%\s*\)?/g)].map(x => ({ n: +x[1].replace(",", "."), w: +x[2].replace(",", ".") }));
    return rows.length >= 1 ? { rows, target: 5 } : null;
  }, run: (m, el) => {
    const rows = m.rows.length ? m.rows.slice() : [{ n: "", w: "" }, { n: "", w: "" }];
    el.innerHTML = card("media ponderada · notas", `<div class="wv"><div class="wh"><span>nota</span><span>peso %</span><span></span></div><div class="wr"></div>
      <button class="btn ghost" id="wadd" style="margin-top:8px">+ Añadir nota</button></div><div class="wo"></div>
      <div class="row" style="margin-top:10px;align-items:center"><span class="sm" style="margin:0">Quiero llegar a</span><input class="irf" id="wt" inputmode="decimal" value="${String(m.target).replace(".", ",")}" style="flex:0 0 70px;text-align:center"></div>`);
    const num = v => { const x = String(v).trim().replace(",", "."); return x === "" || !isFinite(+x) ? null : +x; };
    const f = x => fmt(Math.round(x * 100) / 100);
    const paintRows = () => { $(".wr", el).innerHTML = rows.map((r, i) => `<div class="wl"><input class="irf" data-i="${i}" data-k="n" inputmode="decimal" value="${r.n === "" ? "" : String(r.n).replace(".", ",")}" placeholder="7,5"><input class="irf" data-i="${i}" data-k="w" inputmode="decimal" value="${r.w === "" ? "" : String(r.w).replace(".", ",")}" placeholder="30"><button class="wdel" data-del="${i}" title="Quitar">${ICON.x}</button></div>`).join(""); };
    const calc = () => {
      const ok = rows.map(r => ({ n: num(r.n), w: num(r.w) })).filter(r => r.n != null && r.w != null && r.w > 0);
      const out = $(".wo", el), tgt = num($("#wt", el).value);
      if (!ok.length) { out.innerHTML = `<div class="sm">Escribe cada nota con lo que vale (en %).</div>`; return; }
      const sw = ok.reduce((a, r) => a + r.w, 0), sp = ok.reduce((a, r) => a + r.n * r.w, 0), avg = sp / sw;
      let h = `<div class="wbig"><span>media ponderada</span><b>${f(avg)}</b></div><div class="wst">(${ok.map(r => `${f(r.n)}·${f(r.w)}`).join(" + ")}) / ${f(sw)} = ${f(avg)}</div>`;
      if (sw < 100 - 1e-9 && tgt != null) {
        const rest = 100 - sw, need = (tgt * 100 - sp) / rest;
        h += `<div class="wneed">Llevas evaluado el ${f(sw)} %. ${need <= 0 ? `Ya tienes el ${f(tgt)} asegurado aunque saques un 0 en el ${f(rest)} % que falta.` : need > 10 ? `Para llegar al ${f(tgt)} harían falta ${f(need)} puntos en el ${f(rest)} % que falta: no es posible sobre 10.` : `Para llegar al ${f(tgt)} necesitas un <b>${f(need)}</b> en el ${f(rest)} % que falta.`}</div>`;
      } else if (sw > 100 + 1e-9) h += `<div class="wneed">Los pesos suman ${f(sw)} %: revisa que no pase de 100.</div>`;
      out.innerHTML = h;
    };
    el.addEventListener("input", e => { const i = e.target.dataset.i; if (i != null) rows[+i][e.target.dataset.k] = e.target.value; calc(); });
    el.addEventListener("click", e => { const d = e.target.closest("[data-del]"); if (d) { rows.splice(+d.dataset.del, 1); if (!rows.length) rows.push({ n: "", w: "" }); paintRows(); calc(); } });
    $("#wadd", el).onclick = () => { rows.push({ n: "", w: "" }); paintRows(); $$(".wl input", el).slice(-2)[0].focus(); };
    paintRows(); calc();
  } },
  { id: "gcd", test: q => {
    const s = q.trim().toLowerCase().replace(/[¿?]/g, "").replace(/\./g, ""); let m;
    if ((m = s.match(/^(mcd|mcm|m[aá]ximo com[uú]n divisor|m[ií]nimo com[uú]n m[uú]ltiplo|gcd|lcm)\s+(?:de\s+)?(\d+(?:\s*(?:,|y|e|and)\s*\d+)+)$/))) { const xs = m[2].split(/\s*(?:,|y|e|and)\s*/).map(Number).filter(x => x > 0 && x < 1e12); return xs.length >= 2 ? { k: "gcd", xs } : null; }
    if ((m = s.match(/^(?:factorizar|factoriza|factores primos de|descomposici[oó]n(?: en factores primos)? de|descomponer)\s+(\d{1,13})$/))) return { k: "fac", n: +m[1] };
    if ((m = s.match(/^(?:es\s+)?(\d{1,13})\s+(?:es\s+)?(?:un\s+)?(?:n[uú]mero\s+)?primo$|^es primo (?:el\s+)?(\d{1,13})$/))) return { k: "fac", n: +(m[1] || m[2]), prime: true };
    return null;
  }, run: (m, el) => {
    const g = (a, b) => b ? g(b, a % b) : a, fac = n => { const f = []; for (let d = 2; d * d <= n; d++) while (n % d === 0) { f.push(d); n /= d; } if (n > 1) f.push(n); return f; };
    const pretty = n => { if (n < 2) return String(n); const c = new Map(); fac(n).forEach(p => c.set(p, (c.get(p) || 0) + 1)); return [...c].map(([p, e]) => e > 1 ? `${p}<sup>${e}</sup>` : p).join(" · "); };
    if (m.k === "gcd") {
      const d = m.xs.reduce(g), l = m.xs.reduce((a, b) => a / g(a, b) * b);
      el.innerHTML = card("mcd y mcm", `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px"><div><div class="sm" style="margin:0 0 4px">máximo común divisor</div><div class="big">${fmt(d)}</div></div><div><div class="sm" style="margin:0 0 4px">mínimo común múltiplo</div><div class="big">${fmt(l)}</div></div></div>
        <div class="kv kv2" style="margin-top:12px">${m.xs.map(x => `<span>${fmt(x)}</span><span>${pretty(x)}</span>`).join("")}</div>`);
    } else {
      const f = fac(m.n), prime = m.n > 1 && f.length === 1;
      el.innerHTML = card(m.prime ? "¿es primo?" : "factores primos", `<div class="big">${m.prime ? (prime ? "Sí" : "No") : pretty(m.n)}</div><div class="sm">${fmt(m.n)} ${prime ? "es un número primo" : m.n < 2 ? "no es primo" : "= " + pretty(m.n) + (m.prime ? " · no es primo" : "")}</div>`);
    }
  } },
  { id: "rule3", test: q => {
    const s = q.trim().toLowerCase().replace(/[¿?]/g, "");
    const pr = s.match(/^(-?[\d.,]+)\s+es a\s+(-?[\d.,]+)\s+como\s+(-?[\d.,]+)\s+es a\s+x$/); if (pr) return { a: numES(pr[1]), b: numES(pr[2]), c: numES(pr[3]), inv: false };
    if (!/^regla de tres|^si\s+[\d.,]+\s/.test(s)) return null;
    const nums = (s.match(/-?\d+(?:[.,]\d+)?/g) || []).map(numES);
    if (nums.length !== 3 || /^si/.test(s) && !/(son|es|cuesta|cuestan|vale|valen|equivale|hacen|tardan?|recorre|pesa|pesan|gana|ganan|consume|consumen|=)/.test(s)) return null;
    return { a: nums[0], b: nums[1], c: nums[2], inv: /invers/.test(s) };
  }, run: (m, el) => {
    const x = m.inv ? m.a * m.b / m.c : m.b * m.c / m.a, r = v => fmt(Math.round(v * 10000) / 10000);
    el.innerHTML = card(`regla de tres ${m.inv ? "inversa" : "directa"}`, `<div class="big">x = ${r(x)}</div><div class="kv kv2" style="margin-top:12px"><span>${fmt(m.a)}</span><span>→ ${fmt(m.b)}</span><span>${fmt(m.c)}</span><span>→ x</span></div>
      <div class="sm">${m.inv ? `x = (${fmt(m.a)} × ${fmt(m.b)}) ÷ ${fmt(m.c)}` : `x = (${fmt(m.b)} × ${fmt(m.c)}) ÷ ${fmt(m.a)}`}${m.inv ? "" : " · si es inversa, escribe «regla de tres inversa»"}</div>`);
  } },
  { id: "suvat", test: q => /^(suvat|ecuaciones? (de )?(la )?cinem[aá]tica|f[oó]rmulas? (de )?(la )?cinem[aá]tica|(ecuaciones|f[oó]rmulas) del (mrua|m\.r\.u\.a\.?)|mrua|m\.r\.u\.a\.?|movimiento rectil[ií]neo uniformemente acelerado|calculadora (de )?cinem[aá]tica|kinematics equations|ca[ií]da libre|tiro vertical|lanzamiento vertical|free fall)$/i.test(q.trim()) ? {} : null, run: (m, el) => {
    const V = [["s", "desplazamiento", "m"], ["u", "velocidad inicial", "m/s"], ["v", "velocidad final", "m/s"], ["a", "aceleración", "m/s²"], ["t", "tiempo", "s"]];
    el.innerHTML = card("SUVAT · cinemática con aceleración constante", `<div class="sv">${V.map(([k, n, u]) => `<label><b>${k}</b><span>${n}</span><input data-k="${k}" inputmode="decimal" placeholder="?" spellcheck="false"><i>${u}</i></label>`).join("")}</div>
      <div class="row" style="gap:6px;margin-top:10px"><button class="btn ghost" id="svg">a = −9,81 (caída)</button><button class="btn ghost" id="svc">Borrar</button><span class="sm" style="margin:0 0 0 auto">rellena 3 y calcula las otras 2</span></div>
      <div id="svo" class="svo"></div>
      <div class="sm svf">v = u + at · s = ut + ½at² · s = vt − ½at² · v² = u² + 2as · s = ½(u + v)t</div>`);
    const ins = Object.fromEntries($$("input", el).map(i => [i.dataset.k, i]));
    const f = x => fmt(Math.round(x * 1e4) / 1e4);
    const solve = () => {
      const k = {}; for (const [n, i] of Object.entries(ins)) { const t = i.value.trim().replace(",", "."); if (t !== "" && isFinite(+t)) k[n] = +t; }
      const known = Object.keys(k), out = $("#svo", el);
      $$("input", el).forEach(i => i.classList.remove("calc"));
      if (known.length < 3) { out.innerHTML = known.length ? `<div class="sm">Faltan ${3 - known.length} ${3 - known.length === 1 ? "dato" : "datos"}.</div>` : ""; return; }
      if (known.length > 3) { out.innerHTML = `<div class="sm">Con 3 datos basta: borra alguno.</div>`; return; }
      let { s, u, v, a, t } = k; const L = []; const miss = ["s", "u", "v", "a", "t"].filter(x => !(x in k)).join("");
      const step = (eq, sub, res) => L.push(`<div class="st"><span>${eq}</span><span>${sub}</span><b>${res}</b></div>`);
      try {
        switch (miss) {
          case "sv": v = u + a * t; step("v = u + at", `v = ${f(u)} + (${f(a)})(${f(t)})`, `v = ${f(v)} m/s`); s = u * t + .5 * a * t * t; step("s = ut + ½at²", `s = (${f(u)})(${f(t)}) + ½(${f(a)})(${f(t)})²`, `s = ${f(s)} m`); break;
          case "sa": a = (v - u) / t; step("v = u + at → a = (v − u) / t", `a = (${f(v)} − ${f(u)}) / ${f(t)}`, `a = ${f(a)} m/s²`); s = (u + v) / 2 * t; step("s = ½(u + v)t", `s = ½(${f(u)} + ${f(v)})(${f(t)})`, `s = ${f(s)} m`); break;
          case "st": if (a === 0) throw "Con a = 0 no se puede despejar t de v = u + at"; t = (v - u) / a; step("v = u + at → t = (v − u) / a", `t = (${f(v)} − ${f(u)}) / ${f(a)}`, `t = ${f(t)} s`); s = (v * v - u * u) / (2 * a); step("v² = u² + 2as → s = (v² − u²) / 2a", `s = (${f(v)}² − ${f(u)}²) / (2 · ${f(a)})`, `s = ${f(s)} m`); break;
          case "su": u = v - a * t; step("v = u + at → u = v − at", `u = ${f(v)} − (${f(a)})(${f(t)})`, `u = ${f(u)} m/s`); s = v * t - .5 * a * t * t; step("s = vt − ½at²", `s = (${f(v)})(${f(t)}) − ½(${f(a)})(${f(t)})²`, `s = ${f(s)} m`); break;
          case "va": if (t === 0) throw "t no puede ser 0"; a = 2 * (s - u * t) / (t * t); step("s = ut + ½at² → a = 2(s − ut) / t²", `a = 2(${f(s)} − (${f(u)})(${f(t)})) / ${f(t)}²`, `a = ${f(a)} m/s²`); v = u + a * t; step("v = u + at", `v = ${f(u)} + (${f(a)})(${f(t)})`, `v = ${f(v)} m/s`); break;
          case "vt": { const d = u * u + 2 * a * s; if (d < 0) throw "No hay solución real: u² + 2as es negativo"; v = Math.sqrt(d); step("v² = u² + 2as", `v² = ${f(u)}² + 2(${f(a)})(${f(s)}) = ${f(d)}`, `v = ±${f(v)} m/s`); if (s < 0 || (u < 0 && a < 0)) v = -v; if (a === 0) { t = s / u; step("con a = 0: t = s / u", `t = ${f(s)} / ${f(u)}`, `t = ${f(t)} s`); } else { t = (v - u) / a; step("v = u + at → t = (v − u) / a", `t = (${f(v)} − ${f(u)}) / ${f(a)}`, `t = ${f(t)} s`); } L.push(`<div class="sm">Se toma v ${v >= 0 ? "positiva" : "negativa"}; si el sentido es el otro, cambia el signo.</div>`); break; }
          case "uv": if (t === 0) throw "t no puede ser 0"; u = (s - .5 * a * t * t) / t; step("s = ut + ½at² → u = (s − ½at²) / t", `u = (${f(s)} − ½(${f(a)})(${f(t)})²) / ${f(t)}`, `u = ${f(u)} m/s`); v = u + a * t; step("v = u + at", `v = ${f(u)} + (${f(a)})(${f(t)})`, `v = ${f(v)} m/s`); break;
          case "at": if (u + v === 0) throw "u + v = 0: no se puede despejar t"; t = 2 * s / (u + v); step("s = ½(u + v)t → t = 2s / (u + v)", `t = 2(${f(s)}) / (${f(u)} + ${f(v)})`, `t = ${f(t)} s`); a = (v - u) / t; step("v = u + at → a = (v − u) / t", `a = (${f(v)} − ${f(u)}) / ${f(t)}`, `a = ${f(a)} m/s²`); break;
          case "au": if (t === 0) throw "t no puede ser 0"; u = 2 * s / t - v; step("s = ½(u + v)t → u = 2s / t − v", `u = 2(${f(s)}) / ${f(t)} − ${f(v)}`, `u = ${f(u)} m/s`); a = (v - u) / t; step("v = u + at → a = (v − u) / t", `a = (${f(v)} − ${f(u)}) / ${f(t)}`, `a = ${f(a)} m/s²`); break;
          case "tu": { const d = v * v - 2 * a * s; if (d < 0) throw "No hay solución real: v² − 2as es negativo"; u = Math.sqrt(d); step("v² = u² + 2as → u² = v² − 2as", `u² = ${f(v)}² − 2(${f(a)})(${f(s)}) = ${f(d)}`, `u = ±${f(u)} m/s`); if (v < 0) u = -u; if (a === 0) { t = s / v; step("con a = 0: t = s / v", `t = ${f(s)} / ${f(v)}`, `t = ${f(t)} s`); } else { t = (v - u) / a; step("v = u + at → t = (v − u) / a", `t = (${f(v)} − ${f(u)}) / ${f(a)}`, `t = ${f(t)} s`); } break; }
        }
        const res = { s, u, v, a, t };
        for (const x of miss) { ins[x].value = String(Math.round(res[x] * 1e4) / 1e4).replace(".", ","); ins[x].classList.add("calc"); }
        out.innerHTML = L.join("");
      } catch (e) { out.innerHTML = `<div class="sm">${esc(String(e))}</div>`; }
    };
    let typing; $$("input", el).forEach(i => i.oninput = () => { if (i.classList.contains("calc")) return; $$("input.calc", el).forEach(x => { x.value = ""; x.classList.remove("calc"); }); clearTimeout(typing); typing = setTimeout(solve, 250); });
    $("#svg", el).onclick = () => { $$("input.calc", el).forEach(x => { x.value = ""; x.classList.remove("calc"); }); ins.a.value = "-9,81"; solve(); };
    $("#svc", el).onclick = () => { $$("input", el).forEach(i => { i.value = ""; i.classList.remove("calc"); }); $("#svo", el).innerHTML = ""; };
  } },
  { id: "ppf", test: q => /^(ppf|ppc|fpp|frontera de posibilidades de producci[oó]n|curva de posibilidades de producci[oó]n|production possibilit(y|ies) (frontier|curve)|coste de oportunidad|opportunity cost)$/i.test(q.trim()) ? {} : null, run: (m, el) => {
    const st = { x: 60, grow: 0, ix: 0 };
    el.innerHTML = card("economía · frontera de posibilidades de producción", `<div class="sdg"><canvas style="width:100%;height:320px;display:block"></canvas><div class="sdc">
      <label class="sdl"><span>Punto en la frontera (bien X)</span><input type="range" data-k="x" min="0" max="100" value="60"><b data-v="x"></b></label>
      <label class="sdl"><span>Crecimiento económico</span><input type="range" data-k="grow" min="-20" max="30" value="0"><b data-v="grow"></b></label>
      <label class="sdl"><span>Desempleo / ineficiencia</span><input type="range" data-k="ix" min="0" max="40" value="0"><b data-v="ix"></b></label></div></div><div class="cas sdo"></div>`, `<span>bienes de capital y de consumo</span>`);
    const cv = $("canvas", el), out = $(".sdo", el);
    const draw = () => {
      $$("[data-v]", el).forEach(b => { const v = st[b.dataset.v]; b.textContent = b.dataset.v === "x" ? v + " %" : (v > 0 ? "+" : "") + v + " %"; });
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      const L = 46, R = 18, T = 14, Bt = 34, M = 130, X = v => L + v / M * (W - L - R), Y = v => H - Bt - v / M * (H - T - Bt);
      g.font = "11px IBM Plex Mono, Consolas, monospace"; g.strokeStyle = "#62626a"; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, H - Bt); g.lineTo(W - R, H - Bt); g.stroke();
      g.fillStyle = "#62626a"; g.fillText("Bien Y (capital)", 6, T + 8); g.fillText("Bien X (consumo)", W - R - 120, H - 10);
      const curve = (r, color, dash) => { g.strokeStyle = color; g.lineWidth = 2; g.setLineDash(dash ? [6, 5] : []); g.beginPath(); for (let i = 0; i <= 90; i++) { const a2 = i / 90 * Math.PI / 2, x = r * Math.cos(a2), y = r * Math.sin(a2); i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); } g.stroke(); g.setLineDash([]); };
      const r0 = 100, r1 = 100 * (1 + st.grow / 100);
      if (st.grow) curve(r0, "#3f3f46", true); curve(r1, "#c9bfa6");
      g.fillStyle = "#c9bfa6"; g.fillText(st.grow ? "PPF₁" : "PPF", X(r1 * 0.72) + 6, Y(r1 * 0.72) - 6);
      // punto elegido sobre la frontera (x en % del máximo de X)
      const x = r1 * st.x / 100, y = Math.sqrt(Math.max(0, r1 * r1 - x * x)), k = 1 - st.ix / 100, px = x * k, py = y * k;
      const dot = (a1, b1, c, lbl) => { g.fillStyle = c; g.beginPath(); g.arc(X(a1), Y(b1), 4.5, 0, 7); g.fill(); g.fillText(lbl, X(a1) + 7, Y(b1) - 7); };
      g.strokeStyle = "#3a3a42"; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(L, Y(py)); g.lineTo(X(px), Y(py)); g.lineTo(X(px), H - Bt); g.stroke(); g.setLineDash([]);
      dot(px, py, st.ix ? "#c97878" : "#e6e4df", st.ix ? "A (por dentro)" : "A");
      // coste de oportunidad: pendiente de la frontera en ese punto
      const slope = y > 0.01 ? x / y : Infinity;
      const f = v => fmt(Math.round(v * 100) / 100), line = (l, r2, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r2}</b></div>`;
      out.innerHTML = line("producción:", `X = ${f(px)} · Y = ${f(py)}`) + line("coste de oportunidad de 1 X más:", Number.isFinite(slope) ? `${f(slope)} unidades de Y` : "todo lo que queda de Y", true)
        + `<div class="sm" style="margin-top:6px">${st.ix ? "Un punto dentro de la frontera significa recursos sin usar (desempleo) o mal usados: se podría producir más de los dos bienes a la vez." : "Sobre la frontera la economía usa todos sus recursos; producir más X obliga a renunciar a Y. Como la curva se curva hacia fuera, cada unidad extra de X cuesta más Y (coste de oportunidad creciente, porque los recursos no sirven igual para todo)."} ${st.grow > 0 ? "La frontera se desplaza hacia fuera: más recursos o mejor tecnología (crecimiento económico)." : st.grow < 0 ? "La frontera se desplaza hacia dentro: se pierden recursos (una catástrofe, emigración, capital destruido)." : ""}</div>`;
    };
    $$("input[type=range]", el).forEach(r => r.oninput = () => { st[r.dataset.k] = +r.value; draw(); });
    requestAnimationFrame(draw);
  } },
  { id: "sd", test: q => /^(oferta y demanda|demanda y oferta|supply and demand|demand and supply|diagrama de oferta y demanda|curvas? de oferta y demanda|equilibrio de mercado|market equilibrium|(efecto de un )?impuesto indirecto|indirect tax|tax incidence|incidencia del impuesto|precio m[aá]ximo|precio m[ií]nimo|maximum price|minimum price|subvenci[oó]n|subsidy|excedente del consumidor|consumer surplus|producer surplus|excedente del productor|deadweight loss|externalidad(es)?( negativas?| positivas?)?|(negative |positive )?externalit(y|ies)|fallos? de mercado|market failure)$/i.test(q.trim()) ? { mode: /positiv/i.test(q) ? "epos" : /externalid|externalit|fallo|failure/i.test(q) ? "eneg" : /impuesto|tax|deadweight/i.test(q) ? "tax" : /subvenc|subsidy/i.test(q) ? "sub" : /m[aá]ximo|maximum/i.test(q) ? "max" : /m[ií]nimo|minimum/i.test(q) ? "min" : "shift" } : null, run: (m, el) => {
    let mode = m.mode;
    const A = 100, B = 1, C = 10, D = 1;   // P = A − B·Q (demanda) ; P = C + D·Q (oferta)
    const st = { dD: 0, dS: 0, t: 20, s: 15, pmax: 40, pmin: 70, e: 20 };
    const MODES = [["shift", "Desplazar curvas"], ["tax", "Impuesto"], ["sub", "Subvención"], ["max", "Precio máximo"], ["min", "Precio mínimo"], ["eneg", "Externalidad −"], ["epos", "Externalidad +"]];
    el.innerHTML = card("economía · oferta y demanda", `<div class="seg conj" style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">${MODES.map(([k, n]) => `<button class="btn ghost${k === mode ? " on" : ""}" data-m="${k}" style="height:30px">${n}</button>`).join("")}</div>
      <div class="sdg"><canvas style="width:100%;height:330px;display:block"></canvas><div class="sdc"></div></div><div class="cas sdo"></div>`, `<span>modelo lineal</span>`);
    const cv = $("canvas", el), ctrls = $(".sdc", el), out = $(".sdo", el);
    const slider = (k, lbl, min, max) => `<label class="sdl"><span>${lbl}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="1" value="${st[k]}"><b data-v="${k}"></b></label>`;
    const paintCtrls = () => {
      ctrls.innerHTML = mode === "shift" ? slider("dD", "Demanda (D → D₁)", -40, 40) + slider("dS", "Oferta (S → S₁)", -40, 40)
        : mode === "tax" ? slider("t", "Impuesto por unidad", 0, 60) : mode === "sub" ? slider("s", "Subvención por unidad", 0, 50)
        : mode === "max" ? slider("pmax", "Precio máximo", 10, 90) : mode === "min" ? slider("pmin", "Precio mínimo", 10, 100)
        : slider("e", mode === "eneg" ? "Coste externo por unidad" : "Beneficio externo por unidad", 0, 50);
      $$("input[type=range]", ctrls).forEach(r => r.oninput = () => { st[r.dataset.k] = +r.value; draw(); });
    };
    const draw = () => {
      $$("[data-v]", ctrls).forEach(b => { const v = st[b.dataset.v]; b.textContent = (b.dataset.v === "dD" || b.dataset.v === "dS") ? (v > 0 ? "+" : "") + v : v; });
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      const L = 46, R = 18, T = 14, Bt = 34, QM = 120, PM = 120, X = q => L + q / QM * (W - L - R), Y = p => H - Bt - p / PM * (H - T - Bt);
      const col = { txt: "#e6e4df", dim: "#62626a", line: "#2a2a30", D: "#c9bfa6", S: "#8fa6bf", cs: "rgba(201,191,166,.14)", ps: "rgba(143,166,191,.14)", tax: "rgba(230,228,223,.10)", dwl: "rgba(201,120,120,.35)" };
      g.font = "11px IBM Plex Mono, Consolas, monospace";
      // ejes
      g.strokeStyle = col.dim; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, H - Bt); g.lineTo(W - R, H - Bt); g.stroke();
      g.fillStyle = col.dim; g.fillText("Price", 6, T + 8); g.fillText("Quantity", W - R - 58, H - 10);
      const lineP = (a0, b0, color, label, dash, at) => { g.strokeStyle = color; g.lineWidth = 2; g.setLineDash(dash ? [6, 5] : []); g.beginPath(); let first = true; for (let q = 0; q <= QM; q += 1) { const p = a0 + b0 * q; if (p < 0 || p > PM) { first = true; continue; } first ? g.moveTo(X(q), Y(p)) : g.lineTo(X(q), Y(p)); first = false; } g.stroke(); g.setLineDash([]);
        const pL = at != null ? at : b0 < 0 ? 6 : PM - 8, qL = Math.min(QM - 2, (pL - a0) / b0), w = g.measureText(label).width;
        let x = X(qL) + 6, y = Y(a0 + b0 * qL) - 4; if (x + w > W - R) x = X(qL) - w - 8; g.fillStyle = color; g.fillText(label, x, y); };
      const guide = (q, p, lp, lq) => { g.strokeStyle = col.dim; g.setLineDash([3, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(p)); g.lineTo(X(q), Y(p)); g.lineTo(X(q), H - Bt); g.stroke(); g.setLineDash([]); g.fillStyle = col.txt; g.fillText(lp, 4, Y(p) + 4); g.fillText(lq, X(q) - 10, H - Bt + 14); g.beginPath(); g.arc(X(q), Y(p), 3.5, 0, 7); g.fill(); };
      const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([q, p], i) => i ? g.lineTo(X(q), Y(p)) : g.moveTo(X(q), Y(p))); g.closePath(); g.fill(); };
      const f = x => fmt(Math.round(x * 10) / 10), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`;
      const q0 = (A - C) / (B + D), p0 = A - B * q0;
      let html = "";
      if (mode === "shift") {
        const A1 = A + B * st.dD, C1 = C - D * st.dS, q1 = (A1 - C1) / (B + D), p1 = A1 - B * q1;
        poly([[0, A1], [0, p1], [q1, p1]], col.cs); poly([[0, C1 < 0 ? 0 : C1], [0, p1], [q1, p1]], col.ps);
        lineP(A, -B, st.dD ? col.dim : col.D, "D", !!st.dD); lineP(C, D, st.dS ? col.dim : col.S, "S", !!st.dS);
        if (st.dD) lineP(A1, -B, col.D, "D₁"); if (st.dS) lineP(C1, D, col.S, "S₁");
        if (st.dD || st.dS) guide(q0, p0, "P", "Q");
        guide(q1, p1, st.dD || st.dS ? "P₁" : "Pe", st.dD || st.dS ? "Q₁" : "Qe");
        html = line("equilibrio:", `P = ${f(p1)} · Q = ${f(q1)}`, true) + (st.dD || st.dS ? line("cambio:", `precio ${p1 >= p0 ? "+" : ""}${f(p1 - p0)} · cantidad ${q1 >= q0 ? "+" : ""}${f(q1 - q0)}`) : "")
          + line("excedente del consumidor (CS):", f(0.5 * q1 * (A1 - p1))) + line("excedente del productor (PS):", f(0.5 * q1 * (p1 - Math.max(C1, 0)) + (C1 < 0 ? 0 : 0)))
          + `<div class="sm" style="margin-top:6px">${!st.dD && !st.dS ? "Mueve los deslizadores: un aumento de la demanda (renta, gustos, precio de un sustitutivo…) la lleva a la derecha; uno de la oferta (menos costes, mejor tecnología, subvenciones…) también." : st.dD && st.dS ? "Si las dos curvas se mueven, el efecto sobre el precio o la cantidad depende de cuál se mueva más." : st.dD ? (st.dD > 0 ? "Más demanda: suben el precio y la cantidad de equilibrio." : "Menos demanda: bajan el precio y la cantidad.") : (st.dS > 0 ? "Más oferta: baja el precio y sube la cantidad." : "Menos oferta: sube el precio y baja la cantidad.")}</div>`;
      } else if (mode === "tax" || mode === "sub") {
        const t = mode === "tax" ? st.t : -st.s, C1 = C + t, q1 = Math.max(0, (A - C1) / (B + D)), pc = A - B * q1, pp = pc - t;
        if (mode === "tax") { poly([[0, pc], [q1, pc], [q1, pp], [0, pp]], col.tax); poly([[q1, pc], [q0, p0], [q1, pp]], col.dwl); }
        else { poly([[0, pp], [q1, pp], [q1, pc], [0, pc]], col.tax); poly([[q0, p0], [q1, pp], [q1, pc]], col.dwl); }
        lineP(A, -B, col.D, "D"); lineP(C, D, col.dim, "S", true, mode === "tax" ? 96 : PM - 8); lineP(C1, D, col.S, mode === "tax" ? "S + tax" : "S − subsidy", false, mode === "tax" ? PM - 8 : 96);
        guide(q0, p0, "Pe", "Qe"); guide(q1, pc, mode === "tax" ? "Pc" : "Pp", "Q₁");
        g.fillStyle = col.txt; g.fillText(mode === "tax" ? "Pp" : "Pc", 4, Y(pp) + 4); g.strokeStyle = col.dim; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(L, Y(pp)); g.lineTo(X(q1), Y(pp)); g.stroke(); g.setLineDash([]);
        if (mode === "tax") html = line("precio que paga el consumidor (Pc):", `${f(pc)} (antes ${f(p0)})`) + line("precio que recibe el productor (Pp):", f(pp)) + line("cantidad:", `${f(q1)} (antes ${f(q0)})`)
          + line("recaudación (t × Q₁):", `${f(st.t)} × ${f(q1)} = ${f(st.t * q1)}`, true) + line("lo soporta el consumidor:", `${f((pc - p0) * q1)} (${f(st.t ? (pc - p0) / st.t * 100 : 0)} %)`) + line("lo soporta el productor:", `${f((p0 - pp) * q1)} (${f(st.t ? (p0 - pp) / st.t * 100 : 0)} %)`)
          + line("pérdida irrecuperable (deadweight loss):", f(0.5 * st.t * (q0 - q1)))
          + `<div class="sm" style="margin-top:6px">El reparto depende de las elasticidades: paga más quien tiene la curva más inelástica.</div>`;
        else html = line("precio para el consumidor (Pc):", `${f(pp)} (antes ${f(p0)})`) + line("lo que recibe el productor (Pp):", f(pc)) + line("cantidad:", `${f(q1)} (antes ${f(q0)})`) + line("coste para el Estado (s × Q₁):", `${f(st.s)} × ${f(q1)} = ${f(st.s * q1)}`, true) + line("pérdida irrecuperable:", f(0.5 * st.s * (q1 - q0)));
      } else if (mode === "eneg" || mode === "epos") {
        const e = st.e, neg = mode === "eneg", qm = q0, pm = p0;
        const qs = neg ? (A - C - e) / (B + D) : (A + e - C) / (B + D), ps = neg ? A - B * qs : C + D * qs;
        if (neg) { poly([[qs, ps], [qm, C + e + D * qm], [qm, pm]], col.dwl); lineP(A, -B, col.D, "MPB = MSB = D"); lineP(C, D, col.S, "MPC = S"); lineP(C + e, D, "#c97878", "MSC"); }
        else { poly([[qm, pm], [qs, ps], [qm, A + e - B * qm]], col.dwl); lineP(A, -B, col.D, "MPB = D"); lineP(A + e, -B, "#9fb79b", "MSB", false, 26); lineP(C, D, col.S, "MPC = MSC = S"); }
        guide(qm, pm, "Pm", "Qm"); if (e) guide(qs, ps, "P*", "Q*");
        html = line("mercado (Qm):", `${f(qm)} unidades a ${f(pm)}`) + line("óptimo social (Q*):", `${f(qs)} unidades a ${f(ps)}`)
          + line(neg ? "se produce de más:" : "se consume de menos:", f(Math.abs(qm - qs)), true) + line("pérdida de bienestar (welfare loss):", f(0.5 * e * Math.abs(qm - qs)))
          + `<div class="sm" style="margin-top:6px">${neg ? `Externalidad negativa: el mercado no paga el coste que causa a otros (contaminación, ruido…), así que produce demasiado. Corrección: un impuesto de ${f(e)} por unidad (impuesto pigouviano), regulación o permisos de emisión.` : `Externalidad positiva: quien consume no tiene en cuenta el beneficio para otros (vacunas, educación…), así que se consume poco. Corrección: una subvención de ${f(e)} por unidad, provisión pública o información.`}</div>`;
      } else {
        const pr = mode === "max" ? st.pmax : st.pmin, qd = (A - pr) / B, qs = (pr - C) / D, active = mode === "max" ? pr < p0 : pr > p0;
        lineP(A, -B, col.D, "D"); lineP(C, D, col.S, "S"); guide(q0, p0, "Pe", "Qe");
        g.strokeStyle = mode === "max" ? "#c97878" : "#9fb79b"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, Y(pr)); g.lineTo(W - R, Y(pr)); g.stroke(); g.fillStyle = g.strokeStyle; g.fillText(mode === "max" ? "Pmax" : "Pmin", W - R - 40, Y(pr) - 5);
        if (active) { g.fillStyle = mode === "max" ? "rgba(201,120,120,.25)" : "rgba(159,183,155,.25)"; g.fillRect(X(Math.min(qd, qs)), Y(pr) - 4, X(Math.max(qd, qs)) - X(Math.min(qd, qs)), 8); }
        html = active ? line("cantidad demandada:", f(qd)) + line("cantidad ofrecida:", f(qs)) + line(mode === "max" ? "escasez (shortage):" : "excedente (surplus):", f(Math.abs(qd - qs)), true)
          + `<div class="sm" style="margin-top:6px">${mode === "max" ? "Un precio máximo por debajo del de equilibrio genera escasez: listas de espera, mercado negro o reparto por otros criterios." : "Un precio mínimo por encima del de equilibrio genera excedente (como el salario mínimo con el desempleo o los excedentes agrícolas)."}</div>`
          : `<div class="sm">${mode === "max" ? "Por encima del precio de equilibrio, un precio máximo no tiene efecto: bájalo." : "Por debajo del precio de equilibrio, un precio mínimo no tiene efecto: súbelo."}</div>`;
      }
      out.innerHTML = html;
    };
    $$("[data-m]", el).forEach(b => b.onclick = () => { mode = b.dataset.m; $$("[data-m]", el).forEach(x => x.classList.toggle("on", x === b)); paintCtrls(); draw(); });
    paintCtrls(); requestAnimationFrame(draw);
  } },
  { id: "elast", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    const m = t.match(/^(?:calculadora de )?(?:la )?(elasticidad(?:\s+precio(?:\s+de\s+la\s+(?:demanda|oferta))?|\s+renta|\s+cruzada|\s+de\s+la\s+oferta)?|price elasticity of (?:demand|supply)|income elasticity(?: of demand)?|cross(?:-| )price elasticity(?: of demand)?|ped|yed|xed|pes)(?:\s+calculator)?$/);
    if (!m) return null; const w = m[1];
    return { type: /renta|income|yed/.test(w) ? "YED" : /cruzada|cross|xed/.test(w) ? "XED" : /oferta|supply|pes/.test(w) ? "PES" : "PED" };
  }, run: (m, el) => {
    const T = { PED: { n: "precio de la demanda (PED)", x: "P", y: "Qd", xl: "precio", yl: "cantidad demandada" }, YED: { n: "renta de la demanda (YED)", x: "Y", y: "Qd", xl: "renta", yl: "cantidad demandada" },
      XED: { n: "cruzada (XED)", x: "P<sub>B</sub>", y: "Qd<sub>A</sub>", xl: "precio del bien B", yl: "cantidad demandada de A" }, PES: { n: "precio de la oferta (PES)", x: "P", y: "Qs", xl: "precio", yl: "cantidad ofrecida" } };
    let type = m.type;
    const draw = () => {
      const t = T[type];
      el.innerHTML = card("economía · elasticidad", `<div class="seg conj" style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">${Object.keys(T).map(k => `<button class="btn ghost${k === type ? " on" : ""}" data-t="${k}" style="height:30px">${k}</button>`).join("")}</div>
        <div class="sm" style="margin:0 0 8px">Elasticidad ${t.n}</div>
        <div class="sv" style="grid-template-columns:repeat(4,1fr)">${[["x1", t.x + "<sub>1</sub>", t.xl + " antes"], ["x2", t.x + "<sub>2</sub>", t.xl + " después"], ["y1", t.y + "<sub>1</sub>", t.yl + " antes"], ["y2", t.y + "<sub>2</sub>", t.yl + " después"]].map(([k, s, l]) => `<label><b>${s}</b><span>${l}</span><input data-k="${k}" inputmode="decimal" placeholder="?" spellcheck="false"></label>`).join("")}</div>
        <div class="cas" id="eo" style="margin-top:12px"></div>`);
      $$("[data-t]", el).forEach(b => b.onclick = () => { type = b.dataset.t; draw(); });
      const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
      const f = x => fmt(Math.round(x * 1000) / 1000), pc = x => (x < 0 ? "−" : "") + f(Math.abs(x)) + " %";
      const calc = () => {
        const x1 = v("x1"), x2 = v("x2"), y1 = v("y1"), y2 = v("y2"), o = $("#eo", el);
        if ([x1, x2, y1, y2].some(z => z === null) || !x1 || !y1) { o.innerHTML = `<div class="sm">Rellena los cuatro valores.</div>`; return; }
        const dy = (y2 - y1) / y1 * 100, dx = (x2 - x1) / x1 * 100, line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`;
        if (!dx) { o.innerHTML = `<div class="sm">Si ${t.xl} no cambia, la elasticidad no se puede calcular.</div>`; return; }
        const E = dy / dx, A = Math.abs(E);
        let h = line(`%Δ${t.y} =`, `${CAS.frac(f(y2) + " − " + f(y1), f(y1))} × 100 = ${pc(dy)}`) + line(`%Δ${t.x} =`, `${CAS.frac(f(x2) + " − " + f(x1), f(x1))} × 100 = ${pc(dx)}`) + line(`${type} =`, `${CAS.frac("%Δ" + t.y, "%Δ" + t.x)} = ${CAS.frac(pc(dy), pc(dx))} = ${f(E).replace("-", "−")}`, true);
        let what = "";
        if (type === "PED") { what = A > 1 ? "elástica (<i>price elastic</i>): la cantidad cambia más que el precio" : A < 1 ? (A === 0 ? "perfectamente inelástica" : "inelástica (<i>price inelastic</i>): la cantidad cambia menos que el precio") : "unitaria (<i>unitary elastic</i>)";
          const tr1 = x1 * y1, tr2 = x2 * y2; what += `<br>ingreso total (TR = P × Q): ${f(tr1)} → ${f(tr2)} (${tr2 > tr1 ? "sube" : tr2 < tr1 ? "baja" : "no cambia"})`; }
        if (type === "YED") what = E > 1 ? "bien normal de lujo (<i>luxury / superior good</i>)" : E > 0 ? "bien normal de primera necesidad (<i>normal necessity</i>)" : E < 0 ? "bien inferior (<i>inferior good</i>)" : "renta-independiente";
        if (type === "XED") what = E > 0 ? "bienes sustitutivos (<i>substitutes</i>)" : E < 0 ? "bienes complementarios (<i>complements</i>)" : "bienes independientes (<i>unrelated goods</i>)";
        if (type === "PES") what = A > 1 ? "oferta elástica (<i>price elastic supply</i>)" : A < 1 ? "oferta inelástica (<i>price inelastic supply</i>)" : "oferta unitaria (<i>unitary elastic supply</i>)";
        o.innerHTML = h + `<div class="cl"><span>interpretación:</span><b style="font-size:15px">${what}</b></div>`;
      };
      el.oninput = calc; calc();
    };
    draw();
  } },
  { id: "proj", test: q => /^(proyectil(es)?|tiro (parab[oó]lico|oblicuo|horizontal)|lanzamiento (de proyectiles|parab[oó]lico|oblicuo|horizontal)|projectiles?( motion)?|calculadora de (proyectiles|tiro parab[oó]lico))$/i.test(q.trim()) ? { horiz: /horizontal/i.test(q) } : null, run: (m, el) => {
    const V = [["u", "velocidad inicial", "m/s", ""], ["th", "ángulo", "°", m.horiz ? "0" : ""], ["h", "altura inicial", "m", "0"], ["g", "gravedad", "m/s²", "9,81"]];
    el.innerHTML = card("física · proyectiles con SUVAT", `<div class="sv" style="grid-template-columns:repeat(4,1fr)">${V.map(([k, n, u, d]) => `<label><b>${k === "th" ? "θ" : k}</b><span>${n}</span><input data-k="${k}" inputmode="decimal" value="${d}" placeholder="?" spellcheck="false"><i>${u}</i></label>`).join("")}</div>
      <div class="cas" id="po" style="margin-top:12px"></div><div class="sm" style="margin-top:6px">Hacia arriba positivo, a = −g en vertical y sin aceleración en horizontal.</div>`);
    const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const f = x => fmt(Math.round(x * 1000) / 1000).replace(/^-/, "−"), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono)">${t}</span></div>`;
    const calc = () => {
      const u = v("u"), th = v("th"), h = v("h") || 0, g = v("g") || 9.81, o = $("#po", el);
      if (u == null || th == null) { o.innerHTML = `<div class="sm">Escribe la velocidad inicial y el ángulo.</div>`; return; }
      if (h < 0 || g <= 0 || th < -90 || th > 90) { o.innerHTML = `<div class="sm">Revisa los datos: altura ≥ 0, g > 0 y ángulo entre −90° y 90°.</div>`; return; }
      const r = th * Math.PI / 180, ux = u * Math.cos(r), uy = u * Math.sin(r), fp = x => x < 0 ? "(" + f(x) + ")" : f(x);
      let H = hd("componentes") + line("<i>u<sub>x</sub></i> = <i>u</i> cos θ =", `${f(u)} · cos ${f(th)}° = ${f(ux)} m/s`) + line("<i>u<sub>y</sub></i> = <i>u</i> sen θ =", `${f(u)} · sen ${f(th)}° = ${f(uy)} m/s`);
      if (uy > 0) {
        const s = uy * uy / (2 * g), tt = uy / g;
        H += hd("altura máxima (vertical: <i>v</i> = 0 arriba del todo)") + line("<i>v</i><sup>2</sup> = <i>u</i><sup>2</sup> + 2<i>as</i> →", `0 = ${fp(uy)}<sup>2</sup> − 2 · ${f(g)} · <i>s</i>`) + line("<i>s</i> =", `${CAS.frac(fp(uy) + "<sup>2</sup>", "2 · " + f(g))} = ${f(s)} m${h ? ` &nbsp;(${f(s + h)} m sobre el suelo)` : ""}`) + line("<i>v</i> = <i>u</i> + <i>at</i> →", `0 = ${f(uy)} − ${f(g)}<i>t</i> → <i>t</i> = ${f(tt)} s`);
      }
      // tiempo de vuelo: −h = uy·t − ½g·t²  →  ½g t² − uy t − h = 0
      const T = (uy + Math.sqrt(uy * uy + 2 * g * h)) / g;
      const mh = h ? "−" + f(h) : "0";
      H += hd("tiempo de vuelo (vertical, hasta <i>s</i> = " + mh + " m)") + line("<i>s</i> = <i>ut</i> + ½<i>at</i><sup>2</sup> →", `${mh} = ${f(uy)}<i>t</i> − ½ · ${f(g)} · <i>t</i><sup>2</sup>`);
      if (h) H += line("", `${f(g / 2)}<i>t</i><sup>2</sup> ${uy < 0 ? "+" : "−"} ${f(Math.abs(uy))}<i>t</i> − ${f(h)} = 0`) + line("<i>t</i> =", `${CAS.frac(f(uy) + " + √(" + fp(uy) + "<sup>2</sup> + 2 · " + f(g) + " · " + f(h) + ")", f(g))} = ${f(T)} s`, true);
      else H += line("", `<i>t</i>(${f(uy)} − ${f(g / 2)}<i>t</i>) = 0 → <i>t</i> = ${CAS.frac(f(uy), f(g / 2))} = ${f(T)} s`, true);
      const X = ux * T, vy = uy - g * T, vf = Math.sqrt(ux * ux + vy * vy), ang = Math.atan2(-vy, ux) * 180 / Math.PI;
      H += hd("alcance (horizontal, velocidad constante)") + line("<i>x</i> = <i>u<sub>x</sub></i> · <i>t</i> =", `${f(ux)} · ${f(T)} = ${f(X)} m`, true);
      H += hd("velocidad al llegar") + line("<i>v<sub>y</sub></i> = <i>u<sub>y</sub></i> + <i>at</i> =", `${f(uy)} − ${f(g)} · ${f(T)} = ${f(vy)} m/s`) + line("<i>v</i> = √(<i>v<sub>x</sub></i><sup>2</sup> + <i>v<sub>y</sub></i><sup>2</sup>) =", `√(${fp(ux)}<sup>2</sup> + ${fp(vy)}<sup>2</sup>) = ${f(vf)} m/s`) + line("ángulo bajo la horizontal:", `tan<sup>−1</sup>(${f(Math.abs(vy))} / ${f(ux)}) = ${f(ang)}°`);
      o.innerHTML = H;
    };
    el.oninput = calc; calc();
  } },
  { id: "incl", test: q => {
    const t = q.trim().toLowerCase();
    if (!/^(calculadora de |fuerzas en (un|el) )?(plano inclinado|(rough |smooth )?inclined plane|particle on an? (rough |smooth )?(inclined )?plane)\b/.test(t)) return null;
    const num = re => { const x = t.match(re); return x ? +x[1].replace(",", ".") : null; };
    return { m: num(/([\d.,]+)\s*kg/), th: num(/([\d.,]+)\s*(?:°|º|grados|degrees|deg)/), mu: num(/(?:μ|mu|coeficiente(?: de rozamiento)?|coefficient(?: of friction)?)\s*=?\s*([\d.,]+)/), P: num(/([\d.,]+)\s*n\b/), smooth: /smooth|liso|sin rozamiento/.test(t) };
  }, run: (m, el) => {
    const V = [["m", "masa", "kg", m.m ?? ""], ["th", "ángulo", "°", m.th ?? ""], ["mu", "coef. de rozamiento", "μ", m.smooth ? "0" : m.mu ?? ""], ["P", "fuerza paralela al plano", "N", m.P ?? "0"], ["g", "gravedad", "m/s²", "9,8"]];
    el.innerHTML = card("mecánica · partícula en un plano inclinado", `<canvas style="width:100%;height:230px;display:block;margin-bottom:10px"></canvas><div class="sv">${V.map(([k, n, u, d]) => `<label><b>${k === "th" ? "θ" : k === "mu" ? "μ" : k}</b><span>${n}</span><input data-k="${k}" inputmode="decimal" value="${String(d).replace(".", ",")}" placeholder="?" spellcheck="false"><i>${u}</i></label>`).join("")}</div>
      <div class="cas" id="io" style="margin-top:12px"></div><div class="sm" style="margin-top:6px">Parte del reposo. P va paralela al plano: positiva hacia arriba (o hacia la derecha si θ = 0), negativa hacia abajo. Con θ = 0 es un suelo horizontal.</div>`);
    const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const f = x => fmt(Math.round(x * 1000) / 1000).replace(/^-/, "−"), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`,
      hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const cv = $("canvas", el);
    const draw = (th, arrows) => {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      const r = Math.max(0, Math.min(70, th)) * Math.PI / 180, base = Math.min(W * 0.62, 420), x0 = (W - base) / 2 - 20, y0 = H - 18, hgt = Math.min(base * Math.tan(r), H - 40), bx = hgt / Math.tan(r || 1e-9);
      const ex = r ? x0 + bx : x0 + base, ey = y0 - hgt;
      g.strokeStyle = "#62626a"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(r ? ex : x0 + base, y0); if (r) { g.lineTo(ex, ey); g.closePath(); } g.stroke();
      if (r) { g.beginPath(); g.arc(x0, y0, 34, -r, 0); g.stroke(); g.fillStyle = "#8a8a92"; g.font = "12px IBM Plex Mono, Consolas, monospace"; g.fillText("θ", x0 + 40, y0 - 6); }
      // bloque a mitad de la rampa
      const L = Math.hypot(ex - x0, ey - y0), t = 0.55, cx = x0 + (ex - x0) * t, cy = y0 + (ey - y0) * t, ux = (ex - x0) / L, uy = (ey - y0) / L, nx = uy, ny = -ux; // n: normal hacia fuera
      const s = 30, px = cx + nx * s / 2, py = cy + ny * s / 2;
      g.save(); g.translate(px, py); g.rotate(Math.atan2(uy, ux)); g.fillStyle = "#26262b"; g.strokeStyle = "#c9bfa6"; g.lineWidth = 1.5; g.fillRect(-s / 2, -s / 2, s, s); g.strokeRect(-s / 2, -s / 2, s, s); g.restore();
      const arrow = (x, y, dx, dy, col, lbl) => {
        const len = Math.hypot(dx, dy); if (len < 2) return; const ax = x + dx, ay = y + dy, a2 = Math.atan2(dy, dx);
        g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(ax, ay); g.stroke();
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax - 9 * Math.cos(a2 - .4), ay - 9 * Math.sin(a2 - .4)); g.lineTo(ax - 9 * Math.cos(a2 + .4), ay - 9 * Math.sin(a2 + .4)); g.closePath(); g.fill();
        g.font = "12px IBM Plex Mono, Consolas, monospace"; g.fillText(lbl, ax + (dx >= 0 ? 6 : -6 - g.measureText(lbl).width), ay + (dy >= 0 ? 14 : -6));
      };
      if (!arrows) return;
      const k = 62 / Math.max(...arrows.map(a => Math.abs(a.v)), 1e-9);
      for (const a of arrows) {
        const len = Math.max(Math.abs(a.v) * k, a.v ? 16 : 0);
        if (a.d === "W") arrow(px, py, 0, len, "#8a8a92", a.l);
        else if (a.d === "R") arrow(px + nx * s / 2, py + ny * s / 2, nx * len, ny * len, "#c9bfa6", a.l);
        else { const sg = Math.sign(a.v), o = a.d === "F" ? -s / 2 + 4 : s / 2 - 4; const sx = px + ux * sg * s / 2 + nx * (a.d === "F" ? -s / 2 + 3 : 0), sy = py + uy * sg * s / 2 + ny * (a.d === "F" ? -s / 2 + 3 : 0); arrow(sx, sy, ux * sg * len, uy * sg * len, a.d === "F" ? "#c97878" : "#e6e4df", a.l); void o; }
      }
    };
    const calc = () => {
      const M = v("m"), th = v("th"), mu = v("mu") ?? 0, P = v("P") || 0, g = v("g") || 9.8, o = $("#io", el);
      if (M == null || th == null) { o.innerHTML = `<div class="sm">Escribe la masa y el ángulo del plano.</div>`; draw(th ?? 30); return; }
      if (M <= 0 || th < 0 || th >= 90 || mu < 0) { o.innerHTML = `<div class="sm">Revisa los datos: masa > 0, ángulo entre 0° y 90° y μ ≥ 0.</div>`; draw(30); return; }
      const r = th * Math.PI / 180, Wt = M * g, R = Wt * Math.cos(r), Wd = Wt * Math.sin(r), Fmax = mu * R, D = P - Wd; // D > 0: tiende a subir
      const UP = th ? "hacia arriba" : "hacia la derecha", DN = th ? "hacia abajo" : "hacia la izquierda", PL = th ? " del plano" : "";
      let Hh = hd("peso") + line("<i>W</i> = <i>mg</i> =", `${f(M)} · ${f(g)} = ${f(Wt)} N`);
      Hh += hd("perpendicular al plano (no se mueve en esa dirección)") + line("<i>R</i> = <i>mg</i> cos θ =", `${f(Wt)} · cos ${f(th)}° = ${f(R)} N`, true);
      if (th) Hh += hd("componente del peso a lo largo del plano (hacia abajo)") + line("<i>mg</i> sen θ =", `${f(Wt)} · sen ${f(th)}° = ${f(Wd)} N`);
      Hh += hd("rozamiento máximo") + line("<i>F</i><sub>máx</sub> = μ<i>R</i> =", mu ? `${f(mu)} · ${f(R)} = ${f(Fmax)} N` : "0 N (plano liso)");
      Hh += hd("fuerzas a lo largo del plano sin contar el rozamiento") + line("", `${P ? f(Math.abs(P)) + " N " + (P > 0 ? UP : DN) : th ? "solo el peso" : "ninguna"}${th && P ? " y " + f(Wd) + " N hacia abajo" : ""} → ${Math.abs(D) < 1e-9 ? (th || P ? "se equilibran" : "nada lo empuja") : f(Math.abs(D)) + " N " + (D > 0 ? UP : DN) + PL}`);
      let Fr = 0, a = 0;
      if (Math.abs(D) <= Fmax + 1e-9) {
        Fr = -D;
        Hh += hd("¿se mueve?") + line("", `${f(Math.abs(D))} N ≤ ${f(Fmax)} N → el rozamiento lo frena: <b>sigue en reposo</b>${Math.abs(Math.abs(D) - Fmax) < 1e-6 && D ? " (equilibrio límite)" : ""}`, true)
          + line("rozamiento real:", Math.abs(D) < 1e-9 ? "0 N (no hace falta)" : `${f(Math.abs(D))} N ${D > 0 ? DN : UP}${PL} (no llega al máximo)`);
      } else {
        const up = D > 0; Fr = up ? -Fmax : Fmax; a = (Math.abs(D) - Fmax) / M;
        Hh += hd("¿se mueve?") + line("", `${f(Math.abs(D))} N > ${f(Fmax)} N → <b>se mueve ${up ? UP : DN}</b>${Fmax ? " y el rozamiento es el máximo, en contra" : " (no hay rozamiento que lo frene)"}`)
          + hd("segunda ley de Newton a lo largo del plano (<i>F</i> = <i>ma</i>)") + line("", Fmax ? `${f(Math.abs(D))} − ${f(Fmax)} = ${f(M)} · <i>a</i>` : `${f(Math.abs(D))} = ${f(M)} · <i>a</i>`) + line("<i>a</i> =", `${CAS.frac(f(Math.abs(D) - Fmax), f(M))} = ${f(a)} m/s<sup>2</sup> ${up ? UP : DN}${PL}`, true);
      }
      if (th && !P) Hh += hd("dato útil") + line("para que no deslice hace falta", `μ ≥ tan θ = tan ${f(th)}° = ${f(Math.tan(r))}`);
      o.innerHTML = Hh;
      const arr = [{ d: "W", v: Wt, l: "mg" }, { d: "R", v: R, l: "R" }];
      if (P) arr.push({ d: "P", v: P, l: "P" }); if (Math.abs(Fr) > 1e-9) arr.push({ d: "F", v: Fr, l: "F" });
      draw(th, arr);
    };
    el.oninput = calc; requestAnimationFrame(calc);
  } },
  { id: "mom", test: q => /^(calculadora de )?(conservaci[oó]n del momento( lineal)?|conservaci[oó]n de la cantidad de movimiento|choques? (el[aá]sticos?|inel[aá]sticos?|en f[ií]sica|f[ií]sica)|colisi[oó]n(es)? (el[aá]sticas?|inel[aá]sticas?|en f[ií]sica|f[ií]sica)|choques? y (momento|cantidad de movimiento)|conservation of (linear )?momentum|(elastic|inelastic) collisions?|collisions? (physics|mechanics)|impulse and momentum|impulso y (momento|cantidad de movimiento))$/i.test(q.trim()) ? {} : null, run: (m, el) => {
    const V = [["m1", "masa de A", "kg", ""], ["u1", "velocidad de A antes", "m/s", ""], ["m2", "masa de B", "kg", ""], ["u2", "velocidad de B antes", "m/s", "0"], ["v1", "velocidad de A después", "m/s", ""], ["v2", "velocidad de B después", "m/s", ""]];
    el.innerHTML = card("mecánica · conservación del momento", `<canvas style="width:100%;height:170px;display:block;margin-bottom:10px"></canvas><div class="sv" style="grid-template-columns:repeat(3,1fr)">${V.map(([k, n, u, d]) => `<label><b>${k[0]}<sub>${k === "m1" || k === "u1" || k === "v1" ? "A" : "B"}</sub></b><span>${n}</span><input data-k="${k}" inputmode="decimal" value="${d}" placeholder="?" spellcheck="false"><i>${u}</i></label>`).join("")}</div>
      <div class="cas" id="mo2" style="margin-top:12px"></div><div class="sm" style="margin-top:6px">Velocidades con signo: positivas hacia la derecha, negativas hacia la izquierda. Deja vacía la que no sepas; si dejas vacías las dos de después, se supone que se quedan pegados.</div>`);
    const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const f = x => fmt(Math.round(x * 1000) / 1000).replace(/^-/, "−"), fp = x => x < 0 ? "(" + f(x) + ")" : f(x), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`,
      hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const cv = $("canvas", el);
    const draw = (s) => {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      g.font = "11.5px IBM Plex Mono, Consolas, monospace";
      if (!s) { g.fillStyle = "#62626a"; g.fillText("escribe las masas y las velocidades", 14, H / 2); return; }
      const maxV = Math.max(...[s.u1, s.u2, s.v1, s.v2].map(Math.abs), 1e-9), maxM = Math.max(s.m1, s.m2);
      const row = (y, lbl, a1, a2) => {
        g.fillStyle = "#62626a"; g.fillText(lbl, 14, y + 4); g.strokeStyle = "#2a2a30"; g.lineWidth = 1; g.beginPath(); g.moveTo(90, y + 24); g.lineTo(W - 14, y + 24); g.stroke();
        const pos = s.join && lbl === "después" ? [W * 0.5 - 14, W * 0.5 + 14] : [W * 0.3, W * 0.7];
        [[s.m1, a1, "A", pos[0]], [s.m2, a2, "B", pos[1]]].forEach(([mm, vv, n, x]) => {
          const r = 9 + 11 * Math.sqrt(mm / maxM);
          g.fillStyle = "#26262b"; g.strokeStyle = n === "A" ? "#c9bfa6" : "#8a8a92"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y + 24 - r, r, 0, 7); g.fill(); g.stroke();
          g.fillStyle = "#e6e4df"; g.fillText(n, x - 4, y + 28 - r);
          if (Math.abs(vv) > 1e-9 && !(s.join && lbl === "después" && n === "A")) {
            const len = 18 + 70 * Math.abs(vv) / maxV, d = Math.sign(vv), sx = x + d * (r + 4), yy = y + 24 - r, ex = sx + d * len;
            g.strokeStyle = g.fillStyle = n === "A" ? "#c9bfa6" : "#8a8a92"; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, yy); g.lineTo(ex, yy); g.stroke();
            g.beginPath(); g.moveTo(ex, yy); g.lineTo(ex - d * 8, yy - 4.5); g.lineTo(ex - d * 8, yy + 4.5); g.closePath(); g.fill();
            const tx = f(vv) + " m/s" + (s.join && lbl === "después" ? " (juntos)" : ""), tw = g.measureText(tx).width, mid = (sx + ex) / 2 - tw / 2; g.fillText(tx, d > 0 ? Math.max(mid, sx) : Math.min(mid, sx - tw), yy - 9);
          }
        });
      };
      row(16, "antes", s.u1, s.u2); row(H / 2 + 12, "después", s.v1, s.v2);
    };
    const calc = () => {
      const m1 = v("m1"), m2 = v("m2"), u1 = v("u1"), u2 = v("u2") ?? 0; let v1 = v("v1"), v2 = v("v2"); const o = $("#mo2", el);
      if (m1 == null || m2 == null || u1 == null) { o.innerHTML = `<div class="sm">Escribe las dos masas y la velocidad de A antes del choque.</div>`; draw(null); return; }
      if (m1 <= 0 || m2 <= 0) { o.innerHTML = `<div class="sm">Las masas tienen que ser positivas.</div>`; draw(null); return; }
      const P = m1 * u1 + m2 * u2; let H = hd("momento antes del choque") + line("<i>p</i> = <i>m</i><sub>A</sub><i>u</i><sub>A</sub> + <i>m</i><sub>B</sub><i>u</i><sub>B</sub> =", `${f(m1)} · ${fp(u1)} + ${f(m2)} · ${fp(u2)} = ${f(P)} N s`);
      let join = false;
      if (v1 == null && v2 == null) {
        join = true; v1 = v2 = P / (m1 + m2);
        H += hd("se quedan pegados: misma velocidad <i>v</i> después") + line("", `${f(P)} = (${f(m1)} + ${f(m2)}) · <i>v</i>`) + line("<i>v</i> =", `${CAS.frac(f(P), f(m1 + m2))} = ${f(v1)} m/s`, true);
      } else if (v1 == null) {
        v1 = (P - m2 * v2) / m1;
        H += hd("conservación del momento (antes = después)") + line("", `${f(P)} = ${f(m1)} · <i>v</i><sub>A</sub> + ${f(m2)} · ${fp(v2)}`) + line("<i>v</i><sub>A</sub> =", `${CAS.frac(f(P) + " − " + fp(m2 * v2), f(m1))} = ${f(v1)} m/s`, true);
      } else if (v2 == null) {
        v2 = (P - m1 * v1) / m2;
        H += hd("conservación del momento (antes = después)") + line("", `${f(P)} = ${f(m1)} · ${fp(v1)} + ${f(m2)} · <i>v</i><sub>B</sub>`) + line("<i>v</i><sub>B</sub> =", `${CAS.frac(f(P) + " − " + fp(m1 * v1), f(m2))} = ${f(v2)} m/s`, true);
      } else {
        const P2 = m1 * v1 + m2 * v2;
        H += hd("momento después") + line("<i>p</i> =", `${f(m1)} · ${fp(v1)} + ${f(m2)} · ${fp(v2)} = ${f(P2)} N s`)
          + line("", Math.abs(P2 - P) < 1e-6 * Math.max(1, Math.abs(P)) ? "coincide: se conserva el momento ✓" : `no coincide con ${f(P)} N s: con esos datos no se conserva el momento (¿hay una fuerza externa o algún dato mal?)`, true);
      }
      const I = m2 * (v2 - u2);
      H += hd("impulso (cambio de momento)") + line("sobre B: <i>I</i> = <i>m</i><sub>B</sub>(<i>v</i><sub>B</sub> − <i>u</i><sub>B</sub>) =", `${f(m2)} · (${f(v2)} − ${fp(u2)}) = ${f(I)} N s`)
        + line("sobre A:", `${f(m1)} · (${f(v1)} − ${fp(u1)}) = ${f(m1 * (v1 - u1))} N s (igual y de sentido contrario)`);
      const E1 = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2, E2 = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2, dE = E1 - E2;
      H += hd("energía cinética (½<i>mv</i><sup>2</sup>)") + line("antes:", `½ · ${f(m1)} · ${fp(u1)}<sup>2</sup> + ½ · ${f(m2)} · ${fp(u2)}<sup>2</sup> = ${f(E1)} J`) + line("después:", `½ · ${f(m1)} · ${fp(v1)}<sup>2</sup> + ½ · ${f(m2)} · ${fp(v2)}<sup>2</sup> = ${f(E2)} J`)
        + line("", dE > 1e-6 * Math.max(1, E1) ? `se pierden ${f(dE)} J (choque inelástico${join ? ", el que más pierde" : ""})` : dE < -1e-6 * Math.max(1, E1) ? `aparecen ${f(-dE)} J de más: así no puede ser en un choque normal (¿una explosión o un dato mal?)` : "no se pierde energía: choque elástico");
      if (!join && v1 - v2 > 1e-9 && u1 > u2) H += line("", "ojo: A sigue yendo más rápido que B por detrás de él, así que lo atravesaría; revisa las velocidades");
      if (u1 * v1 < 0) H += line("", "A cambia de sentido en el choque");
      o.innerHTML = H; draw({ m1, m2, u1, u2, v1, v2, join });
    };
    el.oninput = calc; requestAnimationFrame(calc);
  } },
  { id: "beam", test: q => /^(calculadora de momentos|momentos (en una viga|de fuerzas en una viga|f[ií]sica|mec[aá]nica|en f[ií]sica)|viga (apoyada|uniforme|con dos apoyos)|varilla uniforme|barra (uniforme|apoyada)|reacciones en (los )?apoyos|moments? (physics|mechanics|beam|rod)|uniform (rod|beam|plank)|(rod|beam|plank) on (two )?supports|tilting (rod|beam|plank)|on the point of tilting)$/i.test(q.trim()) ? {} : null, run: (m, el) => {
    const V = [["L", "longitud AB", "m", "6"], ["M", "masa de la viga (uniforme)", "kg", "20"], ["c", "apoyo C a … de A", "m", "1"], ["d", "apoyo D a … de A", "m", "5"], ["m1", "carga 1", "kg", "10"], ["x1", "carga 1 a … de A", "m", "4,5"], ["m2", "carga 2", "kg", ""], ["x2", "carga 2 a … de A", "m", ""]];
    el.innerHTML = card("mecánica · momentos en una viga con dos apoyos", `<canvas style="width:100%;height:190px;display:block;margin-bottom:10px"></canvas><div class="sv" style="grid-template-columns:repeat(4,1fr)">${V.map(([k, n, u, d]) => `<label><b>${k.length > 1 ? k[0] + "<sub>" + k[1] + "</sub>" : k}</b><span>${n}</span><input data-k="${k}" inputmode="decimal" value="${d}" placeholder="—" spellcheck="false"><i>${u}</i></label>`).join("")}</div>
      <div class="cas" id="bo" style="margin-top:12px"></div><div class="sm" style="margin-top:6px">Distancias medidas desde el extremo A. La viga es uniforme, así que su peso actúa en el centro. Resultado en función de <i>g</i> y con <i>g</i> = 9,8 m/s².</div>`);
    const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const f = x => fmt(Math.round(x * 1000) / 1000).replace(/^-/, "−"), fp = x => x < 0 ? "(" + f(x) + ")" : f(x), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`,
      hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`, G = 9.8;
    const cv = $("canvas", el);
    const draw = s => {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      g.font = "11.5px IBM Plex Mono, Consolas, monospace"; if (!s) return;
      const x0 = 40, x1 = W - 40, X = x => x0 + (x1 - x0) * x / s.L, yb = 96;
      g.fillStyle = "#3a3a42"; g.fillRect(x0, yb - 6, x1 - x0, 12); g.strokeStyle = "#62626a"; g.strokeRect(x0, yb - 6, x1 - x0, 12);
      g.fillStyle = "#8a8a92"; g.fillText("A", x0 - 4, yb - 14); g.fillText("B", x1 - 4, yb - 14);
      const tri = (x, lbl) => { g.fillStyle = "#26262b"; g.strokeStyle = "#62626a"; g.beginPath(); g.moveTo(X(x), yb + 6); g.lineTo(X(x) - 10, yb + 26); g.lineTo(X(x) + 10, yb + 26); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#8a8a92"; g.fillText(lbl, X(x) - 4, yb + 42); };
      tri(s.c, "C"); tri(s.d, "D");
      const maxF = Math.max(...s.loads.map(l => l.w), Math.abs(s.RC), Math.abs(s.RD), 1e-9);
      const arr = (x, y, len, col, lbl) => { const d = Math.sign(len); g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke(); g.beginPath(); g.moveTo(x, y + len); g.lineTo(x - 4.5, y + len - d * 8); g.lineTo(x + 4.5, y + len - d * 8); g.closePath(); g.fill(); g.fillText(lbl, x + 6, y + len + (d > 0 ? 0 : 10)); };
      for (const l of s.loads) arr(X(l.x), yb + 6, 18 + 50 * l.w / maxF, l.beam ? "#8a8a92" : "#e6e4df", f(l.w) + "g");
      for (const [x, R, n] of [[s.c, s.RC, "R_C"], [s.d, s.RD, "R_D"]]) if (Math.abs(R) > 1e-9) arr(X(x) + (n === "R_C" ? -14 : 14), yb - 8, -(18 + 50 * Math.abs(R) / maxF) * Math.sign(R), R < 0 ? "#c97878" : "#c9bfa6", n.replace("_", "") + " = " + f(R) + "g");
    };
    const calc = () => {
      const L = v("L"), M = v("M") ?? 0, c = v("c"), d = v("d"), o = $("#bo", el);
      if (L == null || c == null || d == null || L <= 0) { o.innerHTML = `<div class="sm">Escribe la longitud y dónde están los dos apoyos.</div>`; draw(null); return; }
      if (c < 0 || d > L || c >= d) { o.innerHTML = `<div class="sm">Los apoyos tienen que estar dentro de la viga y C antes que D (0 ≤ C &lt; D ≤ L).</div>`; draw(null); return; }
      const loads = []; if (M > 0) loads.push({ w: M, x: L / 2, n: "peso de la viga", beam: true });
      for (const i of [1, 2]) { const mm = v("m" + i), xx = v("x" + i); if (mm && xx != null) { if (xx < 0 || xx > L) { o.innerHTML = `<div class="sm">La carga ${i} tiene que estar sobre la viga (entre 0 y ${f(L)} m).</div>`; draw(null); return; } loads.push({ w: mm, x: xx, n: "carga " + i }); } }
      if (!loads.length) { o.innerHTML = `<div class="sm">Pon la masa de la viga o alguna carga.</div>`; draw(null); return; }
      const tot = loads.reduce((s2, l) => s2 + l.w, 0), mC = loads.reduce((s2, l) => s2 + l.w * (l.x - c), 0), RD = mC / (d - c), RC = tot - RD;
      let Hh = hd("momentos respecto a C (así R<sub>C</sub> no aparece)") + line("", `R<sub>D</sub> · ${f(d - c)} = ${loads.map(l => `${f(l.w)}<i>g</i> · ${fp(l.x - c)}`).join(" + ")}`)
        + line("", `${f(d - c)} R<sub>D</sub> = ${f(mC)}<i>g</i>`) + line("R<sub>D</sub> =", `${CAS.frac(f(mC) + "<i>g</i>", f(d - c))} = ${f(RD)}<i>g</i> = ${f(RD * G)} N`, true);
      Hh += hd("fuerzas verticales (arriba = abajo)") + line("", `R<sub>C</sub> + R<sub>D</sub> = ${loads.map(l => f(l.w) + "<i>g</i>").join(" + ")} = ${f(tot)}<i>g</i>`) + line("R<sub>C</sub> =", `${f(tot)}<i>g</i> − ${f(RD)}<i>g</i> = ${f(RC)}<i>g</i> = ${f(RC * G)} N`, true);
      const lo = loads.map(l => l.x < c || l.x > d ? l : null).filter(Boolean);
      if (RC < -1e-9) Hh += line("", "R<sub>C</sub> sale negativa: con estas cargas la viga volcaría girando sobre D (el apoyo C tendría que tirar hacia abajo)");
      else if (RD < -1e-9) Hh += line("", "R<sub>D</sub> sale negativa: con estas cargas la viga volcaría girando sobre C");
      else if (Math.abs(RC) < 1e-9 || Math.abs(RD) < 1e-9) Hh += line("", `a punto de volcar: ${Math.abs(RC) < 1e-9 ? "R<sub>C</sub> = 0, giraría sobre D" : "R<sub>D</sub> = 0, giraría sobre C"}`, true);
      else if (lo.length) Hh += line("", "en equilibrio (las dos reacciones son positivas)");
      // carga máxima en el extremo B y en el extremo A antes de volcar
      const tipB = d < L ? loads.reduce((s2, l) => s2 + l.w * (d - l.x), 0) / (L - d) : null, tipA = c > 0 ? loads.reduce((s2, l) => s2 + l.w * (l.x - c), 0) / (c) : null;
      if ((tipB != null && tipB > 0) || (tipA != null && tipA > 0)) {
        Hh += hd("a punto de volcar (la reacción del otro apoyo se hace 0)");
        const sumT = (p, sg) => loads.map(l => `${f(l.w)}<i>g</i> · ${fp(sg * (p - l.x))}`).join(" + ");
        if (tipB != null && tipB > 0) Hh += line("masa <i>m</i> en B, momentos respecto a D:", `<i>mg</i> · ${f(L - d)} = ${sumT(d, 1)} → <i>m</i> = ${f(tipB)} kg`);
        if (tipA != null && tipA > 0) Hh += line("masa <i>m</i> en A, momentos respecto a C:", `<i>mg</i> · ${f(c)} = ${sumT(c, -1)} → <i>m</i> = ${f(tipA)} kg`);
      }
      o.innerHTML = Hh; draw({ L, c, d, loads, RC, RD });
    };
    el.oninput = calc; requestAnimationFrame(calc);
  } },
  { id: "pulley", test: q => { const t = q.trim().toLowerCase(); if (!/^(calculadora de poleas|poleas? (f[ií]sica|mec[aá]nica|y cuerdas|en f[ií]sica)|m[aá]quina de atwood|atwood( machine)?|part[ií]culas conectadas|cuerpos (enlazados|conectados)|connected particles|pulleys? (physics|mechanics)|particles connected by a string)$/.test(t)) return null; return { atw: /atwood/.test(t) }; }, run: (m, el) => {
    el.innerHTML = card("mecánica · partículas conectadas por una cuerda y una polea", `<div class="seg" style="display:flex;gap:6px;margin-bottom:10px"><button class="copy" data-mode="table">A en una mesa o rampa, B colgando</button><button class="copy" data-mode="atw">las dos colgando (Atwood)</button></div>
      <canvas style="width:100%;height:210px;display:block;margin-bottom:10px"></canvas><div class="sv" style="grid-template-columns:repeat(6,1fr)"></div>
      <div class="cas" id="pu" style="margin-top:12px"></div><div class="sm" style="margin-top:6px">Cuerda ligera e inextensible y polea lisa: la tensión es la misma a los dos lados y las dos partículas tienen la misma aceleración. Parte del reposo. Con θ = 0, A está en una mesa horizontal.</div>`);
    let mode = m.atw ? "atw" : "table"; const vals = { m1: "3", th: "0", mu: "0,2", m2: "2", h: "", g: "9,8" };
    const box = $(".sv", el), cv = $("canvas", el), o = $("#pu", el);
    const f = x => fmt(Math.round(x * 1000) / 1000).replace(/^-/, "−"), fa = x => x === 1 ? "" : f(x), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`,
      hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const fields = () => {
      const F = mode === "atw" ? [["m1", "m<sub>A</sub>", "masa de A", "kg"], ["m2", "m<sub>B</sub>", "masa de B", "kg"], ["h", "h", "cuánto baja (opcional)", "m"], ["g", "g", "gravedad", "m/s²"]]
        : [["m1", "m<sub>A</sub>", "masa de A", "kg"], ["th", "θ", "inclinación", "°"], ["mu", "μ", "rozamiento", ""], ["m2", "m<sub>B</sub>", "masa de B", "kg"], ["h", "h", "B al suelo (opc.)", "m"], ["g", "g", "gravedad", "m/s²"]];
      box.style.gridTemplateColumns = `repeat(${F.length},1fr)`;
      box.innerHTML = F.map(([k, b, n, u]) => `<label><b>${b}</b><span>${n}</span><input data-k="${k}" inputmode="decimal" value="${vals[k]}" placeholder="—" spellcheck="false"><i>${u}</i></label>`).join("");
      $$("[data-mode]", el).forEach(x => x.classList.toggle("on", x.dataset.mode === mode));
    };
    const num = k => { const s = String(vals[k] ?? "").trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const draw = s => {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      g.font = "11.5px IBM Plex Mono, Consolas, monospace"; g.lineWidth = 1.5;
      const blk = (x, y, ang, lbl) => { g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = "#26262b"; g.strokeStyle = "#c9bfa6"; g.fillRect(-15, -15, 30, 30); g.strokeRect(-15, -15, 30, 30); g.fillStyle = "#e6e4df"; g.rotate(-ang); g.fillText(lbl, -4, 4); g.restore(); };
      const acc = (x, y, dx, dy) => { const L2 = Math.hypot(dx, dy), ux = dx / L2, uy = dy / L2; g.strokeStyle = g.fillStyle = "#c97878"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke(); g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx - 7 * ux - 4 * uy, y + dy - 7 * uy + 4 * ux); g.lineTo(x + dx - 7 * ux + 4 * uy, y + dy - 7 * uy - 4 * ux); g.closePath(); g.fill(); };
      if (mode === "atw") {
        const px = W / 2, py = 30, r = 22; g.strokeStyle = "#62626a"; g.beginPath(); g.moveTo(px, 4); g.lineTo(px, py - r); g.stroke(); g.beginPath(); g.arc(px, py, r, 0, 7); g.stroke();
        const yA = s && s.dir ? (s.dir > 0 ? 95 : 150) : 120, yB = s && s.dir ? (s.dir > 0 ? 150 : 95) : 120;
        g.strokeStyle = "#8a8a92"; g.beginPath(); g.moveTo(px - r, py); g.lineTo(px - r, yA - 15); g.moveTo(px + r, py); g.lineTo(px + r, yB - 15); g.stroke();
        blk(px - r, yA, 0, "A"); blk(px + r, yB, 0, "B");
        if (s && s.dir) { acc(px - r - 30, yA, 0, -s.dir * 26); acc(px + r + 30, yB, 0, s.dir * 26); }
        return;
      }
      const th = Math.min(60, Math.max(0, s ? s.th : 0)) * Math.PI / 180, ex = W * 0.66, ey = th ? 40 : 70, len = Math.min(W * 0.5, 330, th ? (H - 12 - ey) / Math.sin(th) : 1e9), sx = ex - len * Math.cos(th), sy = ey + len * Math.sin(th);
      g.strokeStyle = "#62626a"; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.lineTo(ex, H - 8); g.stroke(); if (th) { g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, sy); g.stroke(); }
      const pr = 12, pcx = ex - Math.sin(th) * 3, pcy = ey - Math.cos(th) * 3; g.beginPath(); g.arc(pcx, pcy, pr, 0, 7); g.stroke();
      const t = 0.45, bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t, nx = -Math.sin(th), ny = -Math.cos(th), ax = bx + nx * 15, ay = by + ny * 15;
      g.strokeStyle = "#8a8a92"; g.beginPath(); g.moveTo(ax + Math.cos(th) * 15, ay - Math.sin(th) * 15); g.lineTo(pcx + nx * pr, pcy + ny * pr); g.moveTo(pcx + pr, pcy); g.lineTo(pcx + pr, 120); g.stroke();
      blk(ax, ay, -th, "A"); blk(pcx + pr, 135, 0, "B");
      if (s && s.dir) { acc(ax - nx * 0 + nx * 26, ay + ny * 26, s.dir * 30 * Math.cos(th), -s.dir * 30 * Math.sin(th)); acc(pcx + pr + 28, 135, 0, s.dir * 26); }
    };
    const calc = () => {
      $$("input[data-k]", el).forEach(i => vals[i.dataset.k] = i.value);
      const m1 = num("m1"), m2 = num("m2"), g = num("g") || 9.8, h = num("h");
      if (!m1 || !m2 || m1 <= 0 || m2 <= 0) { o.innerHTML = `<div class="sm">Escribe las dos masas.</div>`; draw(null); return; }
      let Hh = "", a = 0, T = 0, dir = 0;
      if (mode === "atw") {
        const heavy = m2 >= m1 ? "B" : "A"; dir = m2 > m1 ? 1 : m2 < m1 ? -1 : 0;
        if (!dir) { o.innerHTML = line("", `las masas son iguales: se quedan quietas y <i>T</i> = <i>mg</i> = ${f(m1 * g)} N`, true); draw({ dir: 0 }); return; }
        const [mh, ml] = dir > 0 ? [m2, m1] : [m1, m2], [nh, nl] = dir > 0 ? ["B", "A"] : ["A", "B"];
        a = (mh - ml) * g / (m1 + m2); T = ml * (g + a);
        Hh += hd(`${nh} baja y ${nl} sube · segunda ley de Newton para cada una`) + line(`${nh}:`, `${f(mh)} · ${f(g)} − <i>T</i> = ${fa(mh)}<i>a</i>`) + line(`${nl}:`, `<i>T</i> − ${f(ml)} · ${f(g)} = ${fa(ml)}<i>a</i>`)
          + line("sumando:", `${f(mh * g)} − ${f(ml * g)} = ${fa(m1 + m2)}<i>a</i>`) + line("<i>a</i> =", `${CAS.frac(f((mh - ml) * g), f(m1 + m2))} = ${f(a)} m/s<sup>2</sup>`, true)
          + line("<i>T</i> =", `${f(ml)} · (${f(g)} + ${f(a)}) = ${f(T)} N`, true) + hd("fuerza sobre la polea (las dos cuerdas tiran hacia abajo)") + line("2<i>T</i> =", `${f(2 * T)} N`);
        if (h) { const v2 = Math.sqrt(2 * a * h), tt = Math.sqrt(2 * h / a); Hh += hd(`${nh} baja ${f(h)} m (SUVAT, <i>u</i> = 0)`) + line("<i>v</i><sup>2</sup> = 2<i>as</i> →", `<i>v</i> = √(2 · ${f(a)} · ${f(h)}) = ${f(v2)} m/s`) + line("<i>s</i> = ½<i>at</i><sup>2</sup> →", `<i>t</i> = √(${CAS.frac("2 · " + f(h), f(a))}) = ${f(tt)} s`); }
        o.innerHTML = Hh; draw({ dir }); return;
      }
      const th = num("th") || 0, mu = num("mu") || 0; if (th < 0 || th >= 90) { o.innerHTML = `<div class="sm">La inclinación tiene que estar entre 0° y 90°.</div>`; draw(null); return; }
      const r = th * Math.PI / 180, R = m1 * g * Math.cos(r), Fm = mu * R, Wd = m1 * g * Math.sin(r), Wb = m2 * g;
      Hh += hd("A: perpendicular a la superficie") + line("<i>R</i> = <i>m</i><sub>A</sub><i>g</i>" + (th ? " cos θ" : "") + " =", `${f(m1)} · ${f(g)}${th ? " · cos " + f(th) + "°" : ""} = ${f(R)} N`) + line("<i>F</i><sub>máx</sub> = μ<i>R</i> =", mu ? `${f(mu)} · ${f(R)} = ${f(Fm)} N` : "0 N (superficie lisa)");
      if (th) Hh += line("peso de A a lo largo de la rampa:", `${f(m1)} · ${f(g)} · sen ${f(th)}° = ${f(Wd)} N`);
      Hh += line("peso de B:", `${f(m2)} · ${f(g)} = ${f(Wb)} N`);
      if (Wb > Wd + Fm + 1e-9) {
        dir = 1; a = (Wb - Wd - Fm) / (m1 + m2); T = m2 * (g - a);
        Hh += hd("B baja y A avanza hacia la polea · segunda ley de Newton para cada una") + line("B:", `${f(Wb)} − <i>T</i> = ${fa(m2)}<i>a</i>`) + line("A:", `<i>T</i>${th ? " − " + f(Wd) : ""}${Fm ? " − " + f(Fm) : ""} = ${fa(m1)}<i>a</i>`)
          + line("sumando:", `${f(Wb)}${th ? " − " + f(Wd) : ""}${Fm ? " − " + f(Fm) : ""} = ${fa(m1 + m2)}<i>a</i>`) + line("<i>a</i> =", `${CAS.frac(f(Wb - Wd - Fm), f(m1 + m2))} = ${f(a)} m/s<sup>2</sup>`, true) + line("<i>T</i> =", `${f(m2)} · (${f(g)} − ${f(a)}) = ${f(T)} N`, true);
      } else if (Wd > Wb + Fm + 1e-9) {
        dir = -1; a = (Wd - Wb - Fm) / (m1 + m2); T = m2 * (g + a);
        Hh += hd("A resbala rampa abajo y B sube · segunda ley de Newton para cada una") + line("A:", `${f(Wd)} − <i>T</i>${Fm ? " − " + f(Fm) : ""} = ${fa(m1)}<i>a</i>`) + line("B:", `<i>T</i> − ${f(Wb)} = ${fa(m2)}<i>a</i>`)
          + line("sumando:", `${f(Wd)} − ${f(Wb)}${Fm ? " − " + f(Fm) : ""} = ${fa(m1 + m2)}<i>a</i>`) + line("<i>a</i> =", `${CAS.frac(f(Wd - Wb - Fm), f(m1 + m2))} = ${f(a)} m/s<sup>2</sup>`, true) + line("<i>T</i> =", `${f(m2)} · (${f(g)} + ${f(a)}) = ${f(T)} N`, true);
      } else {
        T = Wb; Hh += hd("¿se mueve?") + line("", `el rozamiento (hasta ${f(Fm)} N) basta para frenar la diferencia de ${f(Math.abs(Wb - Wd))} N: <b>se quedan quietas</b>`, true) + line("<i>T</i> = <i>m</i><sub>B</sub><i>g</i> =", `${f(T)} N`);
      }
      const ang = 90 - th, Fp = 2 * T * Math.cos(ang / 2 * Math.PI / 180);
      Hh += hd("fuerza de la cuerda sobre la polea") + line(`las dos tensiones forman ${f(ang)}° →`, `2<i>T</i> cos ${f(ang / 2)}° = ${f(Fp)} N${th ? "" : " (= <i>T</i>√2)"}`);
      if (h && dir === 1) { const v2 = Math.sqrt(2 * a * h), tt = Math.sqrt(2 * h / a); Hh += hd(`B llega al suelo (${f(h)} m, SUVAT con <i>u</i> = 0)`) + line("<i>v</i><sup>2</sup> = 2<i>as</i> →", `<i>v</i> = √(2 · ${f(a)} · ${f(h)}) = ${f(v2)} m/s`) + line("<i>s</i> = ½<i>at</i><sup>2</sup> →", `<i>t</i> = √(${CAS.frac("2 · " + f(h), f(a))}) = ${f(tt)} s`) + line("", "después la cuerda se afloja y A sigue solo (frenado por el rozamiento si lo hay)"); }
      o.innerHTML = Hh; draw({ th, dir });
    };
    el.addEventListener("click", e => { const b = e.target.closest("[data-mode]"); if (!b) return; $$("input[data-k]", el).forEach(i => vals[i.dataset.k] = i.value); mode = b.dataset.mode; fields(); calc(); });
    el.oninput = calc; fields(); requestAnimationFrame(calc);
  } },
  { id: "silabas", test: q => { const t = q.trim().replace(/^¿|\?$/g, ""); const x = t.match(/^(?:separar|dividir|separa|divide)(?: en)? s[ií]labas(?: la palabra| las palabras)?:?\s+(.+)$/i) || t.match(/^(?:s[ií]labas|separaci[oó]n sil[aá]bica|divisi[oó]n sil[aá]bica) de(?: la palabra)?:?\s+(.+)$/i) || t.match(/^(.+?)\s+(?:en|por) s[ií]labas$/i) || t.match(/^(?:es )?(.+?) (?:es )?(?:aguda|llana|grave|esdr[uú]jula)(?: o (?:aguda|llana|grave|esdr[uú]jula))*$/i); if (!x) return null; const w = x[1].trim().replace(/^[«"']+|[»"']+$/g, ""); return /^[a-záéíóúüñ]+( [a-záéíóúüñ]+){0,5}$/i.test(w) ? { w } : null; }, run: (m, el) => {
    const M = window.METRICA, ws = m.w.toLowerCase().split(" ");
    el.innerHTML = card("lengua · separación en sílabas", ws.map(w => { const x = M.word(w);
      return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="font:400 30px var(--serif);letter-spacing:.02em">${x.sy.map((s, i) => i === x.si ? `<b style="color:var(--acc);font-weight:600">${esc(s)}</b>` : esc(s)).join('<span style="color:var(--dim)">-</span>')}</div>
        <div class="sm" style="margin-top:4px">${x.sy.length} ${x.sy.length === 1 ? "sílaba" : "sílabas"} · tónica: <b>${esc(x.sy[x.si])}</b> · ${x.type} · ${esc(M.tildeRule(w))}</div></div>`; }).join("") + `<div class="sm" style="margin-top:8px">Para medir versos (sinalefas, acento final, rima y estrofa), busca «métrica» y pega el poema.</div>`);
  } },
  { id: "metrica", test: q => { const x = q.trim().match(/^(?:m[eé]trica|medir (?:un |el |los )?(?:versos?|poemas?|estrofas?)|contar (?:las )?s[ií]labas(?: m[eé]tricas)?(?: de (?:un|este) (?:verso|poema))?|an[aá]lisis m[eé]trico|analizar (?:la )?m[eé]trica|escansi[oó]n|cu[aá]ntas s[ií]labas tiene (?:el verso|este verso))(?:\s*(?:de|del poema|:)?\s+([\s\S]+))?$/i); return x ? { text: (x[1] || "").trim() } : null; }, run: (m, el) => {
    const M = window.METRICA;
    const init = m.text.replace(/\s+\/\s*/g, "\n");
    el.innerHTML = card("lengua · métrica y rima", `<textarea class="mtx" rows="${Math.min(14, Math.max(4, init.split("\n").length + 1))}" spellcheck="false" placeholder="Pega aquí el poema, un verso por línea (o separados por /)" style="width:100%;resize:vertical;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:10px 12px;outline:0;font:16px/1.55 var(--serif)">${esc(init)}</textarea><div class="mto" style="margin-top:12px"></div>
      <div class="sm" style="margin-top:10px">Cuenta con sinalefas (‿) y con la ley del acento final: +1 si el verso acaba en palabra aguda, −1 si acaba en esdrújula. Las licencias (hiato, diéresis, sinéresis) dependen de cómo se lea: cuando un verso no encaja con el resto, te dice cuál lo haría encajar. Minúsculas en la rima para arte menor (hasta 8 sílabas) y mayúsculas para arte mayor.</div>`);
    const ta = $(".mtx", el), out = $(".mto", el);
    const run = () => {
      const t = ta.value.trim(); if (!t) { out.innerHTML = `<div class="sm">Pega uno o varios versos para medirlos.</div>`; return; }
      const p = M.poem(ta.value); if (!p.verses.length) { out.innerHTML = ""; return; }
      const ms = p.verses.map(v => v.fix), same = ms.every(x => x === ms[0]);
      const nm = k => M.NAMES[k] || k + " sílabas";
      const head = [same ? (p.verses.length > 1 ? nm(ms[0]).replace(/o$/, "os") : nm(ms[0])) + ` (arte ${ms[0] >= 9 ? "mayor" : "menor"})` : "versos de " + [...new Set(ms)].sort((a, b) => a - b).join(", ").replace(/, (\d+)$/, " y $1") + " sílabas", p.kinds.length ? "rima " + p.kinds.join(" y ") : p.verses.length > 1 ? "sin rima" : "", p.verses.length > 1 ? p.pattern : "", p.stanza].filter(Boolean);
      out.innerHTML = `<div style="font:400 19px var(--serif);margin-bottom:10px">${head.map(esc).join(" · ")}</div>` + `<table class="fst mtt" style="width:100%"><tr><th>sílabas</th><th>verso</th><th>cuenta</th><th>rima</th></tr>${p.verses.map(v => {
        const parts = v.shown.split(/(‿| )/), lastW = v.last, lw = parts.length - 1;
        // marca la sílaba tónica de la última palabra
        const ls = parts[lw].split("·"); ls[lastW.si] = `<b style="color:var(--acc)">${esc(ls[lastW.si])}</b>`;
        const shown = parts.slice(0, lw).map(x => x === "‿" ? '<span style="color:var(--acc)">‿</span>' : x === " " ? " " : esc(x).replace(/·/g, '<span style="color:var(--dim)">·</span>')).join("") + ls.map((s, i) => i === lastW.si ? s : esc(s)).join('<span style="color:var(--dim)">·</span>');
        return `<tr><td style="font:600 20px var(--serif);text-align:center">${v.metric}${v.note ? `<div style="font:11px var(--mono);color:var(--acc)">→ ${v.fix}</div>` : ""}</td><td><div style="font:15.5px/1.5 var(--serif)">${shown}</div>${v.note ? `<div class="sm" style="margin:2px 0 0">${esc(v.note)}</div>` : ""}</td><td class="sm" style="white-space:nowrap;font-family:var(--mono)">${v.phon}${v.fin > 0 ? " + 1" : v.fin < 0 ? " − 1" : ""}<br><span style="font-size:11px">${v.last.type === "monosílaba" ? "aguda (monosílaba)" : v.last.type}</span></td><td style="font:600 16px var(--mono);text-align:center" title="${esc(v.kind ? "rima " + v.kind + " en -" + v.rcons : "")}">${v.rh}</td></tr>`; }).join("")}</table>`;
    };
    const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight + 2, 420) + "px"; };
    ta.oninput = () => { grow(); run(); }; run(); requestAnimationFrame(grow); if (!m.text) setTimeout(() => ta.focus(), 50);
  } },
  { id: "formula", test: q => {
    const FS = window.FORMULAS; if (!FS) return null; const t = q.trim().replace(/[¿?]/g, "");
    if (/^(formulario|f[oó]rmulas)( de f[ií]sica)?$|^(physics )?formulas?( sheet)?$|^f[oó]rmulas f[ií]sica$/i.test(t)) return { f: null };
    const pre = t.match(/^(?:f[oó]rmula(?: de(?:l| la| los| las)?)?|calcular(?: el| la| los| las)?|calculadora(?: de(?:l| la)?)?|formula for|calculate(?: the)?)\s+(.+)$/i) || t.match(/^(.+?)\s+(?:f[oó]rmula|formula)$/i);
    if (pre) { const f = FS.find(pre[1]); return f ? { f } : null; }
    const f = FS.find(t); if (f && /(ley|law|per[ií]metro|perimeter|[aá]rea|volumen|volume|superficie|surface|pit[aá]goras|pythag|hipotenusa|circunferencia|circumference|gases|boyle|charles|gay|pv|campo el[eé]ctrico|potencial el[eé]ctrico|electric|mru|mcu|movimiento|velocidad media|energ[ií]a mec[aá]nica|mechanical energy|difracci|diffraction|fotoel|photoelectric|broglie|divisor|divider|arrastre|drift|kepler|orbital|campo gravitatorio|gravitational field|progresi[oó]n|sequence|series|stokes|upthrust|empuje|arqu[ií]medes|archimedes|arco|arc length|sector|young|modulus|centr[ií]pet|cin[eé]tica|potencial|kinetic|potential|resistividad|resistivity|refracci|refractive|cr[ií]tico|critical|interna|internal|electromotriz|emf|gravitaci|=|momentum|momento lineal|fot[oó]n|photon|hooke|snell|coulomb|ohm)/i.test(t)) return { f };
    return null;
  }, run: (m, el) => {
    const FS = window.FORMULAS, groups = [...new Set(FS.F.map(f => f.g))];
    let cur = m.f || null;
    el.innerHTML = card("formulario · física y matemáticas", `<div class="fmc"></div>
      <div class="fml"${cur ? ' style="display:none"' : ""}><input class="fms" placeholder="busca: densidad, Ohm, centrípeta, Young…" spellcheck="false" style="width:100%;margin:${cur ? 14 : 0}px 0 10px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><div class="fmg"></div></div>
      ${cur ? `<div class="row"><button class="copy fmall">ver todas las fórmulas</button></div>` : ""}`);
    const box = $(".fmc", el), list = $(".fmg", el), srch = $(".fms", el);
    const val = s => { s = String(s || "").trim().replace(/\s/g, "").replace(/[x×·*]10\^?(−|-)?(\d+)/i, (a, sg, e) => "e" + (sg ? "-" : "") + e).replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const paintList = () => {
      const t = FS.norm(srch.value || "");
      list.innerHTML = groups.map(g => { const fs = FS.F.filter(f => f.g === g && (!t || FS.norm(f.n + " " + f.al.join(" ") + " " + f.v.map(x => x[2]).join(" ")).includes(t))); return fs.length ? `<div style="font:11.5px var(--mono);color:var(--dim);margin:12px 0 4px">${esc(g)}</div>` + fs.map(f => `<a class="fmi${cur === f ? " on" : ""}" data-id="${f.id}"><span>${esc(f.n)}</span><span class="cas" style="font-size:15px">${FS.eqHTML(f)}</span></a>`).join("") : ""; }).join("") || `<div class="sm">No encuentro esa fórmula.</div>`;
    };
    const paint = () => {
      if (!cur) { box.innerHTML = `<div class="sm" style="margin-bottom:4px">Elige una fórmula: rellenas lo que sabes, dejas vacío lo que buscas y la despeja paso a paso.</div>`; return; }
      const f = cur;
      box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><div style="font:500 16px var(--serif)">${esc(f.n)}</div><div class="sm" style="margin:0">${esc(f.g)}</div></div>
        <div class="cas" style="font-size:26px;margin:8px 0 12px">${FS.eqHTML(f)}</div>
        <div class="sv" style="grid-template-columns:repeat(${Math.min(5, f.v.length)},1fr)">${f.v.map(([k, s, d, u, def]) => `<label><b>${s}</b><span>${esc(d)}</span><input data-k="${k}" inputmode="decimal" value="${def || ""}" placeholder="?" spellcheck="false"><i>${esc(u) || "&nbsp;"}</i></label>`).join("")}</div>
        <div class="cas fmo" style="margin-top:12px"></div>`;
      const calc = () => {
        const vals = {}, empty = []; $$("input[data-k]", box).forEach(i => { const x = val(i.value); i.classList.remove("calc"); if (x == null) empty.push(i.dataset.k); else vals[i.dataset.k] = x; });
        const o = $(".fmo", box), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`;
        if (empty.length > 1) { o.innerHTML = `<div class="sm">Rellena todas menos la que quieras calcular (faltan ${empty.length}).</div>`; return; }
        if (!empty.length) {
          const k = f.v[0][0], calcd = FS.ev(f.ast[k], vals), ok = Math.abs(calcd - vals[k]) <= 1e-3 * Math.max(Math.abs(calcd), Math.abs(vals[k]), 1e-12);
          o.innerHTML = line("comprobación:", `${f.sym[k].startsWith("<") ? f.sym[k] : "<i>" + f.sym[k] + "</i>"} = ${FS.H(f.ast[k], f.sym, vals)} = ${FS.num(calcd)} ${esc(f.v[0][3])}`) + line("", ok ? "cuadra con lo que has puesto ✓" : `no cuadra: has puesto ${FS.num(vals[k])}`); return;
        }
        const k = empty[0], [, s, d, u] = f.v.find(x => x[0] === k), sy = s.startsWith("<") || s.length > 2 ? s : `<i>${s}</i>`, r = FS.ev(f.ast[k], vals);
        let Hh = line("despejando " + esc(d) + ":", `${sy} = ${FS.H(f.ast[k], f.sym)}`) + line("sustituyendo:", `${sy} = ${FS.H(f.ast[k], f.sym, vals)}`);
        Hh += Number.isFinite(r) ? line("", `${sy} = ${FS.num(r)}${u ? (u === "°" ? "" : " ") + esc(u) : ""}${u === "s" && r >= 120 ? ` <span style="color:var(--dim);font-size:.7em">(≈ ${r >= 7200 ? FS.num(Math.round(r / 360) / 10) + " h" : FS.num(Math.round(r / 6) / 10) + " min"})</span>` : u === "m" && r >= 1e4 ? ` <span style="color:var(--dim);font-size:.7em">(≈ ${FS.num(Math.round(r / 100) / 10)} km)</span>` : ""}`, true) : line("", "no tiene solución con esos datos" + (/asin/.test(f.s[k]) ? " (el seno saldría mayor que 1: no hay refracción, hay reflexión total)" : ""), true);
        o.innerHTML = Hh; const inp = $(`input[data-k=${k}]`, box); if (inp) inp.classList.add("calc");
      };
      box.oninput = calc; calc();
    };
    list.onclick = e => { const a = e.target.closest("[data-id]"); if (!a) return; cur = FS.F[+a.dataset.id]; paint(); paintList(); box.scrollIntoView({ block: "nearest", behavior: "smooth" }); const i = $("input[data-k]", box); i && i.focus(); };
    srch.oninput = paintList;
    const all = $(".fmall", el); if (all) all.onclick = () => { $(".fml", el).style.display = ""; all.parentNode.remove(); paintList(); };
    paint(); paintList();
  } },
  { id: "vec2", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "").replace(/−/g, "-");
    const V = [...t.matchAll(/\(\s*(-?[\d.]+)\s*[,;]\s*(-?[\d.]+)\s*\)/g)].map(x => [+x[1], +x[2]]);
    if (V.length === 1 && /^(m[oó]dulo|norma|magnitude|length|vector unitario|unitario)\s+(del?\s+vector\s+|de\s+|of\s+)?(?:[uvw]\s*=\s*)?\(/.test(t)) return { V, op: /unitario/.test(t) ? "unit" : "mod" };
    if (V.length === 2 && /(producto escalar|dot product|[aá]ngulo (entre|que forman|de)|angle between|perpendiculares?|ortogonales?|paralelos?|\)\s*[·*.]\s*\()/.test(t) && !/(recta|pasa|punto medio|distancia|pendiente|line|midpoint)/.test(t)) return { V, op: "two" };
    return null;
  }, run: (m, el) => {
    const f = x => fmt(Math.round(x * 1e4) / 1e4).replace("-", "−"), P = x => x < 0 ? "(" + f(x) + ")" : f(x), line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`;
    const sq = n => { const r = Math.sqrt(n); if (Number.isInteger(n) && Number.isInteger(r)) return String(r); if (Number.isInteger(n)) { let k = 1, s = n; for (let d = 2; d * d <= s; d++) while (s % (d * d) === 0) { s /= d * d; k *= d; } return (k > 1 ? k : "") + "√" + s + " ≈ " + f(r); } return "≈ " + f(r); };
    const [u, v] = m.V, nu = Math.hypot(...u); let H = "";
    if (m.op === "mod") H = line("|<i>u</i>| = √(<i>x</i><sup>2</sup> + <i>y</i><sup>2</sup>) =", `√(${P(u[0])}<sup>2</sup> + ${P(u[1])}<sup>2</sup>) = √${f(u[0] ** 2 + u[1] ** 2)} = ${sq(u[0] ** 2 + u[1] ** 2)}`, true);
    else if (m.op === "unit") H = line("|<i>u</i>| =", sq(u[0] ** 2 + u[1] ** 2)) + line("vector unitario:", `${CAS.frac("<i>u</i>", "|<i>u</i>|")} = (${f(u[0] / nu)}; ${f(u[1] / nu)})`, true);
    else {
      const dot = u[0] * v[0] + u[1] * v[1], nv = Math.hypot(...v), cos = dot / (nu * nv), ang = Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI, cross = u[0] * v[1] - u[1] * v[0];
      H = line("producto escalar:", `<i>u</i> · <i>v</i> = ${P(u[0])}·${P(v[0])} + ${P(u[1])}·${P(v[1])} = ${f(dot)}`, true) + line("módulos:", `|<i>u</i>| = ${sq(u[0] ** 2 + u[1] ** 2)} · |<i>v</i>| = ${sq(v[0] ** 2 + v[1] ** 2)}`)
        + line("ángulo:", `cos α = ${CAS.frac("<i>u</i> · <i>v</i>", "|<i>u</i>| |<i>v</i>|")} = ${CAS.frac(f(dot), f(nu * nv))} = ${f(cos)} → α = ${f(ang)}°`, true)
        + line("", Math.abs(dot) < 1e-9 ? "son <b>perpendiculares</b> (el producto escalar es 0)" : Math.abs(cross) < 1e-9 ? "son <b>paralelos</b> (proporcionales)" : "no son ni perpendiculares ni paralelos");
    }
    el.innerHTML = card("geometría · vectores en el plano", `<div class="cas">${H}</div>`);
  } },
  { id: "line2p", test: q => {
    const t = q.trim(); if (!/(recta|l[ií]nea|pendiente|gradient|line|punto medio|midpoint|distancia|distance|mediatriz|bisector|ecuaci[oó]n)/i.test(t)) return null;
    const semi = /\(\s*-?[\d.,/]+\s*;/.test(t), re = semi ? /\(\s*(-?[\d.,/]+)\s*;\s*(-?[\d.,/]+)\s*\)/g : /\(\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*\)/g;
    const P = [...t.matchAll(re)].map(x => [x[1], x[2]]); if (P.length !== 2) return null;
    try { const p = P.map(([x, y]) => [CAS.fromDec(x), CAS.fromDec(y)]); if (p[0][0][0] * p[1][0][1] === p[1][0][0] * p[0][0][1] && p[0][1][0] * p[1][1][1] === p[1][1][0] * p[0][1][1]) return null; return { p }; } catch { return null; }
  }, run: (m, el) => {
    const { R, rAdd, rMul, rNeg, rH, frac, gcd } = CAS, sub = (a, b) => rAdd(a, rNeg(b)), div = (a, b) => R(a[0] * b[1], a[1] * b[0]), z = a => a[0] === 0, val = a => a[0] / a[1];
    const [[x1, y1], [x2, y2]] = m.p, P = r => r[0] < 0 ? "(" + rH(r) + ")" : rH(r);
    const line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    // y = mx + c en HTML; y en texto para la gráfica
    const term = (k, v, first) => { if (z(k)) return ""; const neg = k[0] < 0, a = [Math.abs(k[0]), k[1]], s = (a[0] === 1 && a[1] === 1 && v ? "" : rH(a)) + (v ? "<i>" + v + "</i>" : ""); return (first ? (neg ? "−" : "") : neg ? " − " : " + ") + s; };
    const yeq = (mm, c) => "<i>y</i> = " + ((term(mm, "x", true) + term(c, "", z(mm))) || "0");
    const txt = r => r[1] === 1 ? String(r[0]) : `(${r[0]}/${r[1]})`, ytxt = (mm, c) => `${txt(mm)}*x+${txt(c)}`.replace("+-", "-");
    const general = (mm, c) => { // a x + b y + c = 0 con enteros
      const L = mm[1] * c[1] / gcd(mm[1], c[1]); let A = mm[0] * L / mm[1], B = -L, C = c[0] * L / c[1];
      if (A < 0 || (A === 0 && B < 0)) { A = -A; B = -B; C = -C; } const g = gcd(gcd(A, B), C || 0) || 1; A /= g; B /= g; C /= g;
      const t2 = (k, v, f) => !k ? "" : (f ? (k < 0 ? "−" : "") : k < 0 ? " − " : " + ") + (Math.abs(k) === 1 && v ? "" : Math.abs(k)) + (v ? "<i>" + v + "</i>" : "");
      return (t2(A, "x", true) + t2(B, "y", !A) + t2(C, "", false)) + " = 0";
    };
    // y − y₁ = m(x − x₁) bien escrito: y + 2 = −(x − 1), y = 3x
    const minus = (v, r) => z(r) ? `<i>${v}</i>` : r[0] < 0 ? `<i>${v}</i> + ${rH(rNeg(r))}` : `<i>${v}</i> − ${rH(r)}`;
    const ps = (mm, px, py) => `${minus("y", py)} = ${z(mm) ? "0" : (mm[0] === mm[1] ? "" : mm[0] === -mm[1] ? "−" : rH(mm)) + (z(px) ? "<i>x</i>" : mm[0] === mm[1] ? minus("x", px) : "(" + minus("x", px) + ")")}`;
    const dx = sub(x2, x1), dy = sub(y2, y1), mx = rMul(rAdd(x1, x2), [1, 2]), my = rMul(rAdd(y1, y2), [1, 2]);
    let H = hd("pendiente") , plot = [];
    if (z(dx)) {
      H += line("<i>m</i> =", `${frac(rH(y2) + " − " + P(y1), rH(x2) + " − " + P(x1))} = ${frac(rH(dy), "0")} → no existe: la recta es vertical`) + hd("ecuación") + line("", `<i>x</i> = ${rH(x1)}`, true);
    } else {
      const mm = div(dy, dx), c = sub(y1, rMul(mm, x1));
      H += line("<i>m</i> = " + frac("<i>y</i><sub>2</sub> − <i>y</i><sub>1</sub>", "<i>x</i><sub>2</sub> − <i>x</i><sub>1</sub>") + " =", `${frac(rH(y2) + " − " + P(y1), rH(x2) + " − " + P(x1))} = ${frac(rH(dy), rH(dx))}${dy[1] === 1 && dx[1] === 1 && mm[1] === dx[0] && mm[0] === dy[0] ? "" : " = " + rH(mm)}`, true);
      H += hd("ecuación de la recta") + line("<i>y</i> − <i>y</i><sub>1</sub> = <i>m</i>(<i>x</i> − <i>x</i><sub>1</sub>) →", ps(mm, x1, y1)) + line("", yeq(mm, c), true) + line("forma general:", general(mm, c));
      plot.push(ytxt(mm, c));
    }
    H += hd("punto medio") + line("", `(${frac(rH(x1) + " + " + P(x2), "2")}, ${frac(rH(y1) + " + " + P(y2), "2")}) = (${rH(mx)}, ${rH(my)})`, true);
    // distancia con raíz simplificada
    const d2 = rAdd(rMul(dx, dx), rMul(dy, dy)), num = d2[0] * d2[1], den = d2[1]; let k = 1, n = num; for (let f = 2; f * f <= n; f++) while (n % (f * f) === 0) { n /= f * f; k *= f; }
    const g = gcd(k, den), kk = k / g, dd = den / g, surd = n === 1 ? (dd === 1 ? String(kk) : frac(kk, dd)) : (dd === 1 ? (kk === 1 ? "" : kk) + "√" + n : frac((kk === 1 ? "" : kk) + "√" + n, dd));
    H += hd("distancia entre los puntos") + line("<i>d</i> = √((<i>x</i><sub>2</sub> − <i>x</i><sub>1</sub>)<sup>2</sup> + (<i>y</i><sub>2</sub> − <i>y</i><sub>1</sub>)<sup>2</sup>) =", `√(${P(dx)}<sup>2</sup> + ${P(dy)}<sup>2</sup>) = √${d2[1] === 1 ? d2[0] : "(" + rH(d2) + ")"}${n === 1 || surd !== "√" + n ? " = " + surd : ""}${n === 1 ? "" : " ≈ " + fmt(Math.round(Math.sqrt(val(d2)) * 1000) / 1000)}`, true);
    H += hd("perpendicular (mediatriz del segmento)");
    if (z(dx)) H += line("", `la perpendicular es horizontal: <i>y</i> = ${rH(my)}`, true);
    else if (z(dy)) H += line("", `la perpendicular es vertical: <i>x</i> = ${rH(mx)}`, true);
    else {
      const mm = div(dy, dx), mp = div([-1, 1], mm), cp = sub(my, rMul(mp, mx));
      H += line("<i>m</i><sub>⊥</sub> = −" + frac("1", "<i>m</i>") + " =", rH(mp)) + line("", ps(mp, mx, my)) + line("", yeq(mp, cp), true) + line("forma general:", general(mp, cp));
      plot.push(ytxt(mp, cp));
    }
    el.innerHTML = card(`geometría · recta que pasa por (${rH(x1)}, ${rH(y1)}) y (${rH(x2)}, ${rH(y2)})`, `<div class="cas">${H}</div>${plot.length ? `<div class="row"><a class="copy" data-q="gráfica de ${esc(plot.map(p => "y = " + p.replace(/^1\*x/, "x").replace(/^-1\*x/, "-x")).join("; "))}">ver en una gráfica</a></div>` : ""}`);
  } },
  { id: "tri", test: q => {
    const t = q.trim();
    if (!/^(resolver (un |el )?tri[aá]ngulo|resoluci[oó]n de tri[aá]ngulos|tri[aá]ngulo|teorema del (seno|coseno)|ley de (los )?(senos|cosenos)|sine rule|cosine rule|solve (a |the )?triangle|triangle solver|triangle|calculadora de tri[aá]ngulos)\b/i.test(t)) return null;
    const v = {}; for (const x of t.matchAll(/\b([abcABC])\s*=\s*(-?[\d]+(?:[.,]\d+)?)\s*°?/g)) v[x[1]] = +x[2].replace(",", ".");
    if (/^tri[aá]ngulo$|^triangle$/i.test(t) && !Object.keys(v).length) return null;
    if (/^tri[aá]ngulo|^triangle/i.test(t) && !Object.keys(v).length && !/resolver|solver|calculadora/i.test(t)) return null;
    return { v };
  }, run: (m, el) => {
    const K = ["a", "b", "c", "A", "B", "C"], D = Math.PI / 180;
    el.innerHTML = card("trigonometría · resolver un triángulo", `<canvas style="width:100%;height:220px;display:block;margin-bottom:10px"></canvas><div class="sv" style="grid-template-columns:repeat(6,1fr)">${K.map(k => `<label><b>${k}</b><span>${k === k.toLowerCase() ? "lado" : "ángulo"}</span><input data-k="${k}" inputmode="decimal" value="${m.v[k] != null ? String(m.v[k]).replace(".", ",") : ""}" placeholder="?" spellcheck="false"><i>${k === k.toLowerCase() ? "" : "°"}</i></label>`).join("")}</div>
      <div class="cas tro" style="margin-top:12px"></div><div class="sm" style="margin-top:6px">Cada lado en minúscula está enfrente del ángulo con la misma letra en mayúscula (<i>a</i> enfrente de <i>A</i>). Pon tres datos, al menos uno de ellos un lado.</div>`);
    const cv = $("canvas", el), o = $(".tro", el);
    const f = x => fmt(Math.round(x * 1000) / 1000), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const it = k => `<i>${k}</i>`, sen = x => "sen&#8196;" + x, fr = CAS.frac;
    const opp = k => k.toUpperCase() === k ? k.toLowerCase() : k.toUpperCase();
    const others = k => ["a", "b", "c"].filter(x => x !== k.toLowerCase());
    function solve(v) {
      const s = { ...v }, steps = [];
      const sides = ["a", "b", "c"].filter(k => s[k] != null), angs = ["A", "B", "C"].filter(k => s[k] != null);
      if (sides.length + angs.length < 3) return { err: "Faltan datos: hacen falta tres (por ejemplo dos lados y un ángulo)." };
      if (!sides.length) return { err: "Con solo ángulos hay infinitos triángulos (semejantes): pon al menos un lado." };
      if (sides.some(k => s[k] <= 0) || angs.some(k => s[k] <= 0 || s[k] >= 180)) return { err: "Los lados tienen que ser positivos y los ángulos estar entre 0° y 180°." };
      if (angs.length === 3 && Math.abs(s.A + s.B + s.C - 180) > 1e-6) return { err: "Los tres ángulos tienen que sumar 180°." };
      const third = () => { const miss = ["A", "B", "C"].find(k => s[k] == null), [p, q] = ["A", "B", "C"].filter(k => k !== miss); s[miss] = 180 - s[p] - s[q]; if (s[miss] <= 0) return false; steps.push(hd("los ángulos suman 180°") + line("", `${it(miss)} = 180° − ${f(s[p])}° − ${f(s[q])}° = ${f(s[miss])}°`, true)); return true; };
      const sineSide = (k, ref) => { // lado k a partir del par conocido ref (lado+ángulo)
        const K2 = k.toUpperCase(), R2 = ref.toUpperCase(); s[k] = s[ref] * Math.sin(s[K2] * D) / Math.sin(s[R2] * D);
        steps.push(hd("teorema del seno") + line("", `${fr(it(k), sen(it(K2)))} = ${fr(it(ref), sen(it(R2)))} → ${it(k)} = ${fr(it(ref) + " " + sen(it(K2)), sen(it(R2)))} = ${fr(f(s[ref]) + " · " + sen(f(s[K2]) + "°"), sen(f(s[R2]) + "°"))} = ${f(s[k])}`, true)); };
      const cosAngle = K2 => { const k = K2.toLowerCase(), [p, q] = others(k), cA = (s[p] ** 2 + s[q] ** 2 - s[k] ** 2) / (2 * s[p] * s[q]); s[K2] = Math.acos(Math.max(-1, Math.min(1, cA))) / D;
        steps.push(hd("teorema del coseno (para el ángulo " + K2 + ")") + line("", `cos&#8196;${it(K2)} = ${fr(it(p) + "<sup>2</sup> + " + it(q) + "<sup>2</sup> − " + it(k) + "<sup>2</sup>", "2" + it(p) + it(q))} = ${fr(f(s[p]) + "<sup>2</sup> + " + f(s[q]) + "<sup>2</sup> − " + f(s[k]) + "<sup>2</sup>", "2 · " + f(s[p]) + " · " + f(s[q]))} = ${f(cA)}`) + line("", `${it(K2)} = arccos ${f(cA)} = ${f(s[K2])}°`, true)); };
      let alt = null;
      if (angs.length >= 2) {
        if (angs.length === 2 && !third()) return { err: "Esos dos ángulos ya suman 180° o más: no hay triángulo." };
        const ref = sides[0]; for (const k of ["a", "b", "c"]) if (s[k] == null) sineSide(k, ref);
      } else if (sides.length === 3) {
        const [x, y, z] = [s.a, s.b, s.c].sort((p, q) => p - q); if (x + y <= z) return { err: "Con esos lados no se cierra el triángulo: los dos más cortos tienen que sumar más que el largo." };
        cosAngle("A"); cosAngle("B"); third();
      } else if (sides.length === 2 && angs.length === 1) {
        const Kn = angs[0], kn = Kn.toLowerCase();
        if (s[kn] == null) { // SAS: el ángulo está entre los dos lados
          const [p, q] = others(kn); s[kn] = Math.sqrt(s[p] ** 2 + s[q] ** 2 - 2 * s[p] * s[q] * Math.cos(s[Kn] * D));
          steps.push(hd("teorema del coseno (el ángulo está entre los dos lados)") + line("", `${it(kn)}<sup>2</sup> = ${it(p)}<sup>2</sup> + ${it(q)}<sup>2</sup> − 2${it(p)}${it(q)} cos&#8196;${it(Kn)}`) + line("", `${it(kn)}<sup>2</sup> = ${f(s[p])}<sup>2</sup> + ${f(s[q])}<sup>2</sup> − 2 · ${f(s[p])} · ${f(s[q])} · cos ${f(s[Kn])}° = ${f(s[kn] ** 2)}`) + line("", `${it(kn)} = √${f(s[kn] ** 2)} = ${f(s[kn])}`, true));
          const [P1] = others(kn).sort((x2, y2) => s[x2] - s[y2]); cosAngle(P1.toUpperCase()); third();
        } else { // SSA: caso ambiguo
          const k2 = sides.find(x => x !== kn), K2 = k2.toUpperCase(), sn = s[k2] * Math.sin(s[Kn] * D) / s[kn];
          steps.push(hd("teorema del seno (para el ángulo " + K2 + ")") + line("", `${fr(sen(it(K2)), it(k2))} = ${fr(sen(it(Kn)), it(kn))} → ${sen(it(K2))} = ${fr(it(k2) + " " + sen(it(Kn)), it(kn))} = ${fr(f(s[k2]) + " · " + sen(f(s[Kn]) + "°"), f(s[kn]))} = ${f(sn)}`));
          if (sn > 1 + 1e-12) return { err: null, steps, none: `sen ${K2} saldría ${f(sn)}, mayor que 1: con esos datos no existe ningún triángulo.` };
          const b1 = Math.asin(Math.min(1, sn)) / D, b2 = 180 - b1;
          s[K2] = b1; steps.push(line("", `${it(K2)} = arcsen ${f(sn)} = ${f(b1)}°`, true));
          if (b2 + s[Kn] < 180 - 1e-9 && Math.abs(b2 - b1) > 1e-9) { const s2 = { ...v, [K2]: b2 }; alt = solve(s2); alt.ambig = true; steps.push(line("", `ojo: también vale ${it(K2)} = 180° − ${f(b1)}° = ${f(b2)}°, porque ${f(b2)}° + ${f(s[Kn])}° < 180°. <b>Hay dos triángulos posibles</b> (caso ambiguo).`)); }
          third(); const ref = kn; for (const k of ["a", "b", "c"]) if (s[k] == null) sineSide(k, ref);
        }
      } else return { err: "Con esos datos no sé resolverlo: pon tres datos con al menos un lado." };
      const area = 0.5 * s.a * s.b * Math.sin(s.C * D);
      steps.push(hd("área y perímetro") + line("área = ½" + it("ab") + " sen&#8196;" + it("C") + " =", `½ · ${f(s.a)} · ${f(s.b)} · sen ${f(s.C)}° = ${f(area)}`) + line("perímetro =", `${f(s.a)} + ${f(s.b)} + ${f(s.c)} = ${f(s.a + s.b + s.c)}`));
      return { s, steps, alt, area };
    }
    const draw = (sols) => {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      g.font = "12px IBM Plex Mono, Consolas, monospace";
      const tris = sols.map(s => { const Ax = 0, Ay = 0, Bx = s.c, By = 0, Cx = s.b * Math.cos(s.A * D), Cy = s.b * Math.sin(s.A * D); return [[Ax, Ay], [Bx, By], [Cx, Cy], s]; });
      if (!tris.length) { const p = [[W * 0.3, H - 30], [W * 0.75, H - 30], [W * 0.55, 30]]; g.strokeStyle = "#3a3a42"; g.setLineDash([5, 5]); g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.stroke(); g.setLineDash([]); g.fillStyle = "#8a8a92"; ["A", "B", "C"].forEach((n, i) => g.fillText(n, p[i][0] + (i === 0 ? -14 : i === 1 ? 6 : -4), p[i][1] + (i === 2 ? -8 : 14))); [["c", 0, 1], ["a", 1, 2], ["b", 0, 2]].forEach(([n, i, j]) => g.fillText(n, (p[i][0] + p[j][0]) / 2 + (n === "c" ? 0 : n === "a" ? 8 : -16), (p[i][1] + p[j][1]) / 2 + (n === "c" ? 16 : 0))); return; }
      const xs = tris.flatMap(t => t.slice(0, 3).map(p => p[0])), ys = tris.flatMap(t => t.slice(0, 3).map(p => p[1]));
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys), sc = Math.min((W - 120) / (x1 - x0 || 1), (H - 50) / (y1 || 1)), ox = (W - (x1 - x0) * sc) / 2 - x0 * sc, oy = H - 25;
      const P = p => [ox + p[0] * sc, oy - p[1] * sc];
      tris.forEach((t, ti) => {
        const pts = t.slice(0, 3).map(P), s = t[3];
        g.strokeStyle = ti ? "#62626a" : "#c9bfa6"; g.lineWidth = 1.6; g.setLineDash(ti ? [6, 5] : []); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke(); g.setLineDash([]);
        if (ti) { g.fillStyle = "#8a8a92"; g.fillText("B' (solución 2)", pts[1][0] - 20, pts[1][1] + 16); return; }
        g.fillStyle = "#e6e4df"; g.fillText("A " + f(s.A) + "°", pts[0][0] - 20, pts[0][1] + 16); g.fillText("B " + f(s.B) + "°", pts[1][0] - 20, pts[1][1] + 16); g.fillText("C " + f(s.C) + "°", pts[2][0] - 20, pts[2][1] - 8);
        g.fillStyle = "#8a8a92"; const mid = (i, j) => [(pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2];
        let q = mid(1, 2); g.fillText("a = " + f(s.a), q[0] + 8, q[1]); q = mid(0, 2); g.fillText("b = " + f(s.b), q[0] - 8 - g.measureText("b = " + f(s.b)).width, q[1]); q = mid(0, 1); g.fillText("c = " + f(s.c), q[0] - 20, q[1] - 6 < pts[0][1] - 4 ? q[1] - 6 : q[1] + 14);
      });
    };
    const calc = () => {
      const v = {}; $$("input[data-k]", el).forEach(i => { const s = i.value.trim().replace(",", "."); i.classList.remove("calc"); if (s !== "" && isFinite(+s)) v[i.dataset.k] = +s; });
      const r = solve(v);
      $$("input[data-k]", el).forEach(i => i.placeholder = "?");
      if (r.err) { o.innerHTML = `<div class="sm">${r.err}</div>`; draw([]); return; }
      if (r.none) { o.innerHTML = r.steps.join("") + line("", r.none, true); draw([]); return; }
      let H = (r.alt ? hd("solución 1") : "") + r.steps.join("");
      if (r.alt && !r.alt.err) H += `<div style="border-top:1px solid var(--line);margin-top:14px;padding-top:4px"></div>` + hd("solución 2 (el otro ángulo posible)") + r.alt.steps.join("");
      o.innerHTML = H; K.forEach(k => { const i = $(`input[data-k=${k}]`, el); if (v[k] == null) { i.classList.add("calc"); i.placeholder = f(r.s[k]) + (r.alt && !r.alt.err && Math.abs(r.alt.s[k] - r.s[k]) > 1e-9 ? " / " + f(r.alt.s[k]) : ""); } });
      draw([r.s, ...(r.alt && !r.alt.err ? [r.alt.s] : [])]);
    };
    el.oninput = calc; requestAnimationFrame(calc);
  } },
  { id: "figuras", test: q => {
    const F = window.FIGURAS; if (!F) return null; const t = norm(q.trim().replace(/[¿?¡!]/g, "")).replace(/\s+/g, " ");
    if (/^(figuras? (retoricas?|literarias?|de estilo|de diccion|del lenguaje|de pensamiento)|recursos (literarios|estilisticos|retoricos|expresivos|poeticos)|tropos|lista de (figuras|recursos) (retoricas|literarias|literarios))$/.test(t)) return { i: -1 };
    const m = t.match(/^(?:que es (?:una? |el |la )?|ejemplos? de (?:una? )?|(?:la |el |una? ))?(.+?)(?: (?:figura literaria|figura retorica|recurso literario|recurso estilistico|ejemplos?|ejemplo|definicion|que es))?$/);
    if (!m) return null; const w = m[1];
    const i = F.findIndex(f => norm(f[0]).split(/ o | y /).some(n => n === w || n + "s" === w));
    return i >= 0 ? { i } : null;
  }, run: (m, el) => {
    const F = window.FIGURAS, groups = ["fónicas", "de repetición", "de significado", "de construcción", "de diálogo"];
    const one = (f, big) => `<div class="fig${big ? " big1" : ""}"><div><b>${esc(f[0])}</b>${big ? ` <span class="sm" style="margin:0">· figura ${esc(f[1])}</span>` : ""}</div><div>${esc(f[2])}</div><div class="fex">«${esc(f[3]).replace(/ \/ /g, " / ")}»${f[4] ? ` <span>— ${esc(f[4])}</span>` : ""}</div></div>`;
    const sel = m.i >= 0 ? F[m.i] : null;
    el.innerHTML = card("lengua · figuras retóricas", `${sel ? one(sel, true) : ""}<input class="fgs" placeholder="busca una figura: anáfora, hipérbaton, sinestesia…" spellcheck="false" style="width:100%;margin:${sel ? 14 : 0}px 0 6px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><div class="fgl"${sel ? ' style="display:none"' : ""}></div>${sel ? `<div class="row"><button class="copy fgall">ver las ${F.length} figuras</button></div>` : ""}`);
    const list = $(".fgl", el), s = $(".fgs", el);
    const paint = () => { const t = norm(s.value.trim()); list.innerHTML = groups.map(g => { const fs = F.filter(f => f[1] === g && (!t || norm(f.join(" ")).includes(t))); return fs.length ? `<div style="font:11.5px var(--mono);color:var(--dim);margin:14px 0 2px">figuras ${esc(g)}</div>` + fs.map(f => one(f)).join("") : ""; }).join("") || `<div class="sm">No encuentro esa figura.</div>`; };
    s.oninput = () => { list.style.display = ""; const b2 = $(".fgall", el); if (b2) b2.parentNode.remove(); paint(); };
    const all = $(".fgall", el); if (all) all.onclick = () => { list.style.display = ""; all.parentNode.remove(); paint(); };
    paint();
  } },
  { id: "trigeq", test: q => {
    let t = q.trim().toLowerCase().replace(/[¿?]/g, "").replace(/^(resolver|resuelve|solve)\s+/, "").replace(/sin|sen/g, "sen").replace(/\btg\b/g, "tan").replace(/θ/g, "x");
    let iv = [0, 360], rad = false;
    const ivm = t.match(/\s*(?:,|;)?\s*(?:en|entre|para|si|con|for|in)?\s*(?:el intervalo\s*)?(?:\[?\s*(-?[\d.]+|-?π|-?pi|-?2π|-?2pi)\s*(?:,|y|≤ ?x ?<|<= ?x ?<|≤ ?x ?≤|<= ?x ?<=|<)\s*(-?[\d.]+°?|-?2?π|-?2?pi)\s*\]?\)?°?)\s*$/);
    if (ivm && ivm.index > 0) { const cv = s => /π|pi/.test(s) ? (s.startsWith("-") ? -1 : 1) * (parseFloat(s.replace(/-|π|pi/g, "")) || 1) * 180 : parseFloat(s); iv = [cv(ivm[1]), cv(ivm[2].replace("°", ""))]; rad = /π|pi/.test(ivm[0]); t = t.slice(0, ivm.index).trim(); }
    const m = t.match(/^(-?[\d.,]*)\s*\*?\s*(sen|cos|tan)\s*\(?\s*(\d*)\s*x\s*\)?\s*(?:([+-])\s*([\d.,]+))?\s*=\s*(.+)$/);
    if (!m || /x/.test(m[6])) return null;
    let c; try { c = calc(m[6]); } catch { return null; } if (!isFinite(c)) return null;
    const a = m[1] === "" ? 1 : m[1] === "-" ? -1 : +m[1].replace(",", "."), b0 = m[4] ? (m[4] === "-" ? -1 : 1) * +m[5].replace(",", ".") : 0;
    if (!a || !(iv[1] > iv[0])) return null;
    return { f: m[2], k: +(m[3] || 1), a, b0, rhs: m[6].trim(), c, iv, rad };
  }, run: (m, el) => {
    const D = Math.PI / 180, F = m.f, k = m.k, v = (m.c - m.b0) / m.a, f = x => fmt(Math.round(x * 1000) / 1000);
    const line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const fn = { sen: "sen", cos: "cos", tan: "tg" }[F], arg = k === 1 ? "<i>x</i>" : k + "<i>x</i>", T = `${fn}&#8196;${arg}`;
    // ángulo en radianes como múltiplo de π si es «bonito»
    const radH = deg => { const x = deg / 180; for (let q = 1; q <= 24; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < 1e-9) { const g = CAS.gcd(p, q), P = p / g, Q = q / g; if (P === 0) return "0"; const top = (P < 0 ? "−" : "") + (Math.abs(P) === 1 ? "" : Math.abs(P)) + "π"; return Q === 1 ? top : CAS.frac(top, Q); } } return f(deg * D); };
    const raw = m.a === 1 && !m.b0, vH = raw ? esc(m.rhs).replace(/-/g, "−").replace(/sqrt\(([^)]*)\)/g, "√$1") : f(v), vP = /^−/.test(vH) || (!raw && v < 0) ? "(" + vH + ")" : vH;
    let H = "";
    if (m.a !== 1 || m.b0) H += hd("despeja la razón trigonométrica") + line("", `${m.a !== 1 ? (m.a === -1 ? "−" : f(m.a) + " ") : ""}${T}${m.b0 ? (m.b0 > 0 ? " + " : " − ") + f(Math.abs(m.b0)) : ""} = ${esc(m.rhs)} → ${T} = ${f(v)}`, true);
    if ((F !== "tan") && Math.abs(v) > 1 + 1e-12) { el.innerHTML = card("trigonometría · ecuación", `<div class="cas">${H}${line("", `no tiene solución: el ${F === "sen" ? "seno" : "coseno"} siempre está entre −1 y 1`, true)}</div>`); return; }
    const vv = Math.max(-1, Math.min(1, v)), al = (F === "sen" ? Math.asin(vv) : F === "cos" ? Math.acos(vv) : Math.atan(v)) / D;
    const inv = { sen: "arcsen", cos: "arccos", tan: "arctg" }[F];
    H += hd("ángulo principal (lo que da la calculadora)") + line("", `${k === 1 ? "<i>x</i>" : k + "<i>x</i>"} = ${inv} ${vP} = ${f(al)}°`, true);
    // familias de soluciones para kx
    let fam, why;
    if (F === "sen") { fam = [al, 180 - al]; why = `el seno vale lo mismo en α y en 180° − α`; }
    else if (F === "cos") { fam = [al, 360 - al]; why = `el coseno vale lo mismo en α y en 360° − α (o −α)`; }
    else { fam = [al]; why = `la tangente se repite cada 180°`; }
    let per = F === "tan" ? 180 : 360;
    fam = fam.map(x => ((x % per) + per) % per).filter((x, i, A) => A.findIndex(y => Math.abs(y - x) < 1e-9) === i);
    if (fam.length === 2 && Math.abs(Math.abs(fam[0] - fam[1]) - 180) < 1e-9) { fam = [Math.min(...fam)]; per = 180; }
    H += hd("segunda solución") + line("", fam.length > 1 ? `${why}: ${k === 1 ? "<i>x</i>" : k + "<i>x</i>"} = ${fam.map(x => f(x) + "°").join(" y ")}` : (F === "tan" ? why : `aquí las dos coinciden en una sola familia (cada ${per}°)`));
    const kk = k === 1 ? "" : " (y se divide entre " + k + ")";
    H += hd("solución general (<i>n</i> entero)" + kk) + fam.map(x => line("", `<i>x</i> = ${Math.abs(x) < 1e-9 ? "" : f(x / k) + "° + "}${f(per / k)}°<i>n</i> &nbsp;·&nbsp; <i>x</i> = ${Math.abs(x) < 1e-9 ? "" : radH(x / k) + " + "}${radH(per / k)}<i>n</i>`, true)).join("");
    // soluciones en el intervalo
    const sols = []; for (const x0 of fam) { const p = per / k, b = x0 / k; for (let n = Math.ceil((m.iv[0] - b) / p - 1e-9); b + n * p < m.iv[1] - 1e-9; n++) sols.push(b + n * p); }
    sols.sort((x, y) => x - y);
    const ivH = m.rad ? `${radH(m.iv[0])} ≤ <i>x</i> &lt; ${radH(m.iv[1])}` : `${f(m.iv[0])}° ≤ <i>x</i> &lt; ${f(m.iv[1])}°`;
    H += hd("soluciones con " + ivH) + line("", sols.length ? sols.map(x => m.rad ? radH(x) : f(x) + "°").join(", ") : "ninguna", true) + (m.rad ? "" : line("en radianes:", sols.map(x => radH(x)).join(", ")));
    const plotF = { sen: "sin", cos: "cos", tan: "tan" }[F] + "(" + (k === 1 ? "" : k) + "x)";
    el.innerHTML = card("trigonometría · ecuación " + `${fn} ${k === 1 ? "x" : k + "x"} = ${raw ? esc(m.rhs) : f(v)}`, `<div class="cas">${H}</div><div class="row"><a class="copy" data-q="gráfica de y = ${plotF}; y = ${String(Math.round(v * 1e6) / 1e6)}">ver en una gráfica (en radianes)</a></div>`);
  } },
  { id: "track", test: q => {
    const t = q.trim(), kw = /^(?:seguimiento|seguir|rastrear|localizar|tracking|track|d[oó]nde est[aá] (?:mi )?(?:paquete|env[ií]o|pedido))(?: (?:del?|de mi|el|mi))?(?: (?:paquete|env[ií]o|pedido))?\s*:?\s*/i;
    const has = kw.test(t), code = t.replace(kw, "").replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{8,30}$/.test(code) || !/\d{6}/.test(code)) return null;
    let c = null;
    if (/^1Z[0-9A-Z]{16}$/.test(code)) c = { n: "UPS", u: "https://www.ups.com/track?loc=es_ES&tracknum=" + code };
    else if (/^TBA\d{12}$/.test(code)) c = { n: "Amazon", u: "https://track.amazon.es/tracking/" + code };
    else if (/^JJD\d{18}$|^JVGL\d{16,}$/.test(code)) c = { n: "DHL", u: "https://www.dhl.com/es-es/home/seguimiento.html?tracking-id=" + code };
    else if (/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(code)) { const cc = code.slice(-2); c = cc === "ES" ? { n: "Correos", u: "https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=" + code } : { n: "correo postal internacional (origen: " + cc + ")", u: null, intl: cc }; }
    else if (/^P[A-Z0-9]{22}$/.test(code)) c = { n: "Correos", u: "https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=" + code };
    else if (/^\d{24}$/.test(code)) c = { n: "InPost", u: null };
    if (!c && !has) return null;
    return { code, c };
  }, run: (m, el) => {
    const u17 = "https://t.17track.net/es#nums=" + encodeURIComponent(m.code);
    el.innerHTML = card("seguimiento de envío", `<div style="font:500 22px var(--mono);letter-spacing:.04em;word-break:break-all">${esc(m.code)}</div>
      <div class="sm" style="margin:6px 0 0">${m.c ? "Parece un envío de <b>" + esc(m.c.n) + "</b>." : "No reconozco la empresa por el formato del código."} ${m.c && m.c.intl ? "Cuando entra en España lo suele repartir Correos." : ""}</div>
      <div class="row">${m.c && m.c.u ? `<a class="btn" href="${esc(m.c.u)}">Ver en ${esc(m.c.n)}</a>` : ""}${m.c && m.c.intl ? `<a class="btn" href="https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=${esc(m.code)}">Ver en Correos</a>` : ""}<a class="${m.c && (m.c.u || m.c.intl) ? "copy" : "btn"}" href="${esc(u17)}">Buscar en 17TRACK (todas las empresas)</a><button class="copy" id="tkc">copiar código</button></div>`);
    $("#tkc", el).onclick = () => copyText(m.code);
  } },
  { id: "phrasal", test: q => {
    const P = window.PHRASAL; if (!P) return null; const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    if (/^(phrasal verbs?|verbos frasales|lista de phrasal verbs|phrasal verbs (list|lista|b2|c1|c2|cpe|advanced|proficiency))$/.test(t)) return { v: "" };
    let m = t.match(/^phrasal verbs? (?:with|con|de|del verbo) (\w+)$/) || t.match(/^(\w+) phrasal verbs$/);
    if (m && P.some(x => x.v.split(" ")[0] === m[1])) return { v: m[1] };
    m = t.match(/^(?:what does |qu[eé] significa |significado de |meaning of )?([a-z]+(?: [a-z]+){1,2})(?: mean| meaning| significado| phrasal verb| en espa[nñ]ol)?$/);
    if (m && /phrasal|mean|significa|significado|español|espanol/.test(t)) { const e = P.find(x => x.v.replace(/ \(.*\)/, "") === m[1] || x.v.split("/").some(a => a === m[1])); if (e) return { one: e, v: e.v.split(" ")[0] }; }
    return null;
  }, run: (m, el) => {
    // todas las formas del verbo (take, takes, taking, took, taken…) para resaltarlo o taparlo en el ejemplo
    const forms = v0 => { const out = new Set(); for (const bv of v0.split("/")) { out.add(bv).add(bv + "s").add(bv + "es").add(bv + "ed").add(bv + "d").add(bv.replace(/e$/, "") + "ing").add(bv + bv.slice(-1) + "ing").add(bv + bv.slice(-1) + "ed").add(bv.replace(/y$/, "ied")); const ir = IRV.find(r => r.b === bv); if (ir) (ir.p + "/" + ir.pp).split("/").forEach(f => out.add(f)); } return [...out].sort((a2, b2) => b2.length - a2.length); };
    const pvRe = v => { const w = v.replace(/ \(.*\)/, "").split(" "); return new RegExp("\\b(" + forms(w[0]).join("|") + ")\\b(.{0,24}?)\\b(" + w.slice(1).join("|").replace(/\//g, "|") + ")\\b", "i"); };
    const P = window.PHRASAL, hl = (ex, v) => esc(ex).replace(pvRe(v), "<b>$1</b>$2<b>$3</b>");
    const row = x => `<div class="phr"><b>${esc(x.v)}</b><span>${esc(x.es)}</span><i>${hl(x.ex, x.v)}</i></div>`;
    el.innerHTML = card("inglés · phrasal verbs", `${m.one ? `<div class="phr big1">${row(m.one).replace(/^<div class="phr">|<\/div>$/g, "")}</div>` : ""}
      <div class="row" style="margin-top:${m.one ? 12 : 0}px;gap:8px"><input class="phs" placeholder="busca: get, put off, aguantar…" value="${esc(m.one ? m.v : m.v)}" spellcheck="false" style="flex:1;min-width:180px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><button class="copy phq">practicar</button></div><div class="phl" style="margin-top:6px"></div>`);
    const list = $(".phl", el), s = $(".phs", el);
    const paint = () => { const t = s.value.trim().toLowerCase(); const L = P.filter(x => !t || x.v.split(" ")[0] === t || (t.length > 2 && (x.v.includes(t) || norm(x.es).includes(norm(t))))); list.innerHTML = `<div class="sm" style="margin:6px 0">${L.length} de ${P.length}</div>` + L.map(row).join(""); };
    s.oninput = paint; paint();
    // práctica: se da el significado y el ejemplo con hueco; hay que escribir el phrasal verb
    $(".phq", el).onclick = () => {
      const t = s.value.trim().toLowerCase(), pool = P.filter(x => !t || x.v.split(" ")[0] === t || (t.length > 2 && x.v.includes(t)));
      let ok = 0, n = 0, cur;
      const next = () => { cur = pool[Math.floor(Math.random() * pool.length)]; const re = pvRe(cur.v);
        list.innerHTML = `<div style="padding:10px 0 4px"><div style="font-size:15px;color:var(--mut)">${esc(cur.es)}</div><i style="display:block;margin-top:4px;font:italic 18px var(--serif);color:var(--txt)">${esc(cur.ex).replace(re, (a, v1, mid) => "____" + mid + "____")}</i></div><div class="row"><input class="pha" placeholder="escribe el phrasal verb" spellcheck="false" autocomplete="off" style="flex:1;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font:15px var(--mono)"><button class="btn phok">comprobar</button><button class="copy phsk">no lo sé</button></div><div class="sm phr2" style="min-height:20px"></div><div class="sm">llevas ${ok} de ${n}</div>`;
        const inp = $(".pha", list); inp.focus();
        const check = give => { const a = inp.value.trim().toLowerCase().replace(/\s+/g, " "), good = cur.v.replace(/ \(.*\)/, "").split("/").concat(cur.v.replace(/\(|\)/g, "")).map(x => x.trim()); n++; const right = !give && good.some(g => g === a || g.replace(/^(\w+)\/(\w+) (.*)$/, "$1 $3") === a || g.replace(/^(\w+)\/(\w+) (.*)$/, "$2 $3") === a); if (right) ok++;
          $(".phr2", list).innerHTML = (right ? "✓ " : "✗ ") + "<b>" + esc(cur.v) + "</b>"; setTimeout(next, right ? 900 : 2200); };
        $(".phok", list).onclick = () => check(false); $(".phsk", list).onclick = () => check(true); inp.onkeydown = e => { if (e.key === "Enter") check(false); };
      };
      next();
    };
  } },
  { id: "econgloss", test: q => {
    const E = window.ECON; if (!E) return null; const t = norm(q.trim().replace(/[¿?]/g, ""));
    if (/^(economics (glossary|key terms|keywords|definitions|vocabulary)|glosario (de )?(economia|economics)|terminos de economia|vocabulario de economia|definiciones de economia|economics unit 1( definitions| glossary)?)$/.test(t)) return { i: -1 };
    const m = t.match(/^(?:definition of |define |what is (?:an? |the )?|que es (?:el |la |un |una )?|definicion de )?(.+?)(?: definition| definicion| in economics| en economia| economics| economia)$/) || t.match(/^(?:definition of|define|definicion de) (.+)$/);
    if (!m) return null; const w = m[1].replace(/^(the|el|la|los|las) /, "");
    const i = E.findIndex(x => norm(x.en) === w || norm(x.en.replace(/ \(.*\)/, "")) === w || norm(x.es) === w || norm(x.en).replace(/s$/, "") === w.replace(/s$/, "") || (x.en.match(/\((\w+)\)/) || [])[1]?.toLowerCase() === w);
    return i >= 0 ? { i } : null;
  }, run: (m, el) => {
    const E = window.ECON, row = (x, big) => `<div class="egl${big ? " big1" : ""}"><b>${esc(x.en)}</b><span>${esc(x.es)}</span><p>${esc(x.d)}</p></div>`;
    el.innerHTML = card("economics · glosario (Unit 1 · Markets in action)", `${m.i >= 0 ? row(E[m.i], true) : ""}<div class="row" style="margin-top:${m.i >= 0 ? 12 : 0}px;gap:8px"><input class="egs" placeholder="busca en inglés o en español: elasticity, externalidad…" spellcheck="false" style="flex:1;min-width:180px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><button class="copy egq">repasar (test)</button></div><div class="egl0" style="margin-top:6px${m.i >= 0 ? ";display:none" : ""}"></div>${m.i >= 0 ? `<div class="row"><button class="copy egall">ver los ${E.length} términos</button></div>` : ""}`);
    const list = $(".egl0", el), s = $(".egs", el);
    const paint = () => { const t = norm(s.value.trim()); const L = E.filter(x => !t || norm(x.en + " " + x.es + " " + x.d).includes(t)); list.innerHTML = `<div class="sm" style="margin:6px 0">${L.length} de ${E.length} términos</div>` + L.map(x => row(x)).join(""); };
    const showAll = () => { list.style.display = ""; const b2 = $(".egall", el); if (b2) b2.parentNode.remove(); };
    s.oninput = () => { showAll(); paint(); }; paint(); const ba = $(".egall", el); if (ba) ba.onclick = showAll;
    $(".egq", el).onclick = () => { showAll();
      let ok = 0, n = 0;
      const next = () => {
        const pick = [...E].sort(() => Math.random() - .5).slice(0, 4), ans = pick[0], opts = [...pick].sort(() => Math.random() - .5);
        list.innerHTML = `<div style="padding:10px 0"><div class="sm" style="margin:0 0 6px">¿Qué término es?</div><div style="font:17px/1.5 var(--serif);color:var(--txt)">${esc(ans.d)}</div></div><div class="egopts">${opts.map(o => `<button class="copy" data-t="${esc(o.en)}">${esc(o.en)}</button>`).join("")}</div><div class="sm egr" style="min-height:20px;margin-top:8px"></div><div class="sm">llevas ${ok} de ${n}</div>`;
        $$(".egopts button", list).forEach(bt => bt.onclick = () => { n++; const good = bt.dataset.t === ans.en; if (good) ok++; $$(".egopts button", list).forEach(x => { x.disabled = true; if (x.dataset.t === ans.en) x.classList.add("on"); }); $(".egr", list).innerHTML = (good ? "✓ " : "✗ era ") + `<b>${esc(ans.en)}</b> · ${esc(ans.es)}`; setTimeout(next, good ? 1000 : 2400); });
      };
      next();
    };
  } },
  { id: "wordform", test: q => {
    const W = window.WORDFAM; if (!W) return null; const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    if (/^(word formation|word families|word family|familias de palabras( en ingl[eé]s)?|cpe word formation|use of english part 3)$/.test(t)) return { f: null };
    const m = t.match(/^(?:word formation|word family(?: of)?|familia de palabras de|derivados de|derivatives of|forms of)\s+([a-z-]+)$/) || t.match(/^([a-z-]+)\s+(?:word family|word formation|derivatives)$/);
    if (!m) return null; const f = W.find(x => x.root === m[1] || x.forms.some(y => y.w === m[1]));
    return f ? { f, w: m[1] } : null;
  }, run: (m, el) => {
    const W = window.WORDFAM, P = { v: "verb", n: "noun", a: "adjective", d: "adverb" }, PES = { v: "verbo", n: "sustantivo", a: "adjetivo", d: "adverbio" };
    const neg = w => /^(un|in|im|il|ir|dis|mis)/.test(w) && !/^(inform|interact|international|interest|imagin|immov|indescr|insect|ill)/.test(w) || /less$/.test(w) && false;
    const fam = f => `<div class="wf"><div class="wfr">${esc(f.root.toUpperCase())}</div><div class="wff">${["v", "n", "a", "d"].map(p => { const L = f.forms.filter(x => x.p === p); return L.length ? `<div><span>${PES[p]}</span>${L.map(x => `<b class="${neg(x.w) ? "ng" : ""}${m.w === x.w ? " me" : ""}">${esc(x.w)}</b>`).join("")}</div>` : ""; }).join("")}</div></div>`;
    el.innerHTML = card("inglés · word formation (familias de palabras)", `${m.f ? fam(m.f) : ""}<div class="row" style="margin-top:${m.f ? 12 : 0}px;gap:8px"><input class="wfs" placeholder="busca una palabra: succeed, rely, patient…" spellcheck="false" style="flex:1;min-width:180px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><button class="copy wfq">practicar</button></div><div class="wfl"${m.f ? ' style="display:none"' : ""}></div><div class="sm" style="margin-top:8px">En rojo apagado, las formas negativas (un-, in-, im-, ir-, il-, dis-, mis-), que en el examen suelen ser la trampa.</div>`);
    const list = $(".wfl", el), s = $(".wfs", el);
    const paint = () => { const t = s.value.trim().toLowerCase(); const L = W.filter(f => !t || f.root.includes(t) || f.forms.some(x => x.w.includes(t))); list.innerHTML = `<div class="sm" style="margin:8px 0">${L.length} familias</div>` + L.map(fam).join(""); };
    s.oninput = () => { list.style.display = ""; paint(); }; paint();
    $(".wfq", el).onclick = () => {
      list.style.display = ""; let ok = 0, n = 0;
      const next = () => {
        const f = W[Math.floor(Math.random() * W.length)], cands = f.forms.filter(x => x.w !== f.root), target = cands[Math.floor(Math.random() * cands.length)], ng = neg(target.w);
        const good = f.forms.filter(x => x.p === target.p && neg(x.w) === ng && x.w !== f.root).map(x => x.w);
        list.innerHTML = `<div style="padding:12px 0 6px"><div class="sm" style="margin:0">Escribe un <b>${PES[target.p]}${ng ? " negativo" : ""}</b> (${P[target.p]}) de:</div><div style="font:500 26px var(--mono);letter-spacing:.05em;margin-top:4px">${esc(f.root.toUpperCase())}</div></div><div class="row"><input class="wfa" spellcheck="false" autocomplete="off" style="flex:1;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font:15px var(--mono)"><button class="btn wfok">comprobar</button><button class="copy wfsk">no lo sé</button></div><div class="sm wfr2" style="min-height:20px"></div><div class="sm">llevas ${ok} de ${n}</div>`;
        const inp = $(".wfa", list); inp.focus();
        const check = give => { const a = inp.value.trim().toLowerCase(); n++; const right = !give && good.includes(a); if (right) ok++; $(".wfr2", list).innerHTML = (right ? "✓ " : "✗ ") + "vale: <b>" + good.map(esc).join(", ") + "</b>"; setTimeout(next, right ? 1000 : 2600); };
        $(".wfok", list).onclick = () => check(false); $(".wfsk", list).onclick = () => check(true); inp.onkeydown = e => { if (e.key === "Enter") check(false); };
      };
      next();
    };
  } },
  { id: "vectors", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    const F = [...t.matchAll(/(-?[\d.,]+)\s*n\s*(?:a|at|con|formando)?\s*(-?[\d.,]+)\s*(?:°|º|grados|degrees)/g)].map(x => [+x[1].replace(",", "."), +x[2].replace(",", ".")]);
    if (/^(resolver (una )?fuerza|descomponer (una )?fuerza|componentes de (una )?fuerza|resultante de (las |dos |varias )?fuerzas|fuerza resultante|suma de (fuerzas|vectores)|sumar vectores|resolving forces|resolve (a )?force|resultant force|vector components|components of a force|adding vectors)\b/.test(t)) return { F };
    if (F.length >= 1 && /(fuerza|force|vector|resultante|resultant|componentes|components)/.test(t)) return { F };
    return null;
  }, run: (m, el) => {
    const D = Math.PI / 180, init = m.F.length ? m.F : [[10, 30], [8, 120]];
    el.innerHTML = card("mecánica · fuerzas: componentes y resultante", `<canvas style="width:100%;height:240px;display:block;margin-bottom:10px"></canvas><div class="vrows"></div><div class="row"><button class="copy vadd">+ otra fuerza</button></div><div class="cas vo" style="margin-top:8px"></div><div class="sm" style="margin-top:6px">Ángulos medidos desde el eje <i>x</i> positivo (horizontal, hacia la derecha), en sentido antihorario.</div>`);
    const rows = $(".vrows", el), cv = $("canvas", el), o = $(".vo", el), f = x => fmt(Math.round(x * 1000) / 1000).replace("-", "−");
    const addRow = (F = "", a = "") => { if ($$(".vr", rows).length >= 4) return; rows.insertAdjacentHTML("beforeend", `<div class="sv vr" style="grid-template-columns:1fr 1fr;margin-bottom:6px"><label><b>F<sub>${$$(".vr", rows).length + 1}</sub></b><span>módulo</span><input data-k="F" inputmode="decimal" value="${String(F).replace(".", ",")}" placeholder="?"><i>N</i></label><label><b>θ<sub>${$$(".vr", rows).length + 1}</sub></b><span>ángulo</span><input data-k="a" inputmode="decimal" value="${String(a).replace(".", ",")}" placeholder="?"><i>°</i></label></div>`); };
    init.forEach(([F, a]) => addRow(F, a)); if (init.length === 1) addRow();
    const val = i => { const s = i.value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    const line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const calc = () => {
      const Fs = $$(".vr", rows).map(r => [val($("[data-k=F]", r)), val($("[data-k=a]", r))]).filter(([F, a]) => F != null && a != null);
      if (!Fs.length) { o.innerHTML = `<div class="sm">Escribe el módulo y el ángulo de cada fuerza.</div>`; draw([], null); return; }
      let H = hd("componentes de cada fuerza"), X = 0, Y = 0;
      Fs.forEach(([F, a], i) => { const x = F * Math.cos(a * D), y = F * Math.sin(a * D); X += x; Y += y;
        H += line(`<i>F</i><sub>${i + 1}</sub>:`, `<i>x</i> = ${f(F)} cos ${f(a)}° = ${f(x)} N &nbsp;·&nbsp; <i>y</i> = ${f(F)} sen ${f(a)}° = ${f(y)} N`); });
      let R = null;
      if (Fs.length > 1) {
        R = [X, Y]; const mag = Math.hypot(X, Y), ang = Math.atan2(Y, X) / D;
        H += hd("se suman las componentes") + line("<i>R<sub>x</sub></i> =", `${Fs.map(([F, a]) => f(F * Math.cos(a * D))).join(" + ").replace(/\+ −/g, "− ")} = ${f(X)} N`) + line("<i>R<sub>y</sub></i> =", `${Fs.map(([F, a]) => f(F * Math.sin(a * D))).join(" + ").replace(/\+ −/g, "− ")} = ${f(Y)} N`)
          + hd("resultante") + line("|<i>R</i>| = √(<i>R<sub>x</sub></i><sup>2</sup> + <i>R<sub>y</sub></i><sup>2</sup>) =", `√(${f(X)}<sup>2</sup> + ${f(Y)}<sup>2</sup>) = ${f(mag)} N`, true)
          + line("dirección:", `θ = arctg ${CAS.frac(f(Y), f(X))}${X < 0 ? " (+180° porque R<sub>x</sub> &lt; 0)" : ""} = ${f(ang)}°`, true)
          + (mag < 1e-9 ? line("", "la resultante es cero: las fuerzas están en equilibrio") : "");
      }
      o.innerHTML = H; draw(Fs, R);
    };
    const draw = (Fs, R) => {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
      const cx = W / 2, cy = H / 2, vecs = Fs.map(([F, a]) => [F * Math.cos(a * D), F * Math.sin(a * D)]).concat(R ? [R] : []), mx = Math.max(1e-9, ...vecs.map(v => Math.hypot(...v))), k = (Math.min(W, H) / 2 - 24) / mx;
      g.strokeStyle = "#2a2a30"; g.beginPath(); g.moveTo(0, cy); g.lineTo(W, cy); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke();
      const arrow = (x, y, col, lbl, dash) => { const ex = cx + x * k, ey = cy - y * k, an = Math.atan2(ey - cy, ex - cx); g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; g.setLineDash(dash ? [6, 4] : []); g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - 9 * Math.cos(an - .4), ey - 9 * Math.sin(an - .4)); g.lineTo(ex - 9 * Math.cos(an + .4), ey - 9 * Math.sin(an + .4)); g.closePath(); g.fill(); g.font = "12px IBM Plex Mono, Consolas, monospace"; g.fillText(lbl, ex + (x >= 0 ? 6 : -6 - g.measureText(lbl).width), ey + (y >= 0 ? -6 : 14)); };
      Fs.forEach(([F, a], i) => arrow(F * Math.cos(a * D), F * Math.sin(a * D), "#8a8a92", "F" + (i + 1)));
      if (R && Math.hypot(...R) > 1e-9) arrow(R[0], R[1], "#c9bfa6", "R", true);
    };
    $(".vadd", el).onclick = () => { addRow(); calc(); };
    el.oninput = calc; requestAnimationFrame(calc);
  } },
  { id: "resist", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "").replace(/ω|ohm(ios|s)?|Ω/g, " ");
    const m = t.match(/^(?:calcular |calculate |resistencia equivalente(?: de)? |equivalent resistance(?: of)? )?(?:(?:las |los )?(?:resistencias?|resistores?|resistors?|capacitors?|condensadores?)\s+)?(?:en |in )?(serie|series|paralelo|parallel)\s*:?\s*(?:de\s+)?([\d.,\sy+and]+)$/);
    if (!m) return null; const v = m[2].replace(/\s+(y|and)\s+/g, " ").replace(/\+/g, " ").split(/[\s;]+/).map(x => x.replace(",", ".")).filter(Boolean).map(Number);
    if (v.length < 2 || v.some(x => !(x > 0))) return null;
    return { par: /paralelo|parallel/.test(m[1]), v, cap: /capacitor|condensador/.test(t) };
  }, run: (m, el) => {
    const { R: Q, rAdd, rH, frac } = CAS, rat = x => CAS.fromDec(String(x)), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`, f = x => fmt(Math.round(x * 1e4) / 1e4);
    const S = m.cap ? "C" : "R", U = m.cap ? "F" : "Ω", sum = m.cap ? !m.par : m.par; // con condensadores es al revés
    let H = "";
    if (!sum) { const tot = m.v.reduce((a, b) => a + b, 0); H = line(`${S}<sub>total</sub> = ${m.v.map((_, i) => S + "<sub>" + (i + 1) + "</sub>").join(" + ")} =`, `${m.v.map(f).join(" + ")} = ${f(tot)} ${U}`, true) + `<div class="sm">${m.cap ? "En paralelo, las capacidades se suman." : "En serie, las resistencias se suman: la total siempre es mayor que la mayor."}</div>`; }
    else {
      const parts = m.v.map(x => { const r = rat(x); return Q(r[1], r[0]); }), inv = parts.reduce((a, b) => rAdd(a, b), [0, 1]), tot = Q(inv[1], inv[0]);
      H = line(`${frac("1", S + "<sub>total</sub>")} = ${m.v.map((_, i) => frac("1", S + "<sub>" + (i + 1) + "</sub>")).join(" + ")} =`, `${m.v.map(x => frac("1", f(x))).join(" + ")}`) + (m.v.every(Number.isInteger) && m.v.length > 1 ? (() => { const L = m.v.reduce((a, b) => a * b / CAS.gcd(a, b), 1); return L <= 100000 ? line("común denominador:", `${m.v.map(v => frac(L / v, L)).join(" + ")} = ${frac(m.v.reduce((s2, v) => s2 + L / v, 0), L)}`) : ""; })() : "")
          + line("", `${frac("1", S + "<sub>total</sub>")} = ${rH(inv)}`) + line(`${S}<sub>total</sub> =`, `${rH(tot)}${tot[1] !== 1 ? " ≈ " + f(tot[0] / tot[1]) : ""} ${U}`, true)
        + (m.v.length === 2 ? line("atajo para dos:", `${frac(S + "<sub>1</sub>" + S + "<sub>2</sub>", S + "<sub>1</sub> + " + S + "<sub>2</sub>")} = ${frac(f(m.v[0]) + " · " + f(m.v[1]), f(m.v[0]) + " + " + f(m.v[1]))} = ${f(m.v[0] * m.v[1] / (m.v[0] + m.v[1]))} ${U}`) : "")
        + `<div class="sm">${m.cap ? "En serie, los condensadores se combinan con inversas (al revés que las resistencias)." : "En paralelo, la total siempre es menor que la más pequeña."}</div>`;
    }
    el.innerHTML = card(`electricidad · ${m.cap ? "condensadores" : "resistencias"} en ${m.par ? "paralelo" : "serie"}`, `<div class="cas">${H}</div>`);
  } },
  { id: "food", test: q => {
    const FD = window.FOODS; if (!FD) return null; const t = norm(q.trim().replace(/[¿?]/g, ""));
    const K = "(?:calorias|kcal|proteinas?|hidratos(?: de carbono)?|carbohidratos|grasas?|macros|valor(?:es)? nutricional(?:es)?|informacion nutricional|nutrientes|calories|protein|nutrition(?: facts)?)";
    const m = t.match(new RegExp("^(?:cuant[ao]s )?" + K + "(?: (?:de|del|de la|de los|de las|en|in|of|tiene|tienen|hay en|en un|en una))*\\s+(?:un |una |el |la |los |las |a |an |100 ?g de |100 gramos de )?(.+?)(?: tiene| tienen)?$")) || t.match(new RegExp("^(.+?) " + K + "$"));
    if (!m) return null; const w = m[1].trim();
    const f = FD.find(x => [x.n, ...x.al].some(a => { const n = norm(a); return n === w || n === w.replace(/s$/, "") || n + "s" === w || n === w.replace(/es$/, ""); }));
    return f ? { f, por: new RegExp("\\b(un|una|a|an)\\s+" + w.split(" ")[0]).test(t) } : null;
  }, run: (m, el) => {
    const x = m.f, ml = /\(ml\)/.test(x.gn), u = ml ? "ml" : "g", f1 = v => fmt(Math.round(v * 10) / 10);
    el.innerHTML = card("nutrición · valores medios aproximados", `<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px"><div style="font:500 22px var(--serif)">${esc(x.n.charAt(0).toUpperCase() + x.n.slice(1))}</div><div class="row" style="margin:0;gap:6px"><input class="fdg" inputmode="decimal" value="${m.por ? x.g : 100}" style="width:80px;font-family:var(--mono)"><span class="sm" style="margin:0">${u}</span><button class="copy fdp">${esc(x.gn.replace(/ \(ml\)/, ""))} (${x.g} ${u})</button></div></div><div class="fdo"></div>
      <div class="sm" style="margin-top:8px">Valores medios de tablas públicas (USDA); cada marca o receta puede variar. Los hidratos incluyen la fibra.</div>`);
    const o = $(".fdo", el), inp = $(".fdg", el);
    const draw = () => {
      const g = Math.max(0, +inp.value.replace(",", ".") || 0), k = g / 100, P = x.p * k, C = x.c * k, F = x.f * k, kc = x.k * k, tot = x.p * 4 + x.c * 4 + x.f * 9 || 1;
      o.innerHTML = `<div style="display:flex;align-items:baseline;gap:10px;margin:10px 0 6px"><span style="font:600 40px var(--serif)">${fmt(Math.round(kc))}</span><span class="sm" style="margin:0">kcal en ${fmt(g)} ${u}</span></div>
        <div class="fdbar"><i style="width:${x.p * 4 / tot * 100}%;background:#c9bfa6"></i><i style="width:${x.c * 4 / tot * 100}%;background:#7f8a9a"></i><i style="width:${x.f * 9 / tot * 100}%;background:#a9787d"></i></div>
        <div class="fdm"><div><b>${f1(P)} g</b><span><i style="background:#c9bfa6"></i>proteínas</span></div><div><b>${f1(C)} g</b><span><i style="background:#7f8a9a"></i>hidratos</span></div><div><b>${f1(F)} g</b><span><i style="background:#a9787d"></i>grasas</span></div></div>`;
    };
    inp.oninput = draw; $(".fdp", el).onclick = () => { inp.value = x.g; draw(); }; draw();
  } },
  { id: "flight", test: q => {
    const AL = { IB: "Iberia", I2: "Iberia Express", VY: "Vueling", FR: "Ryanair", UX: "Air Europa", U2: "easyJet", BA: "British Airways", LH: "Lufthansa", AF: "Air France", KL: "KLM", TP: "TAP Air Portugal", AZ: "ITA Airways", EK: "Emirates", QR: "Qatar Airways", TK: "Turkish Airlines", DL: "Delta", AA: "American Airlines", UA: "United", W6: "Wizz Air", V7: "Volotea", YW: "Air Nostrum", NT: "Binter", LX: "Swiss", OS: "Austrian", SK: "SAS", AY: "Finnair", EI: "Aer Lingus", LS: "Jet2", BY: "TUI", DY: "Norwegian", EW: "Eurowings", SN: "Brussels Airlines", LO: "LOT", AT: "Royal Air Maroc", EY: "Etihad", AV: "Avianca", LA: "LATAM", AM: "Aeroméxico", CM: "Copa" };
    const t = q.trim().toUpperCase().replace(/[¿?]/g, ""), m = t.match(/^(?:VUELO|FLIGHT|ESTADO DEL VUELO|FLIGHT STATUS)?\s*([A-Z][A-Z0-9])\s?(\d{1,4})$/);
    const kw = /^(VUELO|FLIGHT|ESTADO)/.test(t);
    if (!m || (!AL[m[1]] && !kw) || (!kw && m[2].length < 3)) return null;   // sin «vuelo», solo códigos de 3–4 cifras (LA28 no es un vuelo)
    return { code: m[1] + m[2], al: AL[m[1]] || "" };
  }, run: (m, el) => {
    const c = m.code.toLowerCase();
    el.innerHTML = card("vuelo", `<div style="font:500 26px var(--mono);letter-spacing:.06em">${esc(m.code)}</div><div class="sm" style="margin:4px 0 0">${m.al ? esc(m.al) + " · " : ""}Limbo no tiene acceso directo a los datos de vuelos en tiempo real; estas webs lo muestran (horario, retrasos, puerta y el avión en el mapa).</div>
      <div class="row"><a class="btn" href="https://www.flightradar24.com/data/flights/${esc(c)}">Flightradar24</a><a class="copy" href="https://www.flightaware.com/live/flight/${esc(m.code)}">FlightAware</a><a class="copy" data-q="${esc((m.al ? m.al + " " : "") + "vuelo " + m.code + " estado")}">buscar en la web</a></div>`);
  } },
  { id: "ruffini", test: q => {
    let t = q.trim().replace(/[¿?]/g, "").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, c => "^" + "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).replace(/−/g, "-").replace(/\s+/g, " ");
    let mode = null, P, D = null, m;
    if ((m = t.match(/^(?:dividir|divide|divisi[oó]n(?: de)?|ruffini|ruffini de)\s+(.+?)\s+(?:entre|por|between|by|:|÷|\/)\s*\(?\s*x\s*([+-])\s*([\d/.]+)\s*\)?$/i))) { mode = "div"; P = m[1]; D = (m[2] === "-" ? 1 : -1) * 1; D = CAS.fromDec(m[3]); if (m[2] === "+") D = [-D[0], D[1]]; }
    else if ((m = t.match(/^(?:factoriza(?:r)?|factorizaci[oó]n(?: de)?|factorise|factorize|factor|ruffini|ra[ií]ces(?: de)?|roots of|descomponer)\s+(.+)$/i))) { mode = "fac"; P = m[1].replace(/\s*=\s*0$/, ""); }
    else if ((m = t.match(/^(.+?)\s*=\s*0$/))) { mode = "eq"; P = m[1]; }
    else return null;
    const c = polyParse(P); if (!c) return null;
    const deg = c.length - 1;
    if (mode === "div" ? deg < 1 : deg < 3) return null;   // las de grado 2 ya las resuelve «quad»
    return { mode, c, D, src: P.trim() };
  }, run: (m, el) => {
    const { R, rAdd, rMul, rH, gcd } = CAS, z = r => r[0] === 0;
    const tbl = (c, a) => { const top = c, mid = [null], bot = [c[0]]; for (let i = 1; i < c.length; i++) { const p = rMul(bot[i - 1], a); mid.push(p); bot.push(rAdd(c[i], p)); }
      const H = `<table class="ruf"><tr><td></td>${top.map((x, i) => `<td${i === top.length - 1 ? ' class="rr"' : ""}>${rH(x)}</td>`).join("")}</tr><tr><td class="ra">${rH(a)}</td>${mid.map((x, i) => `<td${i === mid.length - 1 ? ' class="rr"' : ""}>${x ? rH(x) : ""}</td>`).join("")}</tr><tr class="rb"><td></td>${bot.map((x, i) => `<td${i === bot.length - 1 ? ' class="rr rem"' : ""}>${rH(x)}</td>`).join("")}</tr></table>`;
      return { H, q: bot.slice(0, -1), r: bot[bot.length - 1] }; };
    const pH = c => { const d = c.length - 1; let s = ""; c.forEach((k, i) => { if (z(k)) return; const e = d - i, neg = k[0] < 0, a = [Math.abs(k[0]), k[1]], coef = (a[0] === a[1] && e > 0) ? "" : rH(a); s += (s ? (neg ? " − " : " + ") : (neg ? "−" : "")) + coef + (e > 0 ? "<i>x</i>" + (e > 1 ? "<sup>" + e + "</sup>" : "") : ""); }); return s || "0"; };
    const fac = r => z(r) ? "<i>x</i>" : `(<i>x</i> ${r[0] < 0 ? "+" : "−"} ${rH([Math.abs(r[0]), r[1]])})`;
    const line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    let H = "";
    if (m.mode === "div") {
      const t = tbl(m.c, m.D);
      H = hd(`Ruffini: dividir entre ${fac(m.D).replace(/^\(|\)$/g, "")} → se usa ${rH(m.D)}`) + t.H + line("cociente:", pH(t.q), true) + line("resto:", rH(t.r), true) + hd("teorema del resto") + line("", `<i>P</i>(${rH(m.D)}) = ${rH(t.r)}${z(t.r) ? ` → es divisible: <i>x</i> = ${rH(m.D)} es raíz` : ""}`);
    } else {
      let c = m.c.slice(); const roots = [];
      // factor común x
      while (c.length > 1 && z(c[c.length - 1])) { roots.push([0, 1]); c = c.slice(0, -1); }
      if (roots.length) H += hd("factor común") + line("", `${pH(m.c)} = <i>x</i>${roots.length > 1 ? "<sup>" + roots.length + "</sup>" : ""}(${pH(c)})`);
      // candidatos: divisores del término independiente / divisores del principal (con coeficientes enteros)
      const L = c.reduce((l, k) => l * k[1] / gcd(l, k[1]), 1), ci = c.map(k => k[0] * L / k[1]);
      const divs = n => { n = Math.abs(n); const d = []; for (let i = 1; i <= n && i <= 10000; i++) if (n % i === 0) d.push(i); return d; };
      const cands = []; for (const p of divs(ci[ci.length - 1])) for (const q of divs(ci[0])) for (const s of [1, -1]) { const r = R(s * p, q); if (!cands.some(x => x[0] === r[0] && x[1] === r[1])) cands.push(r); }
      cands.sort((a, b) => Math.abs(a[0] / a[1]) - Math.abs(b[0] / b[1]) || b[0] - a[0]);
      if (c.length > 3) H += hd("posibles raíces racionales: divisores del término independiente entre divisores del coeficiente principal") + line("", "±" + [...new Set(cands.filter(x => x[0] > 0).map(rH))].slice(0, 16).join(", ±") + (cands.length > 32 ? "…" : ""));
      let guard = 0;
      while (c.length > 3 && guard++ < 10) {
        const r = cands.find(a => { let v = [0, 1]; for (const k of c) v = rAdd(rMul(v, a), k); return z(v); });
        if (!r) break;
        const t = tbl(c, r); H += hd(`Ruffini con ${rH(r)} (resto 0 → ${fac(r)} es factor)`) + t.H; roots.push(r); c = t.q;
      }
      // lo que queda: grado 2 con la fórmula, o grado 1
      let rest = "", irr = [];
      if (c.length === 3) {
        const [a, bq, cq] = c.map(k => k[0] / k[1]), disc = bq * bq - 4 * a * cq;
        const ex = CAS.rRoot ? null : null;
        const t2 = cands.filter(r => { let v = [0, 1]; for (const k of c) v = rAdd(rMul(v, r), k); return z(v); });
        if (t2.length) { const r = t2[0], t = tbl(c, r); H += hd(`Ruffini con ${rH(r)}`) + t.H; roots.push(r); c = t.q; }
        else if (disc >= 0) {
          const s = Math.sqrt(disc), x1 = (-bq + s) / (2 * a), x2 = (-bq - s) / (2 * a), nf = v => fmt(Math.round(v * 1e4) / 1e4).replace("-", "−");
          let exact = "";
          if ([a, bq, cq].every(Number.isInteger)) { // raíz simplificada: (−b ± k√n) / 2a
            let k = 1, nn = disc; for (let f = 2; f * f <= nn; f++) while (nn % (f * f) === 0) { nn /= f * f; k *= f; }
            let A = -bq, B = k, Cd = 2 * a; const g = gcd(gcd(A, B), Cd) || 1; A /= g; B /= g; Cd /= g; if (Cd < 0) { A = -A; Cd = -Cd; }
            const num = (A ? String(A).replace("-", "−") + " ± " : "±") + (B === 1 ? "" : B) + "√" + nn; exact = Cd === 1 ? num : CAS.frac(num, Cd);
          }
          irr = [x1, x2].map(nf);
          H += hd("queda una de grado 2 sin raíces racionales: fórmula") + line("", `${pH(c)} = 0 → <i>x</i> = ${CAS.frac("−(" + nf(bq) + ") ± √" + nf(disc), "2 · " + nf(a))}${exact ? " = " + exact : ""} ≈ ${irr[0]} y ${irr[1]}`); rest = `(${pH(c)})`; if (exact) irr = [exact.replace(/±/, "±") + ` (≈ ±)`].length ? [exact, ...[]] : irr; irr = exact ? [exact + " (≈ " + nf(x1) + " y " + nf(x2) + ")"] : irr.map(v => "≈ " + v);
        }
        else { H += hd("queda una de grado 2 sin raíces reales (discriminante negativo)") + line("", pH(c) + " no se puede factorizar más"); rest = `(${pH(c)})`; }
      }
      if (c.length === 2) { const r = R(-c[1][0] * c[0][1], c[1][1] * c[0][0]); roots.push(r); c = [c[0]]; }
      if (c.length > 3 && !rest) {
        rest = `(${pH(c)})`; H += hd("sin más raíces racionales") + line("", `${pH(c)} no tiene raíces racionales`);
        // raíces reales aproximadas por cambio de signo
        const P = v => c.reduce((s2, k) => s2 * v + k[0] / k[1], 0), found = [];
        for (let v = -100; v < 100; v += 0.05) { const a1 = P(v), a2 = P(v + 0.05); if (a1 === 0) found.push(v); else if (a1 * a2 < 0) { let lo = v, hi = v + 0.05; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (P(lo) * P(mid) <= 0) hi = mid; else lo = mid; } found.push((lo + hi) / 2); } }
        if (found.length) { irr = found.map(v => "≈ " + fmt(Math.round(v * 1e4) / 1e4).replace("-", "−")); H += line("raíces reales (aproximadas):", irr.map(v => v.replace("≈ ", "")).join(", ")); }
      }
      let lead = c.length === 1 ? c[0] : [1, 1];
      const grp = new Map(); roots.forEach(r => { const k = r[0] + "/" + r[1]; grp.set(k, { r, n: (grp.get(k)?.n || 0) + 1 }); });
      // raíces con denominador: (2x − 3) en vez de 2(x − 3/2), si el coeficiente principal lo permite
      const facs = [...grp.values()].map(({ r, n }) => { let q = 1; if (r[1] > 1 && lead[1] === 1 && lead[0] % (r[1] ** n) === 0) { q = r[1]; lead = [lead[0] / (q ** n), 1]; }
        const fH = q > 1 ? `(${q}<i>x</i> ${r[0] < 0 ? "+" : "−"} ${Math.abs(r[0])})` : fac(r); return fH + (n > 1 ? `<sup>${n}</sup>` : ""); });
      const leadH = lead[0] === lead[1] ? "" : lead[0] === -lead[1] ? "−" : rH(lead);
      const facH = leadH + facs.join("") + rest;
      H += hd("factorización") + line("", roots.length ? `${pH(m.c)} = ${facH}` : `${pH(m.c)} no se puede factorizar con raíces racionales`, true);
      const all = [...grp.values()].map(({ r, n }) => rH(r) + (n > 1 ? ` (${["", "", "doble", "triple", "cuádruple"][n] || n + " veces"})` : "")).concat(irr);
      H += line("raíces:", all.length ? `<i>x</i> = ${all.join(", ")}` : "no tiene raíces reales", true);
    }
    el.innerHTML = card(m.mode === "div" ? "polinomios · división por Ruffini" : "polinomios · factorizar con Ruffini", `<div class="cas">${line("", pH(m.c))}${H}</div>`);
  } },
  { id: "absval", test: q => {
    const t = q.trim().replace(/\s+/g, "").replace(/−/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=");
    const m = t.match(/^\|([^|]+)\|(<=|>=|<|>|=)(-?[\d./,]+)$/); if (!m) return null;
    const c = polyParse(m[1]); if (!c || c.length !== 2) return null;
    let k; try { k = CAS.fromDec(m[3].replace(",", ".")); } catch { return null; }
    return { a: c[0], b: c[1], op: m[2], k, src: m[1] };
  }, run: (m, el) => {
    const { R, rAdd, rMul, rH, frac } = CAS, neg = r => [-r[0], r[1]], div = (x, y) => R(x[0] * y[1], x[1] * y[0]), sgn = r => Math.sign(r[0]);
    const { a, b, op, k } = m, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const lin = (() => { const A = a[0] === a[1] ? "" : a[0] === -a[1] ? "−" : rH(a); return `${A}<i>x</i>${b[0] ? (b[0] < 0 ? " − " : " + ") + rH([Math.abs(b[0]), b[1]]) : ""}`; })();
    const opH = { "<": "&lt;", "<=": "≤", ">": "&gt;", ">=": "≥", "=": "=" }, flip = { "<": ">", "<=": ">=", ">": "<", ">=": "<=", "=": "=" };
    const sol = (rhs, o) => { const x = div(rAdd(rhs, neg(b)), a); return { x, o: sgn(a) < 0 ? flip[o] : o }; }; // a·x + b (o) rhs → x (o') valor
    let H = line("", `|${lin}| ${opH[op]} ${rH(k)}`), res = "", iv = "";
    if (k[0] < 0 || (k[0] === 0 && (op === "<"))) {
      res = op === ">" || op === ">=" ? "todos los números reales" : "no tiene solución";
      H += line("", `un valor absoluto nunca es negativo, así que ${op === ">" || op === ">=" ? "se cumple siempre" : "no puede ser " + (op === "=" ? "igual a" : "menor que") + " " + rH(k)}`); iv = op === ">" || op === ">=" ? "ℝ" : "∅";
    } else if (op === "=") {
      const s1 = sol(k, "="), s2 = sol(neg(k), "=");
      H += hd("dos casos: lo de dentro vale " + rH(k) + " o " + rH(neg(k))) + line("", `${lin} = ${rH(k)} → <i>x</i> = ${rH(s1.x)}`) + line("", `${lin} = ${rH(neg(k))} → <i>x</i> = ${rH(s2.x)}`);
      res = k[0] === 0 ? `<i>x</i> = ${rH(s1.x)}` : `<i>x</i> = ${rH(s1.x)} o <i>x</i> = ${rH(s2.x)}`;
    } else if (op === "<" || op === "<=") {
      const lo = sol(neg(k), op), hi = sol(k, op), [L, U] = sgn(a) > 0 ? [lo.x, hi.x] : [hi.x, lo.x], st = op === "<" ? "&lt;" : "≤";
      H += hd("menor que: lo de dentro queda entre −" + rH(k) + " y " + rH(k)) + line("", `${rH(neg(k))} ${st} ${lin} ${st} ${rH(k)}`) + (b[0] ? line(`${b[0] < 0 ? "sumando" : "restando"} ${rH([Math.abs(b[0]), b[1]])}:`, `${rH(rAdd(neg(k), neg(b)))} ${st} ${a[0] === a[1] ? "" : a[0] === -a[1] ? "−" : rH(a)}<i>x</i> ${st} ${rH(rAdd(k, neg(b)))}`) : "") + (a[0] !== a[1] ? line(`dividiendo entre ${rH(a)}${sgn(a) < 0 ? " (se dan la vuelta las desigualdades)" : ""}:`, `${rH(L)} ${st} <i>x</i> ${st} ${rH(U)}`) : "");
      res = `${rH(L)} ${st} <i>x</i> ${st} ${rH(U)}`; iv = `${op === "<" ? "(" : "["}${rH(L)}, ${rH(U)}${op === "<" ? ")" : "]"}`;
    } else {
      const s1 = sol(neg(k), op === ">" ? "<" : "<="), s2 = sol(k, op), st = op === ">" ? "&gt;" : "≥", lt = op === ">" ? "&lt;" : "≤";
      const [P1, P2] = [div(rAdd(neg(k), neg(b)), a), div(rAdd(k, neg(b)), a)], lo = sgn(a) > 0 ? P1 : P2, hi = sgn(a) > 0 ? P2 : P1;
      H += hd("mayor que: lo de dentro es menor que −" + rH(k) + " o mayor que " + rH(k)) + line("", `${lin} ${lt} ${rH(neg(k))} → <i>x</i> ${sgn(a) > 0 ? lt : st} ${rH(P1)}`) + line("", `${lin} ${st} ${rH(k)} → <i>x</i> ${sgn(a) > 0 ? st : lt} ${rH(P2)}`);
      res = `<i>x</i> ${lt} ${rH(lo)} o <i>x</i> ${st} ${rH(hi)}`; iv = `(−∞, ${rH(lo)}${op === ">" ? ")" : "]"} ∪ ${op === ">" ? "(" : "["}${rH(hi)}, +∞)`;
      void s1; void s2;
    }
    H += hd("solución") + line("", res, true) + (iv ? line("en intervalos:", iv) : "");
    el.innerHTML = card("álgebra · valor absoluto", `<div class="cas">${H}</div>`);
  } },
  { id: "limit", test: q => {
    const t = q.trim().replace(/[¿?]/g, "").replace(/−/g, "-").replace(/→/g, "->");
    let m = t.match(/^(?:calcula(?:r)? (?:el )?)?l[ií]m(?:ite)?(?: de)?\s+(.+?)\s+(?:cuando|when|as)\s+x\s+(?:tiende a|->|approaches|tends to|se acerca a)\s+(.+)$/i), f, a;
    if (m) { f = m[1]; a = m[2]; }
    else if ((m = t.match(/^(?:calcula(?:r)? (?:el )?)?l[ií]m(?:ite)?\s*(?:_|\(|\[)?\s*x\s*->\s*([^\s)\]]+)\s*[)\]]?\s+(?:de\s+)?(.+)$/i))) { a = m[1]; f = m[2]; }
    else return null;
    a = a.trim().toLowerCase().replace(/^\+/, "").replace(/infinito|inf|infinity/g, "∞");
    let side = 0; const sm = a.match(/^(.+?)(\+|-|⁺|⁻)$/); if (sm && sm[1] !== "∞" && sm[1] !== "-∞" && !/^-?∞$/.test(a)) { side = /\+|⁺/.test(sm[2]) ? 1 : -1; a = sm[1]; }
    let av; if (a === "∞") av = Infinity; else if (a === "-∞") av = -Infinity; else { try { av = calc(a); } catch { return null; } if (!isFinite(av)) return null; }
    try { const g = compile(f); g({ x: 1.2345 }); } catch { return null; }
    return { f: f.trim(), a, av, side };
  }, run: (m, el) => {
    const g = compile(m.f), F = x => { try { return g({ x }); } catch { return NaN; } }, av = m.av, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const { R, rAdd, rMul, rH, frac } = CAS, n6 = v => !isFinite(v) ? (v > 0 ? "+∞" : "−∞") : fmt(Math.round(v * 1e6) / 1e6).replace("-", "−");
    const nice = v => { if (!isFinite(v)) return v > 0 ? "+∞" : "−∞"; if (Math.abs(v - Math.round(v)) < 1e-5) return String(Math.round(v)).replace("-", "−"); for (let q = 2; q <= 12; q++) { const p = Math.round(v * q); if (Math.abs(p / q - v) < 1e-6) return rH(R(p, q)); } for (const [c, s] of [[Math.E, "<i>e</i>"], [Math.PI, "π"], [1 / Math.E, CAS.frac("1", "<i>e</i>")], [Math.LN2, "ln 2"], [Math.SQRT2, "√2"]]) if (Math.abs(v - c) < 1e-5) return s + " ≈ " + n6(v); if (Math.abs(v + Math.E) < 1e-5) return "−<i>e</i>"; return "≈ " + n6(v); };
    const aH = !isFinite(av) ? (av > 0 ? "+∞" : "−∞") : (m.a.replace("-", "−")) + (m.side ? (m.side > 0 ? "⁺" : "⁻") : "");
    const exH = s2 => esc(s2).replace(/\^\(([^()]*)\)/g, "<sup>$1</sup>").replace(/\^(-?[\w.]+)/g, "<sup>$1</sup>").replace(/\*/g, " · ").replace(/-/g, "−");
    let H = "", res = null;
    // ¿es un cociente de polinomios?
    const split = s => { s = s.replace(/\s+/g, ""); let d = 0, at = -1; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") d++; else if (c === ")") d--; else if (c === "/" && d === 0) { if (at >= 0) return null; at = i; } } if (at < 0) return null; const strip = x => x.startsWith("(") && x.endsWith(")") ? x.slice(1, -1) : x; return [strip(s.slice(0, at)), strip(s.slice(at + 1))]; };
    const pp = s2 => polyParse(s2) || (/^-?[\d.]+$/.test(s2) ? [CAS.fromDec(s2)] : null);
    const sp = split(m.f), P = sp && pp(sp[0]), Q = sp && pp(sp[1]);
    const pv = (c, x) => c.reduce((s, k) => s * x + k[0] / k[1], 0);
    const pH = c => { const d = c.length - 1; let s = ""; c.forEach((k, i) => { if (!k[0]) return; const e = d - i, ng = k[0] < 0, ab = [Math.abs(k[0]), k[1]], co = (ab[0] === ab[1] && e > 0) ? "" : rH(ab); s += (s ? (ng ? " − " : " + ") : (ng ? "−" : "")) + co + (e > 0 ? "<i>x</i>" + (e > 1 ? "<sup>" + e + "</sup>" : "") : ""); }); return s || "0"; };
    H = line("", `lim<sub><i>x</i>→${aH}</sub> ${P && Q ? frac(pH(P), pH(Q)) : exH(m.f)}`);
    const synth = (c, a) => { const out = [c[0]]; for (let i = 1; i < c.length; i++) out.push(rAdd(c[i], rMul(out[i - 1], a))); return { q: out.slice(0, -1), r: out[out.length - 1] }; };
    if (isFinite(av)) {
      const v = F(av);
      if (isFinite(v) && !m.side) { H += hd("se sustituye directamente") + line("", `<i>f</i>(${n6(av)}) = ${nice(v)}`); res = nice(v); }
      else if (P && Q) {
        let p = P, q = Q, A; try { A = CAS.fromDec(String(av)); } catch { A = null; }
        const pa = pv(p, av), qa = pv(q, av);
        H += hd("sustituyendo") + line("", `${frac(n6(pa), n6(qa))}${Math.abs(pa) < 1e-12 && Math.abs(qa) < 1e-12 ? " → indeterminación 0/0" : Math.abs(qa) < 1e-12 ? " → número entre 0: tiende a infinito" : ""}`);
        let guard = 0;
        while (A && Math.abs(pv(p, av)) < 1e-12 && Math.abs(pv(q, av)) < 1e-12 && p.length > 1 && q.length > 1 && guard++ < 5) {
          const s1 = synth(p, A), s2 = synth(q, A), fx = `(<i>x</i> ${A[0] < 0 ? "+" : "−"} ${rH([Math.abs(A[0]), A[1]])})`, wrap = c => c.length > 1 && c.filter(k => k[0]).length > 1 ? "(" + pH(c) + ")" : pH(c) === "1" ? "" : pH(c);
          H += hd(`se factoriza con Ruffini (raíz ${rH(A)}) y se simplifica ${fx}`) + line("", `${frac(fx + wrap(s1.q), fx + wrap(s2.q))} = ${pH(s2.q) === "1" ? pH(s1.q) : frac(pH(s1.q), pH(s2.q))}`); p = s1.q; q = s2.q;
        }
        const pa2 = pv(p, av), qa2 = pv(q, av);
        if (Math.abs(qa2) > 1e-12) { res = nice(pa2 / qa2); H += line("ahora se sustituye:", `${Math.abs(qa2 - 1) < 1e-12 ? n6(pa2) : frac(n6(pa2), n6(qa2)) + " = " + res}`); }
        else { const l = F(av - 1e-7), r = F(av + 1e-7), sl = l > 0 ? "+∞" : "−∞", sr = r > 0 ? "+∞" : "−∞";
          H += hd("límites laterales (el denominador se anula)") + line("por la izquierda:", sl) + line("por la derecha:", sr);
          res = m.side ? (m.side > 0 ? sr : sl) : sl === sr ? sl : `no existe (${sl} por la izquierda, ${sr} por la derecha)`; }
      }
      if (res == null) { // numérico por los dos lados
        const hs = [0.1, 0.01, 0.001, 0.0001, 0.00001], L = hs.map(h => F(av - h)), Rr = hs.map(h => F(av + h));
        H += hd("se acerca con valores cada vez más próximos") + `<table class="fst ltb"><tr><th><i>x</i></th>${m.side >= 0 || !m.side ? "" : ""}<th>por la izquierda</th><th>por la derecha</th></tr>${hs.map((h, i) => `<tr><td>${n6(av)} ± ${fmt(h)}</td><td>${n6(L[i])}</td><td>${n6(Rr[i])}</td></tr>`).join("")}</table>`;
        const l = L[4], r = Rr[4], close = (x, y) => Math.abs(x - y) <= 1e-3 * Math.max(1, Math.abs(x));
        const inf = A => Math.abs(A[4]) > 1e4 && Math.abs(A[4]) > 5 * Math.abs(A[3]) ? (A[4] > 0 ? "+∞" : "−∞") : null, il = inf(L), ir = inf(Rr);
        if (m.side) res = (m.side > 0 ? ir : il) || nice(m.side > 0 ? r : l);
        else if (il && ir) res = il === ir ? il : `no existe (${il} por la izquierda, ${ir} por la derecha)`;
        else if (isFinite(l) && isFinite(r) && close(l, r)) res = nice((l + r) / 2);
        else if (Math.abs(l) > 1e4 && Math.abs(r) > 1e4 && Math.sign(l) === Math.sign(r)) res = l > 0 ? "+∞" : "−∞";
        else res = `no existe (por la izquierda → ${n6(l)}, por la derecha → ${n6(r)})`;
      }
    } else {
      if (P && Q) {
        const dp = P.length - 1, dq = Q.length - 1, lp = P[0][0] / P[0][1], lq = Q[0][0] / Q[0][1];
        H += hd("en el infinito manda el término de mayor grado") + line("", `grado del numerador ${dp}, del denominador ${dq}`);
        if (dp < dq) { res = "0"; H += line("", "el denominador crece más deprisa → 0"); }
        else if (dp === dq) { res = nice(lp / lq); H += line("", `mismo grado → cociente de los coeficientes principales: ${frac(rH(P[0]), rH(Q[0]))} = ${res}`); }
        else { const sgn = Math.sign(lp / lq) * (av < 0 && (dp - dq) % 2 ? -1 : 1); res = sgn > 0 ? "+∞" : "−∞"; H += line("", `el numerador crece más deprisa → ${res}`); }
      } else {
        const xs = [10, 100, 1000, 1e4, 1e5, 1e6].map(x => av > 0 ? x : -x), V = xs.map(F);
        H += hd("se prueba con valores cada vez más grandes") + `<table class="fst ltb"><tr><th><i>x</i></th><th><i>f</i>(<i>x</i>)</th></tr>${xs.map((x, i) => `<tr><td>${n6(x)}</td><td>${n6(V[i])}</td></tr>`).join("")}</table>`;
        const a1 = V[4], a2 = V[5];
        res = isFinite(a2) && Math.abs(a2 - a1) <= 1e-3 * Math.max(1, Math.abs(a2)) ? nice(a2) : Math.abs(a2) > Math.abs(a1) * 5 && Math.abs(a2) > 1e3 ? (a2 > 0 ? "+∞" : "−∞") : "no parece tener límite (oscila o crece despacio)";
      }
    }
    H += hd("resultado") + line("", `lim<sub><i>x</i>→${aH}</sub> = ${res}`, true);
    el.innerHTML = card("análisis · límite", `<div class="cas">${H}</div>`);
  } },
  { id: "domain", test: q => {
    const t = q.trim().replace(/[¿?]/g, "").replace(/−/g, "-").replace(/√/g, "sqrt").replace(/\s+/g, "");
    const m = t.match(/^(?:dominio(?:de)?(?:lafunci[oó]n)?|domain(?:of)?)(?:f\(x\)=|y=)?(.+)$/i); if (!m) return null;
    let f = m[1], kind, inner;
    if ((inner = f.match(/^sqrt\((.+)\)$/i))) { kind = "sqrt"; f = inner[1]; }
    else if ((inner = f.match(/^(?:ln|log)\((.+)\)$/i))) { kind = "log"; f = inner[1]; }
    else kind = "frac";
    let P, Q;
    if (kind === "frac") { let d = 0, at = -1; for (let i = 0; i < f.length; i++) { const c = f[i]; if (c === "(") d++; else if (c === ")") d--; else if (c === "/" && d === 0) at = i; }
      const strip = x => x.startsWith("(") && x.endsWith(")") ? x.slice(1, -1) : x;
      if (at < 0) { P = polyParse(strip(f)); if (!P) return null; kind = "poly"; } else { Q = polyParse(strip(f.slice(at + 1))); if (!Q) return null; kind = "frac"; } }
    else { P = polyParse(f); if (!P) return null; }
    return { kind, P, Q, src: m[1] };
  }, run: (m, el) => {
    const { rH, frac, R } = CAS, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const pH = c => { const d = c.length - 1; let s = ""; c.forEach((k, i) => { if (!k[0]) return; const e = d - i, ng = k[0] < 0, ab = [Math.abs(k[0]), k[1]], co = (ab[0] === ab[1] && e > 0) ? "" : rH(ab); s += (s ? (ng ? " − " : " + ") : (ng ? "−" : "")) + co + (e > 0 ? "<i>x</i>" + (e > 1 ? "<sup>" + e + "</sup>" : "") : ""); }); return s || "0"; };
    const pv = (c, x) => c.reduce((s, k) => s * x + k[0] / k[1], 0), nf = v => fmt(Math.round(v * 1e4) / 1e4).replace("-", "−");
    // raíces reales: exactas si son racionales; si no, aproximadas
    const roots = c => { const out = []; for (let v = -1000; v < 1000; v += 0.01) { const a = pv(c, v), b2 = pv(c, v + 0.01); if (Math.abs(a) < 1e-12) out.push(v); else if (a * b2 < 0) { let lo = v, hi = v + 0.01; for (let i = 0; i < 60; i++) { const md = (lo + hi) / 2; if (pv(c, lo) * pv(c, md) <= 0) hi = md; else lo = md; } out.push((lo + hi) / 2); } }
      return out.filter((x, i, A) => i === 0 || Math.abs(x - A[i - 1]) > 1e-6).map(x => { for (let q = 1; q <= 12; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < 1e-7) return { v: p / q, h: rH(R(p, q)) }; } return { v: x, h: "≈ " + nf(x) }; }); };
    let H = "", dom = "";
    if (m.kind === "poly") { H = line("", `<i>f</i>(<i>x</i>) = ${pH(m.P)} es un polinomio: existe para cualquier número`); dom = "ℝ"; }
    else if (m.kind === "frac") {
      const rs = roots(m.Q); H = hd("no se puede dividir entre 0: se quitan los valores que anulan el denominador") + line("", `${pH(m.Q)} = 0 → ${rs.length ? rs.map(r => "<i>x</i> = " + r.h).join(", ") : "no tiene soluciones reales"}`);
      dom = rs.length ? `ℝ − {${rs.map(r => r.h).join(", ")}}` : "ℝ";
    } else {
      const strict = m.kind === "log", rs = roots(m.P);
      H = hd(strict ? "el logaritmo solo existe para números positivos" : "la raíz cuadrada solo existe si lo de dentro no es negativo") + line("", `${pH(m.P)} ${strict ? "&gt;" : "≥"} 0`);
      if (rs.length) H += line("raíces:", rs.map(r => "<i>x</i> = " + r.h).join(", "));
      // signo en cada tramo
      const pts = [-Infinity, ...rs.map(r => r.v), Infinity], parts = [];
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b2 = pts[i + 1], t = a === -Infinity ? (b2 === Infinity ? 0 : b2 - 1) : b2 === Infinity ? a + 1 : (a + b2) / 2, pos = pv(m.P, t) > 0; parts.push({ a: i ? rs[i - 1] : null, b: i < rs.length ? rs[i] : null, pos }); }
      H += hd("signo en cada tramo") + `<table class="fst sgt"><tr><th></th>${parts.map(p => `<th>(${p.a ? p.a.h : "−∞"}, ${p.b ? p.b.h : "+∞"})</th>`).join("")}</tr><tr><td>${pH(m.P)}</td>${parts.map(p => `<td>${p.pos ? "+" : "−"}</td>`).join("")}</tr></table>`;
      // tramos positivos, unidos si se tocan en una raíz incluida (√: ≥ 0)
      const segs = []; parts.forEach(p => { if (!p.pos) return; const last = segs[segs.length - 1]; if (last && last.b && p.a && last.b === p.a && !strict) last.b = p.b; else segs.push({ a: p.a, b: p.b }); });
      const iv = segs.map(sg => `${sg.a ? (strict ? "(" : "[") + sg.a.h : "(−∞"}, ${sg.b ? sg.b.h + (strict ? ")" : "]") : "+∞)"}`);
      // raíces sueltas (que tocan 0 sin cambiar de signo) en el caso de la raíz cuadrada
      if (!strict) for (let i = 0; i < rs.length; i++) if (!parts[i].pos && !parts[i + 1].pos) iv.push(`{${rs[i].h}}`);
      dom = iv.length ? iv.join(" ∪ ") : "∅ (no existe para ningún número real)";
      if (iv.length === 1 && iv[0] === "(−∞, +∞)") dom = "ℝ";
      else if (strict && segs.length > 1 && !segs[0].a && !segs[segs.length - 1].b && segs.every((sg, i) => i === 0 || segs[i - 1].b === sg.a)) dom = `ℝ − {${segs.slice(1).map(sg => sg.a.h).join(", ")}}`;
    }
    H += hd("dominio") + line("", `Dom <i>f</i> = ${dom}`, true);
    el.innerHTML = card("análisis · dominio de una función", `<div class="cas">${H}</div>`);
  } },
  { id: "rcolor", test: q => {
    const t = norm(q.trim().replace(/[¿?]/g, "")), COL = ["negro", "marron", "rojo", "naranja", "amarillo", "verde", "azul", "violeta", "gris", "blanco"], EN = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"];
    const word = w => { let i = COL.indexOf(w); if (i < 0) i = EN.indexOf(w); if (i < 0 && w === "morado") i = 7; if (i < 0 && w === "gray") i = 8; if (w === "dorado" || w === "oro" || w === "gold") return "gold"; if (w === "plateado" || w === "plata" || w === "silver") return "silver"; return i < 0 ? null : i; };
    let m = t.match(/^(?:codigo de colores(?: de (?:la )?resistencia)?|colores(?: de (?:la |una )?resistencia)?|resistencia|resistor(?: color(?:s| code)?)?|color code)\s+(.+)$/);
    if (m) {
      const ws = m[1].split(/\s+/).filter(w => !/^(y|and|,)$/.test(w)), cs = ws.map(word);
      if (cs.length >= 3 && cs.length <= 5 && cs.every(c => c !== null)) return { mode: "col", cs };
      const rv = q.trim().toLowerCase().match(/([\d.,]+)\s*(k|m)?\s*(?:ohm(?:ios|s)?|ω)?\s*$/i), v = rv && /^(?:c[oó]digo de colores(?: de (?:la )?resistencia)?|colores(?: de (?:la |una )?resistencia)?|resistencia|resistor(?: color(?:s| code)?)?|color code)\s+[\d.,]+\s*(k|m)?\s*(ohm(ios|s)?|ω)?$/i.test(q.trim()) ? rv : null; if (v) { const n = +v[1].replace(",", ".") * (v[2] === "k" ? 1e3 : v[2] === "m" ? 1e6 : 1); if (n >= 1 && n < 1e10) return { mode: "val", n }; }
    }
    m = t.match(/^(?:que )?(?:resistencia|resistor)(?: necesito)? (?:para (?:un )?led|led)\s*(.*)$/) || t.match(/^led resistor\s*(.*)$/); if (m) { const nums = (m[1].match(/[\d.,]+\s*(?:v|ma|a)\b/gi) || []); return { mode: "led", nums }; }
    m = t.match(/^([\d.,]+)\s*(k|m)?\s*(?:ohm(?:ios|s)?|Ω)\s+(?:colores|color code|en colores|codigo de colores)$/i); if (m) { const n = +m[1].replace(",", ".") * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1); return { mode: "val", n }; }
    return null;
  }, run: (m, el) => {
    const COL = ["negro", "marrón", "rojo", "naranja", "amarillo", "verde", "azul", "violeta", "gris", "blanco"], HEX = ["#111", "#6b3d1e", "#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#2e6fd6", "#8e44ad", "#8a8a8a", "#f2f2f2"];
    const ohm = v => v >= 1e6 ? fmt(v / 1e6) + " MΩ" : v >= 1e3 ? fmt(v / 1e3) + " kΩ" : fmt(v) + " Ω";
    const band = (c, lbl) => `<div class="rb"><i style="background:${c === "gold" ? "#c9a640" : c === "silver" ? "#b8b8b8" : HEX[c]}"></i><span>${lbl}</span></div>`;
    const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
    const toBands = n => { const e = Math.floor(Math.log10(n)) - 1, d = Math.round(n / 10 ** e); const dd = d >= 100 ? [Math.floor(d / 100), Math.floor(d / 10) % 10, e + 1] : [Math.floor(d / 10), d % 10, e]; return dd; };
    let H = "";
    if (m.mode === "col") {
      const cs = m.cs, nd = cs.length === 5 ? 3 : 2, dig = cs.slice(0, nd), mult = cs[nd], tol = cs[nd + 1];
      if (dig.some(c => typeof c !== "number") || mult === undefined) { el.innerHTML = card("electrónica · código de colores", `<div class="sm">Las primeras bandas tienen que ser colores de cifra (negro a blanco).</div>`); return; }
      const mv = mult === "gold" ? 0.1 : mult === "silver" ? 0.01 : 10 ** mult, val = +dig.join("") * mv, tv = tol === undefined ? "±20 %" : { 1: "±1 %", 2: "±2 %", 5: "±0,5 %", 6: "±0,25 %", 7: "±0,1 %", gold: "±5 %", silver: "±10 %" }[tol] || "";
      H = `<div class="rbs">${cs.map((c, i) => band(c, i < nd ? "cifra " + (i + 1) : i === nd ? "multiplicador" : "tolerancia")).join("")}</div>` + `<div class="cas"><div class="cl"><span></span><b>${dig.join("")} × ${mult === "gold" ? "0,1" : mult === "silver" ? "0,01" : fmt(10 ** mult)} = </b></div><div class="cl cbig"><span></span><b>${ohm(val)} ${tv}</b></div></div>`;
    } else if (m.mode === "val") {
      const [a, b2, e] = toBands(m.n); const ok = e >= -2 && e <= 9;
      H = ok ? `<div class="rbs">${band(a, "cifra 1 · " + COL[a])}${band(b2, "cifra 2 · " + COL[b2])}${band(e < 0 ? (e === -1 ? "gold" : "silver") : e, "multiplicador · " + (e < 0 ? (e === -1 ? "dorado" : "plateado") : COL[e]))}${band("gold", "tolerancia · dorado (±5 %)")}</div><div class="cas"><div class="cl cbig"><span></span><b>${ohm(m.n)} = ${COL[a]}, ${COL[b2]}, ${e < 0 ? (e === -1 ? "dorado" : "plateado") : COL[e]}</b></div></div>` : `<div class="sm">Ese valor no cabe en el código de 4 bandas.</div>`;
      const isE12 = E12.some(x => Math.abs(m.n / 10 ** Math.floor(Math.log10(m.n)) - x) < 1e-9); if (!isE12) { const base = 10 ** Math.floor(Math.log10(m.n)), near = E12.map(x => x * base).concat([10 * base]).sort((x, y) => Math.abs(x - m.n) - Math.abs(y - m.n))[0]; H += `<div class="sm">No es un valor comercial de la serie E12; el más cercano es ${ohm(near)}.</div>`; }
    } else {
      const vals = { vs: 5, vf: 2, i: 20 }; const vs = m.nums.filter(x => /v$/i.test(x)).map(x => +x.replace(/[^\d.,]/g, "").replace(",", ".")), ia = m.nums.find(x => /ma$/i.test(x)), aa = m.nums.find(x => /\da$/i.test(x));
      if (vs[0]) vals.vs = vs[0]; if (vs[1]) vals.vf = vs[1]; if (ia) vals.i = +ia.replace(/[^\d.,]/g, "").replace(",", "."); else if (aa) vals.i = +aa.replace(/[^\d.,]/g, "").replace(",", ".") * 1000;
      H = `<div class="sv" style="grid-template-columns:repeat(3,1fr)"><label><b>V<sub>s</sub></b><span>tensión de la fuente</span><input data-k="vs" value="${String(vals.vs).replace(".", ",")}"><i>V</i></label><label><b>V<sub>f</sub></b><span>caída del LED (rojo ≈ 2 V, azul/blanco ≈ 3 V)</span><input data-k="vf" value="${String(vals.vf).replace(".", ",")}"><i>V</i></label><label><b>I</b><span>corriente del LED</span><input data-k="i" value="${String(vals.i).replace(".", ",")}"><i>mA</i></label></div><div class="cas ledo" style="margin-top:10px"></div>`;
    }
    el.innerHTML = card(m.mode === "led" ? "electrónica · resistencia para un LED" : "electrónica · código de colores de resistencias", H);
    if (m.mode === "led") {
      const calc = () => { const v = k => +($(`[data-k=${k}]`, el).value.replace(",", ".")) || 0, vs = v("vs"), vf = v("vf"), i = v("i") / 1000, o = $(".ledo", el);
        if (!(vs > vf) || !(i > 0)) { o.innerHTML = `<div class="sm">La fuente tiene que dar más tensión que la que cae en el LED.</div>`; return; }
        const r = (vs - vf) / i, base = 10 ** Math.floor(Math.log10(r)), up = E12.map(x => x * base).concat([10 * base]).find(x => x >= r - 1e-9), p = (vs - vf) * i;
        o.innerHTML = `<div class="cl"><span><i>R</i> = ${CAS.frac("<i>V</i><sub>s</sub> − <i>V</i><sub>f</sub>", "<i>I</i>")} =</span><b>${CAS.frac(fmt(vs) + " − " + fmt(vf), fmt(i))} = ${ohm(r)}</b></div><div class="cl cbig"><span>valor comercial (E12, el siguiente hacia arriba):</span><b>${ohm(up)}</b></div><div class="cl"><span>potencia en la resistencia:</span><b>${fmt(Math.round(p * 1000))} mW${p > 0.25 ? " (más de ¼ W: usa una de ½ W)" : " (vale una de ¼ W)"}</b></div>`; };
      el.oninput = calc; calc();
    }
  } },
  { id: "poker", test: q => {
    const PK = window.POKER; if (!PK) return null; const t = q.trim().replace(/[¿?]/g, "");
    let m = t.match(/^(?:outs?|p[oó]ker outs?|probabilidad con|cu[aá]ntas? posibilidades con)\s+(\d{1,2})(?:\s*outs)?$/i) || t.match(/^(\d{1,2})\s+outs$/i);
    if (m) { const n = +m[1]; return n >= 1 && n <= 20 ? { outs: n } : null; }
    m = t.match(/^(?:equity|p[oó]ker|probabilidad(?: de)?|odds)?\s*(.+?)\s+(?:vs\.?|contra|versus)\s+(.+?)(?:\s+(?:vs\.?|contra|versus)\s+(.+?))?(?:\s+(?:vs\.?|contra|versus)\s+(.+?))?(?:\s+(?:board|mesa|flop|en la mesa|con)\s*:?\s*(.+))?$/i);
    if (!m) return null; const hs = [m[1], m[2], m[3], m[4]].filter(Boolean).map(PK.hand); if (hs.some(h => !h)) return null;
    let board = []; if (m[5]) { board = (m[5].replace(/10/g, "T").match(/[2-9TJQKA][shdc♠♥♦♣]/gi) || []).map(PK.card); if (board.some(c => c == null) || board.length > 5 || board.length === 0) return null; }
    return { hs, board, raw: [m[1], m[2], m[3], m[4]].filter(Boolean) };
  }, run: async (m, el) => {
    const PK = window.POKER, f1 = v => fmt(Math.round(v * 10) / 10);
    if (m.outs) {
      const n = m.outs, t = n / 47 * 100, r = n / 46 * 100, both = (1 - (47 - n) / 47 * (46 - n) / 46) * 100;
      el.innerHTML = card("póker · outs", `<div class="cas"><div class="cl"><span>con ${n} outs en el flop, ligar en el turn:</span><b>${CAS.frac(n, 47)} = ${f1(t)} %</b></div><div class="cl"><span>en el river (desde el turn):</span><b>${CAS.frac(n, 46)} = ${f1(r)} %</b></div><div class="cl cbig"><span>en el turn o en el river:</span><b>1 − ${CAS.frac(47 - n, 47)} · ${CAS.frac(46 - n, 46)} = ${f1(both)} %</b></div><div class="cl"><span>regla del 4 y el 2:</span><b>${n} × 4 = ${n * 4} % (dos cartas) · ${n} × 2 = ${n * 2} % (una carta)</b></div></div>
        <div class="sm" style="margin-top:6px">Ejemplos: proyecto de color 9 outs, escalera abierta 8, escalera de dentro (gutshot) 4, dos overcards 6.</div>`);
      return;
    }
    const used = new Set(m.board); for (const h of m.hs) if (h.combos.length === 1) for (const c of h.combos[0]) { if (used.has(c)) { el.innerHTML = card("póker · equity", `<div class="sm">Hay una carta repetida entre las manos y la mesa.</div>`); return; } used.add(c); }
    el.innerHTML = card("póker · equity (Texas Hold'em)", `<div class="sm">calculando…</div>`);
    await new Promise(r => setTimeout(r, 20));
    const res = PK.equity(m.hs, m.board, 60000), N = res.done;
    if (!N) { el.innerHTML = card("póker · equity", `<div class="sm">Esas manos no pueden darse a la vez (comparten cartas).</div>`); return; }
    const eq = m.hs.map((h, i) => (res.win[i] + res.tie[i]) / N * 100), col = ["#c9bfa6", "#7f8a9a", "#a9787d", "#8aa08a"];
    const bar = `<div class="fdbar" style="height:12px;margin:10px 0">${eq.map((e, i) => `<i style="width:${e}%;background:${col[i]}"></i>`).join("")}</div>`;
    const rows = m.hs.map((h, i) => `<div class="pkr"><i style="background:${col[i]}"></i><b>${esc(h.label)}</b><span>${f1(eq[i])} %</span><em>gana ${f1(res.win[i] / N * 100)} % · empata ${f1(res.tieN[i] / N * 100)} %</em></div>`).join("");
    const cats = res.cats.map((c, i) => [PK.CAT[i], c / N * 100]).filter(x => x[1] >= 0.05).reverse();
    el.innerHTML = card("póker · equity (Texas Hold'em)", `${m.board.length ? `<div class="sm" style="margin:0 0 6px">mesa: <b style="font:500 16px var(--mono);color:var(--txt)">${m.board.map(PK.name).join(" ")}</b></div>` : `<div class="sm" style="margin:0 0 6px">antes del flop, todo por salir</div>`}${bar}${rows}
      <details style="margin-top:10px"><summary class="sm" style="cursor:pointer">con qué jugada acaba ${esc(m.hs[0].label)}</summary><div class="pkc">${cats.map(([n, p]) => `<div><span>${esc(n)}</span><b>${f1(p)} %</b></div>`).join("")}</div></details>
      <div class="sm" style="margin-top:8px">${fmt(N)} repartos al azar de las cartas que faltan${m.hs.some(h => h.combos.length > 1) ? "; los rangos (AKs, QQ…) se reparten entre todas sus combinaciones posibles" : ""}.</div>`);
  } },
  { id: "idioms", test: q => {
    const I = window.IDIOMS; if (!I) return null; const t = q.trim().toLowerCase().replace(/[¿?'’]/g, "").replace(/\s+/g, " ");
    if (/^(english idioms|idioms|idioms in english|expresiones (idiom[aá]ticas )?en ingl[eé]s|modismos en ingl[eé]s|idioms (b2|c1|c2|cpe|advanced|proficiency))$/.test(t)) return { i: -1 };
    const m = t.match(/^(?:what does |que significa |significado de |meaning of )?(.+?)(?: mean| meaning| significado| idiom| en espa[nñ]ol)?$/);
    if (!m || !/(mean|significa|significado|idiom|español|espanol)/.test(t)) return null;
    const i = I.findIndex(x => x.v.replace(/['’]/g, "") === m[1]); return i >= 0 ? { i } : null;
  }, run: (m, el) => {
    const I = window.IDIOMS, row = (x, big) => `<div class="egl${big ? " big1" : ""}"><b>${esc(x.v)}</b><span>${esc(x.es)}</span><p><i>${esc(x.ex)}</i></p></div>`;
    el.innerHTML = card("inglés · idioms", `${m.i >= 0 ? row(I[m.i], true) : ""}<div class="row" style="margin-top:${m.i >= 0 ? 12 : 0}px;gap:8px"><input class="ids" placeholder="busca en inglés o en español: moon, ojo de la cara…" spellcheck="false" style="flex:1;min-width:180px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><button class="copy idq">repasar (test)</button></div><div class="idl" style="margin-top:6px${m.i >= 0 ? ";display:none" : ""}"></div>`);
    const list = $(".idl", el), s = $(".ids", el);
    const paint = () => { const t = norm(s.value.trim()); const L = I.filter(x => !t || norm(x.v + " " + x.es).includes(t)); list.innerHTML = `<div class="sm" style="margin:6px 0">${L.length} de ${I.length}</div>` + L.map(x => row(x)).join(""); };
    s.oninput = () => { list.style.display = ""; paint(); }; paint();
    $(".idq", el).onclick = () => {
      list.style.display = ""; let ok = 0, n = 0;
      const next = () => {
        const pick = [...I].sort(() => Math.random() - .5).slice(0, 4), ans = pick[0], opts = [...pick].sort(() => Math.random() - .5);
        list.innerHTML = `<div style="padding:10px 0"><div class="sm" style="margin:0 0 6px">¿Qué idiom significa…?</div><div style="font:18px/1.5 var(--serif);color:var(--txt)">${esc(ans.es)}</div></div><div class="egopts">${opts.map(o => `<button class="copy" data-t="${esc(o.v)}">${esc(o.v)}</button>`).join("")}</div><div class="sm idr" style="min-height:20px;margin-top:8px"></div><div class="sm">llevas ${ok} de ${n}</div>`;
        $$(".egopts button", list).forEach(bt => bt.onclick = () => { n++; const good = bt.dataset.t === ans.v; if (good) ok++; $$(".egopts button", list).forEach(x => { x.disabled = true; if (x.dataset.t === ans.v) x.classList.add("on"); }); $(".idr", list).innerHTML = (good ? "✓ " : "✗ era ") + `<b>${esc(ans.v)}</b> · <i>${esc(ans.ex)}</i>`; setTimeout(next, good ? 1100 : 2600); });
      };
      next();
    };
  } },
  { id: "stoic", test: q => {
    const t = norm(q.trim().replace(/[¿?]/g, "")); if (!window.STOIC) return null;
    const m = t.match(/^(?:una )?(?:frase|cita|reflexion|quote)(?:s)?(?: del dia)? (?:estoica|estoicas|del estoicismo|de marco aurelio|de seneca|de epicteto|stoic)$|^(?:stoic quote|estoicismo frase|frase estoica del dia)$/);
    if (!m) return null; const who = /marco aurelio/.test(t) ? "Marco Aurelio" : /seneca/.test(t) ? "Séneca" : /epicteto/.test(t) ? "Epicteto" : "";
    return { who };
  }, run: (m, el) => {
    const L = window.STOIC.filter(x => !m.who || x[1] === m.who);
    const show = () => { const [txt, who, src] = L[Math.floor(Math.random() * L.length)];
      el.innerHTML = card("estoicismo", `<blockquote style="margin:4px 0 0;font:italic 22px/1.45 var(--serif);color:var(--txt)">«${esc(txt)}»</blockquote><div class="sm" style="margin-top:8px">— ${esc(who)}, <i>${esc(src)}</i></div><div class="row"><button class="copy sto">otra</button><button class="copy stc">copiar</button></div><div class="sm" style="margin-top:4px">Traducción propia del texto clásico.</div>`);
      $(".sto", el).onclick = show; $(".stc", el).onclick = () => copyText(`«${txt}» — ${who}, ${src}`); };
    show();
  } },
  { id: "ineqfrac", test: q => {
    const t = q.trim().replace(/^(resolver|resuelve|solve|inecuaci[oó]n)\s*:?\s*/i, "").replace(/\s+/g, "").replace(/−/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=");
    const m = t.match(/^(.+?)(<=|>=|<|>)0$/); if (!m) return null;
    let d = 0, at = -1; const s = m[1]; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") d++; else if (c === ")") d--; else if (c === "/" && d === 0) { if (at >= 0) return null; at = i; } }
    if (at < 0) return null; const strip = x => x.startsWith("(") && x.endsWith(")") ? x.slice(1, -1) : x;
    const N = polyParse(strip(s.slice(0, at))) || (/^-?\d+$/.test(strip(s.slice(0, at))) ? [CAS.fromDec(strip(s.slice(0, at)))] : null), D = polyParse(strip(s.slice(at + 1)));
    return N && D ? { N, D, op: m[2] } : null;
  }, run: (m, el) => {
    const { rH, R } = CAS, pv = (c, x) => c.reduce((s, k) => s * x + k[0] / k[1], 0), nf = v => fmt(Math.round(v * 1e4) / 1e4).replace("-", "−");
    const pH = c => { const d = c.length - 1; let s = ""; c.forEach((k, i) => { if (!k[0]) return; const e = d - i, ng = k[0] < 0, ab = [Math.abs(k[0]), k[1]], co = (ab[0] === ab[1] && e > 0) ? "" : rH(ab); s += (s ? (ng ? " − " : " + ") : (ng ? "−" : "")) + co + (e > 0 ? "<i>x</i>" + (e > 1 ? "<sup>" + e + "</sup>" : "") : ""); }); return s || "0"; };
    const roots = c => { if (c.length < 2) return []; const out = []; for (let v = -1000; v < 1000; v += 0.01) { const a = pv(c, v), b2 = pv(c, v + 0.01); if (Math.abs(a) < 1e-12) out.push(v); else if (a * b2 < 0) { let lo = v, hi = v + 0.01; for (let i = 0; i < 60; i++) { const md = (lo + hi) / 2; if (pv(c, lo) * pv(c, md) <= 0) hi = md; else lo = md; } out.push((lo + hi) / 2); } }
      return out.filter((x, i, A) => i === 0 || Math.abs(x - A[i - 1]) > 1e-6).map(x => { for (let q = 1; q <= 12; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < 1e-7) return { v: p / q, h: rH(R(p, q)) }; } return { v: x, h: "≈ " + nf(x) }; }); };
    const rn = roots(m.N).map(r => ({ ...r, z: "N" })), rd = roots(m.D).map(r => ({ ...r, z: "D" }));
    const all = [...rn, ...rd].sort((a, b) => a.v - b.v).filter((r, i, A) => i === 0 || Math.abs(r.v - A[i - 1].v) > 1e-9 || (A[i - 1].z = "ND", false));
    const pts = [-Infinity, ...all.map(r => r.v), Infinity], seg = [];
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b2 = pts[i + 1], t = a === -Infinity ? (b2 === Infinity ? 0 : b2 - 1) : b2 === Infinity ? a + 1 : (a + b2) / 2, sn = Math.sign(pv(m.N, t)), sd = Math.sign(pv(m.D, t)); seg.push({ a: i ? all[i - 1] : null, b: i < all.length ? all[i] : null, sn, sd, sq: sn * sd }); }
    const want = m.op[0] === ">" ? 1 : -1, eq = m.op.length === 2;
    const sym = s => s > 0 ? "+" : s < 0 ? "−" : "0";
    const head = seg.map(s => `${s.a ? s.a.h : "−∞"}, ${s.b ? s.b.h : "+∞"}`);
    const tbl = `<table class="fst sgt"><tr><th></th>${head.map(h => `<th>(${h})</th>`).join("")}</tr><tr><td>${pH(m.N)}</td>${seg.map(s => `<td>${sym(s.sn)}</td>`).join("")}</tr><tr><td>${pH(m.D)}</td>${seg.map(s => `<td>${sym(s.sd)}</td>`).join("")}</tr><tr><td><b>cociente</b></td>${seg.map(s => `<td><b>${sym(s.sq)}</b></td>`).join("")}</tr></table>`;
    // intervalos solución; los ceros del numerador entran si es ≤ / ≥ y no anulan el denominador
    const iv = []; seg.forEach(s => { if (s.sq === want) { const closA = eq && s.a && s.a.z === "N", closB = eq && s.b && s.b.z === "N"; iv.push({ a: s.a, b: s.b, ca: closA, cb: closB }); } });
    const merged = []; iv.forEach(x => { const last = merged[merged.length - 1]; if (last && last.b && x.a && last.b === x.a && last.cb && x.ca) { last.b = x.b; last.cb = x.cb; } else merged.push({ ...x }); });
    let parts = merged.map(x => `${x.a ? (x.ca ? "[" : "(") + x.a.h : "(−∞"}, ${x.b ? x.b.h + (x.cb ? "]" : ")") : "+∞)"}`);
    if (eq) all.filter(r => r.z === "N" && !merged.some(x => x.a === r || x.b === r)).forEach(r => parts.push(`{${r.h}}`));
    const line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const opH = { "<": "&lt;", "<=": "≤", ">": "&gt;", ">=": "≥" }[m.op];
    let H = line("", `${CAS.frac(pH(m.N), pH(m.D))} ${opH} 0`) + hd("puntos clave: ceros del numerador y del denominador") + line("", [rn.length ? "numerador: " + rn.map(r => "<i>x</i> = " + r.h).join(", ") : "el numerador no se anula", rd.length ? "denominador: " + rd.map(r => "<i>x</i> = " + r.h + " (nunca entra)").join(", ") : "el denominador no se anula"].join(" · "))
      + hd("tabla de signos") + tbl + hd("solución (" + (want > 0 ? "positivo" : "negativo") + (eq ? " o cero" : "") + ")") + line("", parts.length ? parts.join(" ∪ ") : "no tiene solución", true);
    el.innerHTML = card("álgebra · inecuación racional", `<div class="cas">${H}</div>`);
  } },
  { id: "fstudy", test: q => {
    const t = q.trim().replace(/[¿?]/g, "").replace(/−/g, "-");
    const m = t.match(/^(?:estudio(?: de la funci[oó]n)?|estudiar(?: la funci[oó]n)?|monoton[ií]a(?: y extremos)?|crecimiento y decrecimiento|intervalos de crecimiento(?: y decrecimiento)?|m[aá]ximos y m[ií]nimos|extremos(?: relativos)?|puntos cr[ií]ticos|puntos de inflexi[oó]n|curvatura|concavidad|stationary points|turning points|maxima and minima)\s+(?:de\s+|of\s+)?(?:la funci[oó]n\s+)?(?:f\(x\)\s*=\s*|y\s*=\s*)?(.+)$/i);
    if (!m) return null; const c = polyParse(m[1]); if (!c || c.length < 3 || c.length > 6) return null;
    return { c };
  }, run: (m, el) => {
    const { rH, R, rMul } = CAS, c = m.c, deg = c.length - 1;
    const der = p => p.slice(0, -1).map((k, i) => rMul(k, [p.length - 1 - i, 1]));
    const pv = (p, x) => p.reduce((s, k) => s * x + k[0] / k[1], 0), nf = v => fmt(Math.round(v * 1e4) / 1e4).replace("-", "−");
    const pH = p => { const d = p.length - 1; let s = ""; p.forEach((k, i) => { if (!k[0]) return; const e = d - i, ng = k[0] < 0, ab = [Math.abs(k[0]), k[1]], co = (ab[0] === ab[1] && e > 0) ? "" : rH(ab); s += (s ? (ng ? " − " : " + ") : (ng ? "−" : "")) + co + (e > 0 ? "<i>x</i>" + (e > 1 ? "<sup>" + e + "</sup>" : "") : ""); }); return s || "0"; };
    const roots = p => { if (p.length < 2) return []; const out = []; for (let v = -1000; v < 1000; v += 0.01) { const a = pv(p, v), b2 = pv(p, v + 0.01); if (Math.abs(a) < 1e-10) out.push(v); else if (a * b2 < 0) { let lo = v, hi = v + 0.01; for (let i = 0; i < 60; i++) { const md = (lo + hi) / 2; if (pv(p, lo) * pv(p, md) <= 0) hi = md; else lo = md; } out.push((lo + hi) / 2); } }
      return out.filter((x, i, A) => i === 0 || Math.abs(x - A[i - 1]) > 1e-6).map(x => { for (let q = 1; q <= 12; q++) { const pp = Math.round(x * q); if (Math.abs(pp / q - x) < 1e-7) return { v: pp / q, h: rH(R(pp, q)) }; } return { v: x, h: "≈ " + nf(x) }; }); };
    const valH = x => { for (let q = 1; q <= 60; q++) { const pp = Math.round(x * q); if (Math.abs(pp / q - x) < 1e-7) return rH(R(pp, q)); } return nf(x); };
    const d1 = der(c), d2 = der(d1), cr = roots(d1), ip = roots(d2);
    const line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const tramos = (p, rs) => { const pts = [-Infinity, ...rs.map(r => r.v), Infinity], out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b2 = pts[i + 1], t = a === -Infinity ? (b2 === Infinity ? 0 : b2 - 1) : b2 === Infinity ? a + 1 : (a + b2) / 2; out.push({ a: i ? rs[i - 1] : null, b: i < rs.length ? rs[i] : null, s: Math.sign(pv(p, t)) }); } return out; };
    const iv = t => `(${t.a ? t.a.h : "−∞"}, ${t.b ? t.b.h : "+∞"})`;
    let H = line("", `<i>f</i>(<i>x</i>) = ${pH(c)}`) + hd("derivada") + line("", `<i>f</i> ′(<i>x</i>) = ${pH(d1)}`);
    H += hd("puntos críticos: <i>f</i> ′(<i>x</i>) = 0") + line("", cr.length ? cr.map(r => `<i>x</i> = ${r.h}`).join(", ") : "no hay (la derivada no se anula)");
    const T1 = tramos(d1, cr);
    H += hd("signo de <i>f</i> ′ → crece o decrece") + `<table class="fst sgt"><tr><th></th>${T1.map(t => `<th>${iv(t)}</th>`).join("")}</tr><tr><td><i>f</i> ′</td>${T1.map(t => `<td>${t.s > 0 ? "+" : t.s < 0 ? "−" : "0"}</td>`).join("")}</tr><tr><td><i>f</i></td>${T1.map(t => `<td>${t.s > 0 ? "↗ crece" : t.s < 0 ? "↘ decrece" : "—"}</td>`).join("")}</tr></table>`;
    const up = T1.filter(t => t.s > 0).map(iv), dn = T1.filter(t => t.s < 0).map(iv);
    if (up.length) H += line("crece en:", up.join(" ∪ ")); if (dn.length) H += line("decrece en:", dn.join(" ∪ "));
    const ext = []; cr.forEach((r, i) => { const L = T1[i].s, Rr = T1[i + 1].s; if (L > 0 && Rr < 0) ext.push(["máximo relativo", r]); else if (L < 0 && Rr > 0) ext.push(["mínimo relativo", r]); else ext.push(["punto de inflexión con tangente horizontal (no es extremo)", r]); });
    if (ext.length) H += hd("extremos") + ext.map(([k, r]) => line(k + ":", `(${r.h}, ${valH(pv(c, r.v))})`, true)).join("");
    if (d2.length >= 2) {
      const T2 = tramos(d2, ip);
      H += hd("segunda derivada → curvatura") + line("", `<i>f</i> ″(<i>x</i>) = ${pH(d2)}`) + (T2.length > 1 ? line("cóncava hacia arriba (∪) en:", T2.filter(t => t.s > 0).map(iv).join(" ∪ ") || "—") + line("cóncava hacia abajo (∩) en:", T2.filter(t => t.s < 0).map(iv).join(" ∪ ") || "—") : line("", T2[0].s > 0 ? "siempre cóncava hacia arriba (∪)" : "siempre cóncava hacia abajo (∩)"));
      const infl = ip.filter((r, i) => T2[i].s !== T2[i + 1].s); if (infl.length) H += line("puntos de inflexión:", infl.map(r => `(${r.h}, ${valH(pv(c, r.v))})`).join(", "));
    }
    const plotS = c.map((k, i) => { const e = deg - i, v = k[0] / k[1]; if (!v) return ""; return (v < 0 ? "-" : "+") + Math.abs(v) + (e ? "*x" + (e > 1 ? "^" + e : "") : ""); }).join("").replace(/^\+/, "");
    el.innerHTML = card("análisis · estudio de la función", `<div class="cas">${H}</div><div class="row"><a class="copy" data-q="gráfica de y = ${esc(plotS)}">ver la gráfica</a></div>`);
  } },
  { id: "comb", test: q => {
    const t = norm(q.trim().replace(/[¿?]/g, "")).replace(/\s+/g, " ");
    let m = t.match(/^(combinaciones|variaciones|permutaciones)( con repeticion| sin repeticion)? de (\d+)(?: elementos)?(?: tomad[oa]s? de (\d+) en \d+| de (\d+) en \d+| tomad[oa]s? (\d+) a \d+)?$/);
    if (m) { const kind = m[1], rep = /con/.test(m[2] || ""), n = +m[3], k = +(m[4] || m[5] || m[6] || (kind === "permutaciones" ? m[3] : NaN)); return isFinite(k) && n <= 170 && k <= 170 ? { kind, rep, n, k } : null; }
    m = t.match(/^(?:ncr|combinatorio|numero combinatorio|c)\s*\(?\s*(\d+)\s*(?:,|\s|sobre)\s*(\d+)\s*\)?$/) || t.match(/^(\d+)\s*c\s*(\d+)$/) || t.match(/^(\d+) sobre (\d+)$/);
    if (m) return { kind: "combinaciones", rep: false, n: +m[1], k: +m[2] };
    m = t.match(/^(?:npr)\s*\(?\s*(\d+)\s*(?:,|\s)\s*(\d+)\s*\)?$/) || t.match(/^(\d+)\s*p\s*(\d+)$/);
    if (m) return { kind: "variaciones", rep: false, n: +m[1], k: +m[2] };
    return null;
  }, run: (m, el) => {
    const { n, k, rep, kind } = m, F = x => { let r = 1n; for (let i = 2n; i <= BigInt(x); i++) r *= i; return r; }, B = x => x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, fr = CAS.frac;
    let H = "", res, why = "";
    if (kind === "combinaciones" && !rep) { if (k > n) res = 0n; else res = F(n) / (F(k) * F(n - k)); H = line(`C<sub>${n},${k}</sub> = (${n} sobre ${k}) = ${fr(n + "!", k + "! · " + (n - k) + "!")} =`, B(res), true); why = "No importa el orden y no se repite: elegir un grupo."; }
    else if (kind === "combinaciones") { res = F(n + k - 1) / (F(k) * F(n - 1)); H = line(`CR<sub>${n},${k}</sub> = (${n + k - 1} sobre ${k}) = ${fr((n + k - 1) + "!", k + "! · " + (n - 1) + "!")} =`, B(res), true); why = "No importa el orden y se puede repetir."; }
    else if (kind === "variaciones" && !rep) { res = k > n ? 0n : F(n) / F(n - k); H = line(`V<sub>${n},${k}</sub> = ${fr(n + "!", (n - k) + "!")} = ${[...Array(Math.min(k, 8))].map((_, i) => n - i).join(" · ")}${k > 8 ? " · …" : ""} =`, B(res), true); why = "Importa el orden y no se repite."; }
    else if (kind === "variaciones") { res = BigInt(n) ** BigInt(k); H = line(`VR<sub>${n},${k}</sub> = ${n}<sup>${k}</sup> =`, B(res), true); why = "Importa el orden y se puede repetir."; }
    else { res = rep ? BigInt(n) ** BigInt(n) : F(n); H = line(`P<sub>${n}</sub> = ${n}! =`, B(res), true); why = "Se ordenan todos los elementos."; }
    el.innerHTML = card("combinatoria · " + kind + (rep ? " con repetición" : ""), `<div class="cas">${H}</div><div class="sm" style="margin-top:6px">${why} ¿Importa el orden? Variaciones o permutaciones. ¿No importa? Combinaciones.</div>`);
  } },
  { id: "exams", test: q => {
    const t = q.trim().replace(/[¿?]/g, "");
    if (/^(mis ex[aá]menes|ex[aá]menes|cuenta atr[aá]s (de |para )?(los )?ex[aá]menes|calendario de ex[aá]menes|pr[oó]ximos ex[aá]menes|my exams)$/i.test(t)) return {};
    const m = t.match(/^(?:a[ñn]adir|apuntar|apunta|nuevo|a[ñn]ade|guardar)\s+(?:un\s+)?examen\s+(?:de\s+)?(.+?)\s+(?:el\s+(?:d[ií]a\s+)?)?(\d{1,2})\s*(?:[\/\-.]|de\s+)\s*(\d{1,2}|[a-záéíóú]+)(?:\s*(?:[\/\-.]|de\s+)\s*(\d{2,4}))?$/i);
    if (!m) return null;
    const MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"], mo = /^\d+$/.test(m[3]) ? +m[3] : MES.findIndex(x => x.startsWith(m[3].toLowerCase().slice(0, 3))) + 1;
    if (!(mo >= 1 && mo <= 12)) return null; const now = new Date(); let y = m[4] ? +m[4] : now.getFullYear(); if (y < 100) y += 2000;
    let d = new Date(y, mo - 1, +m[2]); if (!m[4] && d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = new Date(y + 1, mo - 1, +m[2]);
    if (d.getMonth() !== mo - 1) return null;
    return { add: { name: m[1].trim(), date: d.getFullYear() + "-" + String(mo).padStart(2, "0") + "-" + String(+m[2]).padStart(2, "0") } };
  }, run: async (m, el) => {
    if (!API) throw new Error("sin almacenamiento");
    const load = async () => ((await API.get("settings")).exams || []).filter(x => x && x.date);
    const save = async L => API.set("settings", { exams: L.sort((a, b) => a.date.localeCompare(b.date)) });
    if (m.add) { const L = await load(); L.push(m.add); await save(L); }
    const days = s => { const [y, mo, d] = s.split("-").map(Number), t = new Date(y, mo - 1, d), n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((t - n) / 864e5); };
    const fd = s => { const [y, mo, d] = s.split("-").map(Number); return new Date(y, mo - 1, d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", year: y !== new Date().getFullYear() ? "numeric" : undefined }); };
    const paint = async () => {
      const L = await load(), up = L.filter(x => days(x.date) >= 0), past = L.filter(x => days(x.date) < 0);
      el.innerHTML = card("organizarte · exámenes", `${m.add ? `<div class="sm" style="margin:0 0 8px">Apuntado: <b>${esc(m.add.name)}</b>, ${esc(fd(m.add.date))}.</div>` : ""}
        <div class="exl">${up.length ? up.map(x => { const dd = days(x.date); return `<div class="exi"><b>${esc(x.name)}</b><span>${esc(fd(x.date))}</span><em class="${dd <= 3 ? "soon" : ""}">${dd === 0 ? "hoy" : dd === 1 ? "mañana" : "faltan " + dd + " días"}</em><button class="ib exd" data-k="${esc(x.name + "|" + x.date)}" title="Quitar">×</button></div>`; }).join("") : `<div class="sm">No tienes exámenes apuntados.</div>`}</div>
        <div class="row" style="gap:6px"><input class="exn" placeholder="asignatura" style="flex:1;min-width:140px"><input class="exdt" type="date" style="width:160px;color-scheme:dark"><button class="btn exa">Añadir</button></div>
        <div class="sm" style="margin-top:6px">Salen en la página de inicio con los días que faltan. También puedes escribir en la barra «añadir examen Física 15/01».${past.length ? ` <a class="exclr">Borrar los ${past.length} ya pasados</a>` : ""}</div>`);
      $$(".exd", el).forEach(bt => bt.onclick = async () => { const L2 = (await load()).filter(x => x.name + "|" + x.date !== bt.dataset.k); await save(L2); m.add = null; paint(); });
      $(".exa", el).onclick = async () => { const n = $(".exn", el).value.trim(), d = $(".exdt", el).value; if (!n || !d) return; const L2 = await load(); L2.push({ name: n, date: d }); await save(L2); m.add = { name: n, date: d }; paint(); };
      const cl = $(".exclr", el); if (cl) cl.onclick = async () => { await save((await load()).filter(x => days(x.date) >= 0)); m.add = null; paint(); };
    };
    await paint();
  } },
  { id: "uncert", test: q => {
    let t = q.trim().replace(/^(?:incertidumbre(?:s)?(?: de)?|uncertaint(?:y|ies)(?: of| in)?|error(?:es)? (?:absoluto|relativo)s?(?: de)?|propagaci[oó]n de errores(?: de)?)\s*:?\s*/i, "");
    if (!/±|\+\/-|\+-/.test(t)) return null;
    t = t.replace(/\+\/-|\+-/g, "±").replace(/−/g, "-").replace(/×|·/g, "*").replace(/÷/g, "/").replace(/,(?=\d)/g, ".").replace(/\s+/g, "");
    if (/[^0-9.±+\-*/^()%]/.test(t)) return null;
    try { const r = UNC.run(t); return r ? { t, r } : null; } catch { return null; }
  }, run: (m, el) => {
    const r = m.r, sig = (x, n = 2) => x === 0 ? "0" : fmt(Number(x.toPrecision(n))), line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    // redondeo del resultado a las cifras de la incertidumbre (1 cifra significativa, 2 si empieza por 1)
    const first = r.u === 0 ? "" : r.u.toExponential(3)[0], nsf = first === "1" ? 2 : 1, u1 = r.u === 0 ? 0 : Number(r.u.toPrecision(nsf)), dec = r.u === 0 ? 4 : Math.max(0, -Math.floor(Math.log10(u1)) + nsf - 1);
    const vR = r.u === 0 ? fmt(r.v) : (Math.round(r.v * 10 ** dec) / 10 ** dec).toFixed(Math.min(dec, 12)).replace(".", ",");
    let H = hd("cada medida: incertidumbre en porcentaje = absoluta ÷ valor × 100") + r.items.map(x => line("", `${fmt(x.v)} ± ${fmt(x.u)} → ${CAS.frac(fmt(x.u), fmt(Math.abs(x.v)))} × 100 = ${sig(x.u / Math.abs(x.v) * 100, 3)} %`)).join("");
    H += hd("al combinar") + r.steps.map(s => line("", s)).join("");
    H += hd("resultado") + line("", `${vR} ± ${fmt(u1)}  (${sig(r.u / Math.abs(r.v) * 100, 2)} %)`, true);
    el.innerHTML = card("física · incertidumbres (cómo se propagan)", `<div class="cas">${H}</div><div class="sm" style="margin-top:6px">Reglas de A-level: en sumas y restas se suman las incertidumbres absolutas; en productos y cocientes, las de porcentaje; en una potencia, el porcentaje se multiplica por el exponente. El resultado se da con la incertidumbre a 1 cifra significativa (2 si empieza por 1).</div>`);
  } },
  { id: "sigfig", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    let m = t.match(/^(?:redondea(?:r)?|round)\s+(-?[\d.,]+(?:e-?\d+)?)\s+(?:a|to)\s+(\d+)\s+(?:cifras? significativas?|c\.?s\.?|significant figures?|sig ?figs?|s\.?f\.?)$/);
    if (m) return { mode: "round", s: m[1], n: +m[2] };
    m = t.match(/^(?:cu[aá]ntas\s+)?cifras significativas(?:\s+(?:tiene|de|hay en))?\s+(-?[\d.,]+)$/) || t.match(/^(?:how many\s+)?significant figures(?:\s+(?:in|of))?\s+(-?[\d.,]+)$/);
    if (m) return { mode: "count", s: m[1] };
    m = t.match(/^(-?[\d.,]+(?:e-?\d+)?)\s+(?:en|a|in|to)\s+(?:notaci[oó]n cient[ií]fica|scientific notation|standard form)$/) || t.match(/^(?:notaci[oó]n cient[ií]fica|scientific notation|standard form)(?: de| of)?\s+(-?[\d.,]+(?:e-?\d+)?)$/);
    if (m) return { mode: "sci", s: m[1] };
    return null;
  }, run: (m, el) => {
    const raw = m.s.replace(/\.(?=\d{3}(\D|$))/g, m.s.includes(",") ? "" : ".").replace(",", "."), v = +raw, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`;
    const sci = (x, n) => { if (x === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(x))), a = x / 10 ** e, s = n ? a.toFixed(n - 1) : String(Number(a.toPrecision(12))); return `${s.replace(".", ",").replace("-", "−")} × 10<sup>${String(e).replace("-", "−")}</sup>`; };
    let H = "";
    if (m.mode === "count") {
      const s = raw.replace(/^-/, ""), digits = s.replace(".", ""), lead = digits.match(/^0*/)[0].length, sig = s.includes(".") ? digits.length - lead : digits.replace(/0+$/, "").length - lead;
      H = line("", `${esc(m.s)} tiene <b>${sig}</b> cifra${sig === 1 ? "" : "s"} significativa${sig === 1 ? "" : "s"}`, true) + `<div class="sm">Los ceros del principio no cuentan; los de en medio sí; los del final cuentan si hay coma decimal${!s.includes(".") && /0$/.test(s) ? " (aquí no la hay, así que es ambiguo: en notación científica se ve claro)" : ""}.</div>`;
    } else if (m.mode === "round") {
      if (!isFinite(v) || m.n < 1 || m.n > 15) throw 0;
      const r = Number(v.toPrecision(m.n)), e = Math.floor(Math.log10(Math.abs(r || 1))), dec = Math.max(0, m.n - 1 - e);
      H = line("", `${esc(m.s)} → ${r.toFixed(Math.min(dec, 15)).replace(".", ",")}`, true) + line("en notación científica:", sci(r, m.n));
    } else { if (!isFinite(v)) throw 0; H = line("", `${esc(m.s)} = ${sci(v)}`, true); }
    el.innerHTML = card("números · " + (m.mode === "sci" ? "notación científica" : "cifras significativas"), `<div class="cas">${H}</div>`);
  } },
  { id: "preps", test: q => {
    const P = window.PREPS; if (!P) return null; const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    if (/^(dependent prepositions|preposiciones dependientes|preposiciones en ingl[eé]s|prepositions after (verbs|adjectives|nouns)|verbos? con preposici[oó]n en ingl[eé]s|adjectives with prepositions)$/.test(t)) return { w: "" };
    const m = t.match(/^(?:what preposition (?:goes )?(?:after|with)|qu[eé] preposici[oó]n (?:va )?(?:con|despu[eé]s de)|preposici[oó]n (?:de|con|para)|preposition (?:after|for|with))\s+(.+)$/);
    if (!m) return null; const e = P.find(x => x.w === m[1].trim()); return e ? { w: e.w, one: e } : null;
  }, run: (m, el) => {
    const P = window.PREPS, row = x => `<div class="prr"><b>${esc(x.w)} <em>${esc(x.p)}</em></b><span>${esc(x.es)}</span></div>`;
    el.innerHTML = card("inglés · dependent prepositions", `${m.one ? `<div style="font:500 26px var(--serif);margin-bottom:4px">${esc(m.one.w)} <span style="color:var(--acc)">${esc(m.one.p)}</span></div><div class="sm" style="margin:0 0 10px">${esc(m.one.es)}</div>` : ""}<div class="row" style="margin-top:0;gap:8px"><input class="prs" placeholder="busca: interested, depend, orgulloso…" spellcheck="false" style="flex:1;min-width:180px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:9px 12px;outline:0;font-size:14.5px"><button class="copy prq">repasar (test)</button></div><div class="prl" style="margin-top:6px${m.one ? ";display:none" : ""}"></div>`);
    const list = $(".prl", el), s = $(".prs", el);
    const paint = () => { const t = norm(s.value.trim()); const L = P.filter(x => !t || norm(x.w + " " + x.es).includes(t)); list.innerHTML = `<div class="sm" style="margin:6px 0">${L.length} de ${P.length}</div><div class="prg">${L.map(row).join("")}</div>`; };
    s.oninput = () => { list.style.display = ""; paint(); }; paint();
    $(".prq", el).onclick = () => {
      list.style.display = ""; let ok = 0, n = 0;
      const next = () => {
        const ans = P[Math.floor(Math.random() * P.length)], opts = [...new Set([ans.p, ...["in", "on", "at", "of", "to", "for", "with", "about", "from"].sort(() => Math.random() - .5)])].slice(0, 4).sort(() => Math.random() - .5);
        list.innerHTML = `<div style="padding:10px 0"><div class="sm" style="margin:0 0 6px">${esc(ans.es)}</div><div style="font:500 24px var(--serif);color:var(--txt)">${esc(ans.w)} ____</div></div><div class="egopts">${opts.map(o => `<button class="copy" data-t="${esc(o)}">${esc(o)}</button>`).join("")}</div><div class="sm prr2" style="min-height:20px;margin-top:8px"></div><div class="sm">llevas ${ok} de ${n}</div>`;
        $$(".egopts button", list).forEach(bt => bt.onclick = () => { n++; const good = bt.dataset.t === ans.p; if (good) ok++; $$(".egopts button", list).forEach(x => { x.disabled = true; if (x.dataset.t === ans.p) x.classList.add("on"); }); $(".prr2", list).innerHTML = (good ? "✓ " : "✗ es ") + `<b>${esc(ans.w)} ${esc(ans.p)}</b>`; setTimeout(next, good ? 900 : 2000); });
      };
      next();
    };
  } },
  { id: "diff", test: q => /^(comparar (dos )?textos|comparador de textos|diferencias entre (dos )?textos|diff|text diff|compare (two )?texts|diffchecker)$/i.test(q.trim()) ? {} : null, run: (m, el) => {
    const ta = (c, ph) => `<textarea class="${c}" rows="7" spellcheck="false" placeholder="${ph}" style="width:100%;resize:vertical;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:10px 12px;outline:0;font:14.5px/1.5 var(--serif)"></textarea>`;
    el.innerHTML = card("texto · comparar dos versiones", `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${ta("dfa", "versión antigua")}${ta("dfb", "versión nueva")}</div><div class="sm dfs" style="margin:8px 0 4px"></div><div class="dfo" style="font:15.5px/1.7 var(--serif);white-space:pre-wrap"></div>`);
    const A = $(".dfa", el), B = $(".dfb", el), o = $(".dfo", el), st = $(".dfs", el);
    const run = () => {
      const a = A.value.split(/(\s+)/).filter(x => x !== ""), b2 = B.value.split(/(\s+)/).filter(x => x !== "");
      if (!a.length && !b2.length) { o.innerHTML = ""; st.textContent = "Pega las dos versiones y verás qué ha cambiado."; return; }
      if (a.length > 3000 || b2.length > 3000) { st.textContent = "Textos demasiado largos (máx. unas 1.500 palabras cada uno)."; return; }
      const n = a.length, mm = b2.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(mm + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = mm - 1; j >= 0; j--) L[i][j] = a[i] === b2[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      let i = 0, j = 0, out = "", add = 0, del = 0;
      while (i < n || j < mm) {
        if (i < n && j < mm && a[i] === b2[j]) { out += esc(a[i]); i++; j++; }
        else if (j < mm && (i >= n || L[i][j + 1] >= L[i + 1][j])) { if (/\S/.test(b2[j])) add++; out += `<ins class="dfi">${esc(b2[j])}</ins>`; j++; }
        else { if (/\S/.test(a[i])) del++; out += `<del class="dfd">${esc(a[i])}</del>`; i++; }
      }
      o.innerHTML = out.replace(/<\/ins><ins class="dfi">/g, "").replace(/<\/del><del class="dfd">/g, "");
      st.textContent = add || del ? `${add} palabra${add === 1 ? "" : "s"} añadida${add === 1 ? "" : "s"} · ${del} quitada${del === 1 ? "" : "s"}` : "Son iguales.";
    };
    A.oninput = B.oninput = run; run();
  } },
  { id: "wordcount", test: q => /^(contador de palabras|contar palabras|cu[aá]ntas palabras( tiene)?|contador de caracteres|word counter|word count|character count(er)?)$/i.test(q.trim().replace(/[¿?]/g, "")) ? {} : null, run: (m, el) => {
    const TG = [["", "sin objetivo"], ["240-280", "CPE · Part 1 (240–280)"], ["280-320", "CPE · Part 2 (280–320)"], ["220-260", "C1 Advanced (220–260)"]];
    el.innerHTML = card("texto · contador de palabras", `<textarea class="wct" rows="8" spellcheck="true" placeholder="Pega o escribe tu texto" style="width:100%;resize:vertical;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);padding:10px 12px;outline:0;font:15px/1.55 var(--serif)"></textarea>
      <div class="row" style="gap:6px;margin-top:8px"><select class="wcg">${TG.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select><input class="wcr" placeholder="o tu límite: 150-200" style="width:170px"></div><div class="wco" style="margin-top:10px"></div>`);
    const ta = $(".wct", el), o = $(".wco", el), g = $(".wcg", el), cu = $(".wcr", el);
    try { const sv = localStorage.getItem("limbo-wc-target"); if (sv) { if (TG.some(t => t[0] === sv)) g.value = sv; else cu.value = sv; } } catch {}
    const STOP = new Set("the a an and or but of to in on at for with by from as is are was were be been it its this that these those i you he she we they my your his her our their not no do does did have has had will would can could should may might must there here than then so very just also more most such into about over after before el la los las un una unos unas y o pero de del a en con por para que se es son fue era lo le les su sus mi tu al como más muy ya no sí este esta estos estas ese esa eso".split(" "));
    const run = () => {
      const t = ta.value, words = (t.match(/[\p{L}\p{N}'’-]+/gu) || []), nw = words.length, chars = t.length, cns = t.replace(/\s/g, "").length, sent = (t.match(/[^.!?…]+[.!?…]+/g) || []).length || (t.trim() ? 1 : 0), par = t.split(/\n\s*\n/).filter(x => x.trim()).length;
      const range = (cu.value.trim() || g.value).match(/(\d+)\s*[-–]\s*(\d+)/), lo = range ? +range[1] : 0, hi = range ? +range[2] : 0;
      try { localStorage.setItem("limbo-wc-target", cu.value.trim() || g.value); } catch {}
      const freq = new Map(); words.forEach(w => { const k = w.toLowerCase(); if (k.length > 3 && !STOP.has(k)) freq.set(k, (freq.get(k) || 0) + 1); });
      const rep = [...freq.entries()].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const st = (n, l) => `<div><b>${fmt(n)}</b><span>${l}</span></div>`;
      o.innerHTML = `<div class="fdm" style="gap:22px">${st(nw, "palabras")}${st(chars, "caracteres")}${st(cns, "sin espacios")}${st(sent, "frases")}${st(par, "párrafos")}${st(Math.max(nw ? 1 : 0, Math.round(nw / 200)), "min de lectura")}</div>`
        + (hi ? `<div class="fdbar" style="margin-top:12px;height:6px"><i style="width:${Math.min(100, nw / hi * 100)}%;background:${nw < lo ? "#7f8a9a" : nw <= hi ? "#c9bfa6" : "#a9787d"}"></i></div><div class="sm" style="margin-top:6px">${nw < lo ? `te faltan ${lo - nw} palabras para el mínimo (${lo})` : nw <= hi ? `dentro del límite (${lo}–${hi})` : `te sobran ${nw - hi} palabras (máximo ${hi})`}</div>` : "")
        + (rep.length ? `<div class="sm" style="margin-top:8px">palabras que más repites: ${rep.map(([w, n]) => `<b style="color:var(--txt)">${esc(w)}</b> ×${n}`).join(" · ")}</div>` : "");
    };
    ta.oninput = g.onchange = cu.oninput = run; run(); setTimeout(() => ta.focus(), 50);
  } },
  { id: "decfrac", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    const m = t.match(/^(?:fracci[oó]n generatriz(?: de)?|(?:pasar|convertir)\s+)?\s*(-?\d+[.,]\d+(?:\(\d+\))?|-?\d+[.,]\(\d+\))\s*(peri[oó]dico(?: puro| mixto)?)?\s*(?:a fracci[oó]n|en fracci[oó]n|como fracci[oó]n|to fraction|as a fraction)?$/);
    if (!m || !/(fracci|fraction|generatriz|peri[oó]dico)/.test(t)) return null;
    let s = m[1].replace(",", "."), per = "", ant = "", ip = s.split(".")[0];
    const par = s.match(/\.(\d*)\((\d+)\)$/);
    if (par) { ant = par[1]; per = par[2]; }
    else { const dec = s.split(".")[1];
      if (m[2] || /generatriz/.test(t)) { // periodo: el bloque que se repite al final (0,333 → 3; 0,1666 → 6; 0,2727 → 27)
        let found = false; for (let L = 1; L <= 3 && !found; L++) for (let st = 0; st + 2 * L <= dec.length && !found; st++) { const blk = dec.slice(st, st + L), rest = dec.slice(st); if (rest === blk.repeat(Math.ceil(rest.length / L)).slice(0, rest.length) && rest.length >= 2 * L) { ant = dec.slice(0, st); per = blk; found = true; } }
        if (!found) { ant = dec; per = ""; }
      } else { ant = dec; per = ""; } }
    return { ip, ant, per, neg: s.startsWith("-") };
  }, run: (m, el) => {
    const { R, rH, frac } = CAS, ip = Math.abs(+m.ip), line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`;
    const shown = `${m.neg ? "−" : ""}${ip},${m.ant}${m.per ? `<span style="text-decoration:overline">${m.per}</span>` : ""}`;
    let H = "", r;
    if (!m.per) { const den = 10 ** m.ant.length, num = ip * den + +m.ant; r = R(num, den); H = line("decimal exacto:", `${shown} = ${frac(num, den)} = ${rH(r)}`, true); }
    else {
      const all = String(+(String(ip) + m.ant + m.per)), noP = String(+(String(ip) + m.ant)), num = +all - +noP, den = +("9".repeat(m.per.length) + "0".repeat(m.ant.length)); r = R(num, den);
      H = line(m.ant ? "periódico mixto:" : "periódico puro:", `${shown}`) + line("fracción generatriz:", `${frac(all + " − " + noP, "9".repeat(m.per.length) + "0".repeat(m.ant.length))} = ${frac(num, den)} = ${rH(r)}`, true)
        + `<div class="sm">Arriba: el número entero sin la coma menos lo que hay antes del periodo. Abajo: tantos 9 como cifras tiene el periodo y tantos 0 como cifras hay entre la coma y el periodo.</div>`;
    }
    if (m.neg) r = [-r[0], r[1]];
    el.innerHTML = card("números · decimal a fracción", `<div class="cas">${H}</div>`);
  } },
  { id: "multtable", test: q => { const m = q.trim().toLowerCase().match(/^(?:la\s+)?tabla\s+(?:de\s+multiplicar\s+)?del?\s+(-?\d{1,4})$|^(\d{1,4})\s+times table$|^multiplication table (?:of|for)\s+(\d{1,4})$/); return m ? { n: +(m[1] || m[2] || m[3]) } : null; }, run: (m, el) => {
    el.innerHTML = card("tabla de multiplicar del " + m.n, `<div class="mtg">${[...Array(10)].map((_, i) => `<div><span>${m.n} × ${i + 1} =</span><b>${fmt(m.n * (i + 1))}</b></div>`).join("")}</div>`);
  } },
  { id: "quadform", test: q => /^(ecuaci[oó]n(es)? de segundo grado|f[oó]rmula (de la ecuaci[oó]n de segundo grado|cuadr[aá]tica|general)|quadratic formula|calculadora de ecuaciones de segundo grado|resolver ecuaci[oó]n de segundo grado)$/i.test(q.trim()) ? {} : null, run: (m, el) => {
    el.innerHTML = card("ecuación de segundo grado · ax² + bx + c = 0", `<div class="sv" style="grid-template-columns:repeat(3,1fr)">${["a", "b", "c"].map(k => `<label><b>${k}</b><span>coeficiente</span><input data-k="${k}" inputmode="decimal" placeholder="?" value="${{ a: 1, b: -5, c: 6 }[k]}" spellcheck="false"></label>`).join("")}</div><div class="row"><a class="copy qfgo">resolver paso a paso</a></div><div class="cas qfo" style="margin-top:8px"></div>`);
    const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; }, o = $(".qfo", el);
    const calcQ = () => { const a = v("a"), b2 = v("b"), c = v("c"); if (a == null || b2 == null || c == null || !a) { o.innerHTML = `<div class="sm">Escribe a, b y c (a distinto de 0).</div>`; return; }
      const D = b2 * b2 - 4 * a * c, f = x => fmt(Math.round(x * 1e6) / 1e6).replace("-", "−"), P = x => x < 0 ? "(" + f(x) + ")" : f(x), line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`;
      let H = line("<i>x</i> = " + CAS.frac("−<i>b</i> ± √(<i>b</i><sup>2</sup> − 4<i>ac</i>)", "2<i>a</i>"), "") + line("Δ = <i>b</i><sup>2</sup> − 4<i>ac</i> =", `${P(b2)}<sup>2</sup> − 4 · ${P(a)} · ${P(c)} = ${f(D)}`);
      if (D < 0) H += line("", "Δ < 0: no tiene soluciones reales", true);
      else { const s = Math.sqrt(D), x1 = (-b2 + s) / (2 * a), x2 = (-b2 - s) / (2 * a); H += line("<i>x</i> =", `${CAS.frac(f(-b2) + " ± √" + f(D), f(2 * a))} = ${CAS.frac(f(-b2) + " ± " + f(s), f(2 * a))}`) + line("", D === 0 ? `una solución doble: <i>x</i> = ${f(x1)}` : `<i>x</i><sub>1</sub> = ${f(x1)} &nbsp; <i>x</i><sub>2</sub> = ${f(x2)}`, true); }
      o.innerHTML = H; };
    el.oninput = calcQ; $(".qfgo", el).dataset.q = ""; $(".qfgo", el).onclick = e => { e.preventDefault(); const a = v("a"), b2 = v("b"), c = v("c"); if (a != null && b2 != null && c != null) search(`${a}x^2${b2 < 0 ? "" : "+"}${b2}x${c < 0 ? "" : "+"}${c}=0`); }; calcQ();
  } },
  { id: "econdata", test: q => {
    const t = norm(q.trim().replace(/[¿?]/g, ""));
    const IND = [[/^(?:la |el )?(?:inflacion|ipc|indice de precios|inflation(?: rate)?|cpi)$/, "FP.CPI.TOTL.ZG", "inflación (IPC)", "%"], [/^(?:el )?(?:crecimiento(?: del pib| economico)?|gdp growth|economic growth)$/, "NY.GDP.MKTP.KD.ZG", "crecimiento del PIB", "%"], [/^(?:el )?(?:pib|producto interior bruto|gdp)$/, "NY.GDP.MKTP.CD", "PIB", "US$"], [/^(?:el )?(?:pib per capita|renta per capita|gdp per capita)$/, "NY.GDP.PCAP.CD", "PIB por habitante", "US$"], [/^(?:el |la )?(?:paro|desempleo|tasa de paro|tasa de desempleo|unemployment(?: rate)?)$/, "SL.UEM.TOTL.ZS", "paro (tasa de desempleo)", "%"], [/^(?:la )?(?:poblacion|habitantes|population)$/, "SP.POP.TOTL", "población", ""], [/^(?:la )?(?:deuda publica|deuda|government debt|public debt)$/, "GC.DOD.TOTL.GD.ZS", "deuda pública", "% del PIB"], [/^(?:la )?(?:esperanza de vida|life expectancy)$/, "SP.DYN.LE00.IN", "esperanza de vida", "años"], [/^(?:las )?(?:exportaciones|exports)$/, "NE.EXP.GNFS.ZS", "exportaciones", "% del PIB"]];
    const C = { espana: "ESP", spain: "ESP", francia: "FRA", france: "FRA", alemania: "DEU", germany: "DEU", italia: "ITA", italy: "ITA", portugal: "PRT", "reino unido": "GBR", uk: "GBR", "united kingdom": "GBR", inglaterra: "GBR", "estados unidos": "USA", eeuu: "USA", usa: "USA", "united states": "USA", china: "CHN", japon: "JPN", japan: "JPN", mexico: "MEX", argentina: "ARG", brasil: "BRA", brazil: "BRA", india: "IND", rusia: "RUS", russia: "RUS", canada: "CAN", grecia: "GRC", greece: "GRC", irlanda: "IRL", ireland: "IRL", "paises bajos": "NLD", holanda: "NLD", netherlands: "NLD", belgica: "BEL", suiza: "CHE", suecia: "SWE", noruega: "NOR", turquia: "TUR", marruecos: "MAR", chile: "CHL", colombia: "COL", peru: "PER", venezuela: "VEN", australia: "AUS", "corea del sur": "KOR", "south korea": "KOR", "union europea": "EUU", ue: "EUU", "european union": "EUU", "zona euro": "EMU", eurozona: "EMU", "euro area": "EMU", mundo: "WLD", world: "WLD" };
    let ind, c; const w = t.split(/\s+/);
    for (let i = 1; i < w.length && !(ind && c); i++) {
      const a = w.slice(0, i).join(" "); let r = w.slice(i);
      if (/^(de|en|del|in|of)$/.test(r[0])) r = r.slice(1); if (/^(la|el|los|the)$/.test(r[0])) r = r.slice(1);
      const rr = r.join(" "), A = IND.find(x => x[0].test(a)), B = IND.find(x => x[0].test(rr));
      if (A && C[rr]) { ind = A; c = C[rr]; } else if (B && C[a]) { ind = B; c = C[a]; }
    }
    if (!ind || !c) return null;
    const NM = { ESP: "España", FRA: "Francia", DEU: "Alemania", ITA: "Italia", PRT: "Portugal", GBR: "Reino Unido", USA: "Estados Unidos", CHN: "China", JPN: "Japón", MEX: "México", ARG: "Argentina", BRA: "Brasil", IND: "India", RUS: "Rusia", CAN: "Canadá", GRC: "Grecia", IRL: "Irlanda", NLD: "Países Bajos", BEL: "Bélgica", CHE: "Suiza", SWE: "Suecia", NOR: "Noruega", TUR: "Turquía", MAR: "Marruecos", CHL: "Chile", COL: "Colombia", PER: "Perú", VEN: "Venezuela", AUS: "Australia", KOR: "Corea del Sur", EUU: "Unión Europea", EMU: "zona euro", WLD: "mundo" };
    return { id: ind[1], name: ind[2], unit: ind[3], iso: c, cn: NM[c] };
  }, run: async (m, el) => {
    const j = await net(`https://api.worldbank.org/v2/country/${m.iso}/indicator/${m.id}?format=json&per_page=20&date=2006:${new Date().getFullYear()}`, { json: true });
    const rows = (Array.isArray(j) && Array.isArray(j[1]) ? j[1] : []).filter(r => r && r.value != null).map(r => ({ y: +r.date, v: +r.value, c: r.country && r.country.value })).sort((a, b) => a.y - b.y);
    if (!rows.length) throw new Error("sin datos");
    const last = rows[rows.length - 1], prev = rows[rows.length - 2];
    const big = v => m.unit === "US$" ? (Math.abs(v) >= 1e12 ? fmt(Math.round(v / 1e10) / 100) + " billones $" : Math.abs(v) >= 1e9 ? fmt(Math.round(v / 1e8) / 10) + " mil millones $" : fmt(Math.round(v)) + " $") : m.unit === "" ? fmt(Math.round(v)) : fmt(Math.round(v * 10) / 10) + (m.unit.startsWith("%") ? " " + m.unit : " " + m.unit);
    const W = 560, H = 120, xs = rows.map(r => r.y), vs = rows.map(r => r.v), lo = Math.min(0, ...vs), hi = Math.max(...vs), X = y => 10 + (y - xs[0]) / Math.max(1, xs[xs.length - 1] - xs[0]) * (W - 20), Y = v => H - 18 - (v - lo) / ((hi - lo) || 1) * (H - 30);
    const bars = rows.map(r => `<rect x="${X(r.y) - 9}" y="${Math.min(Y(r.v), Y(0))}" width="18" height="${Math.abs(Y(r.v) - Y(0)) || 1}" fill="${r === last ? "#c9bfa6" : r.v < 0 ? "#a9787d" : "#4a4a52"}"><title>${r.y}: ${big(r.v)}</title></rect>`).join("") + rows.filter((r, i) => i % 3 === 0 || r === last).map(r => `<text x="${X(r.y)}" y="${H - 4}" text-anchor="middle" font-size="10" fill="#62626a" font-family="IBM Plex Mono, monospace">${r.y}</text>`).join("");
    el.innerHTML = card(`economía · ${esc(m.name)} · ${esc(m.cn || last.c || m.iso)}`, `<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span style="font:600 40px var(--serif)">${big(last.v)}</span><span class="sm" style="margin:0">en ${last.y}${prev ? ` · el año anterior ${big(prev.v)}` : ""}</span></div><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin-top:8px">${bars}</svg><div class="sm" style="margin-top:4px">Dato anual del Banco Mundial (el último año disponible suele ir uno o dos años por detrás). Para el dato del mes, mira el INE o Eurostat.</div>`);
  } },
  { id: "holidays", test: q => {
    const t = norm(q.trim().replace(/[¿?]/g, ""));
    const m = t.match(/^(?:(?:los|las)\s+)?(?:(cuando es el |cual es el |cuando son los |cuales son los )?(proximos?|siguientes?) (festivos?|puentes?)|(?:dias )?festivos?|calendario laboral|puentes|public holidays|bank holidays)(?:\s+(?:de|en|del|in|of|para))?(?:\s+(?:la|el|the))?\s*(.*)$/);
    if (!m) return null;
    let rest = m[4] || ""; const y = (rest.match(/\b(20\d\d)\b/) || [])[1]; rest = rest.replace(/\b20\d\d\b/, "").replace(/\b(de|en|del|la|el|comunidad|region|provincia|ano|año|este|in|the)\b/g, " ").replace(/\s+/g, " ").trim();
    const CO = { francia: "FR", france: "FR", portugal: "PT", alemania: "DE", germany: "DE", italia: "IT", italy: "IT", "reino unido": "GB", inglaterra: "GB", uk: "GB", "estados unidos": "US", eeuu: "US", usa: "US", irlanda: "IE", ireland: "IE", mexico: "MX", argentina: "AR", "paises bajos": "NL", holanda: "NL", belgica: "BE", suiza: "CH", austria: "AT", espana: "ES", spain: "ES" };
    if (rest && !CO[rest] && !holReg(rest)) return null;
    return { next: !!m[2], kind: (m[3] || "festivo").replace(/s$/, ""), y: y ? +y : null, cc: CO[rest] || "ES", reg: CO[rest] ? null : rest };
  }, run: async (m, el) => {
    const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let reg = m.cc === "ES" ? holReg(m.reg || "") || holReg(SET.city || "") : null;
    let y = m.y || now.getFullYear();
    const get = async yy => (await net(`https://date.nager.at/api/v3/PublicHolidays/${yy}/${m.cc}`, { json: true })) || [];
    let list = await get(y);
    if (!Array.isArray(list) || !list.length) throw new Error("sin datos");
    const pick = L => L.filter(h => h.global || (reg && (h.counties || []).includes(reg[0]))).map(h => { const [a, b, c] = h.date.split("-").map(Number); return { d: new Date(a, b - 1, c), n: h.localName, g: h.global }; }).sort((a, b) => a.d - b.d);
    let H = pick(list);
    if (!m.y && H.filter(h => h.d >= today).length <= 1) { try { const N = pick(await get(y + 1)); if (N.length) { H = H.concat(N); y++; } } catch {} }
    const DW = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
    const bridge = d => ({ 1: "fin de semana largo", 5: "fin de semana largo", 2: "puente si coges el lunes", 4: "puente si coges el viernes", 0: "cae en domingo", 6: "cae en sábado" })[d.getDay()];
    const fd = d => d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
    const nx = H.find(h => h.d >= today), days = nx ? Math.round((nx.d - today) / 864e5) : null;
    const nxb = H.find(h => h.d >= today && [1, 2, 4, 5].includes(h.d.getDay()));
    const CN = { FR: "Francia", PT: "Portugal", DE: "Alemania", IT: "Italia", GB: "Reino Unido", US: "Estados Unidos", IE: "Irlanda", MX: "México", AR: "Argentina", NL: "Países Bajos", BE: "Bélgica", CH: "Suiza", AT: "Austria" };
    const where = m.cc === "ES" ? (reg ? reg[1] : "España (solo nacionales)") : CN[m.cc] || m.cc;
    const top = nx ? `<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span style="font:600 30px var(--serif)">${esc(nx.n)}</span><span class="sm" style="margin:0">${DW[nx.d.getDay()]} ${nx.d.getDate()} de ${nx.d.toLocaleDateString("es-ES", { month: "long" })}${nx.d.getFullYear() !== now.getFullYear() ? " de " + nx.d.getFullYear() : ""} · ${days === 0 ? "es hoy" : days === 1 ? "mañana" : "faltan " + days + " días"}</span></div>${m.kind === "puente" && nxb && nxb !== nx ? `<div class="sm">Próximo puente o fin de semana largo: <b>${esc(nxb.n)}</b>, ${fd(nxb.d)} (${bridge(nxb.d)}).</div>` : nx && bridge(nx.d) && [1, 2, 4, 5].includes(nx.d.getDay()) ? `<div class="sm">${bridge(nx.d)[0].toUpperCase() + bridge(nx.d).slice(1)}.</div>` : ""}` : `<div class="sm">Ya han pasado todos los festivos de ${y}.</div>`;
    const rows = H.filter(h => h.d.getFullYear() === y || h.d >= today).map(h => `<div class="hlr${h.d < today ? " past" : ""}${h === nx ? " nx" : ""}"><span class="hd">${esc(fd(h.d))}</span><span class="hn">${esc(h.n)}</span><span class="hs">${[h.g ? (m.cc === "ES" ? "nacional" : "") : "regional", h.d >= today || [0, 6].includes(h.d.getDay()) ? bridge(h.d) : ""].filter(Boolean).join(" · ")}</span></div>`).join("");
    const nN = H.filter(h => h.g && h.d.getFullYear() === y).length, nR = H.filter(h => !h.g && h.d.getFullYear() === y).length;
    const qq = s => "#q=" + encodeURIComponent(s);
    const base = "festivos " + (m.cc === "ES" ? (reg ? reg[2] : "") : (CN[m.cc] || "").toLowerCase());
    el.innerHTML = card(`festivos · ${esc(where)} · ${y}`, `${top}<div class="hols">${rows}</div>
      <div class="sm">${nN} nacionales${reg ? ` y ${nR} de ${esc(reg[1])}` : ""}${m.cc === "ES" ? ", más las dos fiestas locales de tu municipio, que no salen aquí. Si un festivo cae en domingo, algunas comunidades lo pasan al lunes: confírmalo en el boletín oficial." : "."}${m.cc === "ES" && !reg ? " Escribe «festivos Murcia» (o tu comunidad) para ver también los regionales." : ""}</div>
      <div class="row"><a class="btn ghost" href="${qq(base.trim() + " " + (y - 1))}">‹ ${y - 1}</a><a class="btn ghost" href="${qq(base.trim() + " " + (y + 1))}">${y + 1} ›</a></div>`);
  } },
  { id: "confus", test: q => {
    if (typeof CONFUS === "undefined") return null; const t = norm(q.trim().replace(/[¿?]/g, ""));
    if (/^(commonly confused words|confusing words|confused words|palabras que se confunden(?: en ingles)?|palabras confusas en ingles|false friends|falsos amigos(?: en ingles| ingles)?)$/.test(t)) return { all: true, ff: /false|falsos/.test(t) };
    const m = t.match(/^(?:(?:what is the )?difference between|diferencia(?:s)? entre)\s+(.+?)\s+(?:and|y|e)\s+(.+)$/) || t.match(/^(.+?)\s+(?:or|vs|versus|o|y)\s+(.+?)(?:\s+(?:diferencia|difference))?$/);
    if (!m) return null; const a = m[1].trim(), b = m[2].trim(); if (a === b || a.split(" ").length > 3 || b.split(" ").length > 3) return null;
    const e = CONFUS.find(x => { const W = x[0].map(norm); return W.includes(a) && W.includes(b); });
    return e ? { e } : null;
  }, run: (m, el) => {
    const one = e => `<div style="font:500 26px var(--serif);margin-bottom:6px">${e[0].map(esc).join(` <span style="color:var(--dim)">/</span> `)}</div><div style="font-size:15px;line-height:1.6;color:var(--txt)">${esc(e[1])}</div><div style="margin-top:8px">${e[2].map(x => `<div style="font:italic 15px/1.7 var(--serif);color:var(--mut)">${esc(x)}</div>`).join("")}</div>`;
    if (m.e) { el.innerHTML = card("inglés · palabras que se confunden", one(m.e) + `<div class="row"><button class="btn ghost" data-q="${m.e[1].startsWith("Falso amigo") ? "falsos amigos" : "commonly confused words"}">Ver todas</button></div>`); return; }
    const L = CONFUS.filter(x => !m.ff || x[1].startsWith("Falso amigo"));
    el.innerHTML = card(`inglés · ${m.ff ? "falsos amigos" : "palabras que se confunden"} · ${L.length}`, `<input class="cfs" placeholder="buscar (affect, lend, falso amigo…)" style="width:100%;padding:9px 12px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);font:14px var(--sans);margin-bottom:8px"><div class="cfl"></div>`);
    const s = $(".cfs", el), list = $(".cfl", el);
    const paint = () => { const k = norm(s.value.trim()); list.innerHTML = L.filter(x => !k || norm(x[0].join(" ") + " " + x[1]).includes(k)).map(x => `<details style="border-top:1px solid var(--line);padding:8px 0"><summary style="cursor:pointer;font:500 16px var(--serif);color:var(--txt)">${x[0].map(esc).join(" / ")}</summary><div style="padding-top:8px">${one(x).replace(/^<div style="font:500 26px[^>]*>.*?<\/div>/, "")}</div></details>`).join(""); };
    s.oninput = paint; paint();
  } },
  { id: "refs", test: q => {
    const t = norm(q.trim().replace(/[¿?]/g, ""));
    if (/^(constantes fisicas|tabla de constantes(?: fisicas)?|lista de constantes(?: fisicas)?|physical constants|datos fisicos|constantes de fisica)$/.test(t)) return { k: "const" };
    if (/^(prefijos(?: del)? si|prefijos(?: del sistema internacional| de unidades| metricos)?|si prefixes|metric prefixes|multiplos y submultiplos)$/.test(t)) return { k: "pref" };
    if (/^(unidades(?: del)? si|unidades del sistema internacional|sistema internacional de unidades|unidades basicas(?: del si)?|unidades derivadas(?: del si)?|si units|si base units)$/.test(t)) return { k: "units" };
    if (/^(alfabeto griego|letras griegas|greek alphabet|greek letters)$/.test(t)) return { k: "greek" };
    return null;
  }, run: (m, el) => {
    const row = (a, b2, c, d = "") => `<div class="rfr"><span class="rfa">${a}</span><span class="rfb">${b2}</span><span class="rfc">${c}</span>${d ? `<span class="rfd">${d}</span>` : ""}</div>`;
    if (m.k === "pref") {
      const P = [["quetta", "Q", 30], ["ronna", "R", 27], ["yotta", "Y", 24], ["zetta", "Z", 21], ["exa", "E", 18], ["peta", "P", 15], ["tera", "T", 12], ["giga", "G", 9], ["mega", "M", 6], ["kilo", "k", 3], ["hecto", "h", 2], ["deca", "da", 1], ["deci", "d", -1], ["centi", "c", -2], ["mili", "m", -3], ["micro", "μ", -6], ["nano", "n", -9], ["pico", "p", -12], ["femto", "f", -15], ["atto", "a", -18], ["zepto", "z", -21], ["yocto", "y", -24], ["ronto", "r", -27], ["quecto", "q", -30]];
      const SUP = n => String(n).split("").map(c => ({ "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" })[c]).join("");
      el.innerHTML = card("referencia · prefijos del SI", `<div class="rfl">${P.map(x => row(esc(x[1]), esc(x[0]), "10" + SUP(x[2]), Math.abs(x[2]) <= 3 ? fmt(10 ** x[2]) : "")).join("")}</div><div class="sm">Los más usados en los problemas: G, M, k, m, μ, n, p. Ojo: k va en minúscula y M en mayúscula (m es mili).</div>`);
    } else if (m.k === "units") {
      const B = [["m", "metro", "longitud"], ["kg", "kilogramo", "masa"], ["s", "segundo", "tiempo"], ["A", "amperio", "intensidad de corriente"], ["K", "kelvin", "temperatura"], ["mol", "mol", "cantidad de sustancia"], ["cd", "candela", "intensidad luminosa"]];
      const D = [["N", "newton", "fuerza", "kg·m·s⁻²"], ["J", "julio", "energía, trabajo", "N·m = kg·m²·s⁻²"], ["W", "vatio", "potencia", "J/s = kg·m²·s⁻³"], ["Pa", "pascal", "presión", "N/m² = kg·m⁻¹·s⁻²"], ["Hz", "hercio", "frecuencia", "s⁻¹"], ["C", "culombio", "carga eléctrica", "A·s"], ["V", "voltio", "diferencia de potencial", "W/A = kg·m²·s⁻³·A⁻¹"], ["Ω", "ohmio", "resistencia", "V/A = kg·m²·s⁻³·A⁻²"], ["F", "faradio", "capacidad", "C/V = kg⁻¹·m⁻²·s⁴·A²"], ["T", "tesla", "campo magnético", "kg·s⁻²·A⁻¹"], ["Wb", "weber", "flujo magnético", "T·m² = kg·m²·s⁻²·A⁻¹"], ["rad", "radián", "ángulo plano", "m/m"]];
      el.innerHTML = card("referencia · unidades del SI", `<div class="sm" style="margin:0 0 4px">Las 7 unidades básicas</div><div class="rfl">${B.map(x => row(esc(x[0]), esc(x[1]), esc(x[2]))).join("")}</div><div class="sm" style="margin:14px 0 4px">Derivadas más usadas, con su expresión en unidades básicas</div><div class="rfl">${D.map(x => row(esc(x[0]), esc(x[1]) + ` <span style="color:var(--dim)">· ${esc(x[2])}</span>`, esc(x[3]))).join("")}</div>`);
    } else if (m.k === "greek") {
      const G = [["Α α", "alfa", "ángulo, aceleración angular, partícula α"], ["Β β", "beta", "ángulo, partícula β"], ["Γ γ", "gamma", "rayos γ"], ["Δ δ", "delta", "Δ incremento (Δx, Δt), δ variación pequeña"], ["Ε ε", "épsilon", "permitividad (ε₀), fuerza electromotriz"], ["Ζ ζ", "zeta (dseta)", ""], ["Η η", "eta", "rendimiento, viscosidad"], ["Θ θ", "theta", "ángulo"], ["Ι ι", "iota", ""], ["Κ κ", "kappa", "conductividad térmica"], ["Λ λ", "lambda", "longitud de onda, constante de desintegración"], ["Μ μ", "mu", "coeficiente de rozamiento, micro, permeabilidad (μ₀)"], ["Ν ν", "nu", "frecuencia"], ["Ξ ξ", "xi", ""], ["Ο ο", "ómicron", ""], ["Π π", "pi", "π = 3,14159…"], ["Ρ ρ", "rho", "densidad, resistividad"], ["Σ σ ς", "sigma", "Σ sumatorio, σ desviación típica, Stefan-Boltzmann"], ["Τ τ", "tau", "momento de una fuerza, constante de tiempo"], ["Υ υ", "ípsilon", ""], ["Φ φ", "fi", "fase, flujo, ángulo"], ["Χ χ", "ji", "χ² (ji cuadrado)"], ["Ψ ψ", "psi", "función de onda"], ["Ω ω", "omega", "Ω ohmio, ω velocidad angular"]];
      el.innerHTML = card("referencia · alfabeto griego", `<div class="rfl">${G.map(x => row(`<span style="font:20px var(--serif)">${esc(x[0])}</span>`, esc(x[1]), esc(x[2]))).join("")}</div>`);
    } else {
      el.innerHTML = card(`referencia · constantes y datos físicos · ${PHYS.length}`, `<input class="rfs" placeholder="buscar (planck, electrón, densidad…)" style="width:100%;padding:9px 12px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);color:var(--txt);font:14px var(--sans);margin-bottom:6px"><div class="rfl rfk"></div><div class="sm">Pulsa una fila para copiar el valor.</div>`);
      const s = $(".rfs", el), list = $(".rfk", el), nm = n => { n = physNm(n); return n.charAt(0).toUpperCase() + n.slice(1); };
      const paint = () => { const k = norm(s.value.trim()); list.innerHTML = PHYS.map((x, i) => [x, i]).filter(([x]) => !k || norm(x[0].join(" ") + " " + x[1]).includes(k)).map(([x, i]) => `<div class="rfr" data-i="${i}" style="cursor:pointer"><span class="rfa">${esc(x[1])}</span><span class="rfb">${esc(nm(x[0][0]))}</span><span class="rfc">${esc(x[2])} ${esc(x[3])}</span></div>`).join(""); $$(".rfr", list).forEach(r => r.onclick = () => { const x = PHYS[+r.dataset.i]; navigator.clipboard.writeText(x[2].replace(" × 10", "e").replace(/\s(?=\d)/g, "").replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, z => z.split("").map(c => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c) === 0 ? "-" : "⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c) - 1).join(""))).catch(() => {}); r.style.background = "var(--hover)"; setTimeout(() => r.style.background = "", 600); }); };
      s.oninput = paint; paint();
    }
  } },
  { id: "money", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?]/g, "");
    if (/^(calculadora de )?(inter[eé]s compuesto|compound interest( calculator)?)$/.test(t)) return { k: "ci" };
    if (/^(calculadora de |simulador de )?(hipoteca|pr[eé]stamo|cuota (de la )?(hipoteca|pr[eé]stamo)|mortgage( calculator)?|loan( calculator)?)$/.test(t)) return { k: "loan" };
    const m = t.match(/^(?:hipoteca|pr[eé]stamo|cuota(?: de)?(?: (?:la )?(?:hipoteca|pr[eé]stamo))?)\s+(?:de\s+)?([\d.,]+)\s*(?:€|euros?)?\s+(?:al|a un)\s+([\d.,]+)\s*%\s+(?:a|en|durante)\s+(\d+)\s*(años|meses)$/);
    if (m) { const n = s => +s.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return { k: "loan", P: n(m[1]), r: n(m[2]), y: m[4] === "meses" ? +m[3] / 12 : +m[3] }; }
    return null;
  }, run: (m, el) => {
    const eur = x => (Math.round(x * 100) / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
    const inp = (k, lbl, unit, val) => `<label><b style="font-size:13px">${lbl}</b><input data-k="${k}" inputmode="decimal" value="${val}" spellcheck="false"><i>${unit}</i></label>`;
    const v = k => { const s = $(`[data-k=${k}]`, el).value.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return s === "" || !isFinite(+s) ? null : +s; };
    if (m.k === "ci") {
      el.innerHTML = card("dinero · interés compuesto", `<div class="sv" style="grid-template-columns:repeat(4,1fr)">${inp("P", "Capital inicial", "€", "1000")}${inp("A", "Aportación al mes", "€", "100")}${inp("r", "Interés al año", "%", "7")}${inp("y", "Años", "años", "20")}</div>
        <div class="mo"></div><canvas style="width:100%;height:150px;display:block;margin-top:10px"></canvas><div class="sm" style="display:flex;gap:14px;margin:6px 0 0"><span><i style="display:inline-block;width:9px;height:9px;background:#3a3a42;border-radius:2px;margin-right:5px"></i>lo que pones</span><span><i style="display:inline-block;width:9px;height:9px;background:#c9bfa6;border-radius:2px;margin-right:5px"></i>intereses</span></div>`);
      const calc = () => {
        if (!document.body.contains(el)) { removeEventListener("resize", calc); return; }
        const P = v("P") || 0, A = v("A") || 0, r = (v("r") || 0) / 100, y = Math.min(Math.round(v("y") || 0), 80), o = $(".mo", el);
        if (!y) { o.innerHTML = `<div class="sm">Indica los años.</div>`; return; }
        const i = Math.pow(1 + r, 1 / 12) - 1, rows = []; let bal = P, put = P;
        for (let yy = 1; yy <= y; yy++) { for (let mm = 0; mm < 12; mm++) { bal = bal * (1 + i) + A; put += A; } rows.push({ bal, put }); }
        const last = rows[rows.length - 1], gain = last.bal - last.put;
        o.innerHTML = `<div class="wbig" style="margin-top:12px"><span>dentro de ${y} ${y === 1 ? "año" : "años"}</span><b>${eur(last.bal)}</b></div>
          <div class="sm" style="margin:4px 0 0">has puesto <b style="color:var(--txt);font-weight:500">${eur(last.put)}</b> · intereses <b style="color:var(--acc);font-weight:500">${eur(gain)}</b>${r > 0 ? ` · al ${fmt(r * 100)} % el dinero se duplica en unos ${fmt(Math.round(72 / (r * 100) * 10) / 10)} años (regla del 72)` : ""}</div>`;
        const cv = $("canvas", el), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
        const max = last.bal || 1, bw = Math.max(2, (W - 8) / y - 3);
        rows.forEach((row, k) => { const x = 4 + k * (W - 8) / y, hb = (row.bal / max) * (H - 18), hp = (row.put / max) * (H - 18); g.fillStyle = "#c9bfa6"; g.fillRect(x, H - 14 - hb, bw, hb - hp); g.fillStyle = "#3a3a42"; g.fillRect(x, H - 14 - hp, bw, hp); });
        g.fillStyle = "#62626a"; g.font = "10px IBM Plex Mono, Consolas, monospace"; g.fillText("año 1", 4, H - 2); const lt = "año " + y; g.fillText(lt, W - 4 - g.measureText(lt).width, H - 2);
      };
      el.oninput = calc; calc(); addEventListener("resize", calc);
      return;
    }
    el.innerHTML = card("dinero · cuota de préstamo o hipoteca", `<div class="sv" style="grid-template-columns:repeat(3,1fr)">${inp("P", "Importe", "€", m.P != null ? String(m.P).replace(".", ",") : "150000")}${inp("r", "Interés al año (TIN)", "%", m.r != null ? String(m.r).replace(".", ",") : "3")}${inp("y", "Plazo", "años", m.y != null ? String(Math.round(m.y * 100) / 100).replace(".", ",") : "25")}</div><div class="mo cas"></div><div class="mt"></div>`);
    const calc = () => {
      const P = v("P"), r = (v("r") || 0) / 100, y = v("y"), o = $(".mo", el);
      if (!P || !y) { o.innerHTML = `<div class="sm">Escribe el importe y el plazo.</div>`; $(".mt", el).innerHTML = ""; return; }
      const n = Math.round(y * 12), i = r / 12, cuota = i ? P * i / (1 - Math.pow(1 + i, -n)) : P / n, total = cuota * n;
      const line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`;
      o.innerHTML = line("interés mensual <i>i</i> =", `${fmt(r * 100)} % / 12 = ${fmt(Math.round(i * 1e6) / 1e4)} %`) + line("cuota =", `${CAS.frac("<i>P</i> · <i>i</i>", "1 − (1 + <i>i</i>)<sup>−" + n + "</sup>")} = <b style="font-size:1.25em">${eur(cuota)}</b> al mes`, true)
        + line("en total pagas", eur(total)) + line("de intereses", `<span style="color:var(--acc)">${eur(total - P)}</span>`);
      let bal = P, html = `<table><tr><th>año</th><th>intereses</th><th>amortizado</th><th>queda</th></tr>`;
      for (let yy = 1; yy <= Math.ceil(n / 12); yy++) { let int = 0, am = 0; for (let k = 0; k < 12 && bal > 0.005; k++) { const it = bal * i, a2 = Math.min(cuota - it, bal); int += it; am += a2; bal -= a2; } html += `<tr><td>${yy}</td><td>${eur(int)}</td><td>${eur(am)}</td><td>${eur(Math.max(0, bal))}</td></tr>`; }
      $(".mt", el).innerHTML = `<details style="margin-top:10px"><summary class="sm" style="cursor:pointer">cuadro de amortización por años</summary><div class="irt" style="margin-top:8px">${html}</table></div></details>`;
    };
    el.oninput = calc; calc();
  } },
  { id: "calculus", test: q => {
    const t = q.trim().replace(/[¿?]/g, "").replace(/\s+/g, " ");
    const clean = e => e.replace(/^(?:la\s+(?:curva|función)\s+)?(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, "").replace(/\s*d\s*x$/i, "").trim();
    let m;
    if ((m = t.match(/^(?:recta\s+)?(tangente|normal)(?:\s+(?:a|de))?(?:\s+la\s+curva)?\s+(.+?)\s+(?:en|at|cuando|para)\s+(?:el\s+punto\s+)?x\s*=\s*(-?[\d.,/]+)$/i))) return { op: m[1].toLowerCase(), f: clean(m[2]), at: m[3] };
    if ((m = t.match(/^(?:la\s+)?(segunda\s+|second\s+)?(?:derivada|derivar|deriva|derivative|differentiate|d\/dx)\s*(?:de|of)?\s*(.+?)(?:\s+(?:en|at|para|cuando)\s+x\s*=\s*(-?[\d.,/]+))?$/i))) return { op: m[1] ? "d2" : "d", f: clean(m[2]), at: m[3] };
    if ((m = t.match(/^(?:la\s+)?(?:integral(?:\s+definida|\s+indefinida)?|integrar|integra|integrate|∫)\s*(?:de|of)?\s*(?:(-?[\d.,/]+|pi|π)\s+(?:a|hasta|to)\s+(-?[\d.,/]+|pi|π)\s+(?:de\s+)?)?(.+?)(?:\s+(?:de|from|entre)\s+(-?[\d.,/]+|pi|π)\s+(?:a|hasta|to|y)\s+(-?[\d.,/]+|pi|π))?$/i))) return { op: "int", f: clean(m[3]), a: m[1] || m[4], b: m[2] || m[5] };
    return null;
  }, run: (m, el) => {
    const f = CAS.simp(CAS.parse(m.f)); if (!CAS.hasX(f)) throw new Error("sin x");
    const H = n => CAS.H(n), line = (l, r, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${r}</b></div>`;
    const pt = s => /^(pi|π)$/i.test(s) ? Math.PI : CAS.fromDec(s);
    let body = "", lbl = "";
    if (m.op === "int") {
      lbl = "cálculo · integral";
      let F = null; try { F = CAS.integ(f); } catch {}
      if (m.a != null) {
        const a = pt(m.a), b = pt(m.b), av = Array.isArray(a) ? CAS.rVal(a) : a, bv = Array.isArray(b) ? CAS.rVal(b) : b;
        const ab = x => Array.isArray(x) ? CAS.rH(x) : "π";
        body += line("", `∫<sub>${ab(a)}</sub><sup>${ab(b)}</sup> ${f.k === "+" ? "(" + H(f) + ")" : H(f)} d<i>x</i>`, false);
        if (F) {
          const Fb = Array.isArray(b) ? CAS.evR(F, b) : null, Fa = Array.isArray(a) ? CAS.evR(F, a) : null;
          body += line("=", `[ ${H(F)} ]<sub>${ab(a)}</sub><sup>${ab(b)}</sup>`);
          const fav = CAS.ev(F, av);
          body += line("=", `${Fb ? CAS.rH(Fb) : CAS.numH(CAS.ev(F, bv))} − ${Fa ? (Fa[0] < 0 ? "(" + CAS.rH(Fa) + ")" : CAS.rH(Fa)) : fav < 0 ? "(" + CAS.numH(fav) + ")" : CAS.numH(fav)}`);
          const ex = Fa && Fb ? CAS.rAdd(Fb, CAS.rNeg(Fa)) : null, v = CAS.ev(F, bv) - CAS.ev(F, av);
          body += line("=", ex ? CAS.rH(ex) + (ex[1] !== 1 ? `<span class="ca"> ≈ ${CAS.numH(v)}</span>` : "") : CAS.numH(v), true);
        } else {
          let n = 2000, h = (bv - av) / n, s = CAS.ev(f, av) + CAS.ev(f, bv); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * CAS.ev(f, av + i * h); const v = s * h / 3;
          body += line("≈", CAS.numH(v) + `<span class="ca"> (calculada numéricamente)</span>`, true);
        }
      } else {
        if (!F) throw new Error("no sé integrarla");
        body += line("", `∫ ${f.k === "+" ? "(" + H(f) + ")" : H(f)} d<i>x</i>`) + line("=", H(F) + " + <i>C</i>", true);
        if (f.k === "+") body += `<div class="cst"><div class="sm">término a término</div>${f.a.map(t => { let it = null; try { it = CAS.integ(t); } catch {} return it ? `<div>∫ ${H(t)} d<i>x</i> = ${H(it)}</div>` : ""; }).join("")}</div>`;
      }
    } else {
      const d1 = CAS.d(f), d2 = m.op === "d2" ? CAS.d(d1) : null;
      lbl = m.op === "tangente" ? "cálculo · recta tangente" : m.op === "normal" ? "cálculo · recta normal" : m.op === "d2" ? "cálculo · segunda derivada" : "cálculo · derivada";
      body += line("<i>f</i>(<i>x</i>) =", H(f));
      body += line("<i>f</i>′(<i>x</i>) =", H(d1), m.op === "d" && m.at == null);
      if (d2) body += line("<i>f</i>″(<i>x</i>) =", H(d2), m.at == null);
      if (m.op === "d" && f.k === "+" && m.at == null) body += `<div class="cst"><div class="sm">término a término</div>${f.a.map(t => `<div>d/d<i>x</i> [ ${H(t)} ] = ${H(CAS.d(t))}</div>`).join("")}</div>`;
      if (m.at != null) {
        const a = pt(m.at), ah = Array.isArray(a) ? CAS.rH(a) : "π", av = Array.isArray(a) ? CAS.rVal(a) : a;
        const D = d2 || d1, Dex = Array.isArray(a) ? CAS.evR(D, a) : null, Dv = CAS.ev(D, av);
        if (m.op === "d" || m.op === "d2") body += line(`<i>f</i>${d2 ? "″" : "′"}(${ah}) =`, Dex ? CAS.rH(Dex) : CAS.numH(Dv), true);
        else {
          const mex = Array.isArray(a) ? CAS.evR(d1, a) : null, mv = CAS.ev(d1, av), yex = Array.isArray(a) ? CAS.evR(f, a) : null, yv = CAS.ev(f, av);
          if (!Number.isFinite(mv) || !Number.isFinite(yv)) throw new Error("no definida en ese punto");
          const k = (x, xv) => x ? CAS.rH(x) : CAS.numH(xv), paren = (x, xv) => (x ? x[0] < 0 : xv < 0) ? "(" + k(x, xv) + ")" : k(x, xv);
          body += line("<i>m</i> = <i>f</i>′(" + ah + ") =", k(mex, mv)) + line("<i>y</i>₀ = <i>f</i>(" + ah + ") =", k(yex, yv));
          let sx = mex, sv = mv;
          if (m.op === "normal") { if (mv === 0) throw new Error("normal vertical"); sx = mex ? CAS.R(-mex[1], mex[0]) : null; sv = -1 / mv; body += line("pendiente de la normal =", `−1 / ${paren(mex, mv)} = ${k(sx, sv)}`); }
          body += line("", `<i>y</i> − ${paren(yex, yv)} = ${paren(sx, sv)}(<i>x</i> − ${Array.isArray(a) && a[0] < 0 ? "(" + ah + ")" : ah})`);
          const cex = sx && yex && Array.isArray(a) ? CAS.rAdd(yex, CAS.rNeg(CAS.rMul(sx, a))) : null, cv = yv - sv * av;
          const eq = cex ? CAS.simp(CAS.add(CAS.mul(CAS.N(sx), CAS.X), CAS.N(cex))) : null;
          body += line("<i>y</i> =", eq ? H(eq) : `${CAS.numH(sv)}<i>x</i> ${cv < 0 ? "−" : "+"} ${CAS.numH(Math.abs(cv))}`, true);
        }
      }
    }
    el.innerHTML = card(lbl, `<div class="cas">${body}</div><div class="row">${m.op !== "int" && m.op !== "d2" ? `<a class="btn ghost" data-q="segunda derivada de ${esc(m.f)}">Segunda derivada</a>` : ""}<a class="btn ghost" data-q="graficar ${esc(m.f)}">Ver la gráfica</a><a class="btn ghost" href="https://www.wolframalpha.com/input?i=${encodeURIComponent((m.op === "int" ? "integrate " : "derivative of ") + m.f)}">Wolfram Alpha ↗</a></div>`);
  } },
  { id: "thes", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?«»"]/g, "");
    let kw, w, m = t.match(/^(synonyms?|sin[oó]nimos?(?: en ingl[eé]s)?|thesaurus|collocations?|colocaciones|another word for|other words for|antonyms?|opposite of|ant[oó]nimos?(?: en ingl[eé]s)?)\s+(?:of\s+|for\s+|de\s+)?(?:to\s+)?([a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2})$/);
    if (m) [kw, w] = [m[1], m[2]];
    else if ((m = t.match(/^([a-z][a-z'-]*)\s+(synonyms?|antonyms?|thesaurus)$/))) [kw, w] = [m[2], m[1]];
    else return null;
    if (/sin[oó]nimo|ant[oó]nimo/.test(kw) && !/ingl/.test(kw) && !/^[a-z' -]+$/.test(w)) return null;
    if (/sin[oó]nimo|ant[oó]nimo/.test(kw) && !/ingl/.test(kw) && /[áéíóúñ]/.test(w)) return null;
    return { w, ant: /ant|opposite/.test(kw) };
  }, run: async (m, el) => {
    const q = encodeURIComponent(m.w);
    const dm = p => net(`https://api.datamuse.com/words?${p}`, { json: true, cloud: false }).catch(() => []);
    const [syn, ant, jjb, jja] = await Promise.all([dm(`ml=${q}&max=60&md=pf`), dm(`rel_ant=${q}&max=12&md=f`), dm(`rel_jjb=${q}&max=16&md=f`), dm(`rel_jja=${q}&max=16&md=f`)]);
    const freq = x => +((x.tags || []).find(t => /^f:/.test(t)) || "f:0").slice(2);
    const close = syn.filter(x => (x.tags || []).includes("syn")), rest = syn.filter(x => !(x.tags || []).includes("syn")).slice(0, 14);
    if (!close.length && !rest.length && !ant.length && !jjb.length) throw new Error("sin sinónimos");
    const POS = { adj: "adjetivo", n: "sustantivo", v: "verbo", adv: "adverbio" };
    close.sort((p, q) => freq(q) - freq(p));
    const groups = {}; for (const x of close) { const p = ["adj", "v", "n", "adv"].find(p => (x.tags || []).includes(p)) || "otros"; (groups[p] = groups[p] || []).push(x); }
    const chip = x => { const f = freq(x), lvl = f >= 20 ? "" : f >= 2 ? " mid" : " rare"; return `<a class="thw${lvl}" data-q="synonyms of ${esc(x.word)}" title="${f >= 20 ? "muy común" : f >= 2 ? "algo menos común" : "poco común, registro más culto"} · ${fmt(Math.round(f * 10) / 10)} por millón">${esc(x.word)}</a>`; };
    const row = (lbl, xs) => xs.length ? `<div class="thr"><span>${lbl}</span><div>${xs.slice(0, 26).map(chip).join("")}</div></div>` : "";
    el.innerHTML = card("thesaurus · inglés", `<div class="thh"><b>${esc(m.w)}</b><button class="btn ghost" id="thsay">▶</button></div>
      ${m.ant ? row("antónimos", ant) : ""}
      ${Object.entries(groups).map(([p, xs]) => row(POS[p] || p, xs)).join("")}
      ${!m.ant ? row("antónimos", ant) : ""}
      ${row("relacionadas", rest)}
      ${row("adjetivos que lo acompañan", jjb)}${row("suele ir con", jja)}
      <div class="sm" style="margin-top:10px">Más claras, las palabras menos comunes (útiles para subir de nivel en un writing); al pasar el ratón ves lo frecuente que es cada una.</div>`, `<span>datamuse</span>`);
    $("#thsay", el).onclick = () => sayEN(m.w);
  } },
  { id: "irv", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?«»"]/g, "");
    if (/^((lista|tabla) de )?(los )?verbos irregulares(( en| de(l)?)? ingl[eé]s)?$|^(english )?irregular verbs( list)?$/.test(t)) return { list: true };
    const m = t.match(/^(?:pasado|past(?: tense)?|participio(?: pasado)?|past participle|verbo irregular|irregular verb|formas?(?: verbales)?|forms?)\s+(?:de\s+|of\s+)?(?:to\s+)?([a-z]+)(?:\s+en ingl[eé]s)?$/) || t.match(/^(?:to\s+)?([a-z]+)\s+(?:pasado|past(?: tense)?|participio|past participle|verbo irregular|irregular verb)$/);
    if (!m) return null; const v = irvFind(m[1]); return v ? { v } : null;
  }, run: async (m, el) => {
    if (m.v) {
      const v = m.v;
      el.innerHTML = card("verbo irregular · inglés", `<div class="irv1"><div><span>infinitivo</span><b>${esc(v.b)}</b></div><div><span>pasado</span><b>${esc(v.p.replace("/", " / "))}</b></div><div><span>participio</span><b>${esc(v.pp.replace("/", " / "))}</b></div></div>
        <div class="sm" style="margin:12px 0 0">${esc(v.es)}</div><div class="row"><button class="btn ghost" id="irsay">▶ Pronunciar</button><a class="btn ghost" data-q="verbos irregulares en inglés">Todos los verbos irregulares</a></div>`);
      $("#irsay", el).onclick = () => sayEN([v.b, v.p.split("/")[0], v.pp.split("/")[0]].join(", "));
      return;
    }
    el.innerHTML = card("verbos irregulares · inglés", `<div class="row" style="margin:0 0 12px"><input class="irf" id="irfl" placeholder="Filtrar: «buy», «comprar»…" spellcheck="false"><button class="btn" id="irq">Ponme a prueba</button></div>
      <div class="irt"></div><div class="irquiz" style="display:none"></div>`, `<span>${IRV.length} verbos</span>`);
    const tbl = $(".irt", el), quiz = $(".irquiz", el);
    const paint = f => { const n = f.trim().toLowerCase(); const rows = IRV.filter(v => !n || [v.b, v.p, v.pp, v.es].some(x => x.toLowerCase().includes(n)));
      tbl.innerHTML = `<table><tr><th>infinitivo</th><th>pasado</th><th>participio</th><th>español</th></tr>${rows.map(v => `<tr data-b="${esc(v.b)}"><td><b>${esc(v.b)}</b></td><td>${esc(v.p.replace("/", " / "))}</td><td>${esc(v.pp.replace("/", " / "))}</td><td>${esc(v.es)}</td></tr>`).join("") || `<tr><td colspan="4" class="sm">Ninguno coincide</td></tr>`}</table>`; };
    $("#irfl", el).oninput = e => paint(e.target.value); paint("");
    tbl.onclick = e => { const r = e.target.closest("tr[data-b]"); if (r) { const v = IRV.find(x => x.b === r.dataset.b); sayEN([v.b, v.p.split("/")[0], v.pp.split("/")[0]].join(", ")); } };
    $("#irq", el).onclick = () => {
      if (quiz.style.display !== "none") { quiz.style.display = "none"; tbl.style.display = ""; $("#irfl", el).style.visibility = ""; $("#irq", el).textContent = "Ponme a prueba"; return; }
      tbl.style.display = "none"; quiz.style.display = ""; $("#irfl", el).style.visibility = "hidden"; $("#irq", el).textContent = "Ver la tabla";
      const deck = IRV.slice().sort(() => Math.random() - .5); let i = 0, ok = 0, done = 0;
      const ask = () => {
        const v = deck[i % deck.length];
        quiz.innerHTML = `<div class="irqq"><div class="sm" style="margin:0">${done ? `${ok} de ${done} bien` : "Escribe el pasado y el participio"}</div><div class="irqv"><b>${esc(v.b)}</b><span>${esc(v.es)}</span></div>
          <div class="row" style="margin:0"><input class="irf" id="irp" placeholder="pasado" spellcheck="false" autocomplete="off"><input class="irf" id="irpp" placeholder="participio" spellcheck="false" autocomplete="off"><button class="btn" id="irok">Comprobar</button></div><div class="irr"></div></div>`;
        const p = $("#irp", quiz), pp = $("#irpp", quiz); p.focus();
        const check = () => {
          if ($("#irok", quiz).dataset.next) { i++; ask(); return; }
          const good = (a, b) => b.split("/").includes(a.trim().toLowerCase());
          const g1 = good(p.value, v.p), g2 = good(pp.value, v.pp); done++; if (g1 && g2) ok++;
          p.classList.add(g1 ? "good" : "bad"); pp.classList.add(g2 ? "good" : "bad");
          $(".irr", quiz).innerHTML = g1 && g2 ? "Bien." : `Es <b>${esc(v.b)} · ${esc(v.p.replace("/", " / "))} · ${esc(v.pp.replace("/", " / "))}</b>`;
          $("#irok", quiz).textContent = "Siguiente"; $("#irok", quiz).dataset.next = "1"; $("#irok", quiz).focus(); sayEN([v.b, v.p.split("/")[0], v.pp.split("/")[0]].join(", "));
        };
        $("#irok", quiz).onclick = check; p.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); pp.focus(); } }; pp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); check(); } };
      };
      ask();
    };
  } },
  { id: "f1", test: q => /^(f1|formula 1|formula uno|clasificacion (de la )?(f1|formula 1)|mundial de (f1|formula 1)|calendario (de la )?(f1|formula 1)|f1 (clasificacion|standings|calendario))$/.test(norm(q)) ? {} : null, run: async (_m, el) => {
    const [st, sb] = await Promise.all([espn("v2/sports/racing/f1/standings", 30 * 60e3), espn("site/v2/sports/racing/f1/scoreboard", 10 * 60e3).catch(() => null)]);
    const [drv, con] = st.children; const val = (e, k) => (e.stats.find(s => s.name === k) || {}).displayValue;
    const cal = (sb && sb.leagues && sb.leagues[0].calendar) || [], now = Date.now(), nxt = cal.find(c => new Date(c.endDate) > now), last = [...cal].reverse().find(c => new Date(c.endDate) <= now);
    const ES = { Australian: "Australia", Chinese: "China", Japanese: "Japón", Bahrain: "Baréin", "Saudi Arabian": "Arabia Saudí", Miami: "Miami", "Emilia Romagna": "Emilia-Romaña", Monaco: "Mónaco", Spanish: "España", "Barcelona-Catalunya": "Barcelona", Canadian: "Canadá", Austrian: "Austria", British: "Gran Bretaña", Belgian: "Bélgica", Hungarian: "Hungría", Dutch: "Países Bajos", Italian: "Italia", Azerbaijan: "Azerbaiyán", Singapore: "Singapur", "United States": "Estados Unidos", "Mexico City": "México", Mexican: "México", "São Paulo": "Brasil", "Sao Paulo": "Brasil", Brazilian: "Brasil", "Las Vegas": "Las Vegas", Qatar: "Catar", "Abu Dhabi": "Abu Dabi", Madrid: "Madrid" };
    const gp = s => { const m2 = s.match(/(Abu Dhabi|Las Vegas|São Paulo|Sao Paulo|Mexico City|United States|Saudi Arabian|Emilia Romagna|Barcelona-Catalunya|[A-Z][\wé-]+) Grand Prix$/); return m2 ? "GP de " + (ES[m2[1]] || m2[1]) : s; };
    const tbl = (rows, isDrv) => `<div class="irt" style="max-height:340px"><table class="fst"><tr><th>#</th><th>${isDrv ? "piloto" : "equipo"}</th><th>Pts</th></tr>${rows.map(e => `<tr><td>${esc(val(e, "rank"))}</td><td><span class="fteam">${isDrv && e.athlete && e.athlete.flag ? `<img src="${esc(e.athlete.flag.href)}" alt="" width="18" height="12" style="object-fit:cover;border-radius:2px">` : ""}${esc(isDrv ? e.athlete.displayName : e.team.displayName)}</span></td><td><b>${esc(val(e, isDrv ? "championshipPts" : "points"))}</b></td></tr>`).join("")}</table></div>`;
    el.innerHTML = card("fórmula 1 · " + esc(String(new Date(cal.length ? cal[0].startDate : now).getFullYear())), `
      <div class="sm" style="margin:0 0 10px">${nxt ? `Próxima carrera: <b style="color:var(--txt);font-weight:500">${esc(gp(nxt.label))}</b> · ${esc(kickoff(nxt.endDate))}` : last ? `Temporada terminada · última carrera: ${esc(gp(last.label))}` : ""}</div>
      <div class="seg conj" style="display:flex;gap:6px;margin-bottom:10px"><button class="btn ghost on" data-f="d" style="height:30px">Pilotos</button><button class="btn ghost" data-f="c" style="height:30px">Constructores</button></div><div class="f1t">${tbl(drv.standings.entries, true)}</div>`, `<span>datos de ESPN</span>`);
    $$("[data-f]", el).forEach(b => b.onclick = () => { $$("[data-f]", el).forEach(x => x.classList.toggle("on", x === b)); $(".f1t", el).innerHTML = b.dataset.f === "d" ? tbl(drv.standings.entries, true) : tbl(con.standings.entries, false); });
  } },
  { id: "football", test: q => footballQuery(q), run: async (m, el) => {
    if (m.league) {
      const lg = m.league, [st, sb] = await Promise.all([espn(`v2/sports/soccer/${lg}/standings`, 10 * 60e3), espn(`site/v2/sports/soccer/${lg}/scoreboard`, 60e3).catch(() => null)]);
      const ch = st.children[0], ent = ch.standings.entries.map(e => { const s = Object.fromEntries(e.stats.map(x => [x.name, x.displayValue])); return { t: e.team, s }; }).sort((p, q) => +p.s.rank - +q.s.rank);
      const n = ent.length;
      el.innerHTML = card("fútbol · " + esc(ch.name || LEAGUES[lg]), `${sb && sb.events && sb.events.length ? `<div class="fms">${sb.events.slice(0, 10).map(matchRow).join("")}</div>` : ""}
        <div class="irt" style="max-height:none;margin-top:12px"><table class="fst"><tr><th>#</th><th>equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr>${ent.map(({ t, s }) => `<tr class="${+s.rank <= 4 ? "top" : +s.rank > n - 3 ? "low" : ""}"><td>${esc(s.rank)}</td><td><a data-q="partido del ${esc(t.displayName)}" class="fteam">${logo({ logo: t.logos && t.logos[0] && t.logos[0].href })}${esc(t.displayName)}</a></td><td>${esc(s.gamesPlayed)}</td><td>${esc(s.wins)}</td><td>${esc(s.ties)}</td><td>${esc(s.losses)}</td><td>${esc(s.pointDifferential)}</td><td><b>${esc(s.points)}</b></td></tr>`).join("")}</table></div>`, `<span>datos de ESPN</span>`);
      return;
    }
    const f = await findTeam(m.team); if (!f) throw new Error("equipo no encontrado");
    const { lg, t } = f;
    const [past, next, st] = await Promise.all([espn(`site/v2/sports/soccer/${lg}/teams/${t.id}/schedule`, 5 * 60e3), espn(`site/v2/sports/soccer/${lg}/teams/${t.id}/schedule?fixture=true`, 10 * 60e3).catch(() => null), espn(`v2/sports/soccer/${lg}/standings`, 10 * 60e3).catch(() => null)]);
    const done = (past.events || []).filter(e => e.competitions[0].status.type.completed || e.competitions[0].status.type.state === "in").sort((p, q) => new Date(q.date) - new Date(p.date));
    const up = ((next && next.events) || []).filter(e => !e.competitions[0].status.type.completed).sort((p, q) => new Date(p.date) - new Date(q.date));
    const row = st && st.children[0].standings.entries.find(e => e.team.id === t.id), s = row ? Object.fromEntries(row.stats.map(x => [x.name, x.displayValue])) : null;
    const form = done.slice(0, 5).reverse().map(e => { const me = e.competitions[0].competitors.find(c => c.team.id === t.id), op = e.competitions[0].competitors.find(c => c.team.id !== t.id); const a1 = +(me.score?.displayValue ?? me.score), b1 = +(op.score?.displayValue ?? op.score); return a1 > b1 ? ["V", "w"] : a1 < b1 ? ["D", "l"] : ["E", "d"]; });
    const lgo = t.logos && t.logos[0] && t.logos[0].href;
    el.innerHTML = card("fútbol · " + esc(LEAGUES[lg]), `<div class="fth">${logo({ logo: lgo }, 40)}<div><b>${esc(t.displayName)}</b><span>${s ? `${esc(s.rank)}º en ${esc(LEAGUES[lg])} · ${esc(s.points)} pts · ${esc(s.wins)}G ${esc(s.ties)}E ${esc(s.losses)}P` : esc(LEAGUES[lg])}</span></div>${form.length ? `<div class="ffm" title="últimos partidos">${form.map(([l, c]) => `<i class="${c}">${l}</i>`).join("")}</div>` : ""}</div>
      ${up.length ? `<div class="fsub">próximos</div><div class="fms">${up.slice(0, 3).map(matchRow).join("")}</div>` : ""}
      ${done.length ? `<div class="fsub">últimos</div><div class="fms">${done.slice(0, 4).map(matchRow).join("")}</div>` : ""}
      <div class="row"><a class="btn ghost" data-q="clasificación ${esc(LEAGUES[lg])}">Clasificación de ${esc(LEAGUES[lg])}</a></div>`, `<span>datos de ESPN</span>`);
  } },
  { id: "units", test: q => {
    let qq = q.trim().replace(/[¿?]/g, "");
    const w = qq.match(/^cu[aá]nt[oa]s\s+(.+?)\s+(?:tiene|hay en|caben en|son)\s+(?:un|una|1)\s+(.+)$/i) || qq.match(/^how many\s+(.+?)\s+(?:are )?in (?:a|an|one)\s+(.+)$/i);
    if (w) qq = `1 ${w[2]} en ${w[1]}`;
    const m = qq.match(unitRe); if (!m) return null;
    const a = unitKey(m[2]), b = unitKey(m[3]); if (!a || !b || a.dim !== b.dim) return null;
    return { v: num(m[1]), a, b, ra: m[2].trim(), rb: m[3].trim() };
  }, run: (m, el) => {
    const dim = m.a.dim, list = dim === "temp" ? ["C", "F", "K"] : Object.keys(UNITS[dim]);
    const conv = (v, a, b) => dim === "temp" ? convTemp(v, a, b) : v * UNITS[dim][a] / UNITS[dim][b];
    const UL = k => ({ ano: "año", anos: "años", dia: "día", dias: "días", kilometro: "kilómetro", centimetro: "centímetro", milimetro: "milímetro", micrometro: "micrómetro", nanometro: "nanómetro", caloria: "caloría", kilocaloria: "kilocaloría", hectarea: "hectárea", radian: "radián", galon: "galón", atmosfera: "atmósfera", kilogramo: "kilogramo", metro: "metro" })[k] || k;
    const opts = sel => list.map(u => `<option ${u === sel ? "selected" : ""} value="${esc(u)}">${esc(dim === "temp" ? "°" + u : UL(u))}</option>`).join("");
    el.innerHTML = card("conversor · " + (dim === "temp" ? "temperatura" : dim), `<div class="big" id="ur"></div>
      <div class="row"><input id="uv" value="${esc(String(m.v).replace(".", ","))}" style="width:140px;font-family:var(--mono)"><select id="ua">${opts(m.a.k)}</select><span class="dim">=</span><input id="uo" readonly style="width:170px;font-family:var(--mono)"><select id="ub">${opts(m.b.k)}</select></div>`);
    const upd = () => { const v = num($("#uv", el).value), r = conv(v, $("#ua", el).value, $("#ub", el).value); const u = (x, n) => { if (dim === "temp") return "°" + x; x = UL(x); return n !== 1 && x.length >= 3 && /[aeiouáéíó]$/.test(x) && !/\s/.test(x) ? x + "s" : x; }; $("#uo", el).value = fmt(r); $("#ur", el).innerHTML = `${fmtSci(v)} <small>${esc(u($("#ua", el).value, v))}</small> = ${fmtSci(r)} <small>${esc(u($("#ub", el).value, r))}</small>${piForm(v, $("#ua", el).value, $("#ub", el).value)}`; };
    // grados a radianes: también como múltiplo exacto de π (30° = π/6)
    function piForm(v, a, b2) {
      if (dim !== "ángulo" || !/^(grado|deg)$/.test(a) || !/^(rad|radian)$/.test(b2) || !v) return "";
      const x = v / 180; for (let q = 1; q <= 360; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < 1e-12) { const g = CAS.gcd(p, q), P = p / g, Q = q / g, top = (P < 0 ? "−" : "") + (Math.abs(P) === 1 ? "" : Math.abs(P)) + "π"; return ` <small>= ${Q === 1 ? top : CAS.frac(top, Q)} rad</small>`; } }
      return "";
    }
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

  { id: "conj", test: q => {
    const t = q.trim().toLowerCase().replace(/[¿?«»"]/g, "");
    const m = t.match(/^(?:conjugar|conjuga|conjugaci[oó]n(?:\s+de(?:l\s+verbo)?)?|verbo)\s+(?:el\s+verbo\s+)?([a-záéíóúüñ]*(?:ar|er|ir|ír)(?:se)?)$/) || t.match(/^([a-záéíóúüñ]*(?:ar|er|ir|ír)(?:se)?)\s+(?:conjugaci[oó]n|conjugado)$/);
    return m ? { v: m[1] } : null;
  }, run: async (m, el) => {
    const c = await conjugate(m.v); if (!c) throw new Error("sin conjugación");
    const P = ["yo", "tú", "él, ella", "nosotros", "vosotros", "ellos"], PI = ["tú", "usted", "nosotros", "vosotros", "ustedes"];
    const block = (t, imp) => `<div class="tb${t.old ? " old" : ""}"><div class="tn">${esc(t.name)}${t.old ? " · en desuso" : ""}</div>${t.forms.map((f, i) => `<div class="tf"><span>${esc((imp ? PI : P)[i] || "")}</span><i>${f.replace(/^(?:que\s+)?(?:yo|tú|él, ella, usted|él, que ella, que usted|nosotros|vosotros|ustedes, ellos|ustedes, que ellos|\((?:tú|usted|nosotros|vosotros|ustedes)\))\s+/, "")}</i></div>`).join("")}</div>`;
    el.innerHTML = card("conjugación · wikcionario", `<div class="conj"><div class="cv"><b>${esc(c.verb)}</b><span>${["Gerundio", "Participio"].filter(k => c.np[k]).map(k => k.toLowerCase() + " <i>" + c.np[k] + "</i>").join(" · ")}</span></div>
      <div class="seg">${c.moods.map((mo, i) => `<button data-m="${i}" class="${i ? "" : "on"}">${esc(mo.name[0].toUpperCase() + mo.name.slice(1))}</button>`).join("")}<span class="sm" style="margin:0 0 0 auto">en <b class="irr">color</b>, lo irregular</span></div>
      <div class="cg"></div></div>
      <div class="row"><a class="btn ghost" href="https://dle.rae.es/${encodeURIComponent(c.verb)}#conjugacion">Conjugación en la RAE ↗</a><a class="btn ghost" href="https://es.wiktionary.org/wiki/${encodeURIComponent(c.verb)}">Wikcionario ↗</a></div>`);
    const show = i => { $$(".seg button", el).forEach(b => b.classList.toggle("on", +b.dataset.m === i)); const mo = c.moods[i]; $(".cg", el).innerHTML = mo.tenses.map(t => block(t, mo.name === "imperativo")).join(""); };
    $(".seg", el).onclick = e => { const b = e.target.closest("[data-m]"); if (b) show(+b.dataset.m); };
    show(0);
  } },
  { id: "define", test: q => {
    const m = q.trim().replace(/[¿?]/g, "").match(/^(?:definici[oó]n\s+(?:de\s+)?|qu[eé]\s+significa\s+|significado\s+(?:de\s+)?|sin[oó]nimos?\s+(?:de\s+)?)["«]?([a-záéíóúüñ-]+)["»]?$/i);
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
    // «alarma 7:30» o «alarma a las 18:45»: hasta esa hora (hoy, o mañana si ya ha pasado)
    const at = t.match(/^(?:a las?\s+|para las?\s+)?(\d{1,2})[:.h](\d{2})$/);
    if (!secs && at && +at[1] < 24 && +at[2] < 60) { const now = new Date(), d = new Date(now); d.setHours(+at[1], +at[2], 0, 0); if (d <= now) d.setDate(d.getDate() + 1); secs = (d - now) / 1000; }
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
        ms < 0 ? `<div class="big">Hace ${Math.abs(Math.ceil(ms / 864e5))} días</div>` : `<div class="big">${days} <small>días</small> ${h} <small>h</small> ${mi} <small>min</small> ${s} <small>s</small></div><div class="sm">${Math.ceil(ms / 864e5)} días naturales · ${Math.ceil(ms / 6048e5)} ${Math.ceil(ms / 6048e5) === 1 ? "semana" : "semanas"}</div>`);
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


  { id: "plot", test: q => {
    const s = q.trim();
    let m = s.match(/^(?:graficar?|grafica|gr[aá]fica de|plot|dibujar?|representar?)\s+(.+)$/i) || s.match(/^((?:y|f\(x\))\s*=\s*.+)$/i);
    if (!m) return null;
    const ex = m[1].split(/\s*[,;]\s*|\s+y\s+(?=(?:y|f\(x\))\s*=|[^=]*x)/i).map(x => x.trim()).filter(Boolean).slice(0, 5);
    try { ex.forEach(e => { const f = compile(e.replace(/^(y|f\(x\))\s*=\s*/i, "")); f({ x: 1.234 }); }); } catch { return null; }
    return { ex };
  }, run: (m, el) => {
    el.innerHTML = card("gráfica · " + m.ex.map(esc).join("  ·  "), `<canvas style="width:100%;height:340px;display:block;border-radius:10px;background:var(--bg);border:1px solid var(--line);cursor:crosshair"></canvas><div class="row" style="justify-content:space-between"><span class="sm pcoord" style="margin:0;font-family:var(--mono);font-size:12px">arrastra para moverte · rueda para hacer zoom</span><button class="copy preset">centrar</button></div>`);
    requestAnimationFrame(() => plot(el, m.ex));
  } },

  { id: "quad", test: q => {
    const t = q.trim().replace(/[¿?]/g, "").replace(/\s+/g, " ");
    let m;
    if ((m = t.match(/^(?:completar(?: el)? cuadrado|completa(?:r)? el cuadrado|complete the square|completing the square)\s*(?:de|of|en|for)?\s*(?:y\s*=\s*|f\(x\)\s*=\s*)?(.+)$/i))) return { op: "sq", e: m[1] };
    if ((m = t.match(/^(?:factori[zs]ar?|factori[sz]e|factori[zs]aci[oó]n de|descomponer)\s*(?:de)?\s*(.+)$/i))) return { op: "fact", e: m[1] };
    if ((m = t.match(/^(?:v[eé]rtice|vertex|m[ií]nimo|m[aá]ximo|turning point)\s*(?:de(?:\s+la\s+par[aá]bola)?|of)?\s*(?:y\s*=\s*|f\(x\)\s*=\s*)?(.+)$/i))) return { op: "vx", e: m[1] };
    if ((m = t.replace(/^(resolver|resuelve|solve|inecuaci[oó]n)\s*:?\s*/i, "").match(/^([^<>≤≥=]+?)\s*(<=|>=|≤|≥|<|>)\s*([^<>≤≥=]+)$/)) && /x/i.test(t)) return { op: "ineq", l: m[1], s: m[2].replace("<=", "≤").replace(">=", "≥"), r: m[3] };
    return null;
  }, run: (m, el) => {
    const rH = CAS.rH, F = CAS.frac, R = CAS.R, mul = CAS.rMul, add = CAS.rAdd, neg = CAS.rNeg, L = [], line = (l, x, big) => L.push(`<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`);
    const xf = v => v[0] === 0 ? "<i>x</i>" : `(<i>x</i> ${v[0] > 0 ? "+" : "−"} ${rH(v[0] > 0 ? v : neg(v))})`;
    if (m.op === "ineq") {
      const co = quadCo("(" + m.l + ")-(" + m.r + ")"); if (!co || (co.a[0] === 0 && co.b[0] === 0)) throw new Error("no");
      let s = m.s; const A = CAS.rVal(co.a), B = CAS.rVal(co.b);
      line("", CAS.H(co.P) + " " + s + " 0");
      if (!A) {   // lineal: bx + c ⋚ 0
        const x0 = mul(neg(co.c), R(co.b[1], co.b[0])); if (B < 0) s = { "<": ">", ">": "<", "≤": "≥", "≥": "≤" }[s];
        line("", `${rH(co.b)}<i>x</i> ${m.s} ${rH(neg(co.c))}`); if (B < 0) line("", "al dividir entre un negativo, el signo se da la vuelta");
        line("", `<i>x</i> ${s} ${rH(x0)}`, true);
      } else {
        const rs = qRoots(co), nice = v => { const r = toRat(v); return r ? rH(r) : CAS.numH(v); };
        if (rs.length === 2) {
          line("raíces de " + CAS.H(co.P) + " = 0:", `<i>x</i> = ${nice(rs[0])} y <i>x</i> = ${nice(rs[1])}`);
          const up = A > 0, outside = (up && /[>≥]/.test(s)) || (!up && /[<≤]/.test(s)), eq = /[≤≥]/.test(s);
          line("", `la parábola ${up ? "abre hacia arriba" : "abre hacia abajo"}: es ${/[>≥]/.test(s) ? "positiva" : "negativa"} ${outside ? "fuera de" : "entre"} las raíces`);
          line("", outside ? `<i>x</i> ${eq ? "≤" : "<"} ${nice(rs[0])} &nbsp;o&nbsp; <i>x</i> ${eq ? "≥" : ">"} ${nice(rs[1])}` : `${nice(rs[0])} ${eq ? "≤" : "<"} <i>x</i> ${eq ? "≤" : "<"} ${nice(rs[1])}`, true);
        } else {
          const v = A > 0, pos = /[>≥]/.test(s), x0 = rs[0];
          line("", rs.length ? `una sola raíz, <i>x</i> = ${nice(x0)}` : "no tiene raíces reales: la parábola no corta el eje");
          const all = (v && pos) || (!v && !pos), strictOnRoot = rs.length && !/[≤≥]/.test(s);
          line("", all ? (strictOnRoot ? `todo <i>x</i> salvo <i>x</i> = ${nice(x0)}` : "se cumple para todo <i>x</i>") : (rs.length && /[≤≥]/.test(s) ? `solo <i>x</i> = ${nice(x0)}` : "no tiene solución"), true);
        }
      }
    } else {
      const co = quadCo(m.e); if (!co || co.a[0] === 0) throw new Error("no es de segundo grado");
      const { a, b, c } = co, h = mul(b, R(a[1], 2 * a[0])), k = add(c, neg(mul(a, mul(h, h))));   // a(x + h)² + k
      line("<i>f</i>(<i>x</i>) =", CAS.H(co.P));
      if (m.op === "sq" || m.op === "vx") {
        const aH = a[0] === -a[1] ? "−" : rH(a);
        if (!(a[0] === 1 && a[1] === 1)) line("sacando " + rH(a) + ":", `${aH}[<i>x</i><sup>2</sup> ${mul(b, R(a[1], a[0]))[0] < 0 ? "−" : "+"} ${rH(mul(b, R(a[1], a[0]))[0] < 0 ? neg(mul(b, R(a[1], a[0]))) : mul(b, R(a[1], a[0])))}<i>x</i>] ${c[0] < 0 ? "−" : "+"} ${rH(c[0] < 0 ? neg(c) : c)}`);
        const hh = mul(h, h), cs = `${c[0] < 0 ? "−" : "+"} ${rH(c[0] < 0 ? neg(c) : c)}`;
        if (hh[0]) line("", a[0] === a[1] ? `${xf(h)}<sup>2</sup> − ${rH(hh)} ${c[0] ? cs : ""}` : `${aH}[${xf(h)}<sup>2</sup> − ${rH(hh)}] ${c[0] ? cs : ""}`);
        line("", `${a[0] === a[1] ? "" : aH}${xf(h)}<sup>2</sup> ${k[0] < 0 ? "−" : "+"} ${rH(k[0] < 0 ? neg(k) : k)}`, m.op === "sq");
        line("vértice:", `(${rH(neg(h))}, ${rH(k)}) · ${a[0] > 0 ? "mínimo" : "máximo"}`, m.op === "vx");
        line("eje de simetría:", `<i>x</i> = ${rH(neg(h))}`);
      } else {
        const rs = qRoots(co), rr = rs.map(toRat);
        if (!rs.length) line("", "no se puede factorizar con números reales (Δ < 0)", true);
        else if (rr.every(Boolean)) {
          // a(x − r1)(x − r2), con enteros si se puede: (px − q)
          const fac = r => { const den = r[1]; return den === 1 ? xf(neg(r)) : `(${den}<i>x</i> ${r[0] > 0 ? "−" : "+"} ${Math.abs(r[0])})`; };
          let lead = a; rr.forEach(r => { lead = mul(lead, R(1, r[1])); });
          const fs = rr.length === 2 && rr[0][0] === rr[1][0] && rr[0][1] === rr[1][1] ? fac(rr[0]) + "<sup>2</sup>" : rr.length === 1 ? fac(rr[0]) + "<sup>2</sup>" : rr.map(fac).join("");
          line("raíces:", rr.map(r => "<i>x</i> = " + rH(r)).join(", &nbsp;"));
          line("", (lead[0] === lead[1] ? "" : lead[0] === -lead[1] ? "−" : rH(lead)) + fs, true);
        } else { line("raíces:", rs.map(v => "<i>x</i> ≈ " + CAS.numH(v)).join(", ")); line("", "no se factoriza con fracciones (las raíces no son racionales)", true); }
      }
    }
    el.innerHTML = card({ sq: "álgebra · completar el cuadrado", fact: "álgebra · factorizar", vx: "álgebra · vértice", ineq: "álgebra · inecuación" }[m.op], `<div class="cas">${L.join("")}</div>`);
  } },
  { id: "sys3", test: q => {
    let t = q.trim().replace(/^(resolver|resuelve|solve|sistema(\s+de\s+ecuaciones)?|simultaneous(\s+equations)?|gauss|m[eé]todo de gauss)\s*:?\s*/i, "").replace(/−/g, "-");
    const ps = t.split(/\s*[,;]\s*(?=[^,;]*=)|\s+(?:y|and)\s+(?=[^=]*=)/); if (ps.length !== 3 || !ps.every(p => (p.match(/=/g) || []).length === 1) || !/z/i.test(t)) return null;
    // a·x + b·y + c·z = d con racionales
    const lin = s => { const [L, Rr] = s.toLowerCase().replace(/\s+/g, "").split("="), co = { x: [0, 1], y: [0, 1], z: [0, 1], k: [0, 1] };
      for (const [side, sg] of [[L, 1], [Rr, -1]]) { if (!side) return null; const terms = side.replace(/-/g, "+-").split("+").filter(Boolean);
        for (const tm of terms) { const mm = tm.match(/^(-?)([\d./]*)\*?([xyz])?$/); if (!mm || (!mm[2] && !mm[3])) return null; let k = mm[2] ? CAS.fromDec(mm[2]) : [1, 1]; if (mm[1]) k = [-k[0], k[1]]; if (sg < 0) k = [-k[0], k[1]]; const v = mm[3] || "k"; co[v] = CAS.rAdd(co[v], k); } }
      return [co.x, co.y, co.z, [-co.k[0], co.k[1]]]; };
    try { const M = ps.map(lin); return M.every(Boolean) ? { M } : null; } catch { return null; }
  }, run: (m, el) => {
    const { rAdd, rMul, rH, R } = CAS, neg = r => [-r[0], r[1]], div = (a, b) => R(a[0] * b[1], a[1] * b[0]), z = r => r[0] === 0;
    const line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const mat = A => `<table class="gm">${A.map(r => `<tr>${r.map((c, j) => `<td${j === 3 ? ' class="gb"' : ""}>${rH(c)}</td>`).join("")}</tr>`).join("")}</table>`;
    let A = m.M.map(r => r.slice()), H = hd("matriz ampliada") + mat(A);
    const ops = [];
    for (let col = 0, row = 0; col < 3 && row < 3; col++) {
      let piv = -1; for (let i = row; i < 3; i++) if (!z(A[i][col])) { piv = i; break; } if (piv < 0) continue;
      if (piv !== row) { [A[piv], A[row]] = [A[row], A[piv]]; ops.push(`F${row + 1} ↔ F${piv + 1}`); H += line("", `se cambian F${row + 1} y F${piv + 1}`) + mat(A); }
      const step = [];
      const isInt = r => r.every(v => v[1] === 1);
      for (let i = row + 1; i < 3; i++) { if (z(A[i][col])) continue;
        if (isInt(A[i]) && isInt(A[row])) { // con enteros, como en clase: F3 → 3F3 + F2
          const p = A[row][col][0], q = A[i][col][0], g0 = CAS.gcd(p, q), a1 = p / g0, b1 = q / g0, s1 = a1 < 0 ? -1 : 1, A1 = a1 * s1, B1 = b1 * s1;
          let nr = A[i].map((v, j) => R(A1 * v[0] - B1 * A[row][j][0], 1)); const g = nr.reduce((gg, v) => CAS.gcd(gg, v[0]), 0) || 1; if (g > 1) nr = nr.map(v => R(v[0] / g, 1)); A[i] = nr;
          step.push(`F${i + 1} → ${A1 === 1 ? "" : A1}F${i + 1} ${B1 < 0 ? "+" : "−"} ${Math.abs(B1) === 1 ? "" : Math.abs(B1)}F${row + 1}${g > 1 ? ` (y se divide entre ${g})` : ""}`);
        } else { const f = div(A[i][col], A[row][col]); A[i] = A[i].map((v, j) => rAdd(v, neg(rMul(f, A[row][j])))); step.push(`F${i + 1} → F${i + 1} ${f[0] < 0 ? "+" : "−"} ${rH([Math.abs(f[0]), f[1]]) === "1" ? "" : rH([Math.abs(f[0]), f[1]])}F${row + 1}`); } }
      if (step.length) H += hd(step.join(" &nbsp;·&nbsp; ")) + mat(A);
      row++;
    }
    // clasificación
    const zeroRow = r => r.slice(0, 3).every(z), rankA = A.filter(r => !zeroRow(r)).length, rankAb = A.filter(r => !zeroRow(r) || !z(r[3])).length;
    let res;
    if (rankA < rankAb) res = line("", "sale una fila 0 = algo distinto de 0: <b>sistema incompatible</b> (no tiene solución)", true);
    else if (rankA < 3) res = line("", `rango ${rankA} &lt; 3 incógnitas: <b>sistema compatible indeterminado</b> (infinitas soluciones)`, true);
    else {
      const X = [null, null, null], nm = ["<i>x</i>", "<i>y</i>", "<i>z</i>"]; H += hd("sustitución hacia atrás (de abajo arriba)");
      for (let i = 2; i >= 0; i--) { let rhs = A[i][3]; const known = []; for (let j = i + 1; j < 3; j++) { rhs = rAdd(rhs, neg(rMul(A[i][j], X[j]))); if (!z(A[i][j])) { const c = A[i][j], ac = [Math.abs(c[0]), c[1]], vv = X[j][0] < 0 ? "(" + rH(X[j]) + ")" : rH(X[j]); known.push(`${c[0] < 0 ? " − " : " + "}${rH(ac) === "1" ? "" : rH(ac) + " · "}${vv}`); } } X[i] = div(rhs, A[i][i]);
        H += line("", `${rH(A[i][i]) === "1" ? "" : rH(A[i][i]) === "−1" ? "−" : rH(A[i][i])}${nm[i]}${known.join("")} = ${rH(A[i][3])} → ${nm[i]} = ${rH(X[i])}`); }
      res = line("solución:", `<i>x</i> = ${rH(X[0])}, &nbsp;<i>y</i> = ${rH(X[1])}, &nbsp;<i>z</i> = ${rH(X[2])}`, true) + `<div class="sm">Sistema compatible determinado (una única solución).</div>`;
    }
    el.innerHTML = card("ecuaciones · sistema 3×3 por Gauss", `<div class="cas">${H}${hd("resultado")}${res}</div>`);
  } },
  { id: "explog", test: q => {
    let t = q.trim().toLowerCase().replace(/^(resolver|resuelve|solve)\s*:?\s*/, "").replace(/\s+/g, "").replace(/−/g, "-").replace(/·|×/g, "*");
    if (!/=/.test(t) || (t.match(/=/g) || []).length !== 1) return null;
    // logaritmos: suma de ±log_b(lineal) = número
    if (/log|ln/.test(t)) {
      const [L, R] = t.split("="), base = /ln/.test(t) ? Math.E : +((t.match(/log_?(\d+)/) || [])[1] || 10);
      const terms = []; const side = (s, sg) => { if (!s) return false; const re = /([+-]?)(\d*)\*?(?:log(?:_?\d+)?|ln)\(([^()]+)\)/g; let rest = s.replace(re, (all, sgn, k, arg) => { terms.push({ k: (sgn === "-" ? -1 : 1) * (k ? +k : 1) * sg, arg }); return ""; }); if (rest === "") return 0; if (/^[+-]?[\d.]+$/.test(rest)) return +rest * sg; return false; };
      const cL = side(L, 1), cR = side(R, -1); if (cL === false || cR === false || !terms.length) return null;
      const K = -(cL + cR); // Σ k·log(arg) = K
      if (terms.some(x => !polyParse(x.arg) || polyParse(x.arg).length > 2) || terms.some(x => Math.abs(x.k) > 3)) return null;
      return { kind: "log", terms, K, base, src: q.trim() };
    }
    // exponenciales: términos k·N^(x) o k·N^(ax+b) y constantes
    if (!/\^\(?[\d.]*\*?x|\^\(?-?x|\^\([^)]*x/.test(t)) return null;
    return { kind: "exp", t, src: q.trim() };
  }, run: (m, el) => {
    const { rH, R, frac } = CAS, nf = v => { for (let q = 1; q <= 30; q++) { const p = Math.round(v * q); if (Math.abs(p / q - v) < 1e-9) return rH(R(p, q)); } return fmt(Math.round(v * 1e6) / 1e6).replace("-", "−"); }, line = (l, x, big) => `<div class="cl${big ? " cbig" : ""}"><span>${l}</span><b>${x}</b></div>`, hd = t => `<div class="cl" style="margin-top:12px"><span style="font:11.5px var(--mono);color:var(--dim)">${t}</span></div>`;
    const pH = c => { const d = c.length - 1; let s = ""; c.forEach((k, i) => { if (!k[0]) return; const e = d - i, ng = k[0] < 0, ab = [Math.abs(k[0]), k[1]], co = (ab[0] === ab[1] && e > 0) ? "" : rH(ab); s += (s ? (ng ? " − " : " + ") : (ng ? "−" : "")) + co + (e > 0 ? "<i>x</i>" + (e > 1 ? "<sup>" + e + "</sup>" : "") : ""); }); return s || "0"; };
    const lg = (v, b) => Math.log(v) / Math.log(b), exactPow = (v, b) => { const e = Math.round(lg(v, b)); return Number.isFinite(e) && Math.abs(b ** e - v) < 1e-9 * Math.max(1, v) ? e : null; };
    const bH = m.base === Math.E ? "ln" : m.base === 10 ? "log" : `log<sub>${m.base}</sub>`;
    let H = "";
    if (m.kind === "log") {
      // Σ k log(a_i) = K  →  log(Π a_i^k) = K  →  Π a_i^k = b^K
      const pos = m.terms.filter(x => x.k > 0), neg = m.terms.filter(x => x.k < 0), P = s => polyParse(s);
      const mulP = (A, B) => { const out = Array(A.length + B.length - 1).fill(null).map(() => [0, 1]); A.forEach((a, i) => B.forEach((bb, j) => { out[i + j] = CAS.rAdd(out[i + j], CAS.rMul(a, bb)); })); return out; };
      let num = [[1, 1]], den = [[1, 1]]; pos.forEach(x => { for (let i = 0; i < x.k; i++) num = mulP(num, P(x.arg)); }); neg.forEach(x => { for (let i = 0; i < -x.k; i++) den = mulP(den, P(x.arg)); });
      const bk = m.base === Math.E ? null : m.base ** m.K;
      H += line("", esc(m.src)) + hd("propiedades: log a + log b = log(a·b), log a − log b = log(a/b), k·log a = log a<sup>k</sup>") + line("", `${bH} ${den.length > 1 || den[0][0] !== 1 ? frac(pH(num), pH(den)) : "(" + pH(num) + ")"} = ${nf(m.K)}`);
      if (bk == null) { el.innerHTML = card("ecuación logarítmica", `<div class="cas">${H}${line("", "con ln hace falta e elevado: resuélvela numéricamente")}</div>`); return; }
      H += hd(`definición de logaritmo: ${bH} A = ${nf(m.K)} ⇔ A = ${m.base === 10 ? "10" : m.base}<sup>${nf(m.K)}</sup>`) + line("", `${den.length > 1 || den[0][0] !== 1 ? frac(pH(num), pH(den)) : pH(num)} = ${nf(bk)}`);
      // num − bk·den = 0
      const L2 = Math.max(num.length, den.length), pad = (A) => Array(L2 - A.length).fill([0, 1]).concat(A), poly = pad(num).map((a, i) => CAS.rAdd(a, CAS.rMul([-Math.round(bk * 1e6), 1e6].map(Number), pad(den)[i]))).map(r => CAS.R(r[0], r[1]));
      while (poly.length > 1 && poly[0][0] === 0) poly.shift();
      H += line("", `${pH(poly)} = 0`);
      const pv = (c, x) => c.reduce((s, k) => s * x + k[0] / k[1], 0), sols = [];
      if (poly.length === 2) sols.push(-poly[1][0] / poly[1][1] / (poly[0][0] / poly[0][1]));
      else if (poly.length === 3) { const [a, b2, c] = poly.map(k => k[0] / k[1]), D = b2 * b2 - 4 * a * c; if (D >= 0) { sols.push((-b2 + Math.sqrt(D)) / (2 * a)); if (D > 0) sols.push((-b2 - Math.sqrt(D)) / (2 * a)); } }
      else { el.innerHTML = card("ecuación logarítmica", `<div class="cas">${H}</div>`); return; }
      H += line("soluciones posibles:", sols.length ? sols.map(x => "<i>x</i> = " + nf(x)).join(", ") : "ninguna real");
      const ok = sols.filter(x => m.terms.every(tm => pv(P(tm.arg), x) > 0)), bad = sols.filter(x => !ok.includes(x));
      H += hd("comprobación: lo de dentro de cada logaritmo tiene que ser positivo") + (bad.length ? line("", bad.map(x => `<i>x</i> = ${nf(x)} no vale (algún logaritmo quedaría de un número ≤ 0)`).join("; ")) : line("", "todas valen"));
      H += hd("solución") + line("", ok.length ? ok.map(x => "<i>x</i> = " + nf(x)).join(", ") : "no tiene solución", true);
      el.innerHTML = card("ecuación logarítmica", `<div class="cas">${H}</div>`); return;
    }
    // exponencial: se pasa todo a potencias de una base común y se sustituye t = b^x
    const t = m.t, [L, Rr] = t.split("="), all = [];
    const side = (s, sg) => { const re = /([+-]?)(\d*\.?\d*)\*?(\d+(?:\.\d+)?)\^(?:\((-?\d*)\*?x([+-]\d+)?\)|(-?\d*)\*?x)|([+-]?)(\d+(?:\.\d+)?)(?![\d.^])/g; let used = ""; s.replace(re, (a, s1, k, base, mx, add, mx2, s2, c) => { used += a; if (base) { const mm = mx !== undefined ? mx : mx2; all.push({ type: "e", k: (s1 === "-" ? -1 : 1) * (k ? +k : 1) * sg, base: +base, m: mm === "" ? 1 : mm === "-" ? -1 : +mm, add: add ? +add : 0 }); } else all.push({ type: "c", k: (s2 === "-" ? -1 : 1) * +c * sg }); return ""; }); return used.replace(/^\+/, "") === s.replace(/^\+/, ""); };
    if (!side(L, 1) || !side(Rr, -1)) throw new Error("forma no reconocida");
    const exps = all.filter(x => x.type === "e"), cst = all.filter(x => x.type === "c").reduce((s, x) => s + x.k, 0);
    // base común: la más pequeña de la que todas son potencias enteras
    const cands = [...new Set(exps.map(x => x.base))].sort((a, b2) => a - b2), bc = [2, 3, 5, 7, 10, ...cands].find(bb => exps.every(x => exactPow(x.base, bb) != null && exactPow(x.base, bb) > 0));
    if (!bc) throw new Error("sin base común");
    H += line("", esc(m.src));
    // cada término: k·base^(m x + add) = k·bc^(p(m x + add)) = k·bc^(p·add)·(bc^x)^(p·m)
    const tt = exps.map(x => { const p = exactPow(x.base, bc); return { coef: x.k * bc ** (p * x.add), pw: p * x.m, x }; });
    if (exps.length === 1 && cst !== 0) { // B^(mx+a) = C
      const x = exps[0], rhs = -cst / x.k, e = exactPow(rhs, x.base);
      if (rhs <= 0) { el.innerHTML = card("ecuación exponencial", `<div class="cas">${H}${line("", "una potencia de base positiva nunca da un número ≤ 0: no tiene solución", true)}</div>`); return; }
      const ex = `${x.m === 1 ? "" : x.m === -1 ? "−" : x.m}<i>x</i>${x.add ? (x.add > 0 ? " + " : " − ") + Math.abs(x.add) : ""}`;
      if (x.k !== 1) H += line("", `${x.base}<sup>${ex}</sup> = ${nf(rhs)}`);
      if (e != null) { H += hd("se escribe el segundo miembro como potencia de " + x.base) + line("", `${x.base}<sup>${ex}</sup> = ${x.base}<sup>${e}</sup>`) + hd("bases iguales → exponentes iguales") + line("", `${ex} = ${e}`); const sol = (e - x.add) / x.m; H += line("", `<i>x</i> = ${nf(sol)}`, true); }
      else { const lv = lg(rhs, x.base), sol = (lv - x.add) / x.m; H += hd("no es potencia exacta: se toman logaritmos") + line("", `${ex} = log<sub>${x.base}</sub> ${nf(rhs)} = ${frac("log " + nf(rhs), "log " + x.base)} ≈ ${nf(lv)}`) + line("", `<i>x</i> ≈ ${nf(sol)}`, true); }
      el.innerHTML = card("ecuación exponencial", `<div class="cas">${H}</div>`); return;
    }
    // cambio de variable t = bc^x  (grados 1 y 2)
    const byPow = new Map(); tt.forEach(x => byPow.set(x.pw, (byPow.get(x.pw) || 0) + x.coef)); byPow.set(0, (byPow.get(0) || 0) + cst);
    const maxP = Math.max(...byPow.keys()), minP = Math.min(...byPow.keys()); if (minP < 0 || maxP > 2) throw new Error("grado");
    const A = byPow.get(2) || 0, B = byPow.get(1) || 0, C = byPow.get(0) || 0;
    H += hd(`todo como potencias de ${bc} y cambio de variable <i>t</i> = ${bc}<sup><i>x</i></sup>`) + tt.filter(x => x.x.base !== bc || x.x.add).map(x => line("", `${x.x.base}<sup>${x.x.m === 1 ? "" : x.x.m}<i>x</i>${x.x.add ? (x.x.add > 0 ? "+" : "−") + Math.abs(x.x.add) : ""}</sup> = ${x.x.add ? `${bc}<sup>${exactPow(x.x.base, bc) * x.x.add}</sup> · ` : ""}(${bc}<sup><i>x</i></sup>)<sup>${exactPow(x.x.base, bc) * x.x.m}</sup>`)).join("");
    const tq = [A, B, C].map(v => CAS.fromDec(String(Math.round(v * 1e6) / 1e6))); while (tq.length > 1 && tq[0][0] === 0) tq.shift();
    H += line("", pH(tq).replace(/<i>x<\/i>/g, "<i>t</i>") + " = 0");
    let ts = []; if (A) { const D = B * B - 4 * A * C; if (D >= 0) { ts.push((-B + Math.sqrt(D)) / (2 * A)); if (D > 0) ts.push((-B - Math.sqrt(D)) / (2 * A)); } } else if (B) ts.push(-C / B);
    H += line("", ts.length ? ts.map(v => "<i>t</i> = " + nf(v)).join(", ") : "sin soluciones reales para t");
    const xs = []; H += hd(`se deshace el cambio: ${bc}<sup><i>x</i></sup> = <i>t</i>`);
    ts.forEach(v => { if (v <= 0) { H += line("", `${bc}<sup><i>x</i></sup> = ${nf(v)} → imposible (una potencia de ${bc} siempre es positiva)`); return; } const e = exactPow(v, bc); const xv = e != null ? e : lg(v, bc); xs.push(xv); H += line("", `${bc}<sup><i>x</i></sup> = ${nf(v)} → <i>x</i> = ${e != null ? e : "log<sub>" + bc + "</sub> " + nf(v) + " ≈ " + nf(xv)}`); });
    H += hd("solución") + line("", xs.length ? xs.map(x => "<i>x</i> = " + nf(x)).join(", ") : "no tiene solución", true);
    el.innerHTML = card("ecuación exponencial", `<div class="cas">${H}</div>`);
  } },
  { id: "system", test: q => {
    let t = q.trim().replace(/^(resolver|resuelve|solve|sistema(\s+de\s+ecuaciones)?|simultaneous(\s+equations)?)\s*:?\s*/i, "");
    const cj = t.match(/^(.*?=.*?)\s+(?:y|and|e)\s+(.*=.*)$/i); if (cj && !/[,;]/.test(t)) t = cj[1] + ", " + cj[2];
    const ps = t.split(/\s*[,;]\s*(?=[^,;]*=)/); if (ps.length !== 2 || !ps.every(p => (p.match(/=/g) || []).length === 1) || !/y/i.test(t) || !/x/i.test(t)) return null;
    try { const r = solveSystem(ps[0].toLowerCase(), ps[1].toLowerCase()); return r ? { r, ps } : null; } catch { return null; }
  }, run: (m, el) => {
    const r = m.r;
    el.innerHTML = card("ecuaciones · " + r.kind, `<div class="cas">${r.lines.join("")}${r.sols.length ? r.sols.map((s, i) => `<div class="cl cbig"><span>${r.sols.length > 1 ? "solución " + (i + 1) : "solución"}</span><b><i>x</i> = ${s[0]}, &nbsp;<i>y</i> = ${s[1]}</b></div>`).join("") : `<div class="cl cbig"><b>${r.text}</b></div>`}</div>`);
  } },
  { id: "solve", test: q => {
    const s = q.trim().replace(/^(resolver|resuelve|solve|despejar\s+x(\s+en)?|ecuaci[oó]n)\s*:?\s*/i, "");
    if (!/=/.test(s) || !/x/i.test(s) || (s.match(/=/g) || []).length !== 1 || /^(y|f\(x\))\s*=/i.test(s)) return null;
    try { const r = solveEq(s.toLowerCase()); return { s, r }; } catch { return null; }
  }, run: (m, el) => {
    const ex = exactSolve(m.s.toLowerCase());
    if (ex) {
      const sub = i => ex.sols.length > 1 ? "<sub>" + (i + 1) + "</sub>" : "";
      el.innerHTML = card("ecuación · " + ex.kind, `<div class="cas">${ex.lines.join("")}${ex.note ? `<div class="cl"><span>${ex.note}</span></div>` : ""}
        ${ex.exactForm ? `<div class="cl cbig"><span><i>x</i> =</span><b>${ex.exactForm}</b></div>` : ""}
        ${ex.sols.length ? ex.sols.map((v, i) => `<div class="cl${ex.exactForm ? "" : " cbig"}"><span><i>x</i>${sub(i)} ${ex.approxOnly ? "≈" : "="}</span><b>${v}${ex.approx ? `<span class="ca"> ≈ ${CAS.numH(ex.approx[i])}</span>` : ""}</b></div>`).join("") : `<div class="cl cbig"><b>${ex.text}</b></div>`}</div>
        <div class="row"><button class="btn ghost" data-q="graficar ${esc(m.s.split("=").map(x => "(" + x + ")").join("-"))}">Ver gráfica</button></div>`);
      return;
    }
    const r = m.r;
    el.innerHTML = card("ecuación · " + r.kind, `<div style="font:15px var(--mono);color:var(--mut);margin-bottom:10px">${esc(m.s)}</div>
      ${r.steps.map(x => `<div style="font:14px/1.9 var(--mono);color:var(--mut)">${esc(x)}</div>`).join("")}
      <div class="big" style="margin-top:12px">${r.sols.length ? r.sols.map((v, i) => `x${r.sols.length > 1 ? "<sub style='font-size:.5em'>" + (i + 1) + "</sub>" : ""} = ${esc(typeof v === "number" ? fmt(v) : v)}`).join("<br>") : esc(r.kind === "identidad" ? "Se cumple para todo x" : "No tiene solución real")}</div>
      <div class="row"><button class="btn ghost" data-q="graficar ${esc(m.s.split("=").map(x => "(" + x + ")").join("-"))}">Ver gráfica</button></div>`);
  } },

  { id: "phys", test: q => { if (/^g$/i.test(q.trim())) return null; const n = norm(q).replace(/^(valor de (la )?|cuanto vale (la )?|constante )/, "").replace(/^la |^el /, ""); const p = PHYS_IDX.get(n) || PHYS_IDX.get(norm(q)); return p ? { p } : null; }, run: (m, el) => {
    const [names, sym, val, unit, note] = m.p;
    const nm = physNm(names[0]), dato = /densidad|sonido|calor|gravedad en|radio|masa de la|masa del sol|distancia|presion|gravedad$/.test(names[0]);
    el.innerHTML = card((dato ? "dato físico" : "constante física") + (note ? " · " + note : ""), `<div style="font:15px var(--serif);color:var(--mut);margin-bottom:6px">${esc(nm.charAt(0).toUpperCase() + nm.slice(1))}</div><div class="big" style="font-size:30px">${esc(sym)} = ${esc(val)} <small>${esc(unit)}</small></div><div class="row"><button class="copy" id="pc">copiar valor</button></div>`, dato ? "" : `<span>codata 2018</span>`);
    $("#pc", el).onclick = () => copyText(val.replace(/ /g, "").replace(" × 10", "e").replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, x => [...x].map(c => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c) === 0 ? "-" : "⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c) - 1).join("")).replace("×10", "e"));
  } },

  { id: "ptable", test: q => /^(tabla peri[oó]dica|tabla de los elementos|periodic table)$/i.test(q.trim()) ? {} : null, run: async (_m, el) => {
    const E = await periodic();
    el.innerHTML = card("tabla periódica", `<div style="display:grid;grid-template-columns:repeat(18,1fr);gap:2px;font-family:var(--mono)">${E.map(e => { const [, col] = catEs(e.category); return `<a data-q="elemento ${e.number}" title="${esc(ELEM_ES[e.number - 1])}" style="grid-column:${e.xpos};grid-row:${e.ypos};aspect-ratio:1;border-radius:4px;background:${col}22;border:1px solid ${col}55;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;min-width:0"><span style="font-size:8px;color:var(--dim)">${e.number}</span><span style="font-size:12px;color:var(--txt)">${esc(e.symbol)}</span></a>`; }).join("")}</div>
      <div class="row" style="gap:12px">${[...new Map(Object.values(CAT_ES).map(x => [x[0], x[1]])).entries()].map(([n, c]) => `<span style="font-size:11.5px;color:var(--mut);display:flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:2px;background:${c}"></i>${n}</span>`).join("")}</div>`);
  } },

  { id: "element", test: q => { const m = q.trim().match(/^(?:elemento\s+(?:qu[ií]mico\s+)?)(.+)$/i) || q.trim().match(/^(.+?)\s+(?:elemento(?:\s+qu[ií]mico)?|tabla peri[oó]dica|n[uú]mero at[oó]mico|masa at[oó]mica)$/i); if (!m) return null; const f = findElement(m[1]); return f ? f : null; }, run: async (m, el) => {
    const E = await periodic(); const e = m.num ? E[m.num - 1] : E.find(x => x.symbol === m.sym); if (!e) throw new Error("no existe");
    const [cat, col] = catEs(e.category), K = v => v == null ? "—" : fmt(v - 273.15, 5) + " °C";
    el.innerHTML = card("elemento químico", `<div style="display:flex;gap:22px;align-items:center;flex-wrap:wrap">
      <div style="width:110px;height:110px;border-radius:12px;border:1px solid ${col}88;background:${col}1a;display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:var(--mono)"><span style="font-size:12px;color:var(--mut)">${e.number}</span><span style="font-size:40px;line-height:1.1">${esc(e.symbol)}</span><span style="font-size:11px;color:var(--mut)">${fmt(e.atomic_mass, 6)}</span></div>
      <div><div class="big" style="font:600 30px var(--serif)">${esc(ELEM_ES[e.number - 1])}</div><div class="sm" style="margin:2px 0 0">${esc(cat)} · ${esc({ Gas: "gas", Solid: "sólido", Liquid: "líquido" }[e.phase] || e.phase || "")} a temperatura ambiente</div></div></div>
      <div class="kv kv2" style="margin-top:16px">
      <span>número atómico</span><span>${e.number}</span><span>masa atómica</span><span>${fmt(e.atomic_mass, 8)} u</span>
      <span>configuración</span><span>${esc(e.electron_configuration_semantic || e.electron_configuration || "—")}</span>
      <span>grupo · periodo</span><span>${e.group || e.xpos} · ${e.period}</span>
      <span>electronegatividad</span><span>${e.electronegativity_pauling ?? "—"}</span>
      <span>densidad</span><span>${e.density != null ? fmt(e.density, 5) + (e.phase === "Gas" ? " g/L" : " g/cm³") : "—"}</span>
      <span>fusión · ebullición</span><span>${K(e.melt)} · ${K(e.boil)}</span>
      <span>descubierto por</span><span>${esc(e.discovered_by || "—")}</span></div>
      <div class="row"><button class="btn ghost" data-q="tabla periódica">Ver tabla periódica</button>${e.number > 1 ? `<button class="btn ghost" data-q="elemento ${e.number - 1}">← ${esc(ELEM_ES[e.number - 2])}</button>` : ""}${e.number < 118 ? `<button class="btn ghost" data-q="elemento ${e.number + 1}">${esc(ELEM_ES[e.number])} →</button>` : ""}</div>`);
  } },

  { id: "dict-en", test: q => {
    const s = q.trim().replace(/[¿?]/g, "");
    const m = s.match(/^(?:define|definition(?: of)?|meaning of|what does)\s+([a-z][a-z'-]*)(?:\s+mean)?$/i) || s.match(/^(?:qu[eé]\s+significa|significado\s+de|definici[oó]n\s+de)\s+([a-z][a-z'-]*)\s+en\s+ingl[eé]s$/i) || s.match(/^([a-z][a-z'-]*)\s+(?:meaning|definition|significado en ingl[eé]s)$/i);
    return m ? { w: m[1].toLowerCase() } : null;
  }, run: async (m, el) => {
    const j = await net("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(m.w), { json: true });
    if (!Array.isArray(j) || !j.length) throw new Error("no está");
    const e = j[0], ph = (e.phonetics || []).find(p => p.audio) || {}, ipa = e.phonetic || (e.phonetics || []).map(p => p.text).find(Boolean) || "";
    const meanings = j.flatMap(x => x.meanings || []).slice(0, 4);
    el.innerHTML = card("english dictionary", `<div class="defs"><div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap"><div class="w">${esc(e.word)}</div><span style="font:15px var(--mono);color:var(--mut)">${esc(ipa)}</span>${ph.audio ? `<button class="btn ghost" id="say">▶ escuchar</button>` : ""}</div>
      ${meanings.map(mm => `<div style="margin-top:12px;font:12px var(--mono);color:var(--acc)">${esc(mm.partOfSpeech)}</div><ol>${mm.definitions.slice(0, 3).map(d => `<li>${esc(d.definition)}${d.example ? `<div style="color:var(--dim);font-style:italic;font-size:14px;margin-top:2px">“${esc(d.example)}”</div>` : ""}</li>`).join("")}</ol>${(mm.synonyms || []).length ? `<div class="sm" style="margin:4px 0 0">synonyms: ${mm.synonyms.slice(0, 6).map(x => `<a data-q="define ${esc(x)}" style="border-bottom:1px dotted var(--faint);cursor:pointer">${esc(x)}</a>`).join(", ")}</div>` : ""}`).join("")}</div>
      <div class="row"><a class="btn ghost" href="https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(m.w)}">Cambridge ↗</a><a class="btn ghost" href="https://www.wordreference.com/es/translation.asp?tranword=${encodeURIComponent(m.w)}">WordReference ↗</a><button class="btn ghost" data-q="traducir ${esc(m.w)} al español">Traducir</button></div>`);
    if (ph.audio) $("#say", el).onclick = () => new Audio(ph.audio).play().catch(() => {});
  } },

  { id: "moon", test: q => /^(fase (lunar|de la luna)|luna( hoy)?|c[oó]mo est[aá] la luna( hoy)?|moon phase|cu[aá]ndo (es|hay) luna llena|pr[oó]xima luna llena)$/i.test(q.trim().replace(/[¿?]/g, "")) ? {} : null, run: (_m, el) => {
    const mo = moon();
    el.innerHTML = card("la luna hoy", `<div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">${moonSVG(mo.p)}<div><div class="big" style="font:600 28px var(--serif)">${mo.name}</div><div class="sm">iluminada al ${Math.round(mo.ill * 100)}% · ${fmt(mo.age, 3)} días de edad</div>
      <div class="kv kv2" style="margin-top:12px"><span>próxima llena</span><span>${esc(longDate(mo.full))}</span><span>próxima nueva</span><span>${esc(longDate(mo.new))}</span></div></div></div>`);
  } },

  { id: "dates", test: q => {
    const MS = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
    const NOW = new Date();
    const s = q.trim().replace(/[¿?]/g, "").replace(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+(?:de|del)\s+(\d{3,4}))?\b/gi, (a, d, mo, y) => `${d}/${MS[mo.toLowerCase()]}/${y || NOW.getFullYear()}`)
      .replace(/\b(?:el\s+)?d[ií]a\s+de\s+hoy\b|\bhoy\b/gi, `${NOW.getDate()}/${NOW.getMonth() + 1}/${NOW.getFullYear()}`).replace(/\s+/g, " ");
    const t0 = norm(s);
    if (/^(semana del ano|en que semana estamos|numero de semana|que semana es|semana actual|week number|what week is it)$/.test(t0)) return { k: "week" };
    let w = s.match(/^(?:edad(?:\s+si\s+(?:naci|nac[ií])\s+el)?|cu[aá]ntos\s+a[nñ]os\s+tengo\s+si\s+nac[ií]\s+el|si\s+nac[ií]\s+el|nac[ií]\s+el)\s+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})(?:\s+cu[aá]ntos\s+a[nñ]os\s+tengo)?$/i);
    if (w) { const d = parseDMY(w[1]); return d ? { k: "age", d } : null; }
    w = s.match(/^(\d+)\s+(d[ií]as?|semanas?)\s+(despu[eé]s|antes)\s+de(?:l)?\s+(?:el\s+)?(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})$/i) || s.match(/^(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})\s*([+\-]|m[aá]s|menos)\s*(\d+)\s+(d[ií]as?|semanas?)$/i);
    if (w) { let n, u, d; if (/^\d+$/.test(w[1])) { n = +w[1] * (/^antes/i.test(w[3]) ? -1 : 1); u = w[2]; d = parseDMY(w[4]); } else { d = parseDMY(w[1]); n = +w[3] * (/^(-|menos)$/i.test(w[2]) ? -1 : 1); u = w[4]; } if (!d) return null; const r = new Date(d); r.setDate(r.getDate() + n * (/^semana/i.test(u) ? 7 : 1)); return { k: "shift", d: r, label: `${Math.abs(n)} ${/^d/i.test(u) ? (Math.abs(n) === 1 ? "día" : "días") : (Math.abs(n) === 1 ? "semana" : "semanas")} ${n < 0 ? "antes del" : "después del"} ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` }; }
    w = s.match(/^(?:(?:cu[aá]ntas\s+)?horas|tiempo|minutos|duraci[oó]n)\s+(?:entre|de(?:sde)?(?:\s+las)?)\s+(\d{1,2})[:.h](\d{2})\s*(?:y|a|hasta)\s+(?:las\s+)?(\d{1,2})[:.h](\d{2})$/i) || s.match(/^(?:de\s+)?(\d{1,2})[:.](\d{2})\s+a\s+(\d{1,2})[:.](\d{2})\s+cu[aá]ntas\s+horas(?:\s+son)?$/i);
    if (w) { const a = +w[1] * 60 + +w[2], c = +w[3] * 60 + +w[4]; if (w[1] > 23 || w[3] > 23 || w[2] > 59 || w[4] > 59) return null; return { k: "hours", a, c, A: `${w[1]}:${w[2]}`, C: `${w[3]}:${w[4]}` }; }
    let m = s.match(/^(?:qu[eé]\s+d[ií]a\s+(?:de\s+la\s+semana\s+)?(?:fue|ser[aá]|es|cae)(?:\s+el)?|d[ií]a\s+de\s+la\s+semana(?:\s+de(?:l)?)?)\s+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})$/i);
    if (m) { const d = parseDMY(m[1]); return d ? { k: "weekday", d } : null; }
    m = s.match(/^(dentro de|en|hace)\s+(\d+)\s+(d[ií]as?|semanas?|meses|mes|a[nñ]os?)$/i);
    if (m) { const n = +m[2] * (/^hace/i.test(m[1]) ? -1 : 1), d = new Date(); const u = norm(m[3]); if (/^dia/.test(u)) d.setDate(d.getDate() + n); else if (/^semana/.test(u)) d.setDate(d.getDate() + 7 * n); else if (/^mes/.test(u)) d.setMonth(d.getMonth() + n); else d.setFullYear(d.getFullYear() + n); return { k: "shift", d, label: s }; }
    m = s.match(/^(?:d[ií]as\s+(?:entre|desde)|tiempo\s+entre)\s+(?:el\s+)?(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})\s+(?:y|hasta|al?)\s+(?:el\s+)?(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})$/i);
    if (m) { const a = parseDMY(m[1]), b = parseDMY(m[2]); return a && b ? { k: "diff", a, b } : null; }
    m = s.match(/^(?:edad|cu[aá]ntos a[nñ]os tiene\s+(?:alguien\s+)?(?:nacido|que naci[oó])\s+(?:el\s+)?)\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})$/i);
    if (m) { const d = parseDMY(m[1]); return d ? { k: "age", d } : null; }
    return null;
  }, run: (m, el) => {
    if (m.k === "weekday") el.innerHTML = card("calendario", `<div class="big" style="font:600 30px var(--serif)">${esc(DIAS_L[m.d.getDay()])}</div><div class="sm">${esc(longDate(m.d))}${m.d.getFullYear() < 1583 ? " · en calendario gregoriano (antes de 1582 se usaba el juliano, que da otro día)" : ""}</div>`);
    if (m.k === "shift") el.innerHTML = card(esc(m.label), `<div class="big" style="font:600 30px var(--serif)">${esc(longDate(m.d))}</div>`);
    if (m.k === "week") { const d = new Date(), t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), dn = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dn); const ys = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)), wk = Math.ceil(((t - ys) / 864e5 + 1) / 7); const mon = new Date(d); mon.setDate(d.getDate() - (d.getDay() || 7) + 1); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); const doy = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1, len = new Date(d.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365; el.innerHTML = card("calendario · semana", `<div class="big">semana ${wk}</div><div class="sm">del lunes ${mon.getDate()} ${mon.toLocaleDateString("es-ES", { month: "short" }).replace(".", "")} al domingo ${sun.getDate()} ${sun.toLocaleDateString("es-ES", { month: "short" }).replace(".", "")} · hoy es el día ${doy} de ${len} (${fmt(Math.round(doy / len * 1000) / 10)} % del año)</div>`); }
    if (m.k === "hours") { let d = m.c - m.a, next = ""; if (d < 0) { d += 1440; next = " (al día siguiente)"; } el.innerHTML = card("entre dos horas", `<div class="big">${Math.floor(d / 60)} <small>h</small> ${d % 60 ? `${d % 60} <small>min</small>` : ""}</div><div class="sm">de ${esc(m.A)} a ${esc(m.C)}${next} · ${fmt(d)} minutos · ${fmt(Math.round(d / 60 * 100) / 100)} horas en decimal</div>`); }
    if (m.k === "diff") { const d = Math.round((m.b - m.a) / 864e5); el.innerHTML = card("entre dos fechas", `<div class="big">${fmt(Math.abs(d))} <small>días</small></div><div class="sm">${fmt(Math.abs(d) / 7, 4)} semanas · ${fmt(Math.abs(d) / 365.2425, 4)} años · del ${esc(longDate(d >= 0 ? m.a : m.b))} al ${esc(longDate(d >= 0 ? m.b : m.a))}</div>`); }
    if (m.k === "age") { const n = new Date(); let y = n.getFullYear() - m.d.getFullYear(); if (n < new Date(n.getFullYear(), m.d.getMonth(), m.d.getDate())) y--; const nb = nextDate(m.d.getMonth() + 1, m.d.getDate()); el.innerHTML = card("edad", `<div class="big">${y} <small>años</small></div><div class="sm">nacimiento: ${esc(longDate(m.d))} · próximo cumpleaños en ${Math.ceil((nb - n) / 864e5)} días (${esc(DIAS_L[nb.getDay()])})</div>`); }
  } },


  { id: "focus", test: q => { const m = norm(q).match(/^(?:modo\s+)?(?:foco|concentracion|pomodoro|focus)(?:\s+(\d+))?(?:\s*(?:min|minutos))?$/); return m ? { min: +m[1] || 0 } : null; }, run: async (m, el) => {
    if (!API) throw new Error("solo en Limbo");
    const draw = async () => {
      const f = await API.get("focus"), left = f.until - Date.now(), s = await API.get("settings");
      if (left > 0) {
        el.innerHTML = card("modo foco · activo", `<div class="clockface" id="fl">${Math.floor(left / 60e3)}:${String(Math.floor(left % 60e3 / 1e3)).padStart(2, "0")}</div><div class="sm">Bloqueadas: ${esc((s.focusSites || []).join(", "))}</div><div class="row"><button class="btn" id="f10">+10 min</button><button class="btn ghost" id="fst">Terminar</button></div>`);
        $("#f10", el).onclick = async () => { await API.set("focus", { until: f.until + 10 * 60e3 }); draw(); };
        $("#fst", el).onclick = async () => { await API.set("focus", { until: 0 }); draw(); };
        const iv = setInterval(() => { const l = f.until - Date.now(); const x = $("#fl", el); if (!x || l <= 0) { clearInterval(iv); if (x) draw(); return; } x.textContent = Math.floor(l / 60e3) + ":" + String(Math.floor(l % 60e3 / 1e3)).padStart(2, "0"); }, 1000);
      } else {
        el.innerHTML = card("modo foco", `<div class="sm" style="margin:0 0 4px">Bloquea las webs que distraen durante un rato para estudiar o trabajar. Se puede cambiar la lista en Ajustes.</div><div class="sm" style="margin:0">${esc((s.focusSites || []).join(" · "))}</div><div class="row">${[25, 50, 90].map(n => `<button class="btn ${n === (m.min || 25) ? "" : "ghost"}" data-m="${n}">${n} min</button>`).join("")}${m.min && ![25, 50, 90].includes(m.min) ? `<button class="btn" data-m="${m.min}">${m.min} min</button>` : ""}</div>`);
        $$("[data-m]", el).forEach(b => b.onclick = async () => { await API.set("focus", { until: Date.now() + b.dataset.m * 60e3 }); toast("Modo foco: " + b.dataset.m + " minutos"); draw(); });
      }
    };
    await draw();
  } },

  { id: "down", test: q => { const s = q.trim().replace(/[¿?]/g, ""); const m = s.match(/^(?:est[aá]\s+ca[ií]d[oa]|se\s+ha\s+ca[ií]do|funciona)\s+(.+)$/i) || s.match(/^(.+?)\s+(?:est[aá]\s+)?ca[ií]d[oa](?:\s+hoy)?$/i) || s.match(/^is\s+(.+?)\s+down$/i) || s.match(/^(?:no\s+(?:me\s+)?funciona|falla)\s+(.+)$/i); if (!m) return null; let d = m[1].trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""); if (!/^[\w.-]+$/.test(d)) return null; if (!d.includes(".")) d += ".com"; return { d }; }, run: async (m, el) => {
    const url = "https://" + m.d + "/";
    el.innerHTML = card("¿está caído? · " + esc(m.d), `<div class="sm" id="dn1">Probando desde tu conexión…</div><div class="sm" id="dn2">Probando desde la nube…</div>`);
    const probe = async cloud => { const t0 = performance.now(); try { await net(url, { any: true, cloud, noCloud: !cloud }); return { ok: true, ms: performance.now() - t0 }; } catch (e) { return { ok: false, err: e.message }; } };
    const [a, b] = await Promise.all([probe(false), probe(true)]);
    const line = (r, w) => r.ok ? `<span style="color:var(--ok)">●</span> Responde ${w} · ${(r.ms / 1000).toFixed(2).replace(".", ",")} s` : `<span style="color:var(--bad)">●</span> No responde ${w} (${esc(r.err)})`;
    const verdict = a.ok && b.ok ? "Funciona para todos." : !a.ok && b.ok ? "Funciona en general: el problema parece estar en tu conexión o tu red." : a.ok && !b.ok ? "Te responde a ti; puede que falle en otras zonas." : "Parece caído para todos ahora mismo.";
    el.innerHTML = card("¿está caído? · " + esc(m.d), `<div class="big" style="font:600 24px var(--serif)">${verdict}</div><div class="sm" style="line-height:1.9">${line(a, "desde tu conexión")}<br>${line(b, "desde la nube")}</div><div class="row"><a class="btn ghost" href="${esc(url)}">Abrir ${esc(m.d)}</a><a class="btn ghost" href="https://downdetector.es/buscar/?q=${encodeURIComponent(m.d.split(".")[0])}">Downdetector ↗</a></div>`);
  } },

  { id: "tzconv", test: q => { const m = q.trim().replace(/[¿?]/g, "").match(/^(?:qu[eé] hora (?:es|ser[aá]) (?:en\s+)?(.+?)\s+(?:si en|cuando en)\s+(.+?)\s+son las\s+(\d{1,2})(?:[:.](\d{2}))?)$|^(\d{1,2})(?:[:.](\d{2}))?\s*(?:h|horas?)?\s*(?:de|en)\s+(.+?)\s+(?:a|en)\s+(?:hora\s+de\s+)?(.+)$/i); if (!m) return null; return m[1] ? { h: +m[3], mi: +(m[4] || 0), from: m[2], to: m[1] } : { h: +m[5], mi: +(m[6] || 0), from: m[7], to: m[8] }; }, run: async (m, el) => {
    if (m.h > 23 || m.mi > 59) throw new Error("hora no válida");
    const fix = s => s.replace(/^hora\s+(espa[nñ]ola|de espa[nñ]a)$/i, "Madrid").replace(/^(espa[nñ]ola?|espa[nñ]a)$/i, "Madrid");
    const [A, B] = await Promise.all([geocode(fix(m.from)), geocode(fix(m.to))]);
    const now = new Date(), off = (tz, d) => new Date(d.toLocaleString("en-US", { timeZone: tz })) - new Date(d.toLocaleString("en-US", { timeZone: "UTC" }));
    const ymd = now.toLocaleDateString("en-CA", { timeZone: A.tz }).split("-").map(Number);
    let utc = Date.UTC(ymd[0], ymd[1] - 1, ymd[2], m.h, m.mi); utc -= off(A.tz, new Date(utc));
    const d = new Date(utc), t = d.toLocaleTimeString("es-ES", { timeZone: B.tz, hour: "2-digit", minute: "2-digit" }), day = d.toLocaleDateString("es-ES", { timeZone: B.tz, weekday: "long" }), dayA = d.toLocaleDateString("es-ES", { timeZone: A.tz, weekday: "long" });
    el.innerHTML = card("conversor de horas", `<div class="big">${t} <small>en ${esc(B.name)}</small></div><div class="sm">cuando son las ${String(m.h).padStart(2, "0")}:${String(m.mi).padStart(2, "0")} del ${esc(dayA)} en ${esc(A.name)}${day !== dayA ? ` · allí ya es ${esc(day)}` : ""}</div>`);
  } },


  { id: "onthisday", test: q => /^(efem[eé]rides|tal d[ií]a como hoy|qu[eé] pas[oó] (un d[ií]a como )?hoy( en la historia)?|un d[ií]a como hoy|hoy en la historia|on this day)$/i.test(q.trim().replace(/[¿?]/g, "")) ? {} : null, run: async (_m, el) => {
    const d = new Date(), mm = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
    const j = await net(`https://api.wikimedia.org/feed/v1/wikipedia/es/onthisday/selected/${mm}/${dd}`, { json: true });
    const ev = (j.selected || j.events || []).filter(e => e.text).sort((a, b) => b.year - a.year).slice(0, 7);
    if (!ev.length) throw new Error("sin efemérides");
    el.innerHTML = card("tal día como hoy · " + d.toLocaleDateString("es-ES", { day: "numeric", month: "long" }), ev.map(e => { const p = (e.pages || [])[0]; return `<div style="display:flex;gap:16px;padding:9px 0;border-top:1px solid var(--line)"><span style="font:500 14px var(--mono);color:var(--acc);min-width:44px">${e.year}</span><span style="font:15px/1.55 var(--serif);color:#cfccc5">${esc(e.text)}${p && p.content_urls ? ` <a href="${esc(p.content_urls.desktop.page)}" style="color:var(--dim);font:12px var(--mono)">→</a>` : ""}</span></div>`; }).join(""), `<span>wikipedia</span>`);
  } },

  { id: "random-wiki", test: q => /^(sorpr[eé]ndeme|algo interesante|aprender algo( nuevo)?|art[ií]culo aleatorio|dato curioso|surprise me)$/i.test(q.trim().replace(/[¿?!¡]/g, "")) ? {} : null, run: async (_m, el) => {
    const go = async () => {
      let a; for (let k = 0; k < 4; k++) { a = await net("https://es.wikipedia.org/api/rest_v1/page/random/summary?t=" + Date.now(), { json: true }); if (a.extract && a.extract.length > 160 && a.type === "standard") break; }
      el.innerHTML = card("sorpréndeme · wikipedia", `<div style="display:flex;gap:18px;align-items:flex-start">${a.thumbnail ? `<img src="${esc(a.thumbnail.source)}" alt="" style="width:110px;height:110px;object-fit:cover;border-radius:10px;border:1px solid var(--line);flex:none">` : ""}<div><div style="font:600 24px var(--serif)">${esc(a.title)}</div><div class="sm" style="margin:2px 0 8px">${esc(a.description || "")}</div><div style="font:15.5px/1.6 var(--serif);color:#c9c6bf">${esc(a.extract.length > 520 ? a.extract.slice(0, 517).replace(/\s\S*$/, "") + "…" : a.extract)}</div></div></div><div class="row"><a class="btn" href="${esc(a.content_urls.desktop.page)}">Leer el artículo</a><button class="btn ghost" id="again">Otro</button></div>`);
      $("#again", el).onclick = go;
    };
    await go();
  } },


  { id: "stock", test: q => {
    const s = q.trim().replace(/[¿?]/g, "");
    const IDX = { "ibex": "^IBEX", "ibex 35": "^IBEX", "ibex35": "^IBEX", "nasdaq": "^IXIC", "nasdaq 100": "^NDX", "s&p 500": "^GSPC", "sp500": "^GSPC", "s&p500": "^GSPC", "dow jones": "^DJI", "dow": "^DJI", "dax": "^GDAXI", "euro stoxx 50": "^STOXX50E", "eurostoxx": "^STOXX50E", "cac 40": "^FCHI", "ftse 100": "^FTSE", "nikkei": "^N225", "nikkei 225": "^N225", "oro": "GC=F", "petroleo": "CL=F", "petróleo": "CL=F", "brent": "BZ=F" };
    const k0 = s.toLowerCase().trim();
    if (IDX[k0] && /^(ibex|nasdaq|s&p|sp500|dow jones|dax|euro ?stoxx|cac 40|ftse|nikkei)/i.test(k0)) return { sym: IDX[k0], q: k0 };
    const m = s.match(/^(?:acciones(?:\s+de)?|cotizaci[oó]n(?:\s+de)?|precio\s+(?:de\s+(?:la|las)\s+)?acci(?:[oó]n|ones)(?:\s+de)?|stock|ticker)\s+(.+)$/i) || s.match(/^(.+?)\s+(?:acciones|cotizaci[oó]n|en bolsa|stock|share price)$/i) || s.match(/^\$([A-Za-z.^=-]{1,12})$/);
    if (!m) return null;
    const k = m[1].toLowerCase().trim();
    if (IDX[k]) return { sym: IDX[k], q: k };
    if (/^(la|las|el|los|una|un|valores|gracias|comprar|invertir|empresa|empresas|mercado|hoy|baratas|bolsa)$/.test(k)) return null;
    return { q: m[1].trim(), strict: !/^\$/.test(s) };
  }, run: async (m, el) => {
    let sym = m.sym, name = "";
    if (!sym) {
      const j = await net("https://query2.finance.yahoo.com/v1/finance/search?" + new URLSearchParams({ q: m.q, quotesCount: "6", newsCount: "0", lang: "es-ES", region: "ES" }), { json: true });
      const RANK = { EQUITY: 0, ETF: 1, INDEX: 2, CRYPTOCURRENCY: 3, MUTUALFUND: 4 }, MAIN = /^(MCE|NMS|NYQ|NGM|NCM|ASE|GER|PAR|LSE|AMS|MIL)$/;
      const norm = t => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const w = norm(m.q).split(/\s+/)[0];
      const qs = (j.quotes || []).filter(x => x.quoteType in RANK && (!m.strict || norm((x.shortname || "") + " " + (x.longname || "") + " " + x.symbol).includes(w)))
        .sort((a, b) => RANK[a.quoteType] - RANK[b.quoteType] || (MAIN.test(b.exchange) - MAIN.test(a.exchange)));
      const best = (SET.region === "es" && qs.find(x => x.exchange === "MCE" && x.quoteType === "EQUITY")) || qs[0]; if (!best) throw new Error("sin valor");
      sym = best.symbol; name = best.shortname || best.longname || "";
    }
    const RANGES = [["1D", "1d", "5m"], ["5D", "5d", "30m"], ["1M", "1mo", "1d"], ["6M", "6mo", "1d"], ["1A", "1y", "1wk"], ["5A", "5y", "1mo"]];
    const draw = async (ri) => {
      const [lab, range, interval] = RANGES[ri];
      const j = await net(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`, { json: true });
      const r = j.chart?.result?.[0]; if (!r) throw new Error("sin datos");
      const meta = r.meta, ts = r.timestamp || [], cl = (r.indicators?.quote?.[0]?.close || []).map(Number);
      const pts = ts.map((t, i) => [t, cl[i]]).filter(p => isFinite(p[1]) && p[1] > 0);
      if (ri === 0 && pts.length < 3) return draw(1);
      const price = meta.regularMarketPrice ?? pts.at(-1)?.[1], base = ri === 0 ? (meta.chartPreviousClose ?? meta.previousClose ?? pts[0]?.[1]) : pts[0]?.[1];
      const ch = price - base, pct = base ? ch / base * 100 : 0, up = ch >= 0, col = up ? "var(--ok)" : "var(--bad)";
      const W = 600, H = 150, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys, base), y1 = Math.max(...ys, base);
      const X = t => (t - x0) / ((x1 - x0) || 1) * W, Y = v => H - 8 - (v - y0) / ((y1 - y0) || 1) * (H - 16);
      const line = pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(" ");
      const cur = meta.currency || "", nf = v => v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 });
      const fmtT = t => { const d = new Date(t * 1000); return ri <= 1 ? d.toLocaleString("es-ES", { weekday: ri ? "short" : undefined, hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: ri >= 4 ? "numeric" : undefined }); };
      el.innerHTML = card(`bolsa · ${esc(meta.fullExchangeName || meta.exchangeName || "")} · ${esc(sym)}`, `<div style="font:600 20px var(--serif);margin-bottom:6px">${esc(meta.longName || meta.shortName || name || sym)}</div>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap"><div class="big">${nf(price)} <small>${esc(cur)}</small></div><div style="font:15px var(--mono);color:${col}">${up ? "+" : "−"}${nf(Math.abs(ch))} (${up ? "+" : "−"}${Math.abs(pct).toFixed(2).replace(".", ",")}%) <span style="color:var(--dim);font-size:12px">${ri === 0 ? "hoy" : lab}</span></div></div>
        <div style="position:relative;margin-top:14px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:150px;display:block" id="sc"><line x1="0" x2="${W}" y1="${Y(base)}" y2="${Y(base)}" stroke="#2e2e35" stroke-dasharray="3 4"/><path d="${line} L ${W} ${H} L 0 ${H} Z" fill="${up ? "#8aa38414" : "#b98a7e14"}"/><path d="${line}" fill="none" stroke="${up ? "#8aa384" : "#b98a7e"}" stroke-width="1.6" vector-effect="non-scaling-stroke"/><line id="sx" y1="0" y2="${H}" stroke="#3f3f46" style="display:none" vector-effect="non-scaling-stroke"/></svg><div id="st" class="sm" style="margin:6px 0 0;font-family:var(--mono);font-size:12px;min-height:18px">máx ${nf(Math.max(...ys))} · mín ${nf(Math.min(...ys))}</div></div>
        <div class="row" style="gap:6px">${RANGES.map(([l], i) => `<button class="btn ${i === ri ? "" : "ghost"}" data-r="${i}" style="height:28px;padding:0 10px;font-family:var(--mono)${i === ri ? ";border-color:var(--dim);color:var(--txt)" : ""}">${l}</button>`).join("")}<span class="sm" style="margin:0 0 0 auto;font-size:11.5px">Yahoo Finance · puede llevar retraso · no es un consejo de inversión</span></div>`);
      $$("[data-r]", el).forEach(b => b.onclick = () => draw(+b.dataset.r).catch(() => {}));
      const svg = $("#sc", el), sx = $("#sx", el), st = $("#st", el), def = st.textContent;
      svg.onmousemove = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; let best = pts[0]; for (const p of pts) if (Math.abs(X(p[0]) - x) < Math.abs(X(best[0]) - x)) best = p; sx.setAttribute("x1", X(best[0])); sx.setAttribute("x2", X(best[0])); sx.style.display = ""; st.textContent = fmtT(best[0]) + " · " + nf(best[1]) + " " + cur; };
      svg.onmouseleave = () => { sx.style.display = "none"; st.textContent = def; };
    };
    await draw(0);
  } },

  { id: "sun", test: q => {
    const s = q.trim().replace(/[¿?]/g, "");
    const m = s.match(/^(?:a\s+qu[eé]\s+hora\s+)?(?:(?:es|sale|se pone)\s+(?:el\s+)?)?(amanecer|amanece|anochecer|anochece|atardecer|atardece|puesta (?:del?|de) sol|salida (?:del?|de) sol|sale el sol|se pone el sol|horas de luz|hora dorada|sunrise|sunset)(?:\s+(hoy|mañana))?(?:\s+(?:en|de)\s+(.+?))?(?:\s+(hoy|mañana))?$/i);
    return m ? { city: (m[3] || "").trim(), tomorrow: /mañana/i.test((m[2] || "") + (m[4] || "")) } : null;
  }, run: async (m, el) => {
    const g = await geocode(m.city || SET.city || "Madrid");
    const j = await net("https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({ latitude: g.lat, longitude: g.lon, daily: "sunrise,sunset,daylight_duration", timezone: "auto", forecast_days: "3" }), { json: true });
    const d = j.daily, i = m.tomorrow ? 1 : 0, hm = s => s.slice(11, 16), mins = s => +s.slice(11, 13) * 60 + +s.slice(14, 16);
    const dur = sec => `${Math.floor(sec / 3600)} h ${Math.round(sec % 3600 / 60)} min`;
    const diff = Math.round((d.daylight_duration[i + 1] - d.daylight_duration[i]) / 60);
    const gold = mins(d.sunset[i]) - 60, gh = `${String(Math.floor(gold / 60)).padStart(2, "0")}:${String(gold % 60).padStart(2, "0")}`;
    el.innerHTML = card(`sol · ${esc(g.name)}${g.where ? ", " + esc(g.where) : ""} · ${m.tomorrow ? "mañana" : "hoy"}`, `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px">
      <div><div class="sm" style="margin:0 0 4px">amanecer</div><div class="big">${hm(d.sunrise[i])}</div></div>
      <div><div class="sm" style="margin:0 0 4px">atardecer</div><div class="big">${hm(d.sunset[i])}</div></div>
      <div><div class="sm" style="margin:0 0 4px">horas de luz</div><div class="big" style="font-size:26px">${dur(d.daylight_duration[i])}</div></div></div>
      <div class="sm" style="margin-top:12px">Hora dorada desde las ${gh} · ${diff === 0 ? "mañana la misma luz" : `mañana ${diff > 0 ? "+" + diff : "−" + Math.abs(diff)} min de luz`} · horas locales</div>`);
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
  // la primera respuesta que encaja; si al final no puede responder (p. ej. no es un equipo de verdad), se prueba la siguiente
  for (const a of ANSWERS) {
    let m = null; try { m = a.test(q); } catch {} if (!m) continue;
    const el = document.createElement("div"); box.appendChild(el);
    el.innerHTML = `<div class="ans"><div class="sk" style="width:40%;height:12px;margin-bottom:14px"></div><div class="sk" style="width:60%;height:30px"></div></div>`;
    try { await a.run(m, el); return true; } catch (e) { el.remove(); if (!document.body.contains(box)) return false; }
  }
  return false;
}
