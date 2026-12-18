/* Raíces exactas (surds): simplificar, operar y racionalizar denominadores, con los pasos. */
(() => {
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const R = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return [n / g, d / g]; };
  const add = (a, b) => R(a[0] * b[1] + b[0] * a[1], a[1] * b[1]), mul = (a, b) => R(a[0] * b[0], a[1] * b[1]), neg = a => [-a[0], a[1]], inv = a => R(a[1], a[0]);
  // √m = k√n con n libre de cuadrados
  const split = m => { let k = 1, n = m; for (let f = 2; f * f <= n; f++) while (n % (f * f) === 0) { n /= f * f; k *= f; } return [k, n]; };
  // valor: Map n → coeficiente racional (n = 1 es la parte racional)
  const V = (n, c) => new Map([[n, c]]);
  const clean = v => { for (const [n, c] of v) if (c[0] === 0) v.delete(n); return v; };
  const vadd = (a, b) => { const r = new Map(a); for (const [n, c] of b) r.set(n, r.has(n) ? add(r.get(n), c) : c); return clean(r); };
  const vneg = a => new Map([...a].map(([n, c]) => [n, neg(c)]));
  const vmul = (a, b) => { let r = new Map(); for (const [n1, c1] of a) for (const [n2, c2] of b) { const [k, n] = split(n1 * n2); r = vadd(r, V(n, mul(mul(c1, c2), [k, 1]))); } return clean(r); };
  const isRat = v => [...v.keys()].every(n => n === 1);
  const ratOf = v => v.get(1) || [0, 1];

  // ---------- análisis ----------
  function prep(s) {
    return s.toLowerCase().replace(/ra[ií]z(?: cuadrada)? de\s*(\d+)/g, "√$1").replace(/sqrt\s*\(/g, "√(").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, ".").replace(/\s+/g, "");
  }
  function parse(src) {
    const t = src.match(/\d+(?:\.\d+)?|√|[-+*/^()]/g) || []; if (t.join("") !== src) throw new Error("no entiendo");
    let i = 0; const peek = () => t[i], next = () => t[i++];
    const atomStart = k => k && (/^\d/.test(k) || k === "√" || k === "(");
    const prim = () => {
      const k = next();
      if (k === "(") { const e = sum(); if (next() !== ")") throw new Error("paréntesis"); return e; }
      if (k === "√") { const a = peek() === "(" ? prim() : { o: "n", v: num(next()) }; return { o: "r", a }; }
      if (k === "-") return { o: "neg", a: pow() };
      if (/^\d/.test(k)) return { o: "n", v: num(k) };
      throw new Error("no entiendo");
    };
    const num = k => { if (!k || !/^\d/.test(k)) throw new Error("falta un número"); const [a, b = ""] = k.split("."); return R(+(a + b), 10 ** b.length); };
    const pow = () => { const b = prim(); if (peek() === "^") { next(); const e = pow(); return { o: "^", a: b, b: e }; } return b; };
    const prod = () => { let a = pow(); for (;;) { if (peek() === "*" || peek() === "/") { const o = next(); a = { o, a, b: pow() }; } else if (atomStart(peek())) a = { o: "*", a, b: pow(), imp: true }; else return a; } };
    const sum = () => { let a = peek() === "-" ? (next(), { o: "neg", a: prod() }) : prod(); while (peek() === "+" || peek() === "-") { const o = next(); a = { o, a, b: prod() }; } return a; };
    const e = sum(); if (i < t.length) throw new Error("sobra algo"); return e;
  }

  // ---------- HTML ----------
  const fr = (a, b) => `<span class="mf"><span>${a}</span><span>${b}</span></span>`;
  const rH = r => r[1] === 1 ? String(r[0]).replace("-", "−") : (r[0] < 0 ? "−" : "") + fr(Math.abs(r[0]), r[1]);
  function vH(v, rf) {
    if (!v.size) return "0";
    // la parte racional va delante, salvo que sea negativa y haya raíces positivas (√3 − 1) o se pida la raíz primero
    const terms = [...v].sort((a, b) => a[0] - b[0]); if (terms.length > 1 && terms[0][0] === 1 && (rf || terms[0][1][0] < 0 && terms.some(([n, c]) => n !== 1 && c[0] > 0))) terms.push(terms.shift());
    const L = terms.reduce((l, [, c]) => l * c[1] / gcd(l, c[1]), 1);
    const body = terms.map(([n, c], i) => { const k = c[0] * L / c[1], s = k < 0 ? (i ? " − " : "−") : (i ? " + " : ""), a = Math.abs(k); return s + (n === 1 ? a : (a === 1 ? "" : a) + "√" + n); }).join("");
    return L === 1 ? body : fr(body, L);
  }
  const vVal = v => [...v].reduce((s, [n, c]) => s + c[0] / c[1] * Math.sqrt(n), 0);

  // ---------- evaluación con pasos ----------
  function run(src) {
    const steps = [], ast = parse(prep(src)), seen = new Set();
    const ev = n => {
      switch (n.o) {
        case "n": return V(1, n.v);
        case "neg": return vneg(ev(n.a));
        case "+": return vadd(ev(n.a), ev(n.b));
        case "-": return vadd(ev(n.a), vneg(ev(n.b)));
        case "*": { const x = ev(n.a), y = ev(n.b), r = vmul(x, y); if (x.size > 1 && y.size > 1) steps.push(["multiplica término a término", `(${vH(x)})(${vH(y)}) = ${vH(r)}`]); return r; }
        case "r": {
          const a = ev(n.a); if (!isRat(a)) throw new Error("solo sé raíces de números");
          let [p, q] = ratOf(a); if (p < 0) throw new Error("raíz de un negativo");
          // √(p/q) = √(pq)/q
          const m = p * q, [k, s] = split(m), out = V(s, R(k, q));
          if (!seen.has(p + "/" + q) && (k > 1 || q > 1)) { seen.add(p + "/" + q);
            if (q === 1) steps.push(["simplifica la raíz", `√${m} = ${k > 1 && s > 1 ? `√(${k * k} · ${s}) = √${k * k} · √${s} = ` : ""}${vH(out)}`]);
            else steps.push(["simplifica la raíz", `√${fr(p, q)} = ${fr("√" + p, "√" + q)} = ${vH(out)}`]); }
          return out;
        }
        case "^": {
          const e = ev(n.b), bb = ev(n.a);
          // potencias de exponente fraccionario con raíz exacta: 27^(−2/3) = 1/(∛27)² = 1/9
          if (isRat(e) && ratOf(e)[1] > 1 && isRat(bb) && ratOf(bb)[0] > 0) {
            const [p, q] = ratOf(e), [bn, bd] = ratOf(bb), rt = x => { const r = Math.round(x ** (1 / q)); return r ** q === x ? r : null; }, rn = rt(bn), rd = rt(bd);
            if (rn != null && rd != null) {
              const root = R(rn, rd), pw = Math.abs(p); let res = [1, 1]; for (let j = 0; j < pw; j++) res = mul(res, root); if (p < 0) res = inv(res);
              const idx = q === 2 ? "√" : q === 3 ? "∛" : q === 4 ? "∜" : `<sup>${q}</sup>√`, bH = rH(ratOf(bb)), base = `${idx}${bb.get(1)[1] > 1 ? "(" + bH + ")" : bH}`;
              const sup = pw > 1 ? "<sup>" + pw + "</sup>" : "", rootH = root[1] > 1 && pw > 1 ? "(" + rH(root) + ")" : rH(root), wrap = x => p < 0 ? fr("1", x) : x;
              const parts = [`${ratOf(bb)[1] > 1 ? "(" + bH + ")" : bH}<sup>${p < 0 ? "−" : ""}${fr(pw, q)}</sup>`, wrap(pw > 1 ? `(${base})${sup}` : base), wrap(rootH + sup), rH(res)].filter((x, i, arr) => i === 0 || x !== arr[i - 1]);
              steps.push(["exponente fraccionario: el denominador es la raíz y el numerador la potencia", parts.join(" = ")]);
              return V(1, res);
            }
          }
          if (!isRat(e) || ratOf(e)[1] !== 1) { const er = ratOf(e); if (isRat(e) && er[1] === 2 && er[0] > 0) return ev({ o: "^", a: { o: "r", a: n.a }, b: { o: "n", v: [er[0], 1] } }); throw new Error("exponente raro"); }
          let k = ratOf(e)[0], b = ev(n.a), r = V(1, [1, 1]); if (Math.abs(k) > 12) throw new Error("exponente grande");
          for (let j = 0; j < Math.abs(k); j++) r = vmul(r, b);
          if (b.size > 1 && Math.abs(k) >= 2) steps.push(["desarrolla la potencia", `(${vH(b)})<sup>${Math.abs(k)}</sup> = ${Math.abs(k) === 2 ? `(${vH(b)})(${vH(b)}) = ` : ""}${vH(r)}`]);
          if (k < 0 && isRat(b)) { const pr = ratOf(r); steps.push(["exponente negativo: se da la vuelta", `${b.get(1) && b.get(1)[1] > 1 ? "(" + vH(b) + ")" : vH(b)}<sup>−${-k}</sup> = ${fr("1", (b.get(1) && b.get(1)[1] > 1 ? "(" + vH(b) + ")" : vH(b)) + "<sup>" + -k + "</sup>")} = ${rH(inv(pr))}`]); return V(1, inv(pr)); }
          return k < 0 ? divide(V(1, [1, 1]), r) : r;
        }
        case "/": return divide(ev(n.a), ev(n.b));
      }
    };
    function divide(a, b) {
      if (!b.size) throw new Error("división entre cero");
      if (isRat(b)) return vmul(a, V(1, inv(ratOf(b))));
      const ks = [...b.keys()].filter(n => n !== 1);
      if (ks.length > 1) throw new Error("denominador con dos raíces distintas");
      const n = ks[0], r0 = b.get(1) || [0, 1], c = b.get(n);
      if (r0[0] === 0) { // c√n: se multiplica por √n
        const top = vmul(a, V(n, [1, 1])), bot = mul(c, [n, 1]);
        steps.push(["racionaliza: multiplica arriba y abajo por √" + n, `${fr(vH(a), vH(b))} = ${fr(vH(a) === "1" ? "√" + n : "(" + vH(a) + ") · √" + n, "(" + vH(b) + ") · √" + n)} = ${fr(vH(top), rH(bot))}`]);
        return vmul(top, V(1, inv(bot)));
      }
      // conjugado: se cambia el signo del segundo término tal como se escribe (√3 − 1 → √3 + 1)
      const radFirst = r0[0] < 0 && c[0] > 0, conj = radFirst ? new Map([[n, c], [1, neg(r0)]]) : new Map([[1, r0], [n, neg(c)]]), top = vmul(a, conj), bot = ratOf(vmul(b, conj));
      const B = vH(b, radFirst), C2 = vH(conj, radFirst);
      steps.push(["racionaliza: multiplica arriba y abajo por el conjugado (" + C2 + ")", `${fr(vH(a), B)} = ${fr(vH(a) === "1" ? C2 : (a.size > 1 ? "(" + vH(a) + ")" : vH(a)) + "(" + C2 + ")", "(" + B + ")(" + C2 + ")")}`]);
      const sq1 = rH(mul(r0, r0)), sq2 = rH(mul(mul(c, c), [n, 1]));
      steps.push(["abajo queda una diferencia de cuadrados", `(${B})(${C2}) = ${radFirst ? sq2 + " − " + sq1 : sq1 + " − " + sq2} = ${rH(bot)}`]);
      if (!(isRat(a) && ratOf(a)[0] === ratOf(a)[1])) steps.push(["arriba", `(${vH(a)})(${C2}) = ${vH(top)}`]);
      return vmul(top, V(1, inv(bot)));
    }
    const v = ev(ast);
    return { v, html: vH(v), val: vVal(v), steps, hasRoot: /√/.test(prep(src)) };
  }
  window.SURD = { run, vH, prep, parse };
})();
