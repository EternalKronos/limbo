/* Cálculo simbólico pequeño: derivadas, tangentes y normales, integrales de polinomios y funciones sencillas.
   Trabaja con fracciones exactas (1/2, no 0,5) y escribe el resultado con exponentes y fracciones de verdad. */
"use strict";
const CAS = (() => {
  // ---------- fracciones ----------
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const R = (n, d = 1) => { if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) throw new Error("número no válido"); if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return [n / g, d / g]; };
  const fromDec = s => { s = String(s).replace(",", "."); if (/\//.test(s)) { const [a, b] = s.split("/"); const x = fromDec(a), y = fromDec(b); return R(x[0] * y[1], x[1] * y[0]); } const m = s.match(/^(-?)(\d*)(?:\.(\d+))?$/); if (!m) throw new Error("número"); const dec = m[3] || "", d = 10 ** dec.length; return R((m[1] ? -1 : 1) * (+(m[2] || 0) * d + +(dec || 0)), d); };
  const rAdd = (a, b) => R(a[0] * b[1] + b[0] * a[1], a[1] * b[1]), rMul = (a, b) => R(a[0] * b[0], a[1] * b[1]), rNeg = a => [-a[0], a[1]];
  const rPow = (a, k) => { if (k[1] !== 1) return null; let e = k[0], r = [1, 1], b = a; if (e < 0) { if (b[0] === 0) return null; b = R(b[1], b[0]); e = -e; } if (e > 64) return null; for (let i = 0; i < e; i++) r = rMul(r, b); return Math.abs(r[0]) > 1e12 || r[1] > 1e12 ? null : r; };
  const rVal = a => a[0] / a[1];
  // raíz exacta: 4^(1/2) = 2, 8^(1/3) = 2
  const rRoot = (a, k) => { if (k[0] !== 1 || a[0] < 0) return null; const n = Math.round(a[0] ** (1 / k[1])), d = Math.round(a[1] ** (1 / k[1])); return n ** k[1] === a[0] && d ** k[1] === a[1] ? [n, d] : null; };

  // ---------- nodos ----------
  const N = r => ({ k: "n", r: Array.isArray(r) ? r : R(r) }), X = { k: "x" }, C = n => ({ k: "c", n });
  const add = (...a) => ({ k: "+", a }), mul = (...a) => ({ k: "*", a }), pw = (b, e) => ({ k: "^", b, e }), fn = (f, a) => ({ k: "f", f, a });
  const isN = (n, v) => n.k === "n" && (v === undefined || (n.r[0] === v * n.r[1]));
  const key = n => JSON.stringify(n);
  const hasX = n => n.k === "x" || (n.a && (Array.isArray(n.a) ? n.a.some(hasX) : hasX(n.a))) || (n.b && hasX(n.b)) || (n.e && hasX(n.e));

  // ---------- lectura ----------
  const FNS = ["arcsin", "arccos", "arctan", "sqrt", "raiz", "sin", "sen", "cos", "tan", "tg", "sec", "ln", "log", "exp"];
  function parse(src) {
    const s = src.toLowerCase().replace(/\s+/g, " ").replace(/·|×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/²/g, "^2").replace(/³/g, "^3").replace(/\*\*/g, "^").trim();
    const tk = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === " ") { i++; continue; }
      if (/[\d.,]/.test(c)) { let j = i; while (j < s.length && /[\d.,]/.test(s[j])) j++; tk.push({ n: fromDec(s.slice(i, j).replace(/,$/, "")) }); i = j; continue; }
      if (/[a-z]/.test(c)) {
        let j = i; while (j < s.length && /[a-z]/.test(s[j])) j++; let w = s.slice(i, j);
        while (w) {   // «sinx», «2xsinx», «xe» → se separa en piezas conocidas
          const f = FNS.find(f => w.startsWith(f)); if (f) { tk.push({ f }); w = w.slice(f.length); continue; }
          if (w.startsWith("pi")) { tk.push({ c: "pi" }); w = w.slice(2); continue; }
          if (w[0] === "e") { tk.push({ c: "e" }); w = w.slice(1); continue; }
          if (w[0] === "x") { tk.push({ x: 1 }); w = w.slice(1); continue; }
          throw new Error("no entiendo «" + w + "»");
        }
        i = j; continue;
      }
      if ("+-*/^()".includes(c)) { tk.push({ o: c }); i++; continue; }
      throw new Error("símbolo «" + c + "»");
    }
    let p = 0;
    const peek = () => tk[p], eat = o => (tk[p] && tk[p].o === o) ? (p++, true) : false;
    const starts = t => t && (t.n || t.x || t.c || t.f || t.o === "(");
    function primary() {
      const t = peek(); if (!t) throw new Error("incompleto");
      if (t.n) { p++; return N(t.n); }
      if (t.x) { p++; return X; }
      if (t.c) { p++; return C(t.c); }
      if (t.f) {
        p++; let a;
        if (peek() && peek().o === "^" && tk[p + 1] && tk[p + 1].n && tk[p + 2] && (tk[p + 2].o === "(" || tk[p + 2].x)) { p++; const ex = N(tk[p].n); p++; a = fnArg(); return pw(mkFn(t.f, a), ex); }   // sin^2 x
        a = fnArg(); return mkFn(t.f, a);
      }
      if (eat("(")) { const v = expr(); if (!eat(")")) throw new Error("falta «)»"); return v; }
      throw new Error("no esperaba «" + (t.o || "") + "»");
    }
    function fnArg() {   // sin(…) o «sin 2x»: un producto de números y x sin operadores
      if (eat("(")) { const v = expr(); if (!eat(")")) throw new Error("falta «)»"); return v; }
      const fs = [power()]; while (peek() && (peek().n || peek().x || peek().c)) fs.push(power());
      return fs.length === 1 ? fs[0] : mul(...fs);
    }
    function power() { const b = primary(); if (eat("^")) return pw(b, unary()); return b; }
    function unary() { if (eat("-")) return mul(N(-1), unary()); if (eat("+")) return unary(); return power(); }
    function term() {
      let fs = [unary()];
      for (;;) {
        if (eat("*")) fs.push(unary());
        else if (eat("/")) fs.push(pw(unary(), N(-1)));
        else if (starts(peek())) fs.push(power());
        else break;
      }
      return fs.length === 1 ? fs[0] : mul(...fs);
    }
    function expr() { const ts = [term()]; for (;;) { if (eat("+")) ts.push(term()); else if (eat("-")) ts.push(mul(N(-1), term())); else break; } return ts.length === 1 ? ts[0] : add(...ts); }
    function mkFn(f, a) { f = { sen: "sin", tg: "tan", raiz: "sqrt" }[f] || f; if (f === "sqrt") return pw(a, N([1, 2])); if (f === "exp") return pw(C("e"), a); return fn(f, a); }
    const r = expr(); if (p < tk.length) throw new Error("sobra algo"); return r;
  }

  // ---------- simplificar ----------
  const rank = n => n.k === "n" ? 0 : n.k === "x" || (n.k === "^" && n.b.k === "x") ? 1 : n.k === "c" || (n.k === "^" && n.b.k === "c") ? 2 : n.k === "f" || (n.k === "^" && n.b.k === "f") ? 3 : 4;
  const degree = n => { if (n.k === "n") return -1; if (n.k === "x") return 1; if (n.k === "^" && n.b.k === "x" && isN(n.e)) return rVal(n.e.r); if (n.k === "*") { let d = 0, poly = true; for (const f of n.a) { const g = f.k === "n" ? 0 : degree(f); if (g === null) poly = false; else d += g; } return poly ? d : null; } return null; };
  const split = t => { if (t.k === "n") return [t.r, N(1)]; if (t.k === "*" && t.a[0].k === "n") { const rest = t.a.slice(1); return [t.a[0].r, rest.length === 1 ? rest[0] : mul(...rest)]; } return [[1, 1], t]; };
  // desarrollar: monomio·(suma) → suma de productos; con «fuerte», también (suma)ⁿ y (suma)(suma)
  const mono = f => f.k === "n" || f.k === "x" || f.k === "c" || (f.k === "^" && (f.b.k === "x" || f.b.k === "c" || f.b.k === "n") && !hasX(f.e));
  function expand(n, strong) {
    if (n.k === "+") return simp(add(...n.a.map(t => expand(t, strong))));
    if (n.k === "^" && strong && n.b.k === "+" && isN(n.e) && n.e.r[1] === 1 && n.e.r[0] >= 2 && n.e.r[0] <= 5) return expand(mul(...Array(n.e.r[0]).fill(n.b)), strong);
    if (n.k === "*") {
      const fs = n.a.map(f => f.k === "+" || (strong && f.k === "^") ? expand(f, strong) : f);
      const sums = fs.filter(f => f.k === "+"), rest = fs.filter(f => f.k !== "+");
      if (!sums.length || (!strong && (sums.length > 1 || !rest.every(mono)))) return simp(mul(...fs));
      let acc = [mul(...rest)];
      for (const S of sums) { const nx = []; for (const a of acc) for (const t of S.a) nx.push(mul(a, t)); acc = nx; if (acc.length > 60) return simp(mul(...fs)); }
      return simp(add(...acc.map(t => expand(simp(t), strong))));
    }
    return n;
  }
  function simp(n) {
    if (n.k === "n" || n.k === "x" || n.k === "c") return n;
    if (n.k === "f") {
      const a = simp(n.a);
      if (n.f === "ln" && a.k === "c" && a.n === "e") return N(1);
      if ((n.f === "ln" || n.f === "log") && isN(a, 1)) return N(0);
      if (n.f === "ln" && a.k === "^" && a.b.k === "c" && a.b.n === "e") return a.e;
      if ((n.f === "sin" || n.f === "tan" || n.f === "arcsin" || n.f === "arctan") && isN(a, 0)) return N(0);
      if (n.f === "cos" && isN(a, 0)) return N(1);
      return fn(n.f, a);
    }
    if (n.k === "^") {
      let b = simp(n.b), e = simp(n.e);
      if (isN(e, 0)) return N(1);
      if (isN(e, 1)) return b;
      if (isN(b, 0)) return N(0);
      if (isN(b, 1)) return N(1);
      if (b.k === "n" && e.k === "n") { let r = rPow(b.r, e.r) || rRoot(b.r, e.r); if (!r) { const rt = rRoot(b.r, [1, e.r[1]]); if (rt) r = rPow(rt, [e.r[0], 1]); } if (r) return N(r); }
      if (b.k === "^" && e.k === "n" && b.e.k === "n") return simp(pw(b.b, N(rMul(b.e.r, e.r))));
      if (b.k === "c" && b.n === "e" && e.k === "f" && e.f === "ln") return e.a;
      if (b.k === "*" && e.k === "n" && e.r[1] === 1) return simp(mul(...b.a.map(f => pw(f, e))));
      return pw(b, e);
    }
    if (n.k === "*") {
      let fs = []; for (const f of n.a.map(simp)) { if (f.k === "*") fs.push(...f.a); else fs.push(f); }
      let coef = [1, 1]; const groups = new Map();
      for (const f of fs) {
        if (f.k === "n") { coef = rMul(coef, f.r); continue; }
        const base = f.k === "^" ? f.b : f, ex = f.k === "^" ? f.e : N(1), kb = key(base);
        const g = groups.get(kb); if (g) g.e = simp(add(g.e, ex)); else groups.set(kb, { b: base, e: ex });
      }
      if (coef[0] === 0) return N(0);
      let out = [];
      for (const { b, e } of groups.values()) { const t = simp(pw(b, e)); if (t.k === "n") coef = rMul(coef, t.r); else if (t.k === "*") out.push(...t.a.filter(x => x.k !== "n" || (coef = rMul(coef, x.r), false))); else out.push(t); }
      out.sort((a, b) => rank(a) - rank(b) || (degree(b) || 0) - (degree(a) || 0));
      if (!out.length) return N(coef);
      if (coef[0] === coef[1] && out.length === 1) return out[0];
      return coef[0] === coef[1] ? mul(...out) : mul(N(coef), ...out);
    }
    if (n.k === "+") {
      let ts = []; for (const t of n.a.map(simp)) { if (t.k === "+") ts.push(...t.a); else ts.push(t); }
      const groups = new Map(); let c0 = [0, 1];
      for (const t of ts) { if (t.k === "n") { c0 = rAdd(c0, t.r); continue; } const [c, rest] = split(t), kr = key(rest); const g = groups.get(kr); if (g) g.c = rAdd(g.c, c); else groups.set(kr, { c, rest }); }
      let out = [];
      for (const { c, rest } of groups.values()) { if (c[0] === 0) continue; out.push(simp(c[0] === c[1] ? rest : mul(N(c), rest))); }
      if (c0[0] !== 0) out.push(N(c0));
      const dg = t => t.k === "n" ? 0 : degree(t);
      out = out.map((t, i) => [t, i]).sort((A, B) => { const da = dg(A[0]), db = dg(B[0]); if (da !== null && db !== null) return db - da || A[1] - B[1]; if (da === null && db === null) return A[1] - B[1]; return da === null ? -1 : 1; }).map(x => x[0]);
      if (!out.length) return N(0);
      return out.length === 1 ? out[0] : add(...out);
    }
    return n;
  }

  // ---------- derivar ----------
  function d(n) {
    if (!hasX(n)) return N(0);
    switch (n.k) {
      case "x": return N(1);
      case "+": return add(...n.a.map(d));
      case "*": return add(...n.a.map((f, i) => mul(...n.a.map((g, j) => i === j ? d(g) : g))));
      case "^": {
        const { b, e } = n;
        if (!hasX(e)) return mul(e, pw(b, add(e, N(-1))), d(b));
        if (!hasX(b)) return mul(n, b.k === "c" && b.n === "e" ? N(1) : fn("ln", b), d(e));
        return mul(n, add(mul(d(e), fn("ln", b)), mul(e, d(b), pw(b, N(-1)))));
      }
      case "f": {
        const u = n.a, du = d(u);
        const D = { sin: () => fn("cos", u), cos: () => mul(N(-1), fn("sin", u)), tan: () => pw(fn("cos", u), N(-2)), sec: () => mul(fn("sec", u), fn("tan", u)),
          ln: () => pw(u, N(-1)), log: () => pw(mul(u, fn("ln", N(10))), N(-1)), arcsin: () => pw(add(N(1), mul(N(-1), pw(u, N(2)))), N([-1, 2])),
          arccos: () => mul(N(-1), pw(add(N(1), mul(N(-1), pw(u, N(2)))), N([-1, 2]))), arctan: () => pw(add(N(1), pw(u, N(2))), N(-1)) }[n.f];
        if (!D) throw new Error("no sé derivar " + n.f);
        return mul(D(), du);
      }
    }
    throw new Error("no sé derivar esto");
  }

  // ---------- integrar (términos sencillos) ----------
  function integ(n) {
    const ts = n.k === "+" ? n.a : [n], out = [];
    for (const t of ts) {
      const [c, rest] = split(t);
      if (!hasX(rest)) { out.push(mul(N(c), rest, X)); continue; }
      const deg = degree(rest);
      if (deg !== null && rest.k !== "*") {
        const e = rest.k === "x" ? [1, 1] : rest.e.r;
        if (e[0] === -e[1]) { out.push(mul(N(c), fn("ln", fn("abs", X)))); continue; }
        const e1 = rAdd(e, [1, 1]); out.push(mul(N(rMul(c, R(e1[1], e1[0]))), pw(X, N(e1)))); continue;
      }
      const lin = a => { const s = simp(a); if (s.k === "x") return [1, 1]; if (s.k === "*" && s.a.length === 2 && s.a[0].k === "n" && s.a[1].k === "x") return s.a[0].r; return null; };
      if (rest.k === "f" && (rest.f === "sin" || rest.f === "cos")) { const k = lin(rest.a); if (k) { out.push(mul(N(rMul(c, R(rest.f === "sin" ? -k[1] : k[1], k[0]))), fn(rest.f === "sin" ? "cos" : "sin", rest.a))); continue; } }
      if (rest.k === "^" && rest.b.k === "c" && rest.b.n === "e") { const k = lin(rest.e); if (k) { out.push(mul(N(rMul(c, R(k[1], k[0]))), rest)); continue; } }
      throw new Error("no sé integrar " + text(t));
    }
    return simp(add(...out));
  }

  // ---------- evaluar ----------
  function ev(n, x) {
    switch (n.k) {
      case "n": return rVal(n.r); case "x": return x; case "c": return n.n === "pi" ? Math.PI : Math.E;
      case "+": return n.a.reduce((s, t) => s + ev(t, x), 0);
      case "*": return n.a.reduce((s, t) => s * ev(t, x), 1);
      case "^": return Math.pow(ev(n.b, x), ev(n.e, x));
      case "f": { const a = ev(n.a, x); return { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: v => 1 / Math.cos(v), ln: Math.log, log: Math.log10, abs: Math.abs, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan }[n.f](a); }
    }
  }
  function evR(n, x) {   // exacto cuando se puede (polinomios en un punto racional)
    switch (n.k) {
      case "n": return n.r; case "x": return x;
      case "+": { let s = [0, 1]; for (const t of n.a) { const v = evR(t, x); if (!v) return null; s = rAdd(s, v); } return s; }
      case "*": { let s = [1, 1]; for (const t of n.a) { const v = evR(t, x); if (!v) return null; s = rMul(s, v); } return s; }
      case "^": { const b = evR(n.b, x), e = evR(n.e, x); if (!b || !e) return null; const r = rPow(b, e) || rRoot(b, e); if (r) return r; const rt = rRoot(b, [1, e[1]]); return rt ? rPow(rt, [e[0], 1]) : null; }
      default: return null;
    }
  }

  // ---------- escribir ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const frac = (a, b) => `<span class="mf"><span>${a}</span><span>${b}</span></span>`;
  const rH = r => r[1] === 1 ? String(r[0]).replace("-", "−") : (r[0] < 0 ? "−" : "") + frac(Math.abs(r[0]), r[1]);
  const neg = t => (t.k === "n" && t.r[0] < 0) || (t.k === "*" && t.a[0].k === "n" && t.a[0].r[0] < 0);
  const absT = t => t.k === "n" ? N(rNeg(t.r)) : (isN(N(rNeg(t.a[0].r)), 1) ? (t.a.length === 2 ? t.a[1] : mul(...t.a.slice(1))) : mul(N(rNeg(t.a[0].r)), ...t.a.slice(1)));
  const supT = n => n.k === "n" ? (n.r[1] === 1 ? String(n.r[0]).replace("-", "−") : (n.r[0] < 0 ? "−" : "") + Math.abs(n.r[0]) + "⁄" + n.r[1]) : H(n, 0);
  const fname = { sin: "sen", cos: "cos", tan: "tg", sec: "sec", ln: "ln", log: "log", arcsin: "arcsen", arccos: "arccos", arctan: "arctg" };
  function H(n, prec = 0) {
    switch (n.k) {
      case "n": return n.r[0] < 0 && prec > 1 ? "(" + rH(n.r) + ")" : rH(n.r);
      case "x": return "<i>x</i>";
      case "c": return n.n === "pi" ? "π" : "<i>e</i>";
      case "f": { if (n.f === "abs") return "|" + H(n.a) + "|"; const a = n.a; if (a.k === "f" && a.f === "abs") return fname[n.f] + H(a); const simple = a.k === "x" || (a.k === "*" && a.a.length === 2 && a.a[0].k === "n" && a.a[0].r[1] === 1 && a.a[0].r[0] > 0 && a.a[1].k === "x"); return fname[n.f] + (simple ? "&#8196;" + H(a) : "(" + H(a) + ")"); }
      case "+": { const s = n.a.map((t, i) => i === 0 ? H(t, 1) : neg(t) ? " − " + H(absT(t), 1) : " + " + H(t, 1)).join(""); return prec > 1 ? "(" + s + ")" : s; }
      case "^": {
        const { b, e } = n;
        if (e.k === "n" && e.r[0] < 0) { const ne = rNeg(e.r); return frac("1", ne[0] === 1 && ne[1] === 1 ? H(b, 2) : H(pw(b, N(ne)), 2)); }
        if (isN(e) && e.r[0] === 1 && e.r[1] === 2) return "√" + (b.k === "x" || b.k === "n" ? H(b, 3) : "<span class='mr'>" + H(b) + "</span>");
        if (b.k === "f" && e.k === "n" && e.r[1] === 1 && e.r[0] > 0) { const a = b.a; const simple = a.k === "x"; return fname[b.f] + "<sup>" + e.r[0] + "</sup>" + (simple ? "&#8196;" + H(a) : "(" + H(a) + ")"); }
        const bb = b.k === "x" || b.k === "c" || (b.k === "n" && b.r[1] === 1 && b.r[0] >= 0) ? H(b, 3) : "(" + H(b) + ")";
        return bb + "<sup>" + supT(e) + "</sup>";
      }
      case "*": {
        let coef = [1, 1]; const num = [], den = [];
        for (const f of n.a) { if (f.k === "n") coef = rMul(coef, f.r); else if (f.k === "^" && f.e.k === "n" && f.e.r[0] < 0) { const ne = rNeg(f.e.r); den.push(ne[0] === 1 && ne[1] === 1 ? f.b : pw(f.b, N(ne))); } else num.push(f); }
        const sign = coef[0] < 0 ? "−" : "", cn = Math.abs(coef[0]), cd = coef[1];
        const isF = f => f.k === "f" || (f.k === "^" && (f.b.k === "f" || f.b.k === "c"));
        const join = fs => fs.map((f, i) => { const h = H(f, 2); if (!i) return h; const p = fs[i - 1]; return p.k === "n" || f.k === "n" ? "·" + h : isF(f) || isF(p) ? "&#8201;" + h : h; }).join("");
        let out;
        if (den.length || cd !== 1) {
          const top = (cn !== 1 || !num.length ? String(cn) : "") + join(num), bot = (cd !== 1 ? String(cd) : "") + join(den);
          out = sign + frac(top || "1", bot);
        } else out = sign + (cn !== 1 ? String(cn) + (num[0] && num[0].k === "n" ? "·" : "") : "") + join(num);
        return prec > 2 ? "(" + out + ")" : out;
      }
    }
    return "?";
  }
  function text(n) { const div = document.createElement("div"); div.innerHTML = H(n).replace(/<span class="mf"><span>(.*?)<\/span><span>(.*?)<\/span><\/span>/g, "($1)/($2)").replace(/<sup>(.*?)<\/sup>/g, "^$1"); return div.textContent; }
  const numH = v => { if (!Number.isFinite(v)) return "no existe"; const r = Math.round(v * 1e6) / 1e6; return String(r).replace("-", "−").replace(".", ","); };
  const valH = (n, x) => { const ex = Array.isArray(x) ? evR(n, x) : null; return ex ? rH(ex) : numH(ev(n, Array.isArray(x) ? rVal(x) : x)); };

  return { frac, rRoot, gcd, parse, simp, d: n => expand(simp(d(expand(simp(n), false))), false), integ: n => integ(expand(simp(n), true)), expand, ev, evR, H, rH, text, valH, numH, hasX, N, X, add, mul, pw, R, fromDec, rVal, rNeg, rMul, rAdd, isN, split };
})();
