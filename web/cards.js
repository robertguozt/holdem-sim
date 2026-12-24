// Cards are ints 0..51: rank = c >> 2 (0 = deuce .. 12 = ace), suit = c & 3.
(function (root) {
  "use strict";
  const RANKS = "23456789TJQKA";
  const SUITS = "shdc";
  const SUIT_SYM = ["♠", "♥", "♦", "♣"];
  const str = (c) => RANKS[c >> 2] + SUITS[c & 3];
  const pretty = (c) => RANKS[c >> 2] + SUIT_SYM[c & 3];

  const g = typeof globalThis !== "undefined" ? globalThis : root;
  const buf = new Uint32Array(64);
  let bufAt = 64;
  function rand(n) {
    if (g.crypto && g.crypto.getRandomValues) {
      if (bufAt >= 64) { g.crypto.getRandomValues(buf); bufAt = 0; }
      return buf[bufAt++] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function shuffledDeck() {
    const d = [];
    for (let i = 0; i < 52; i++) d.push(i);
    for (let i = 51; i > 0; i--) {
      const j = rand(i + 1);
      const t = d[i]; d[i] = d[j]; d[j] = t;
    }
    return d;
  }

  // ---------- evaluator: works for 5, 6 or 7 cards; higher score wins ----------
  const P = [1, 16, 256, 4096, 65536, 1048576];
  function pack(cat, ks) {
    let v = cat * P[5];
    for (let i = 0; i < ks.length; i++) v += ks[i] * P[4 - i];
    return v;
  }
  function straightHigh(m) {
    for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    if ((m & 0x100f) === 0x100f) return 3; // wheel A-2-3-4-5
    return -1;
  }
  function highs(m, k, a, b) {
    const out = [];
    for (let r = 12; r >= 0 && out.length < k; r--) if ((m >> r) & 1 && r !== a && r !== b) out.push(r);
    return out;
  }
  const rc = new Int8Array(13);
  function evaluate(cs) {
    rc.fill(0);
    const sc = [0, 0, 0, 0], sm = [0, 0, 0, 0];
    let mask = 0;
    for (let i = 0; i < cs.length; i++) {
      const r = cs[i] >> 2, s = cs[i] & 3;
      rc[r]++; sc[s]++; sm[s] |= 1 << r; mask |= 1 << r;
    }
    let fs = -1;
    for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
    if (fs >= 0) {
      const sf = straightHigh(sm[fs]);
      if (sf >= 0) return pack(8, [sf]);
    }
    let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      const n = rc[r];
      if (n === 4) quad = r;
      else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
      else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (quad >= 0) return pack(7, [quad, highs(mask, 1, quad, -1)[0]]);
    if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return pack(6, [t1, Math.max(t2, p1)]);
    if (fs >= 0) return pack(5, highs(sm[fs], 5, -1, -1));
    const st = straightHigh(mask);
    if (st >= 0) return pack(4, [st]);
    if (t1 >= 0) return pack(3, [t1].concat(highs(mask, 2, t1, -1)));
    if (p2 >= 0) return pack(2, [p1, p2].concat(highs(mask, 1, p1, p2)));
    if (p1 >= 0) return pack(1, [p1].concat(highs(mask, 3, p1, -1)));
    return pack(0, highs(mask, 5, -1, -1));
  }

  // ---------- fast exact 5-card evaluator (same score scale as evaluate) ----------
  const P1 = P[1], P2 = P[2], P3 = P[3], P4 = P[4], P5 = P[5];
  const rc5 = new Int8Array(13);
  function popcount(m) { let n = 0; while (m) { m &= m - 1; n++; } return n; }
  function eval5(a, b, c, d, e) {
    const flush = ((a ^ b) & 3) === 0 && ((a ^ c) & 3) === 0 && ((a ^ d) & 3) === 0 && ((a ^ e) & 3) === 0;
    const ra = a >> 2, rb = b >> 2, rcc = c >> 2, rd = d >> 2, re = e >> 2;
    const mask = (1 << ra) | (1 << rb) | (1 << rcc) | (1 << rd) | (1 << re);
    if (popcount(mask) === 5) {
      const st = straightHigh(mask);
      if (st >= 0) return (flush ? 8 : 4) * P5 + st * P4;
      let v = (flush ? 5 : 0) * P5, mult = P4;
      for (let r = 12; r >= 0; r--) if ((mask >> r) & 1) { v += r * mult; mult /= 16; }
      return v;
    }
    rc5[ra] = 0; rc5[rb] = 0; rc5[rcc] = 0; rc5[rd] = 0; rc5[re] = 0;
    rc5[ra]++; rc5[rb]++; rc5[rcc]++; rc5[rd]++; rc5[re]++;
    let quad = -1, trip = -1, p1 = -1, p2 = -1, s0 = -1, s1 = -1, s2 = -1;
    for (let r = 12; r >= 0; r--) {
      if (!((mask >> r) & 1)) continue;
      const n = rc5[r];
      if (n === 4) quad = r;
      else if (n === 3) trip = r;
      else if (n === 2) { if (p1 < 0) p1 = r; else p2 = r; }
      else if (s0 < 0) s0 = r; else if (s1 < 0) s1 = r; else s2 = r;
    }
    if (quad >= 0) return 7 * P5 + quad * P4 + s0 * P3;
    if (trip >= 0 && p1 >= 0) return 6 * P5 + trip * P4 + p1 * P3;
    if (trip >= 0) return 3 * P5 + trip * P4 + s0 * P3 + s1 * P2;
    if (p2 >= 0) return 2 * P5 + p1 * P4 + p2 * P3 + s0 * P2;
    return P5 + p1 * P4 + s0 * P3 + s1 * P2 + s2 * P1;
  }

  // Omaha: exactly two hole cards and three board cards.
  function evalOmaha(h, bd) {
    let best = -1;
    const nh = h.length, nb = bd.length;
    for (let i = 0; i < nh - 1; i++)
      for (let j = i + 1; j < nh; j++)
        for (let x = 0; x < nb - 2; x++)
          for (let y = x + 1; y < nb - 1; y++)
            for (let z = y + 1; z < nb; z++) {
              const s = eval5(h[i], h[j], bd[x], bd[y], bd[z]);
              if (s > best) best = s;
            }
    return best;
  }
  function bestFiveOmaha(h, bd) {
    let best = -1, five = null;
    for (let i = 0; i < h.length - 1; i++)
      for (let j = i + 1; j < h.length; j++)
        for (let x = 0; x < bd.length - 2; x++)
          for (let y = x + 1; y < bd.length - 1; y++)
            for (let z = y + 1; z < bd.length; z++) {
              const s = eval5(h[i], h[j], bd[x], bd[y], bd[z]);
              if (s > best) { best = s; five = [h[i], h[j], bd[x], bd[y], bd[z]]; }
            }
    return five || [];
  }

  const RN = ["Twos", "Threes", "Fours", "Fives", "Sixes", "Sevens", "Eights", "Nines", "Tens", "Jacks", "Queens", "Kings", "Aces"];
  const R1 = ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"];
  const category = (score) => Math.floor(score / P[5]);
  function describe(score) {
    const k = (i) => Math.floor(score / P[4 - i]) % 16;
    switch (category(score)) {
      case 0: return R1[k(0)] + " high";
      case 1: return "Pair of " + RN[k(0)];
      case 2: return "Two pair, " + RN[k(0)] + " and " + RN[k(1)];
      case 3: return "Three of a kind, " + RN[k(0)];
      case 4: return R1[k(0)] + "-high straight";
      case 5: return R1[k(0)] + "-high flush";
      case 6: return RN[k(0)] + " full of " + RN[k(1)];
      case 7: return "Four of a kind, " + RN[k(0)];
      default: return k(0) === 12 ? "Royal flush" : R1[k(0)] + "-high straight flush";
    }
  }

  // The five cards that make the best hand (for highlighting at showdown).
  function bestFive(cs) {
    const target = evaluate(cs);
    const n = cs.length;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++)
            for (let e = d + 1; e < n; e++) {
              const five = [cs[a], cs[b], cs[c], cs[d], cs[e]];
              if (evaluate(five) === target) return five;
            }
    return cs.slice(0, 5);
  }

  // "AKs" / "T9o" / "77" style code, matching the chart notation in ranges.js.
  function handCode(a, b) {
    let r1 = a >> 2, r2 = b >> 2;
    if (r1 < r2) { const t = r1; r1 = r2; r2 = t; }
    if (r1 === r2) return RANKS[r1] + RANKS[r2];
    return RANKS[r1] + RANKS[r2] + ((a & 3) === (b & 3) ? "s" : "o");
  }

  const CAT_SHORT = ["High card", "Pair", "Two pair", "Trips", "Straight", "Flush", "Full house", "Quads", "Straight flush"];
  const shortName = (score) => CAT_SHORT[category(score)];

  const api = { RANKS, SUITS, SUIT_SYM, str, pretty, rand, shuffledDeck, evaluate, eval5, evalOmaha, bestFiveOmaha, describe, shortName, category, bestFive, handCode };
  if (typeof module !== "undefined") module.exports = api;
  else root.Cards = api;
})(this);
