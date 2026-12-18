/* Métrica española: separar en sílabas, acento, medir versos, rima y estrofa. Sin conexión. */
(() => {
  const VOW = "aeiouáéíóúü", STRONG = "aeoáéíóú", ACC = "áéíóú";
  const INSEP = new Set(["pl", "bl", "fl", "cl", "gl", "kl", "pr", "br", "fr", "cr", "gr", "kr", "tr", "dr"]);
  const plain = s => s.normalize("NFD").replace(/[\u0300\u0301]/g, "").normalize("NFC").replace(/ü/g, "u");

  // unidades: dígrafos como una sola consonante; la u muda de que/qui/gue/gui va con la consonante
  function units(w) {
    const u = [];
    for (let i = 0; i < w.length; i++) {
      const c = w[i], n = w[i + 1], d = c + (n || "");
      if (d === "ch" || d === "ll" || d === "rr") { u.push({ t: d, v: false }); i++; continue; }
      if ((c === "q" || c === "g") && n === "u" && /[eéií]/.test(w[i + 2] || "")) { u.push({ t: c + "u", v: false }); i++; continue; }
      if (c === "y") { u.push({ t: c, v: false }); continue; }
      u.push({ t: c, v: VOW.includes(c) });
    }
    // «y» final (hoy, rey, muy) es vocal; dentro de palabra, consonante
    u.forEach((x, i) => { if (x.t === "y") x.v = i === u.length - 1; });
    return u;
  }
  const strong = t => STRONG.includes(t), weakAcc = t => t === "í" || t === "ú";

  function syl(word) {
    const w = word.toLowerCase(), u = units(w);
    if (!u.some(x => x.v)) return [w];
    // núcleos: grupos de vocales que forman una sílaba
    const nuc = []; // [start,end] índices de unidades
    for (let i = 0; i < u.length; i++) {
      if (!u[i].v) continue;
      const last = nuc[nuc.length - 1];
      const hiato = (a, b) => (strong(a) && strong(b)) || weakAcc(a) || weakAcc(b) || (a === b);
      if (last && last[1] === i - 1 && !hiato(u[i - 1].t, u[i].t)) { last[1] = i; continue; }
      // la h entre vocales no impide el diptongo: prohi-bi-do, ahu-ma-do (pero hue-, hie- empiezan sílaba)
      if (last && last[1] === i - 2 && u[i - 1].t === "h" && !(u[i + 1] && u[i + 1].v) && !hiato(u[i - 2].t, u[i].t)) { last[1] = i; continue; }
      nuc.push([i, i]);
    }
    // reparto de consonantes entre núcleos
    const cuts = [];
    for (let k = 0; k < nuc.length - 1; k++) {
      const s = nuc[k][1] + 1, e = nuc[k + 1][0], n = e - s;
      const pair = (i) => u[i].t + u[i + 1].t;
      if (n <= 1) cuts.push(s);
      else if (n === 2) cuts.push(INSEP.has(pair(s)) ? s : s + 1);
      else if (n === 3) cuts.push(INSEP.has(pair(s + 1)) ? s + 1 : s + 2);
      else cuts.push(s + 2);
    }
    // prefijo sub- ante r o l: sub-ra-yar, sub-le-var
    if (/^sub[rl]/.test(w)) { const k = cuts.findIndex(c => u.slice(0, c).map(x => x.t).join("") === "su"); if (k >= 0) cuts[k] = 3; }
    const out = []; let a = 0;
    for (const c of cuts) { out.push(u.slice(a, c).map(x => x.t).join("")); a = c; }
    out.push(u.slice(a).map(x => x.t).join(""));
    return out;
  }
  function stressIdx(sy) {
    const i = sy.findIndex(s => /[áéíóú]/.test(s)); if (i >= 0) return i;
    if (sy.length === 1) return 0;
    const w = sy.join("");
    return /[aeiouns]$/.test(w) ? sy.length - 2 : sy.length - 1;
  }
  const TYPE = ["aguda", "llana", "esdrújula", "sobresdrújula"];
  function word(w) {
    const sy = syl(w), si = stressIdx(sy), from = sy.length - 1 - si;
    return { sy, si, type: sy.length === 1 ? "monosílaba" : TYPE[Math.min(3, from)], from };
  }
  // ¿lleva tilde según las reglas? (para explicarlo)
  function tildeRule(w) {
    const x = word(w.toLowerCase()), has = /[áéíóú]/.test(w), end = w.toLowerCase().slice(-1);
    if (x.sy.length === 1) return has ? "monosílaba con tilde diacrítica (para distinguirla de otra palabra igual)" : "monosílaba: no lleva tilde (salvo la diacrítica)";
    if (x.type === "aguda") return `aguda acabada en ${/[aeiouáéíóú]/.test(end) ? "vocal" : /[ns]/.test(end) ? "«" + end + "»" : "«" + end + "»"}: ${/[aeiouáéíóúns]/.test(plain(end)) ? "lleva tilde" : "no lleva tilde"}`;
    if (x.type === "llana") { const hi = has && /[íú]/.test(x.sy[x.si]) && x.sy.length > 1; return hi && /[aeiouns]$/.test(plain(w.toLowerCase())) ? "llana con hiato (la tilde rompe el diptongo)" : `llana acabada en ${/[aeiou]$/.test(plain(end)) ? "vocal" : "«" + end + "»"}: ${/[aeiouns]/.test(plain(end)) ? "no lleva tilde" : "lleva tilde"}`; }
    return x.type + ": siempre lleva tilde";
  }

  const vowelStart = w => /^h?[aeiouáéíóúü]/.test(w) && !/^h[iu][aeiouáéíóú]/.test(w) || w === "y";
  function tokens(line) { return (line.toLowerCase().match(/[a-záéíóúüñ]+/g) || []); }

  function verse(line) {
    const ws = tokens(line); if (!ws.length) return null;
    const W = ws.map(w => ({ w, ...word(w) }));
    let total = 0, sinal = 0, hiatos = 0, dipt = 0;
    const parts = [];
    W.forEach((x, i) => {
      total += x.sy.length;
      // hiatos internos (dos vocales fuertes seguidas en sílabas distintas) → posible sinéresis
      for (let k = 0; k < x.sy.length - 1; k++) if (/[aeoáéó]$/.test(x.sy[k]) && /^[aeoáéó]/.test(x.sy[k + 1])) hiatos++;
      // diptongos → posible diéresis
      for (const s of x.sy) if (/[iuü][aeo]|[aeo][iu]|iu|ui/.test(s.replace(/^(qu|gu)/, ""))) dipt++;
      let join = false;
      // la «y» entre dos vocales se une solo a una de ellas («ro·sa‿y a·zu·ce·na»)
      if (i > 0 && /[aeiouáéíóúüy]$/.test(W[i - 1].w) && vowelStart(x.w) && !(W[i - 1].w === "y" && W[i - 1].joined)) join = true;
      x.joined = join;
      if (join) { sinal++; parts.push("‿"); } else if (i) parts.push(" ");
      parts.push(x.sy.join("·"));
    });
    const lastW = W[W.length - 1], fin = lastW.sy.length === 1 || lastW.from === 0 ? 1 : lastW.from >= 2 ? -1 : 0;
    const phon = total - sinal, metric = phon + fin;
    return { line: line.trim(), shown: parts.join(""), phon, metric, fin, last: lastW, sinal, hiatos, dipt };
  }

  // rima: desde la vocal tónica hasta el final
  function rhyme(last) {
    const sy = last.sy.slice(last.si), s0 = sy[0];
    // vocal tónica dentro de la sílaba tónica: la acentuada, o la fuerte, o la segunda de iu/ui
    let m = s0.match(/[áéíóú]/) || s0.match(/[aeo]/) || s0.match(/[iuü](?=[^aeiouáéíóúü]*$)/) || s0.match(/[iuüy]/);
    const idx = m ? m.index : 0, tail = plain(s0.slice(idx) + sy.slice(1).join(""));
    const cons = tail;
    // asonante: tónica + última vocal (i→e, u→o en la final átona)
    const ton = plain(s0[idx] || "");
    let as = ton;
    if (sy.length > 1) {
      const lastS = plain(sy[sy.length - 1]); const vs = lastS.match(/[aeiou]/g) || [];
      let v = (lastS.match(/[aeo]/) || [vs[vs.length - 1] || ""])[0];
      if (v === "i") v = "e"; if (v === "u") v = "o";
      as += v;
    }
    return { cons, as };
  }

  const NAMES = { 2: "bisílabo", 3: "trisílabo", 4: "tetrasílabo", 5: "pentasílabo", 6: "hexasílabo", 7: "heptasílabo", 8: "octosílabo", 9: "eneasílabo", 10: "decasílabo", 11: "endecasílabo", 12: "dodecasílabo", 13: "tridecasílabo", 14: "alejandrino", 15: "pentadecasílabo", 16: "hexadecasílabo" };

  function poem(text) {
    const lines = text.split(/\n|\s\/\s?|\/(?=\s|$)/).map(s => s.trim()).filter(s => tokens(s).length);
    const V = lines.map(verse).filter(Boolean);
    // medida más repetida, para sugerir licencias
    const cnt = {}; V.forEach(v => cnt[v.metric] = (cnt[v.metric] || 0) + 1);
    const mode = +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0], regular = cnt[mode] >= Math.max(2, V.length * 0.5);
    // medidas «objetivo»: las que se repiten, y las parejas clásicas 7/11 y 5/7
    const T = new Set(Object.keys(cnt).filter(k => cnt[k] >= Math.max(2, V.length * 0.25) || +k === mode && cnt[k] >= 2).map(Number)), has = k => cnt[k] > 0;
    if (T.has(7) && (has(10) || has(12))) T.add(11); if (T.has(11) && (has(6) || has(8))) T.add(7); if (T.has(7) && (has(4) || has(6))) T.add(5);
    V.forEach(v => {
      v.note = ""; v.fix = v.metric;
      if (!T.size || T.has(v.metric)) return;
      const opts = [...T].map(t => ({ t, d: t - v.metric })).sort((x, y) => Math.abs(x.d) - Math.abs(y.d));
      for (const { t, d } of opts) {
        const w = [];
        if (d > 0 && d <= v.sinal) w.push(d > 1 ? d + " hiatos (sin sinalefa)" : "un hiato (sin sinalefa)");
        if (d > 0 && d <= v.dipt) w.push(d > 1 ? d + " diéresis" : "diéresis");
        if (d < 0 && -d <= v.hiatos) w.push("sinéresis");
        if (w.length) { v.note = `con ${w.join(" o con ")} da ${t}`; v.fix = t; break; }
      }
    });
    // rimas
    const R = V.map(v => rhyme(v.last));
    // primero se agrupa por rima consonante; si así casi nada rima, se prueba la asonante
    const group = useAs => { const gs = [], lt = []; R.forEach((r, i) => {
      let g = gs.find(g => g.cons === r.cons) || (useAs ? gs.find(g => g.as === r.as) : null);
      if (g) { if (g.cons !== r.cons) g.kind = "asonante"; g.members.push(i); } else gs.push(g = { cons: r.cons, as: r.as, kind: "consonante", members: [i] });
      lt[i] = g; }); return { gs, lt, rh: gs.filter(g => g.members.length > 1).reduce((s, g) => s + g.members.length, 0) }; };
    const c1 = group(false), c2 = group(true), useC = c1.rh >= V.length * 0.6 || c1.rh >= c2.rh;
    const letters = (useC ? c1 : c2).lt;
    let code = 0; const lbl = new Map();
    const out = V.map((v, i) => {
      const g = letters[i]; let L = "–";
      if (g.members.length > 1) { if (!lbl.has(g)) lbl.set(g, String.fromCharCode(97 + code++)); L = lbl.get(g); }
      if (L !== "–" && v.metric >= 9) L = L.toUpperCase();
      return { ...v, rh: L, kind: g.members.length > 1 ? g.kind : "", rcons: R[i].cons, ras: R[i].as };
    });
    let pat = out.map(x => x.rh).join("");
    const ms = out.map(x => x.fix);
    let st = stanza(out, pat, ms);
    if (/^romance/.test(st)) { out.forEach((v, i) => { v.rh = i % 2 ? (ms[i] >= 9 ? "A" : "a") : "–"; if (!(i % 2)) v.kind = ""; }); pat = out.map(x => x.rh).join(""); }
    return { verses: out, pattern: pat, mode: regular ? mode : null, stanza: st, kinds: [...new Set(out.map(x => x.kind).filter(Boolean))] };
  }

  function stanza(V, pat, ms) {
    const n = V.length, all = k => ms.every(m => m === k), low = pat.toLowerCase(), menor = ms.every(m => m <= 8), mayor = ms.every(m => m >= 9);
    const asonPares = n >= 4 && V.every((v, i) => i % 2 === 0 ? true : v.rh !== "–" && v.rh.toLowerCase() === V[1].rh.toLowerCase()) && V.filter((v, i) => i % 2 === 0).every(v => v.rh === "–" || v.rh.toLowerCase() !== V[1].rh.toLowerCase());
    if (n === 14 && all(11) && /^ABBAABBA/.test(pat)) return "soneto (dos cuartetos y dos tercetos, endecasílabos)";
    if (n === 14 && all(11)) return "posible soneto (14 endecasílabos)";
    if (n === 10 && all(8) && low === "abbaaccddc") return "décima espinela";
    if (n === 8 && all(11) && pat === "ABABABCC") return "octava real";
    if (n === 5 && ms.join() === "7,11,7,7,11" && low === "ababb") return "lira";
    if (n === 4 && ms.join() === "7,5,7,5") return "seguidilla";
    if (n === 3 && ms.join() === "5,7,5") return "haiku (5-7-5)";
    if (n === 4 && mayor && pat === "ABBA") return "cuarteto";
    if (n === 4 && mayor && pat === "ABAB") return "serventesio";
    if (n === 4 && menor && low === "abba") return "redondilla";
    if (n === 4 && menor && low === "abab") return "cuarteta";
    if (n === 4 && menor && /^–a–a$/.test(low)) return "copla (rima asonante en los pares)";
    if (n === 3 && mayor && (pat === "ABA" || pat === "A–A")) return "terceto";
    if (n === 3 && menor && low === "a–a") return "soleá";
    if (n === 2 && pat[0] === pat[1] && pat[0] !== "–") return "pareado";
    if (n === 5 && menor && !/(.)\1\1/.test(low) && !/–/.test(low) && new Set(low).size === 2 && low.slice(3) !== low[3] + low[3]) return "quintilla";
    if (n === 5 && mayor && !/–/.test(low) && new Set(low).size === 2) return "quinteto";
    if (n >= 6 && all(8) && asonPares) return "romance (octosílabos que riman en los pares; los impares quedan sueltos)";
    if (n >= 6 && mayor && asonPares) return "romance heroico / tirada con rima en los pares";
    if (n >= 4 && /^(–[a-z])+$/i.test(pat) && new Set(pat.replace(/–/g, "").toLowerCase()).size === 1) return "versos que riman en los pares (los impares, sueltos)";
    if (n >= 6 && ms.every(m => m === 7 || m === 11) && ms.some(m => m === 7) && ms.some(m => m === 11)) return "silva (heptasílabos y endecasílabos)";
    if (pat.split("").every(c => c === "–")) return "versos sueltos o libres (sin rima)";
    return "";
  }

  window.METRICA = { syl, word, verse, poem, tildeRule, NAMES, rhyme };
})();
