// Bot decisions. Preflop follows the trainer's charts (ranges.js), bent by each
// bot's style. Postflop uses Monte Carlo equity against ranges guessed from
// what opponents have done this hand, then pot odds plus style.
(function (root) {
  "use strict";
  const isNode = typeof module !== "undefined";
  const Cards = isNode ? require("./cards.js") : root.Cards;
  const PF = isNode ? require("./ranges.js") : root.PF;
  const { BB } = isNode ? require("./engine.js") : root.Engine;

  const STYLES = {
    reg:     { label: "Reg",     blurb: "Plays close to the charts",          loose: 0,    aggro: 0,    bluff: 0.30, margin: 0.00, cbet: 0.60, sizes: [0.33, 0.5, 0.66, 0.75] },
    nit:     { label: "Nit",     blurb: "Tight and cautious",                 loose: -0.45, aggro: -0.2, bluff: 0.08, margin: 0.07, cbet: 0.45, sizes: [0.5, 0.66] },
    lag:     { label: "LAG",     blurb: "Loose and aggressive",               loose: 0.45, aggro: 0.45, bluff: 0.45, margin: -0.02, cbet: 0.75, sizes: [0.5, 0.75, 1.0] },
    station: { label: "Station", blurb: "Calls too much, rarely raises",      loose: 0.8,  aggro: -0.7, bluff: 0.04, margin: -0.12, cbet: 0.30, sizes: [0.33, 0.5], limps: true },
    maniac:  { label: "Maniac",  blurb: "Raises everything",                  loose: 1.8,  aggro: 0.9,  bluff: 0.65, margin: -0.06, cbet: 0.90, sizes: [0.75, 1.0, 1.5] },
  };
  const MIXES = {
    tough: { reg: 5, lag: 3, nit: 1, station: 0.5, maniac: 0.3 },
    mixed: { reg: 3, lag: 1.5, nit: 2, station: 2, maniac: 0.7 },
    soft:  { reg: 1, lag: 0.5, nit: 2, station: 4, maniac: 1.5 },
  };
  const NAMES = ["Ana", "Ben", "Cleo", "Dev", "Eli", "Faye", "Gus", "Hana", "Ivo", "June", "Kofi", "Lena", "Milo", "Nadia", "Omar", "Pia", "Quinn", "Rosa", "Sami", "Theo", "Uma", "Vic", "Wren", "Yuri", "Zoe"];

  function pickWeighted(w, rng) {
    const keys = Object.keys(w);
    let t = keys.reduce((s, k) => s + w[k], 0) * rng();
    for (const k of keys) { t -= w[k]; if (t <= 0) return k; }
    return keys[0];
  }
  function newBot(mix, taken, rng = Math.random) {
    const free = NAMES.filter((n) => !taken.includes(n));
    const name = free[Math.floor(rng() * free.length)] || "Bot";
    return { name, style: pickWeighted(MIXES[mix] || MIXES.mixed, rng), isBot: true };
  }

  // ---------- preflop hand strength (0 = best .. 1 = worst, by combos) ----------
  function chen(code) {
    const R = "23456789TJQKA";
    const hi = R.indexOf(code[0]), lo = R.indexOf(code[1]);
    const base = (r) => (r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2);
    if (hi === lo) return Math.max(5, base(hi) * 2) + hi * 0.01;
    let s = base(hi);
    if (code[2] === "s") s += 2;
    const gap = hi - lo - 1;
    s -= [0, 1, 2, 4][gap] ?? 5;
    if (gap <= 1 && hi < 10) s += 1;
    return s + lo * 0.01;
  }
  const PCT = {};
  (function () {
    const hands = PF.ALL_HANDS.slice().sort((a, b) => chen(b) - chen(a));
    let cum = 0;
    for (const h of hands) { const c = PF.combos(h); PCT[h] = (cum + c / 2) / 1326; cum += c; }
  })();
  const pctTable = new Float32Array(52 * 52);
  for (let a = 0; a < 52; a++) for (let b = 0; b < 52; b++) if (a !== b) pctTable[a * 52 + b] = PCT[Cards.handCode(a, b)];

  const chartCache = {};
  function chart(key) {
    if (!chartCache[key]) {
      const ch = PF.build(key);
      let w = 0;
      for (const h of PF.ALL_HANDS) w += PF.combos(h) * (1 - ch[h].fold);
      chartCache[key] = { ch, width: w / 1326 };
    }
    return chartCache[key];
  }

  // ---------- reading the hand so far ----------
  function preflopContext(g, i) {
    const ev = g.events.filter((e) => e.street === "preflop");
    let raises = 0, opener = -1, lastRaiser = -1, limpers = 0, callersAfterRaise = 0;
    const raisers = [];
    for (const e of ev) {
      if (e.type === "raise") { raises++; if (opener < 0) opener = e.seat; lastRaiser = e.seat; raisers.push(e.seat); callersAfterRaise = 0; }
      else if (e.type === "call") { if (raises === 0) limpers++; else callersAfterRaise++; }
    }
    return { raises, opener, lastRaiser, raisers, limpers, callers: callersAfterRaise, iRaised: raisers.includes(i) };
  }
  const postOrder = (g, s) => { const d = (s - g.button + g.size) % g.size; return d === 0 ? g.size : d; };
  const grpEP = (s) => s === "EP1" || s === "EP2" || s === "LJ";
  function vsOpenKey(hero, villain) {
    const gv = grpEP(villain) ? "EP" : villain;
    if (hero === "BB") return "BB_vs_" + gv;
    if (hero === "SB") return gv === "SB" ? null : "SB_vs_" + gv;
    if (hero === "BTN") return "BTN_vs_" + gv;
    if (gv === "EP") return "IP_vs_EP";
    if (hero === "CO" && gv === "HJ") return "CO_vs_HJ";
    return null;
  }
  function vs3betKey(hero, villain) {
    if (hero === "SB") return "SB_vs3b";
    if (hero === "BTN") return "BTN_vs3b";
    if (hero === "BB") return null;
    return (grpEP(hero) ? "EP" : "MP") + "_vs3b_" + (villain === "SB" || villain === "BB" ? "blind" : "IP");
  }

  // Chart-based recommendation (also used for the hero hint). Returns
  // { key, freq: {raise, call, fold}, label } or null when no chart fits.
  function chartAdvice(g, i) {
    if (g.cfg && g.cfg.omaha) return null;
    const p = g.seats[i];
    const code = Cards.handCode(p.cards[0], p.cards[1]);
    const c = preflopContext(g, i);
    const me = g.chartPos[i];
    let key = null;
    if (c.raises === 0 && c.limpers === 0) {
      if (me === "BB") return null;
      key = "RFI_" + me;
    } else if (c.raises === 1 && c.limpers === 0 && c.callers === 0) {
      key = vsOpenKey(me, g.chartPos[c.opener]);
    } else if (c.raises === 2 && c.opener === i && c.callers === 0) {
      key = vs3betKey(me, g.chartPos[c.lastRaiser]);
    }
    if (!key || !PF.CHARTS[key]) return null;
    return { key, code, freq: chart(key).ch[code], width: chart(key).width };
  }

  // ---------- PLO preflop hand strength ----------
  // A point count in the spirit of Hutchison's: pairs, suitedness (best when
  // double-suited and to an ace), connectedness, high cards, minus danglers.
  // Converted to a percentile (0 = best) against random hands of the same size.
  const PAIR_PTS = [2, 2, 2, 2.2, 2.5, 2.9, 3.4, 4, 4.7, 5.5, 6.5, 7.8, 10.5];
  const GAP_PTS = [0, 1.6, 1.25, 0.85, 0.45];
  const prc = new Int8Array(13);
  function ploScore(cs) {
    prc.fill(0);
    const sc = [0, 0, 0, 0], sh = [-1, -1, -1, -1];
    for (const c of cs) { const r = c >> 2, s = c & 3; prc[r]++; sc[s]++; if (r > sh[s]) sh[s] = r; }
    let pts = 0;
    for (let r = 0; r < 13; r++) {
      if (prc[r] === 2) pts += PAIR_PTS[r];
      else if (prc[r] === 3) pts += PAIR_PTS[r] * 0.35;
    }
    let s1 = 0, s2 = 0;
    for (let s = 0; s < 4; s++) {
      if (sc[s] < 2) continue;
      const h = sh[s];
      let v = h === 12 ? 3.6 : h === 11 ? 2.6 : h === 10 ? 2.1 : h >= 8 ? 1.7 : 1.3;
      if (sc[s] >= 3) v -= sc[s] - 2;
      if (v > s1) { s2 = s1; s1 = v; } else if (v > s2) s2 = v;
    }
    pts += s1 + s2 * 0.9;
    // Connectedness; the ace also plays low for wheel draws.
    const ranks = [];
    for (let r = 12; r >= 0; r--) if (prc[r]) ranks.push(r);
    if (prc[12]) ranks.push(-1);
    let linked = 0;
    for (let x = 0; x < ranks.length; x++)
      for (let y = x + 1; y < ranks.length; y++) {
        const a = ranks[x], b = ranks[y];
        if (a === 12 && b === -1) continue;
        const d = a - b;
        if (d > 4) continue;
        let v = GAP_PTS[d];
        if (b >= 8) v += 0.35;
        if (b === -1) v *= 0.5;
        pts += v;
        linked |= (1 << a) | (1 << (b < 0 ? 12 : b));
      }
    for (const c of cs) { const r = c >> 2; if (r >= 8) pts += 0.25; if (r === 12) pts += 0.5; }
    // Danglers: unpaired cards with no partner within four ranks.
    for (let r = 0; r < 12; r++) if (prc[r] === 1 && !((linked >> r) & 1)) pts -= r >= 8 ? 0.6 : 1.6;
    return pts;
  }
  const ploTables = {};
  function ploTable(n) {
    if (!ploTables[n]) {
      const N = 20000, arr = new Float64Array(N), d = [];
      for (let i = 0; i < 52; i++) d.push(i);
      for (let i = 0; i < N; i++) {
        for (let k = 0; k < n; k++) { const j = k + Math.floor(Math.random() * (52 - k)); const t = d[k]; d[k] = d[j]; d[j] = t; }
        arr[i] = ploScore(d.slice(0, n));
      }
      arr.sort();
      ploTables[n] = arr;
    }
    return ploTables[n];
  }
  // Fraction of random hands that score higher (0 = best, 1 = worst).
  function ploPct(cs) {
    const t = ploTable(cs.length), s = ploScore(cs), N = t.length;
    let lo = 0, hi = N;
    while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < s) lo = m + 1; else hi = m; }
    let up = lo, top = N;
    while (up < top) { const m = (up + top) >> 1; if (t[m] <= s) up = m + 1; else top = m; }
    return (N - up + (up - lo) / 2) / N;
  }

  // ---------- equity ----------
  // Expected share of the pot (each board is worth half when there are two).
  // opps: one threshold per opponent, the fraction of hands they are assumed to hold.
  // boards: one board (array of cards) or an array of boards.
  function equity(hole, boards, opps, opts) {
    if (typeof opts === "number") opts = { iters: opts };
    opts = opts || {};
    if (!boards.length || typeof boards[0] === "number") boards = [boards];
    const rng = opts.rng || Math.random;
    const holes = hole.length, omaha = holes > 2, nb = boards.length;
    const work = (opps.length + 1) * nb * (omaha ? (holes === 4 ? 60 : 100) : 3);
    const iters = opts.iters || Math.max(60, Math.min(300, Math.round(70000 / work)));
    const known = new Set(hole.concat(...boards));
    const rest = [];
    for (let c = 0; c < 52; c++) if (!known.has(c)) rest.push(c);
    const d = new Array(rest.length);
    const all = new Array(7);
    const oh = opps.map(() => new Array(holes));
    const bds = boards.map(() => new Array(5));
    const pctOf = (cs) => (holes === 2 ? pctTable[cs[0] * 52 + cs[1]] : ploPct(cs));
    const score = (h, bd) => {
      if (omaha) return Cards.evalOmaha(h, bd);
      for (let k = 0; k < 5; k++) all[k] = bd[k];
      all[5] = h[0]; all[6] = h[1];
      return Cards.evaluate(all);
    };
    let total = 0;
    for (let it = 0; it < iters; it++) {
      for (let k = 0; k < rest.length; k++) d[k] = rest[k];
      let n = d.length;
      const take = () => { const r = Math.floor(rng() * n); const c = d[r]; d[r] = d[n - 1]; n--; return c; };
      for (let o = 0; o < opps.length; o++) {
        const th = opps[o], cs = oh[o];
        for (let tries = 0; ; tries++) {
          for (let k = 0; k < holes; k++) cs[k] = take();
          if (th >= 1 || tries >= 12 || pctOf(cs) <= th) break;
          for (let k = 0; k < holes; k++) d[n++] = cs[k];
        }
      }
      for (let b = 0; b < nb; b++) {
        const src = boards[b], bd = bds[b];
        for (let k = 0; k < 5; k++) bd[k] = k < src.length ? src[k] : take();
      }
      for (let b = 0; b < nb; b++) {
        const mine = score(hole, bds[b]);
        let best = true, ties = 0;
        for (let o = 0; o < opps.length; o++) {
          const s = score(oh[o], bds[b]);
          if (s > mine) { best = false; break; }
          if (s === mine) ties++;
        }
        if (best) total += 1 / (ties + 1) / nb;
      }
    }
    return total / iters;
  }

  // Guess how wide each live opponent is from their actions this hand.
  function oppRanges(g, i) {
    const out = [];
    const c = preflopContext(g, i);
    for (const k of g.liveSeats()) {
      if (k === i) continue;
      let th;
      if (c.raisers.includes(k)) th = c.raisers.indexOf(k) >= 1 ? 0.08 : 0.22;
      else if (g.events.some((e) => e.street === "preflop" && e.seat === k && e.type === "call")) th = c.raises > 0 ? 0.4 : 0.6;
      else th = 1;
      for (const e of g.events) if (e.seat === k && e.street !== "preflop" && (e.type === "bet" || e.type === "raise")) th *= e.type === "raise" ? 0.55 : 0.8;
      out.push(Math.max(0.05, th));
    }
    return out;
  }

  const round10 = (x) => Math.max(50, Math.round(x / 50) * 50); // bots size in half-bb steps
  function raiseTo(g, i, to) {
    const L = g.legal(i);
    const p = g.seats[i];
    let t = round10(to);
    if (t >= p.bet + p.stack * 0.45) t = L.maxTo; // commit: just jam
    return { type: "raise", to: Math.max(L.minTo, Math.min(L.maxTo, t)) };
  }

  // ---------- preflop ----------
  function decidePreflop(g, i, st, rng) {
    const p = g.seats[i];
    const L = g.legal(i);
    const code = Cards.handCode(p.cards[0], p.cards[1]);
    const pct = PCT[code];
    const c = preflopContext(g, i);
    const me = g.chartPos[i];
    const ip = c.lastRaiser >= 0 && postOrder(g, i) > postOrder(g, c.lastRaiser);
    let f = { raise: 0, call: 0, fold: 1 };
    let width = 0.2;

    const adv = chartAdvice(g, i);
    if (adv) { f = Object.assign({}, adv.freq); width = adv.width; }
    else if (c.raises === 0) {
      // limped pot (or BB checked to)
      const iso = me === "BB" ? 0.12 : 0.1;
      width = me === "BB" ? 1 : 0.3;
      if (pct < iso) f = { raise: 1, call: 0, fold: 0 };
      else if (L.canCheck || pct < width) f = { raise: 0, call: 1, fold: 0 };
    } else if (c.raises === 1) {
      // facing an open with callers in between (squeeze spot) or a limp-raise
      width = 0.14;
      if (pct < 0.04) f = { raise: 1, call: 0, fold: 0 };
      else if (pct < 0.06) f = { raise: 0.5, call: 0.5, fold: 0 };
      else if (pct < 0.14) f = { raise: 0, call: 1, fold: 0 };
    } else if (c.raises === 2) {
      // cold facing a 3-bet
      width = 0.05;
      if (pct < 0.025) f = { raise: 1, call: 0, fold: 0 };
      else if (pct < 0.05) f = { raise: 0, call: 1, fold: 0 };
    } else {
      // facing a 4-bet or more
      width = 0.03;
      if (pct < 0.015) f = { raise: 1, call: 0, fold: 0 };
      else if (pct < 0.03) f = { raise: 0.3, call: 0.7, fold: 0 };
    }

    // Cheap to continue? (pot odds when nearly all-in or a min-raise)
    const potOdds = L.toCall / (g.pot() + L.toCall);
    if (f.fold > 0 && L.toCall > 0 && potOdds < 0.2 && pct < 0.6) { f.call += f.fold * 0.7; f.fold *= 0.3; }

    // Style: widen or narrow around the chart's range, then shift raise/call.
    const nonFold = 1 - f.fold;
    if (st.loose > 0 && nonFold < 0.5 && pct < width * (1 + st.loose)) {
      if (rng() < 0.85) { const r = 0.25 + st.aggro * 0.5; f = { raise: Math.max(0, r), call: 1 - Math.max(0, r), fold: 0 }; }
    } else if (st.loose < 0 && nonFold > 0 && pct > width * (1 + st.loose)) {
      f = { raise: 0, call: 0, fold: 1 };
    }
    if (st.aggro < 0 && f.raise > 0 && pct > 0.03) { const m = f.raise * -st.aggro; f.raise -= m; f.call += m; }
    if (st.aggro > 0 && f.call > 0) { const m = f.call * st.aggro * 0.5; f.call -= m; f.raise += m; }
    if (st.limps && c.raises === 0 && f.raise > 0 && pct > 0.08) { f.call += f.raise * 0.7; f.raise *= 0.3; }
    if (st.limps && c.raises === 0 && f.fold > 0 && pct < 0.55) { f.call += f.fold; f.fold = 0; }

    const r = rng();
    let action = r < f.raise ? "raise" : r < f.raise + f.call ? "call" : "fold";
    if (action === "fold" && L.canCheck) action = "check";
    if (action === "raise" && !L.canRaise) action = L.canCheck ? "check" : "call";
    if (action !== "raise") return { type: action };

    // Sizing
    let to;
    if (c.raises === 0) {
      to = (me === "SB" ? 3 : 2.5) * BB + c.limpers * BB;
      if (c.limpers) to += BB;
    } else if (c.raises === 1) {
      to = g.currentBet * (ip ? 3 : 4) + c.callers * g.currentBet;
    } else if (c.raises === 2) {
      to = g.currentBet * 2.3;
    } else {
      to = Infinity;
    }
    if (st.label === "Maniac") to *= 1.3;
    return raiseTo(g, i, to);
  }

  // ---------- PLO preflop ----------
  // Opening ranges by seat (fraction of hands); raises are pot-sized.
  const PLO_OPEN = { EP1: 0.13, EP2: 0.15, LJ: 0.17, HJ: 0.21, CO: 0.28, BTN: 0.45, SB: 0.32, BB: 0.1 };
  function decidePreflopPLO(g, i, st, rng) {
    const p = g.seats[i];
    const L = g.legal(i);
    const pct = ploPct(p.cards);
    const aces = p.cards.filter((c) => c >> 2 === 12).length;
    const hasAA = aces === 2;
    const c = preflopContext(g, i);
    const me = g.chartPos[i];
    const ip = c.lastRaiser >= 0 && postOrder(g, i) > postOrder(g, c.lastRaiser);
    const wide = (x) => Math.min(0.95, x * Math.max(0.35, 1 + st.loose));
    let f = { raise: 0, call: 0, fold: 1 };
    const set = (r, cl) => { f = { raise: r, call: cl, fold: Math.max(0, 1 - r - cl) }; };

    if (c.raises === 0) {
      const open = wide(PLO_OPEN[me] || 0.2);
      if (me === "BB") { if (pct < wide(0.06)) set(1, 0); else set(0, 1); }
      else if (c.limpers === 0) { if (pct < open) set(1, 0); else if (st.limps && pct < open * 1.8) set(0, 1); }
      else if (pct < open * 0.5) set(1, 0);
      else if (pct < open * 1.4 || (me === "SB" && pct < 0.5)) set(0, 1);
    } else if (c.raises === 1) {
      const callW = wide(me === "BB" ? 0.3 : me === "SB" ? 0.13 : ip ? 0.2 : 0.14);
      if (pct < 0.035 || (hasAA && pct < 0.2)) set(1, 0);
      else if (pct < callW) set(0, 1);
    } else if (c.raises === 2) {
      if (c.raisers.includes(i)) { if (hasAA && pct < 0.12) set(1, 0); else if (pct < wide(0.16)) set(0, 1); }
      else if (hasAA && pct < 0.06) set(1, 0);
      else if (pct < wide(0.04)) set(0, 1);
    } else if (hasAA) set(0.7, 0.3);
    else if (pct < 0.02) set(0, 1);

    const potOdds = L.toCall / (g.pot() + L.toCall);
    if (f.fold > 0 && L.toCall > 0 && potOdds < 0.22 && pct < 0.5) { f.call += f.fold * 0.8; f.fold *= 0.2; }
    if (st.aggro > 0 && f.call > 0 && !L.canCheck) { const m = f.call * st.aggro * 0.4; f.call -= m; f.raise += m; }
    if (st.aggro < 0 && f.raise > 0 && !hasAA) { const m = f.raise * -st.aggro; f.raise -= m; f.call += m; }
    if (st.limps && c.raises === 0 && f.raise > 0 && pct > 0.05) { f.call += f.raise * 0.7; f.raise *= 0.3; }

    const r = rng();
    let action = r < f.raise ? "raise" : r < f.raise + f.call ? "call" : "fold";
    if (action === "fold" && L.canCheck) action = "check";
    if (action === "raise" && !L.canRaise) action = L.canCheck ? "check" : "call";
    if (action !== "raise") return { type: action };
    return raiseTo(g, i, L.maxTo); // pot
  }

  // ---------- postflop ----------
  function boardWetness(board) {
    const suits = [0, 0, 0, 0];
    const ranks = board.map((c) => c >> 2).sort((a, b) => a - b);
    board.forEach((c) => suits[c & 3]++);
    let w = Math.max(...suits) >= 3 ? 0.6 : Math.max(...suits) === 2 ? 0.3 : 0;
    for (let k = 1; k < ranks.length; k++) if (ranks[k] - ranks[k - 1] <= 2 && ranks[k] !== ranks[k - 1]) w += 0.15;
    return Math.min(1, w);
  }

  function decidePostflop(g, i, st, rng) {
    const p = g.seats[i];
    const L = g.legal(i);
    const opps = oppRanges(g, i);
    const eq = equity(p.cards, g.boards, opps, { rng });
    const pot = g.pot();
    const nOpp = opps.length;
    const c = preflopContext(g, i);
    const aggressor = c.lastRaiser === i;
    const streetIdx = { flop: 0, turn: 1, river: 2 }[g.street];
    const wet = Math.max(...g.boards.map(boardWetness)) + (g.cfg.omaha ? 0.15 : 0);
    const size = () => st.sizes[Math.floor(rng() * st.sizes.length)] * pot;
    // Equity vs several opponents is the chance of beating all of them, so the bar
    // to bet for value drops as more players are in.
    const valueBar = nOpp === 1 ? 0.62 : nOpp === 2 ? 0.48 : 0.38;

    if (L.canCheck) {
      if (eq > valueBar) {
        if (rng() < 0.82 + st.aggro * 0.1 && L.canRaise) return raiseTo(g, i, size());
        return { type: "check" };
      }
      const cbetChance = aggressor && streetIdx === 0 ? st.cbet * (nOpp === 1 ? 1 : 0.55) * (1 - wet * 0.3) : 0;
      if (L.canRaise && rng() < cbetChance) return raiseTo(g, i, pot * (wet > 0.4 ? 0.66 : 0.33));
      const bluffChance = st.bluff * (nOpp === 1 ? 0.5 : nOpp === 2 ? 0.2 : 0.05) * (streetIdx === 2 ? 0.8 : 1);
      if (L.canRaise && eq < 0.4 && rng() < bluffChance) return raiseTo(g, i, size());
      return { type: "check" };
    }

    // Facing a bet.
    const potOdds = L.toCall / (pot + L.toCall);
    const drawBonus = streetIdx < 2 ? 0.04 + wet * 0.03 : 0;
    const allInCall = L.toCall >= p.stack * 0.9;
    let need = potOdds + st.margin + (allInCall ? 0.05 : 0);
    if (nOpp > 1) need *= 0.85;
    const raiseBar = nOpp === 1 ? 0.78 : 0.6;
    if (L.canRaise && eq > raiseBar && rng() < 0.55 + st.aggro * 0.35) {
      return raiseTo(g, i, g.currentBet + (pot + L.toCall) * (0.7 + rng() * 0.4));
    }
    if (eq + drawBonus >= need) return { type: "call" };
    if (L.canRaise && eq > 0.18 && streetIdx < 2 && rng() < st.bluff * 0.1) {
      return raiseTo(g, i, g.currentBet * 3);
    }
    return { type: "fold" };
  }

  function decide(g, i, rng = Math.random) {
    const st = STYLES[g.seats[i].style] || STYLES.reg;
    if (g.street !== "preflop") return decidePostflop(g, i, st, rng);
    return g.cfg && g.cfg.omaha ? decidePreflopPLO(g, i, st, rng) : decidePreflop(g, i, st, rng);
  }

  const api = { STYLES, MIXES, NAMES, newBot, decide, chartAdvice, equity, oppRanges, preflopContext, PCT, ploScore, ploPct, PLO_OPEN };
  if (isNode) module.exports = api;
  else root.Bots = api;
})(this);
