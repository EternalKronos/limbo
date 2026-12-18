/* Póker (Texas Hold'em): equity de manos por simulación, evaluador de 7 cartas y cálculo de outs. */
window.POKER = (() => {
  const RANKS = "23456789TJQKA", SUITS = "shdc", SYM = { s: "♠", h: "♥", d: "♦", c: "♣" };
  const card = s => { s = s.replace(/^10/, "T").replace("♠", "s").replace("♥", "h").replace("♦", "d").replace("♣", "c"); const r = RANKS.indexOf(s[0].toUpperCase()), u = SUITS.indexOf((s[1] || "").toLowerCase()); return r < 0 || u < 0 ? null : r * 4 + u; };
  const rk = c => (c >> 2) + 2, st = c => c & 3;
  const name = c => RANKS[c >> 2].replace("T", "10") + SYM[SUITS[c & 3]];
  // mano: cartas concretas ("AsKh") o rango ("AKs", "AKo", "AK", "QQ") → lista de combos
  function hand(txt) {
    const t = txt.replace(/\s+/g, "").replace(/10/g, "T");
    const two = t.match(/^([2-9TJQKA][shdc♠♥♦♣])([2-9TJQKA][shdc♠♥♦♣])$/i);
    if (two) { const a = card(two[1]), b = card(two[2]); return a != null && b != null && a !== b ? { label: name(a) + " " + name(b), combos: [[a, b]] } : null; }
    const r = t.match(/^([2-9TJQKA])([2-9TJQKA])([so])?$/i); if (!r) return null;
    const a = RANKS.indexOf(r[1].toUpperCase()), b = RANKS.indexOf(r[2].toUpperCase()), kind = (r[3] || "").toLowerCase(), combos = [];
    for (let s1 = 0; s1 < 4; s1++) for (let s2 = 0; s2 < 4; s2++) {
      if (a === b && s2 <= s1) continue;
      if (kind === "s" && s1 !== s2) continue; if (kind === "o" && s1 === s2) continue;
      combos.push([a * 4 + s1, b * 4 + s2]);
    }
    if (a === b && kind) return null;
    return combos.length ? { label: RANKS[a].replace("T", "10") + RANKS[b].replace("T", "10") + (a === b ? "" : kind === "s" ? " del mismo palo" : kind === "o" ? " de distinto palo" : ""), combos } : null;
  }
  // evaluador: devuelve un número comparable (más alto = mejor) y la categoría 0..8
  const CAT = ["carta alta", "pareja", "doble pareja", "trío", "escalera", "color", "full", "póker", "escalera de color"];
  function evaluate(cards) {
    const cnt = new Array(15).fill(0), suitCnt = [0, 0, 0, 0], bySuit = [[], [], [], []];
    for (const c of cards) { const r = rk(c); cnt[r]++; suitCnt[st(c)]++; bySuit[st(c)].push(r); }
    const straightHigh = ranks => { const has = new Array(15).fill(false); for (const r of ranks) has[r] = true; has[1] = has[14]; for (let h = 14; h >= 5; h--) { let ok = true; for (let k = 0; k < 5; k++) if (!has[h - k]) { ok = false; break; } if (ok) return h; } return 0; };
    const fs = suitCnt.findIndex(n => n >= 5);
    if (fs >= 0) { const sh = straightHigh(bySuit[fs]); if (sh) return [8, sh]; }
    const groups = []; for (let r = 14; r >= 2; r--) if (cnt[r]) groups.push([cnt[r], r]); groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const kick = (excl, n) => { const out = []; for (let r = 14; r >= 2 && out.length < n; r--) if (cnt[r] && !excl.includes(r)) out.push(r); return out; };
    if (groups[0][0] === 4) return [7, groups[0][1], ...kick([groups[0][1]], 1)];
    if (groups[0][0] === 3 && groups.length > 1 && groups[1][0] >= 2) return [6, groups[0][1], groups[1][1]];
    if (fs >= 0) return [5, ...bySuit[fs].sort((a, b) => b - a).slice(0, 5)];
    const sh = straightHigh(cards.map(rk)); if (sh) return [4, sh];
    if (groups[0][0] === 3) return [3, groups[0][1], ...kick([groups[0][1]], 2)];
    if (groups[0][0] === 2 && groups[1] && groups[1][0] === 2) return [2, groups[0][1], groups[1][1], ...kick([groups[0][1], groups[1][1]], 1)];
    if (groups[0][0] === 2) return [1, groups[0][1], ...kick([groups[0][1]], 3)];
    return [0, ...kick([], 5)];
  }
  const score = v => v.reduce((s, x) => s * 15 + x, 0) * 15 ** (6 - v.length);
  function equity(hands, board, iters = 20000) {
    const n = hands.length, win = new Array(n).fill(0), tie = new Array(n).fill(0), tieN = new Array(n).fill(0), cats = new Array(9).fill(0); let done = 0;
    const t0 = Date.now();
    for (let it = 0; it < iters; it++) {
      const used = new Set(board); const hs = [];
      let bad = false;
      for (const h of hands) { const opts = h.combos.filter(([a, b]) => !used.has(a) && !used.has(b)); if (!opts.length) { bad = true; break; } const p = opts[Math.floor(Math.random() * opts.length)]; used.add(p[0]); used.add(p[1]); hs.push(p); }
      if (bad) continue;
      const b = board.slice(); while (b.length < 5) { const c = Math.floor(Math.random() * 52); if (!used.has(c)) { used.add(c); b.push(c); } }
      const vals = hs.map(h => { const e = evaluate([...h, ...b]); return { s: score(e), c: e[0] }; });
      cats[vals[0].c]++;
      const best = Math.max(...vals.map(v => v.s)), w = vals.filter(v => v.s === best).length;
      vals.forEach((v, i) => { if (v.s === best) { if (w === 1) win[i]++; else { tie[i] += 1 / w; tieN[i]++; } } });
      done++;
      if ((it & 1023) === 0 && Date.now() - t0 > 900) break;
    }
    return { win, tie, tieN, done, cats };
  }
  return { hand, card, name, equity, evaluate, CAT };
})();
