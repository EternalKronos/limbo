/* Números complejos exactos (partes racionales) con pasos: suma, producto, cociente por el conjugado, potencias, raíces de negativos. */
window.CPLX = (() => {
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const R = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return [n / g, d / g]; };
  const ra = (a, b) => R(a[0] * b[1] + b[0] * a[1], a[1] * b[1]), rm = (a, b) => R(a[0] * b[0], a[1] * b[1]), rn = a => [-a[0], a[1]], rd = (a, b) => R(a[0] * b[1], a[1] * b[0]);
  const C = (re, im = [0, 1]) => [re, im];
  const add = (x, y) => C(ra(x[0], y[0]), ra(x[1], y[1])), sub = (x, y) => C(ra(x[0], rn(y[0])), ra(x[1], rn(y[1])));
  const mul = (x, y) => C(ra(rm(x[0], y[0]), rn(rm(x[1], y[1]))), ra(rm(x[0], y[1]), rm(x[1], y[0])));
  const conj = x => C(x[0], rn(x[1])), n2 = x => ra(rm(x[0], x[0]), rm(x[1], x[1]));
  const isReal = x => x[1][0] === 0;
  const fr = (a, b) => `<span class="mf"><span>${a}</span><span>${b}</span></span>`;
  const rH = (r, paren) => { const s = r[1] === 1 ? String(Math.abs(r[0])) : fr(Math.abs(r[0]), r[1]); return r[0] < 0 ? (paren ? "(−" + s + ")" : "−" + s) : s; };
  function H(z) {
    const [a, b] = z; if (b[0] === 0) return rH(a);
    const bi = (Math.abs(b[0]) === 1 && b[1] === 1 ? "" : rH([Math.abs(b[0]), b[1]])) + "<i>i</i>";
    if (a[0] === 0) return (b[0] < 0 ? "−" : "") + bi;
    return rH(a) + (b[0] < 0 ? " − " : " + ") + bi;
  }
  const P = z => (z[0][0] !== 0 && z[1][0] !== 0) || z[0][0] < 0 || z[1][0] < 0 ? "(" + H(z) + ")" : H(z);
  function modH(z) { // √(a²+b²) simplificada
    const s = n2(z), num = s[0] * s[1], den = s[1]; let k = 1, n = num; for (let f = 2; f * f <= n; f++) while (n % (f * f) === 0) { n /= f * f; k *= f; }
    const g = gcd(k, den), kk = k / g, dd = den / g, top = n === 1 ? String(kk) : (kk === 1 ? "" : kk) + "√" + n; return dd === 1 ? top : fr(top, dd);
  }
  function run(src) {
    const t = src.match(/\d+(?:\.\d+)?|i|√|[-+*/^()|]/g) || []; if (t.join("") !== src) throw new Error("no entiendo");
    const steps = []; let p = 0; const peek = () => t[p], next = () => t[p++];
    const num = k => { const [a, b = ""] = k.split("."); return R(+(a + b), 10 ** b.length); };
    const startA = k => k && (/^\d/.test(k) || k === "i" || k === "(" || k === "√");
    const prim = () => {
      const k = next();
      if (k === "(") { const e = sum(); if (next() !== ")") throw new Error(")"); return e; }
      if (k === "|") { const e = sum(); if (next() !== "|") throw new Error("|"); if (!isReal(e)) { const ms = modH(e); if (/√/.test(ms) || /mf/.test(ms)) throw new Error("módulo irracional"); } const s2 = n2(e), r = Math.round(Math.sqrt(s2[0] / s2[1]) * 1e9) / 1e9; const rr = R(Math.round(r * 1e6), 1e6); steps.push(["módulo", `|${H(e)}| = ${modH(e)}`]); return C(rr); }
      if (k === "i") return C([0, 1], [1, 1]);
      if (k === "√") { const neg = peek() === "-"; if (neg) next(); const e = peek() === "(" ? prim() : C(num(next())); if (!isReal(e)) throw new Error("raíz compleja"); let v = e[0]; if (neg) v = rn(v); if (v[0] >= 0) throw new Error("no es complejo");
        const m = -v[0] * v[1], d = v[1]; let k2 = 1, n = m; for (let f = 2; f * f <= n; f++) while (n % (f * f) === 0) { n /= f * f; k2 *= f; } if (n !== 1) throw new Error("raíz no exacta");
        const res = C([0, 1], R(k2, d)); steps.push(["raíz de un negativo: √−1 = i", `√(${rH(v)}) = √${rH(rn(v))} · √−1 = ${H(res)}`]); return res; }
      if (k === "-") return C(...mul(C([-1, 1]), pow()));
      if (/^\d/.test(k)) return C(num(k));
      throw new Error("no entiendo");
    };
    const pow = () => { const b = prim(); if (peek() === "^") { next(); const neg = peek() === "-"; if (neg) next(); const e = next(); if (!/^\d+$/.test(e)) throw new Error("exponente"); let n = +e; if (n > 64) throw new Error("grande");
      if (b[0][0] === 0 && b[0][1] === 1 && b[1][0] === 1 && b[1][1] === 1) { const r = n % 4, res = [C([1, 1]), C([0, 1], [1, 1]), C([-1, 1]), C([0, 1], [-1, 1])][neg ? (4 - r) % 4 : r]; steps.push(["potencias de i: se repiten cada 4 (i, −1, −i, 1)", `<i>i</i><sup>${neg ? "−" : ""}${n}</sup> = <i>i</i><sup>${neg ? "−" : ""}${n} mod 4</sup> = <i>i</i><sup>${neg ? (4 - r) % 4 : r}</sup> = ${H(res)}`]); return res; }
      let r = C([1, 1]); for (let j = 0; j < n; j++) r = mul(r, b);
      if (!isReal(b) && n >= 2) steps.push(["potencia (multiplicando " + n + " veces)", `${P(b)}<sup>${n}</sup> = ${H(r)}`]);
      return neg ? div(C([1, 1]), r) : r; } return b; };
    const div = (x, y) => {
      if (n2(y)[0] === 0) throw new Error("entre cero");
      if (isReal(y)) return C(rd(x[0], y[0]), rd(x[1], y[0]));
      const cj = conj(y), top = mul(x, cj), bot = n2(y);
      steps.push(["divide: multiplica arriba y abajo por el conjugado del denominador (" + H(cj) + ")", `${fr(H(x), H(y))} = ${fr(P(x) + P(cj), P(y) + P(cj))} = ${fr(H(top), rH(bot))}`]);
      steps.push(["abajo: (a + bi)(a − bi) = a² + b²", `${rH(y[0], true)}<sup>2</sup> + ${rH(y[1], true)}<sup>2</sup> = ${rH(bot)}`]);
      return C(rd(top[0], bot), rd(top[1], bot));
    };
    const prod = () => { let a = pow(); for (;;) { const k = peek();
      if (k === "*" || k === "/" || startA(k)) { if (k === "*" || k === "/") next(); const b = pow();
        if (k === "/") a = div(a, b);
        else { const r = mul(a, b); if (!isReal(a) && !isReal(b) && (a[0][0] !== 0 || b[0][0] !== 0)) steps.push(["multiplica término a término (recuerda que i² = −1)", `${P(a)}${P(b)} = ${rH(rm(a[0], b[0]))} ${rm(a[0], b[1])[0] < 0 ? "−" : "+"} ${rH([Math.abs(rm(a[0], b[1])[0]), rm(a[0], b[1])[1]])}<i>i</i> ${rm(a[1], b[0])[0] < 0 ? "−" : "+"} ${rH([Math.abs(rm(a[1], b[0])[0]), rm(a[1], b[0])[1]])}<i>i</i> ${rm(a[1], b[1])[0] < 0 ? "−" : "+"} ${rH([Math.abs(rm(a[1], b[1])[0]), rm(a[1], b[1])[1]])}<i>i</i><sup>2</sup> = ${H(r)}`]); a = r; }
      } else return a; } };
    const sum = () => { let a = peek() === "-" ? (next(), mul(C([-1, 1]), prod())) : prod(); while (peek() === "+" || peek() === "-") { const o = next(), b = prod(); a = o === "+" ? add(a, b) : sub(a, b); } return a; };
    const v = sum(); if (p < t.length) throw new Error("sobra");
    return { v, steps };
  }
  return { run, H, rH, modH };
})();
