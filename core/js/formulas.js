/* Formulario de física: cada fórmula despejada para cada magnitud.
   Mini lenguaje de expresiones: + − * / ^, paréntesis, sqrt, sin, cos, asin, acos (en grados), pi. */
(() => {
  // ---------- análisis ----------
  function parse(src) {
    const t = src.match(/\d+(?:\.\d+)?(?:e[-+]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|[-+*/^()]/g) || []; let i = 0;
    const peek = () => t[i], next = () => t[i++];
    const prim = () => {
      const k = next();
      if (k === "(") { const e = add(); next(); return e; }
      if (k === "-") return { o: "neg", a: pow() };
      if (/^\d/.test(k)) return { o: "n", v: +k };
      if (["sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "ln"].includes(k)) { next(); const e = add(); next(); return { o: "f", f: k, a: e }; }
      if (k === "pi") return { o: "pi" };
      return { o: "v", v: k };
    };
    const pow = () => { const b = prim(); if (peek() === "^") { next(); return { o: "^", a: b, b: pow() }; } return b; };
    const mul = () => { let a = pow(); while (peek() === "*" || peek() === "/") { const o = next(); a = { o, a, b: pow() }; } return a; };
    const add = () => { let a = mul(); while (peek() === "+" || peek() === "-") { const o = next(); a = { o, a, b: mul() }; } return a; };
    return add();
  }
  const D = Math.PI / 180;
  function ev(n, val) {
    switch (n.o) {
      case "n": return n.v; case "pi": return Math.PI; case "v": return val[n.v]; case "neg": return -ev(n.a, val);
      case "+": return ev(n.a, val) + ev(n.b, val); case "-": return ev(n.a, val) - ev(n.b, val);
      case "*": return ev(n.a, val) * ev(n.b, val); case "/": return ev(n.a, val) / ev(n.b, val); case "^": return Math.pow(ev(n.a, val), ev(n.b, val));
      case "f": { const x = ev(n.a, val); return { sqrt: Math.sqrt(x), sin: Math.sin(x * D), cos: Math.cos(x * D), tan: Math.tan(x * D), asin: Math.asin(x) / D, acos: Math.acos(x) / D, atan: Math.atan(x) / D, ln: Math.log(x) }[n.f]; }
    }
  }
  // ---------- dibujo en HTML (fracciones de verdad, exponentes arriba) ----------
  const fr = (a, b) => `<span class="mf"><span>${a}</span><span>${b}</span></span>`;
  const FN = { sin: "sen", cos: "cos", tan: "tg", asin: "arcsen", acos: "arccos", atan: "arctg", ln: "ln" };
  function H(n, sym, val) {
    const atom = x => x.o === "n" || x.o === "v" || x.o === "pi" || x.o === "f" && x.f === "sqrt";
    const P = x => `(${H(x, sym, val)})`;
    switch (n.o) {
      case "n": return n.v === 0.5 ? "½" : num(n.v);
      case "pi": return "π";
      case "v": if (val && val[n.v] != null) { const s = num(val[n.v]); return val[n.v] < 0 ? `(${s})` : s; } return `<i>${sym[n.v] || n.v}</i>`;
      case "neg": return "−" + (atom(n.a) ? H(n.a, sym, val) : P(n.a));
      case "+": return H(n.a, sym, val) + " + " + H(n.b, sym, val);
      case "-": return H(n.a, sym, val) + " − " + (n.b.o === "+" || n.b.o === "-" ? P(n.b) : H(n.b, sym, val));
      case "*": {
        const side = x => x.o === "+" || x.o === "-" ? P(x) : H(x, sym, val);
        // sin números sustituidos se escribe pegado, como en los libros: F = ma, ½mv², n₁ sen θ₁
        if (!val && n.b.o !== "n") return side(n.a) + (n.b.o === "f" && n.b.f !== "sqrt" ? "&#8196;" : "&#8202;") + side(n.b);
        return side(n.a) + " · " + side(n.b);
      }
      case "/": return fr(H(n.a, sym, val), H(n.b, sym, val));
      case "^": return (atom(n.a) && !(val && n.a.o === "v" && (val[n.a.v] < 0 || /×/.test(num(val[n.a.v])))) && n.a.o !== "f" ? H(n.a, sym, val) : P(n.a)) + "<sup>" + (n.b.o === "n" ? num(n.b.v) : H(n.b, sym, val)) + "</sup>";
      case "f": if (n.f === "sqrt") { const inn = H(n.a, sym, val); return `<span class="rad${inn.includes('class="mf"') ? " rdB" : ""}"><span class="rdS">√</span><span class="rdI">${inn}</span></span>`; }
        // en la sustitución, los ángulos se escriben en grados: sen 30°
        if (val && n.a.o === "v" && /^(sin|cos|tan)$/.test(n.f)) return FN[n.f] + "&#8196;" + num(val[n.a.v]) + "°";
        return FN[n.f] + (n.a.o === "v" ? "&#8196;" + H(n.a, sym, val) : P(n.a));
    }
  }
  function num(v) {
    if (!isFinite(v)) return "—";
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e6 || a < 1e-3)) { const e = Math.floor(Math.log10(a)), m = v / Math.pow(10, e); return (Math.round(m * 1000) / 1000).toString().replace(".", ",").replace("-", "−") + " × 10<sup>" + String(e).replace("-", "−") + "</sup>"; }
    return (Math.round(v * 1e4) / 1e4).toLocaleString("es-ES", { maximumFractionDigits: 4 }).replace("-", "−");
  }

  // ---------- fórmulas ----------
  // v: [clave, símbolo, qué es, unidad, valor por defecto (constantes)]
  const G = (n, g, v, s, al, eq) => ({ n, g, v, s, al: al || [], eq });
  const g98 = ["g", "g", "gravedad", "m/s²", "9,8"];
  const F = [
    G("Segunda ley de Newton", "Fuerzas y movimiento", [["F", "F", "fuerza resultante", "N"], ["m", "m", "masa", "kg"], ["a", "a", "aceleración", "m/s²"]], { F: "m*a", m: "F/a", a: "F/m" }, ["segunda ley de newton", "f=ma", "f = ma", "newton's second law", "ley fundamental de la dinámica"]),
    G("Peso", "Fuerzas y movimiento", [["W", "W", "peso", "N"], ["m", "m", "masa", "kg"], g98], { W: "m*g", m: "W/g", g: "W/m" }, ["peso", "weight"]),
    G("Rozamiento máximo", "Fuerzas y movimiento", [["F", "F", "rozamiento máximo", "N"], ["mu", "μ", "coeficiente de rozamiento", ""], ["R", "R", "fuerza normal", "N"]], { F: "mu*R", mu: "F/R", R: "F/mu" }, ["rozamiento", "fuerza de rozamiento", "friction", "coeficiente de rozamiento"]),
    G("Ley de Hooke", "Fuerzas y movimiento", [["F", "F", "fuerza", "N"], ["k", "k", "constante elástica", "N/m"], ["x", "x", "alargamiento", "m"]], { F: "k*x", k: "F/x", x: "F/k" }, ["ley de hooke", "hooke's law", "hookes law", "constante elástica"]),
    G("Momento lineal", "Fuerzas y movimiento", [["p", "p", "momento lineal", "kg m/s"], ["m", "m", "masa", "kg"], ["v", "v", "velocidad", "m/s"]], { p: "m*v", m: "p/v", v: "p/m" }, ["momento lineal", "cantidad de movimiento", "momentum"]),
    G("Impulso", "Fuerzas y movimiento", [["I", "I", "impulso", "N s"], ["F", "F", "fuerza", "N"], ["t", "t", "tiempo", "s"]], { I: "F*t", F: "I/t", t: "I/F" }, ["impulso", "impulse"]),
    G("Momento de una fuerza", "Fuerzas y movimiento", [["M", "M", "momento", "N m"], ["F", "F", "fuerza", "N"], ["d", "d", "distancia perpendicular", "m"]], { M: "F*d", F: "M/d", d: "M/F" }, ["momento de una fuerza", "torque", "moment of a force"]),
    G("Velocidad media", "Fuerzas y movimiento", [["v", "v", "velocidad", "m/s"], ["s", "s", "distancia", "m"], ["t", "t", "tiempo", "s"]], { v: "s/t", s: "v*t", t: "s/v" }, ["velocidad media", "mru", "average speed", "movimiento rectilíneo uniforme"]),
    G("Densidad", "Fuerzas y movimiento", [["rho", "ρ", "densidad", "kg/m³"], ["m", "m", "masa", "kg"], ["V", "V", "volumen", "m³"]], { rho: "m/V", m: "rho*V", V: "m/rho" }, ["densidad", "density"]),
    G("Presión", "Fuerzas y movimiento", [["P", "P", "presión", "Pa"], ["F", "F", "fuerza", "N"], ["A", "A", "área", "m²"]], { P: "F/A", F: "P*A", A: "F/P" }, ["presión", "pressure"]),
    G("Velocidad angular y periodo", "Movimiento circular y gravitación", [["w", "ω", "velocidad angular", "rad/s"], ["T", "T", "periodo", "s"]], { w: "2*pi/T", T: "2*pi/w" }, ["velocidad angular", "angular velocity", "periodo"]),
    G("Velocidad lineal en una circunferencia", "Movimiento circular y gravitación", [["v", "v", "velocidad lineal", "m/s"], ["w", "ω", "velocidad angular", "rad/s"], ["r", "r", "radio", "m"]], { v: "w*r", w: "v/r", r: "v/w" }, ["v = ωr", "v=wr", "mcu", "movimiento circular uniforme", "m.c.u."]),
    G("Aceleración centrípeta", "Movimiento circular y gravitación", [["a", "a", "aceleración centrípeta", "m/s²"], ["v", "v", "velocidad", "m/s"], ["r", "r", "radio", "m"]], { a: "v^2/r", v: "sqrt(a*r)", r: "v^2/a" }, ["aceleración centrípeta", "centripetal acceleration", "aceleración normal"]),
    G("Fuerza centrípeta", "Movimiento circular y gravitación", [["F", "F", "fuerza centrípeta", "N"], ["m", "m", "masa", "kg"], ["v", "v", "velocidad", "m/s"], ["r", "r", "radio", "m"]], { F: "m*v^2/r", m: "F*r/v^2", v: "sqrt(F*r/m)", r: "m*v^2/F" }, ["fuerza centrípeta", "centripetal force"]),
    G("Ley de gravitación universal", "Movimiento circular y gravitación", [["F", "F", "fuerza", "N"], ["G", "G", "constante de gravitación", "N m²/kg²", "6,674e-11"], ["M", "M", "masa 1", "kg"], ["m", "m", "masa 2", "kg"], ["r", "r", "distancia entre centros", "m"]], { F: "G*M*m/r^2", M: "F*r^2/(G*m)", m: "F*r^2/(G*M)", r: "sqrt(G*M*m/F)", G: "F*r^2/(M*m)" }, ["ley de gravitación universal", "gravitación universal", "ley de la gravitación universal", "newton's law of gravitation", "fuerza gravitatoria"]),
    G("Campo gravitatorio", "Movimiento circular y gravitación", [["g", "g", "intensidad del campo", "N/kg"], ["G", "G", "constante de gravitación", "N m²/kg²", "6,674e-11"], ["M", "M", "masa del planeta", "kg"], ["r", "r", "distancia al centro", "m"]], { g: "G*M/r^2", M: "g*r^2/G", r: "sqrt(G*M/g)", G: "g*r^2/M" }, ["campo gravitatorio", "intensidad del campo gravitatorio", "gravitational field strength", "gravedad en un planeta"]),
    G("Velocidad orbital", "Movimiento circular y gravitación", [["v", "v", "velocidad orbital", "m/s"], ["G", "G", "constante de gravitación", "N m²/kg²", "6,674e-11"], ["M", "M", "masa del planeta", "kg"], ["r", "r", "radio de la órbita", "m"]], { v: "sqrt(G*M/r)", M: "v^2*r/G", r: "G*M/v^2", G: "v^2*r/M" }, ["velocidad orbital", "orbital speed", "orbital velocity", "velocidad de un satélite"]),
    G("Tercera ley de Kepler", "Movimiento circular y gravitación", [["T", "T", "periodo", "s"], ["G", "G", "constante de gravitación", "N m²/kg²", "6,674e-11"], ["M", "M", "masa central", "kg"], ["r", "r", "radio de la órbita", "m"]], { T: "2*pi*sqrt(r^3/(G*M))", r: "(G*M*T^2/(4*pi^2))^(1/3)", M: "4*pi^2*r^3/(G*T^2)", G: "4*pi^2*r^3/(M*T^2)" }, ["tercera ley de kepler", "ley de kepler", "kepler's third law", "periodo orbital"]),
    G("Energía cinética", "Energía, trabajo y potencia", [["Ek", "E<sub>c</sub>", "energía cinética", "J"], ["m", "m", "masa", "kg"], ["v", "v", "velocidad", "m/s"]], { Ek: "1/2*m*v^2", m: "2*Ek/v^2", v: "sqrt(2*Ek/m)" }, ["energía cinética", "kinetic energy", "ec"]),
    G("Energía potencial gravitatoria", "Energía, trabajo y potencia", [["Ep", "E<sub>p</sub>", "energía potencial", "J"], ["m", "m", "masa", "kg"], g98, ["h", "h", "altura", "m"]], { Ep: "m*g*h", m: "Ep/(g*h)", g: "Ep/(m*h)", h: "Ep/(m*g)" }, ["energía potencial", "energía potencial gravitatoria", "gravitational potential energy", "potential energy", "ep"]),
    G("Energía mecánica", "Energía, trabajo y potencia", [["Em", "E<sub>m</sub>", "energía mecánica", "J"], ["m", "m", "masa", "kg"], ["v", "v", "velocidad", "m/s"], g98, ["h", "h", "altura", "m"]], { Em: "1/2*m*v^2+m*g*h", m: "Em/(1/2*v^2+g*h)", v: "sqrt(2*(Em-m*g*h)/m)", h: "(Em-1/2*m*v^2)/(m*g)", g: "(Em-1/2*m*v^2)/(m*h)" }, ["energía mecánica", "energia mecanica", "conservación de la energía mecánica", "mechanical energy"]),
    G("Energía potencial elástica", "Energía, trabajo y potencia", [["Ee", "E<sub>e</sub>", "energía elástica", "J"], ["k", "k", "constante elástica", "N/m"], ["x", "x", "alargamiento", "m"]], { Ee: "1/2*k*x^2", k: "2*Ee/x^2", x: "sqrt(2*Ee/k)" }, ["energía potencial elástica", "energía elástica", "elastic potential energy", "elastic strain energy"]),
    G("Trabajo", "Energía, trabajo y potencia", [["W", "W", "trabajo", "J"], ["F", "F", "fuerza", "N"], ["s", "s", "desplazamiento", "m"], ["th", "θ", "ángulo entre F y s", "°", "0"]], { W: "F*s*cos(th)", F: "W/(s*cos(th))", s: "W/(F*cos(th))", th: "acos(W/(F*s))" }, ["trabajo", "work done", "trabajo mecánico"]),
    G("Potencia", "Energía, trabajo y potencia", [["P", "P", "potencia", "W"], ["W", "W", "trabajo o energía", "J"], ["t", "t", "tiempo", "s"]], { P: "W/t", W: "P*t", t: "W/P" }, ["potencia", "power"]),
    G("Potencia y velocidad", "Energía, trabajo y potencia", [["P", "P", "potencia", "W"], ["F", "F", "fuerza", "N"], ["v", "v", "velocidad", "m/s"]], { P: "F*v", F: "P/v", v: "P/F" }, ["p = fv", "p=fv"]),
    G("Rendimiento", "Energía, trabajo y potencia", [["eta", "η", "rendimiento", "%"], ["Eu", "E<sub>útil</sub>", "energía útil", "J"], ["Et", "E<sub>total</sub>", "energía total", "J"]], { eta: "Eu/Et*100", Eu: "eta*Et/100", Et: "Eu*100/eta" }, ["rendimiento", "eficiencia", "efficiency"]),
    G("Tensión (stress)", "Materiales", [["sig", "σ", "tensión", "Pa"], ["F", "F", "fuerza", "N"], ["A", "A", "sección", "m²"]], { sig: "F/A", F: "sig*A", A: "F/sig" }, ["stress", "tensión", "esfuerzo"]),
    G("Deformación (strain)", "Materiales", [["eps", "ε", "deformación", ""], ["dL", "ΔL", "alargamiento", "m"], ["L", "L", "longitud inicial", "m"]], { eps: "dL/L", dL: "eps*L", L: "dL/eps" }, ["strain", "deformación unitaria"]),
    G("Módulo de Young", "Materiales", [["E", "E", "módulo de Young", "Pa"], ["F", "F", "fuerza", "N"], ["L", "L", "longitud inicial", "m"], ["A", "A", "sección", "m²"], ["dL", "ΔL", "alargamiento", "m"]], { E: "F*L/(A*dL)", F: "E*A*dL/L", L: "E*A*dL/F", A: "F*L/(E*dL)", dL: "F*L/(E*A)" }, ["módulo de young", "modulo de young", "young modulus", "young's modulus", "youngs modulus"]),
    G("Ley de Ohm", "Electricidad", [["V", "V", "diferencia de potencial", "V"], ["I", "I", "intensidad", "A"], ["R", "R", "resistencia", "Ω"]], { V: "I*R", I: "V/R", R: "V/I" }, ["ley de ohm", "ohm's law", "ohms law", "v=ir", "v = ir"]),
    G("Potencia eléctrica (P = IV)", "Electricidad", [["P", "P", "potencia", "W"], ["I", "I", "intensidad", "A"], ["V", "V", "diferencia de potencial", "V"]], { P: "I*V", I: "P/V", V: "P/I" }, ["potencia eléctrica", "electrical power", "p=iv"]),
    G("Potencia eléctrica (P = I²R)", "Electricidad", [["P", "P", "potencia", "W"], ["I", "I", "intensidad", "A"], ["R", "R", "resistencia", "Ω"]], { P: "I^2*R", I: "sqrt(P/R)", R: "P/I^2" }, ["efecto joule", "p=i2r"]),
    G("Potencia eléctrica (P = V²/R)", "Electricidad", [["P", "P", "potencia", "W"], ["V", "V", "diferencia de potencial", "V"], ["R", "R", "resistencia", "Ω"]], { P: "V^2/R", V: "sqrt(P*R)", R: "V^2/P" }, []),
    G("Carga eléctrica", "Electricidad", [["Q", "Q", "carga", "C"], ["I", "I", "intensidad", "A"], ["t", "t", "tiempo", "s"]], { Q: "I*t", I: "Q/t", t: "Q/I" }, ["carga eléctrica", "q=it", "electric charge"]),
    G("Energía eléctrica", "Electricidad", [["W", "W", "energía", "J"], ["V", "V", "diferencia de potencial", "V"], ["Q", "Q", "carga", "C"]], { W: "V*Q", V: "W/Q", Q: "W/V" }, ["energía eléctrica", "w=vq"]),
    G("Resistividad", "Electricidad", [["R", "R", "resistencia", "Ω"], ["rho", "ρ", "resistividad", "Ω m"], ["L", "L", "longitud", "m"], ["A", "A", "sección", "m²"]], { R: "rho*L/A", rho: "R*A/L", L: "R*A/rho", A: "rho*L/R" }, ["resistividad", "resistivity"]),
    G("Fuerza electromotriz y resistencia interna", "Electricidad", [["e", "ε", "fuerza electromotriz", "V"], ["I", "I", "intensidad", "A"], ["R", "R", "resistencia externa", "Ω"], ["r", "r", "resistencia interna", "Ω"]], { e: "I*(R+r)", I: "e/(R+r)", R: "e/I-r", r: "e/I-R" }, ["fuerza electromotriz", "fem", "resistencia interna", "internal resistance", "emf"]),
    G("Divisor de tensión", "Electricidad", [["Vo", "V<sub>sal</sub>", "tensión de salida", "V"], ["Vi", "V<sub>ent</sub>", "tensión de entrada", "V"], ["R1", "R<sub>1</sub>", "resistencia 1", "Ω"], ["R2", "R<sub>2</sub>", "resistencia 2 (la de salida)", "Ω"]], { Vo: "Vi*R2/(R1+R2)", Vi: "Vo*(R1+R2)/R2", R1: "R2*(Vi-Vo)/Vo", R2: "R1*Vo/(Vi-Vo)" }, ["divisor de tensión", "potential divider", "voltage divider", "divisor de voltaje"]),
    G("Corriente y velocidad de arrastre", "Electricidad", [["I", "I", "intensidad", "A"], ["n", "n", "portadores por m³", "m⁻³"], ["A", "A", "sección", "m²"], ["v", "v", "velocidad de arrastre", "m/s"], ["q", "q", "carga del portador", "C", "1,6e-19"]], { I: "n*A*v*q", n: "I/(A*v*q)", A: "I/(n*v*q)", v: "I/(n*A*q)", q: "I/(n*A*v)" }, ["velocidad de arrastre", "drift velocity", "i = nqva", "i=nave", "transport equation"]),
    G("Campo eléctrico de una carga puntual", "Electricidad", [["E", "E", "intensidad del campo", "N/C"], ["k", "k", "constante de Coulomb", "N m²/C²", "8,99e9"], ["Q", "Q", "carga", "C"], ["r", "r", "distancia", "m"]], { E: "k*Q/r^2", Q: "E*r^2/k", r: "sqrt(k*Q/E)", k: "E*r^2/Q" }, ["campo eléctrico", "intensidad del campo eléctrico", "electric field strength", "electric field"]),
    G("Potencial eléctrico de una carga puntual", "Electricidad", [["V", "V", "potencial", "V"], ["k", "k", "constante de Coulomb", "N m²/C²", "8,99e9"], ["Q", "Q", "carga", "C"], ["r", "r", "distancia", "m"]], { V: "k*Q/r", Q: "V*r/k", r: "k*Q/V", k: "V*r/Q" }, ["potencial eléctrico", "electric potential"]),
    G("Ley de Coulomb", "Electricidad", [["F", "F", "fuerza", "N"], ["k", "k", "constante de Coulomb", "N m²/C²", "8,99e9"], ["q1", "q<sub>1</sub>", "carga 1", "C"], ["q2", "q<sub>2</sub>", "carga 2", "C"], ["r", "r", "distancia", "m"]], { F: "k*q1*q2/r^2", q1: "F*r^2/(k*q2)", q2: "F*r^2/(k*q1)", r: "sqrt(k*q1*q2/F)", k: "F*r^2/(q1*q2)" }, ["ley de coulomb", "coulomb's law", "coulombs law", "fuerza eléctrica"]),
    G("Empuje (principio de Arquímedes)", "Fuerzas y movimiento", [["U", "U", "empuje", "N"], ["rho", "ρ", "densidad del fluido", "kg/m³"], ["V", "V", "volumen sumergido", "m³"], g98], { U: "rho*V*g", rho: "U/(V*g)", V: "U/(rho*g)", g: "U/(rho*V)" }, ["empuje", "upthrust", "principio de arquímedes", "archimedes principle", "fuerza de empuje"]),
    G("Ley de Stokes (viscosidad)", "Fuerzas y movimiento", [["F", "F", "fuerza viscosa", "N"], ["eta", "η", "viscosidad", "Pa s"], ["r", "r", "radio de la esfera", "m"], ["v", "v", "velocidad", "m/s"]], { F: "6*pi*eta*r*v", eta: "F/(6*pi*r*v)", r: "F/(6*pi*eta*v)", v: "F/(6*pi*eta*r)" }, ["ley de stokes", "stokes law", "stokes' law", "viscous drag", "fuerza viscosa"]),
    G("Gases ideales (pV = nRT)", "Gases", [["p", "p", "presión", "Pa"], ["V", "V", "volumen", "m³"], ["n", "n", "moles", "mol"], ["R", "R", "constante de los gases", "J/(mol K)", "8,31"], ["T", "T", "temperatura", "K"]], { p: "n*R*T/V", V: "n*R*T/p", n: "p*V/(R*T)", T: "p*V/(n*R)", R: "p*V/(n*T)" }, ["gases ideales", "ley de los gases ideales", "ideal gas law", "ecuación de los gases ideales", "pv=nrt", "pv = nrt"], "p*V = n*R*T"),
    G("Ley combinada de los gases", "Gases", [["p2", "p<sub>2</sub>", "presión final", ""], ["p1", "p<sub>1</sub>", "presión inicial", ""], ["V1", "V<sub>1</sub>", "volumen inicial", ""], ["T1", "T<sub>1</sub>", "temperatura inicial", "K"], ["V2", "V<sub>2</sub>", "volumen final", ""], ["T2", "T<sub>2</sub>", "temperatura final", "K"]], { p2: "p1*V1*T2/(T1*V2)", p1: "p2*V2*T1/(T2*V1)", V1: "p2*V2*T1/(T2*p1)", V2: "p1*V1*T2/(T1*p2)", T1: "p1*V1*T2/(p2*V2)", T2: "p2*V2*T1/(p1*V1)" }, ["ley combinada de los gases", "boyle", "ley de boyle", "ley de charles", "gay-lussac", "combined gas law", "p1v1/t1"], "p1*V1/T1 = p2*V2/T2"),
    G("Teorema de Pitágoras", "Geometría", [["c", "c", "hipotenusa", ""], ["a", "a", "cateto", ""], ["b", "b", "otro cateto", ""]], { c: "sqrt(a^2+b^2)", a: "sqrt(c^2-b^2)", b: "sqrt(c^2-a^2)" }, ["teorema de pitágoras", "pitágoras", "pitagoras", "teorema de pitagoras", "pythagoras", "pythagorean theorem", "hipotenusa"], "c^2 = a^2+b^2"),
    G("Círculo: área", "Geometría", [["A", "A", "área", ""], ["r", "r", "radio", ""]], { A: "pi*r^2", r: "sqrt(A/pi)" }, ["área del círculo", "area del circulo", "área de un círculo", "area of a circle", "circle area"]),
    G("Circunferencia: longitud", "Geometría", [["L", "L", "longitud", ""], ["r", "r", "radio", ""]], { L: "2*pi*r", r: "L/(2*pi)" }, ["longitud de la circunferencia", "perímetro del círculo", "perímetro de la circunferencia", "circumference"]),
    G("Esfera: volumen", "Geometría", [["V", "V", "volumen", ""], ["r", "r", "radio", ""]], { V: "4/3*pi*r^3", r: "(3*V/(4*pi))^(1/3)" }, ["volumen de la esfera", "volumen de una esfera", "volume of a sphere", "sphere volume"]),
    G("Esfera: superficie", "Geometría", [["S", "S", "superficie", ""], ["r", "r", "radio", ""]], { S: "4*pi*r^2", r: "sqrt(S/(4*pi))" }, ["área de la esfera", "superficie de la esfera", "surface area of a sphere"]),
    G("Cilindro: volumen", "Geometría", [["V", "V", "volumen", ""], ["r", "r", "radio de la base", ""], ["h", "h", "altura", ""]], { V: "pi*r^2*h", r: "sqrt(V/(pi*h))", h: "V/(pi*r^2)" }, ["volumen del cilindro", "volumen de un cilindro", "volume of a cylinder"]),
    G("Cono: volumen", "Geometría", [["V", "V", "volumen", ""], ["r", "r", "radio de la base", ""], ["h", "h", "altura", ""]], { V: "1/3*pi*r^2*h", r: "sqrt(3*V/(pi*h))", h: "3*V/(pi*r^2)" }, ["volumen del cono", "volumen de un cono", "volume of a cone"]),
    G("Cuadrado: área", "Geometría", [["A", "A", "área", ""], ["l", "l", "lado", ""]], { A: "l^2", l: "sqrt(A)" }, ["área del cuadrado", "area del cuadrado", "area of a square"]),
    G("Cuadrado: perímetro", "Geometría", [["P", "P", "perímetro", ""], ["l", "l", "lado", ""]], { P: "4*l", l: "P/4" }, ["perímetro del cuadrado", "perimetro del cuadrado", "perimeter of a square"]),
    G("Rectángulo: área", "Geometría", [["A", "A", "área", ""], ["b", "b", "base", ""], ["h", "h", "altura", ""]], { A: "b*h", b: "A/h", h: "A/b" }, ["área del rectángulo", "area del rectangulo", "area of a rectangle"]),
    G("Rectángulo: perímetro", "Geometría", [["P", "P", "perímetro", ""], ["b", "b", "base", ""], ["h", "h", "altura", ""]], { P: "2*(b+h)", b: "P/2-h", h: "P/2-b" }, ["perímetro del rectángulo", "perimetro del rectangulo", "perimeter of a rectangle"]),
    G("Triángulo: área (base y altura)", "Geometría", [["A", "A", "área", ""], ["b", "b", "base", ""], ["h", "h", "altura", ""]], { A: "b*h/2", b: "2*A/h", h: "2*A/b" }, ["área del triángulo", "area del triangulo", "área de un triángulo", "area of a triangle base height"]),
    G("Trapecio: área", "Geometría", [["A", "A", "área", ""], ["B", "B", "base mayor", ""], ["b", "b", "base menor", ""], ["h", "h", "altura", ""]], { A: "(B+b)*h/2", h: "2*A/(B+b)", B: "2*A/h-b", b: "2*A/h-B" }, ["área del trapecio", "area del trapecio", "area of a trapezium", "area of a trapezoid"]),
    G("Longitud de arco", "Matemáticas: arcos, sectores y triángulos", [["s", "s", "longitud de arco", ""], ["r", "r", "radio", ""], ["th", "θ", "ángulo en radianes", "rad"]], { s: "r*th", r: "s/th", th: "s/r" }, ["longitud de arco", "longitud de un arco", "arc length", "longitud del arco"]),
    G("Área de un sector circular", "Matemáticas: arcos, sectores y triángulos", [["A", "A", "área del sector", ""], ["r", "r", "radio", ""], ["th", "θ", "ángulo en radianes", "rad"]], { A: "1/2*r^2*th", r: "sqrt(2*A/th)", th: "2*A/r^2" }, ["área de un sector", "área del sector", "área del sector circular", "sector area", "area of a sector"]),
    G("Área de un triángulo (½ab sen C)", "Matemáticas: arcos, sectores y triángulos", [["S", "S", "área", ""], ["a", "a", "lado", ""], ["b", "b", "lado", ""], ["C", "C", "ángulo entre a y b", "°"]], { S: "1/2*a*b*sin(C)", a: "2*S/(b*sin(C))", b: "2*S/(a*sin(C))", C: "asin(2*S/(a*b))" }, ["área de un triángulo con trigonometría", "area of a triangle", "½ab sin c", "1/2 ab sin c"]),
    G("Progresión aritmética: término general", "Matemáticas: progresiones", [["an", "a<sub>n</sub>", "término n", ""], ["a1", "a<sub>1</sub>", "primer término", ""], ["n", "n", "posición", ""], ["d", "d", "diferencia", ""]], { an: "a1+(n-1)*d", a1: "an-(n-1)*d", n: "(an-a1)/d+1", d: "(an-a1)/(n-1)" }, ["progresión aritmética", "progresion aritmetica", "arithmetic sequence", "término general de una progresión aritmética"]),
    G("Progresión aritmética: suma", "Matemáticas: progresiones", [["S", "S<sub>n</sub>", "suma de n términos", ""], ["n", "n", "número de términos", ""], ["a1", "a<sub>1</sub>", "primer término", ""], ["an", "a<sub>n</sub>", "último término", ""]], { S: "n*(a1+an)/2", n: "2*S/(a1+an)", a1: "2*S/n-an", an: "2*S/n-a1" }, ["suma de una progresión aritmética", "arithmetic series", "suma progresión aritmética"]),
    G("Progresión geométrica: término general", "Matemáticas: progresiones", [["an", "a<sub>n</sub>", "término n", ""], ["a1", "a<sub>1</sub>", "primer término", ""], ["r", "r", "razón", ""], ["n", "n", "posición", ""]], { an: "a1*r^(n-1)", a1: "an/r^(n-1)", r: "(an/a1)^(1/(n-1))", n: "1+ln(an/a1)/ln(r)" }, ["progresión geométrica", "progresion geometrica", "geometric sequence", "término general de una progresión geométrica"]),
    G("Progresión geométrica: suma", "Matemáticas: progresiones", [["S", "S<sub>n</sub>", "suma de n términos", ""], ["a1", "a<sub>1</sub>", "primer término", ""], ["r", "r", "razón (≠ 1)", ""], ["n", "n", "número de términos", ""]], { S: "a1*(r^n-1)/(r-1)", a1: "S*(r-1)/(r^n-1)", n: "ln(S*(r-1)/a1+1)/ln(r)" }, ["suma de una progresión geométrica", "geometric series", "suma progresión geométrica"]),
    G("Red de difracción", "Ondas y luz", [["lam", "λ", "longitud de onda", "m"], ["d", "d", "separación entre rendijas", "m"], ["th", "θ", "ángulo del máximo", "°"], ["n", "n", "orden del máximo", "", "1"]], { lam: "d*sin(th)/n", d: "n*lam/sin(th)", th: "asin(n*lam/d)", n: "d*sin(th)/lam" }, ["red de difracción", "rejilla de difracción", "diffraction grating", "n lambda = d sin theta"], "n*lam = d*sin(th)"),
    G("Efecto fotoeléctrico", "Ondas y luz", [["f", "f", "frecuencia de la luz", "Hz"], ["h", "h", "constante de Planck", "J s", "6,63e-34"], ["phi", "φ", "función de trabajo", "J"], ["Ek", "E<sub>c,máx</sub>", "energía cinética máxima", "J"]], { f: "(phi+Ek)/h", phi: "h*f-Ek", Ek: "h*f-phi", h: "(phi+Ek)/f" }, ["efecto fotoeléctrico", "photoelectric effect", "ecuación de einstein del efecto fotoeléctrico", "work function"], "h*f = phi+Ek"),
    G("Longitud de onda de De Broglie", "Ondas y luz", [["lam", "λ", "longitud de onda", "m"], ["h", "h", "constante de Planck", "J s", "6,63e-34"], ["m", "m", "masa", "kg"], ["v", "v", "velocidad", "m/s"]], { lam: "h/(m*v)", m: "h/(lam*v)", v: "h/(lam*m)", h: "lam*m*v" }, ["de broglie", "longitud de onda de de broglie", "de broglie wavelength"]),
    G("Intensidad de una onda", "Ondas y luz", [["I", "I", "intensidad", "W/m²"], ["P", "P", "potencia", "W"], ["A", "A", "área", "m²"]], { I: "P/A", P: "I*A", A: "P/I" }, ["intensidad de una onda", "intensity", "intensidad luminosa"]),
    G("Ecuación de ondas", "Ondas y luz", [["v", "v", "velocidad de la onda", "m/s"], ["f", "f", "frecuencia", "Hz"], ["lam", "λ", "longitud de onda", "m"]], { v: "f*lam", f: "v/lam", lam: "v/f" }, ["ecuación de ondas", "wave equation", "v=fλ", "v = fλ", "longitud de onda"]),
    G("Frecuencia y periodo", "Ondas y luz", [["f", "f", "frecuencia", "Hz"], ["T", "T", "periodo", "s"]], { f: "1/T", T: "1/f" }, ["frecuencia y periodo", "f=1/t"]),
    G("Índice de refracción", "Ondas y luz", [["n", "n", "índice de refracción", ""], ["c", "c", "velocidad de la luz en el vacío", "m/s", "3e8"], ["v", "v", "velocidad en el medio", "m/s"]], { n: "c/v", v: "c/n", c: "n*v" }, ["índice de refracción", "indice de refraccion", "refractive index"]),
    G("Ley de Snell", "Ondas y luz", [["th2", "θ<sub>2</sub>", "ángulo de refracción", "°"], ["n1", "n<sub>1</sub>", "índice del medio 1", "", "1"], ["th1", "θ<sub>1</sub>", "ángulo de incidencia", "°"], ["n2", "n<sub>2</sub>", "índice del medio 2", ""]], { th2: "asin(n1*sin(th1)/n2)", th1: "asin(n2*sin(th2)/n1)", n1: "n2*sin(th2)/sin(th1)", n2: "n1*sin(th1)/sin(th2)" }, ["ley de snell", "snell's law", "snells law", "refracción", "ley de la refracción"], "n1*sin(th1) = n2*sin(th2)"),
    G("Ángulo crítico", "Ondas y luz", [["C", "C", "ángulo crítico", "°"], ["n", "n", "índice de refracción", ""]], { C: "asin(1/n)", n: "1/sin(C)" }, ["ángulo crítico", "angulo critico", "critical angle", "reflexión total"]),
    G("Energía de un fotón", "Ondas y luz", [["E", "E", "energía", "J"], ["h", "h", "constante de Planck", "J s", "6,63e-34"], ["f", "f", "frecuencia", "Hz"]], { E: "h*f", f: "E/h", h: "E/f" }, ["energía de un fotón", "energía del fotón", "photon energy", "e=hf", "ecuación de planck"]),
  ];
  F.forEach((f, i) => { f.id = i; f.ast = {}; for (const k in f.s) f.ast[k] = parse(f.s[k]); f.sym = Object.fromEntries(f.v.map(x => [x[0], x[1]])); });
  const eqHTML = f => { if (f.eq) { const [l, r] = f.eq.split("="); return H(parse(l), f.sym) + " = " + H(parse(r), f.sym); } const k = f.v[0][0]; return `<i>${f.sym[k]}</i> = ` + H(f.ast[k], f.sym); };
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
  function find(q) {
    const t = norm(q); if (!t) return null;
    return F.find(f => f.al.some(a => norm(a) === t) || norm(f.n) === t) || null;
  }
  window.FORMULAS = { F, H, ev, parse, num, eqHTML, find, norm };
})();
