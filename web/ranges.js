// Preflop ranges for 100bb cash, 6-8 handed.
// These are hand-authored approximations of typical solver output
// (2.5bb opens, 3bb from SB, 3x IP / ~4x OOP 3-bets). They are not exact
// solver exports. Each chart lists the non-fold actions; whatever frequency
// is left over for a hand is a fold. "A5s:0.5" means the action is taken 50%.
//
// Seats (preflop order): EP1 = UTG at 8-max, EP2 = UTG+1 at 8-max (UTG at 7-max),
// LJ (UTG at 6-max), HJ, CO, BTN, SB, BB.

(function (root) {
  const R = {
    // ---------- Open-raise (raise first in) ----------
    RFI_EP1: {
      raise: "77+, 66:0.75, 55:0.5, 44:0.25, A9s+, A5s, A4s:0.5, KTs+, K9s:0.25, QTs+, JTs, T9s:0.5, AJo+, ATo:0.25, KQo, KJo:0.25",
    },
    RFI_EP2: {
      raise: "55+, 44:0.5, 33:0.25, A8s+, A5s-A4s, A3s:0.5, KTs+, K9s:0.5, QTs+, Q9s:0.25, J9s+, T9s, 98s:0.25, ATo+, KJo+, KTo:0.25, QJo:0.25",
    },
    RFI_LJ: {
      raise: "44+, 33:0.5, 22:0.5, A4s+, A3s:0.75, A2s:0.75, K9s+, K8s:0.25, Q9s+, J9s+, T9s, 98s:0.5, 87s:0.25, 76s:0.25, ATo+, A9o:0.25, KJo+, KTo:0.5, QJo:0.5",
    },
    RFI_HJ: {
      raise: "22+, A2s+, K7s+, K6s:0.5, Q9s+, Q8s:0.5, J9s+, J8s:0.25, T8s+, 98s, 87s, 76s:0.5, 65s:0.5, A9o+, A8o:0.25, KTo+, QTo+, JTo:0.5",
    },
    RFI_CO: {
      raise: "22+, A2s+, K5s+, K4s:0.5, Q8s+, Q7s:0.25, J8s+, T8s+, T7s:0.5, 97s+, 86s+, 76s, 75s:0.5, 65s, 64s:0.25, 54s:0.75, A8o+, A7o:0.5, A5o:0.5, K9o+, Q9o+, J9o:0.5, JTo, T9o:0.25",
    },
    RFI_BTN: {
      raise: "22+, A2s+, K2s+, Q4s+, Q3s:0.5, J6s+, J5s:0.5, T6s+, 96s+, 95s:0.25, 85s+, 74s+, 64s+, 63s:0.25, 53s+, 43s:0.5, A2o+, K8o+, K7o:0.5, K6o:0.25, Q9o+, Q8o:0.5, J8o+, T8o+, 98o, 97o:0.25, 87o:0.5",
    },
    RFI_SB: {
      raise: "22+, A2s+, K2s+, Q4s+, Q3s:0.5, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, 53s:0.5, 43s:0.25, A2o+, K8o+, K7o:0.5, K6o:0.25, Q9o+, Q8o:0.5, J9o+, J8o:0.25, T9o, T8o:0.5, 98o:0.5",
    },

    // ---------- Facing an open: in position, not in the blinds ----------
    IP_vs_EP: {
      raise: "QQ+, AKs, AKo, JJ:0.5, TT:0.25, AQs:0.5, A5s:0.5, A4s:0.25, KQs:0.25",
      call: "JJ:0.5, TT:0.75, 99:0.5, 88:0.25, AQs:0.5, AJs:0.5, KQs:0.5, KJs:0.25, QJs:0.25, JTs:0.25",
    },
    CO_vs_HJ: {
      raise: "TT+, 99:0.25, AJs+, ATs:0.5, A5s-A4s, A3s:0.5, KQs, KJs:0.5, KTs:0.25, QJs:0.25, AQo+, AJo:0.25, KQo:0.25",
      call: "99:0.5, 88:0.5, 77:0.5, 66:0.25, ATs:0.5, A9s:0.25, KJs:0.5, KTs:0.5, QJs:0.5, QTs:0.25, JTs:0.5, T9s:0.25",
    },
    BTN_vs_EP: {
      raise: "QQ+, AKs, AKo, JJ:0.25, AQs:0.25, A5s:0.5, A4s:0.5, KQs:0.25, AQo:0.25",
      call: "JJ:0.75, TT-66, 55:0.5, 44:0.25, AQs:0.75, AJs, ATs, A9s:0.25, KQs:0.75, KJs, KTs:0.75, QJs, QTs:0.5, JTs, T9s:0.75, 98s:0.5, 87s:0.25, AQo:0.5",
    },
    BTN_vs_HJ: {
      raise: "TT+, 99:0.25, AJs+, ATs:0.5, A5s-A3s, KQs:0.5, KJs:0.25, K9s:0.25, 76s:0.25, AQo+, AJo:0.5, KQo:0.25",
      call: "99:0.75, 88-44, 33:0.5, 22:0.5, ATs:0.5, A9s-A6s, A2s:0.5, KQs:0.5, KJs:0.75, KTs, QJs, QTs, JTs, J9s:0.5, T9s, 98s, 87s, 76s:0.75, 65s:0.5, AJo:0.25, KQo:0.5",
    },
    BTN_vs_CO: {
      raise: "99+, 88:0.25, ATs+, A9s:0.25, A5s-A2s, KJs+, KTs:0.5, K9s:0.5, QJs:0.25, Q9s:0.25, J9s:0.25, T8s:0.25, 65s:0.25, 54s:0.25, AJo+, ATo:0.5, KQo, KJo:0.5",
      call: "88:0.75, 77-22, A9s:0.75, A8s-A6s, KTs:0.5, K9s:0.25, QJs:0.75, QTs, JTs, J9s:0.5, T9s, T8s:0.5, 98s, 97s:0.5, 87s, 76s, 65s:0.5, ATo:0.25, KJo:0.25, QJo:0.5",
    },

    // ---------- Facing an open: small blind (mostly 3-bet or fold) ----------
    SB_vs_EP: {
      raise: "QQ+, AKs, AKo, JJ:0.75, TT:0.25, AQs:0.75, AJs:0.25, A5s:0.5, KQs:0.5, AQo:0.25",
      call: "JJ:0.25, TT:0.25, 99:0.25, AQs:0.25, KQs:0.25",
    },
    SB_vs_HJ: {
      raise: "TT+, 99:0.5, AJs+, ATs:0.5, A5s-A4s, KQs, KJs:0.5, QJs:0.25, AQo+, AJo:0.25",
      call: "99:0.25, 88:0.25, KJs:0.25",
    },
    SB_vs_CO: {
      raise: "99+, 88:0.5, 77:0.25, ATs+, A9s:0.5, A5s-A3s, KTs+, K9s:0.25, QTs+, JTs, T9s:0.25, AJo+, ATo:0.5, KQo, KJo:0.25",
    },
    SB_vs_BTN: {
      raise: "77+, 66:0.5, 55:0.5, A2s+, K8s+, K7s:0.5, Q9s+, J9s+, T9s, T8s:0.5, 98s, 87s:0.5, 76s:0.5, 65s:0.5, ATo+, A9o:0.5, A5o:0.25, KJo+, KTo:0.5, QJo:0.5",
    },

    // ---------- Facing an open: big blind ----------
    BB_vs_EP: {
      raise: "QQ+, AKs, AKo, JJ:0.25, AQs:0.5, A5s:0.5, A4s:0.25, KQs:0.25",
      call: "JJ:0.75, TT-22, AQs:0.5, AJs-A6s, A5s:0.5, A4s:0.75, A3s-A2s, KQs:0.75, KJs-K6s, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, AQo, AJo, ATo:0.5, KQo, KJo:0.5, QJo:0.25",
    },
    BB_vs_HJ: {
      raise: "JJ+, TT:0.25, AQs+, AJs:0.5, A5s-A4s, A3s:0.25, KQs:0.5, KJs:0.25, 76s:0.25, AKo, AQo:0.5",
      call: "TT:0.75, 99-22, AJs:0.5, ATs-A6s, A3s:0.75, A2s, KQs:0.5, KJs:0.75, KTs-K5s, Q8s+, J8s+, T7s+, 97s+, 86s+, 76s:0.75, 75s, 64s+, 53s+, AQo:0.5, AJo, ATo, A9o:0.5, KJo+, KTo:0.5, QJo, QTo:0.25, JTo:0.5",
    },
    BB_vs_CO: {
      raise: "TT+, AJs+, ATs:0.5, A5s, A4s, A3s:0.5, KQs, KJs:0.5, K9s:0.25, Q9s:0.25, J9s:0.25, T8s:0.25, 65s:0.25, AQo+, AJo:0.5, KQo:0.5",
      call: "99-22, ATs:0.5, A9s-A6s, A3s:0.5, A2s, KJs:0.5, KTs, K9s:0.75, K8s-K2s, QJs, QTs, Q9s:0.75, Q8s-Q5s, JTs, J9s:0.75, J8s-J7s, T9s, T8s:0.75, T7s, 98s-96s, 87s-85s, 76s-75s, 74s:0.5, 65s:0.75, 64s, 54s, 53s, 43s:0.5, AJo:0.5, ATo-A7o, A5o:0.5, KQo:0.5, KJo-K9o, QJo-Q9o, JTo, J9o, T9o, 98o:0.5, 87o:0.25",
    },
    BB_vs_BTN: {
      raise: "99+, 88:0.5, ATs+, A5s, A4s, A3s:0.5, A2s:0.5, KTs+, K9s:0.25, QJs, QTs:0.5, JTs:0.5, J9s:0.25, T9s:0.25, 65s:0.25, 54s:0.25, AJo+, ATo:0.5, KQo, KJo:0.5, A5o:0.25",
      call: "88:0.5, 77-22, A9s-A6s, A3s:0.5, A2s:0.5, K9s:0.75, K8s-K2s, QTs:0.5, Q9s-Q2s, JTs:0.5, J9s:0.75, J8s-J4s, T9s:0.75, T8s-T6s, 98s-95s, 87s-84s, 76s-74s, 65s:0.75, 64s-63s, 54s:0.75, 53s, 43s, 42s:0.25, ATo:0.5, A9o-A6o, A5o:0.75, A4o-A2o, KJo:0.5, KTo-K5o, K4o:0.5, QJo-Q7o, JTo-J7o, T9o-T7o, 98o-97o, 87o-86o, 76o, 65o:0.5",
    },
    BB_vs_SB: {
      raise: "88+, 77:0.5, A9s+, A5s, A4s, KTs+, K6s:0.5, K5s:0.5, QJs, Q9s:0.5, JTs:0.5, J8s:0.25, T9s:0.5, 76s:0.25, 65s:0.25, AJo+, ATo:0.5, A5o:0.5, KQo, KJo:0.5, QJo:0.25",
      call: "77:0.5, 66-22, A8s-A6s, A3s, A2s, K9s-K7s, K6s:0.5, K5s:0.5, K4s-K2s, QTs, Q9s:0.5, Q8s-Q2s, JTs:0.5, J9s, J8s:0.75, J7s-J4s, T9s:0.5, T8s-T5s, 98s-95s, 87s-84s, 76s:0.75, 75s-74s, 65s:0.75, 64s-63s, 54s, 53s, 43s, ATo:0.5, A9o-A6o, A5o:0.5, A4o-A2o, KJo:0.5, KTo-K5o, QJo:0.75, QTo-Q8o, JTo-J8o, T9o-T8o, 98o, 87o, 76o:0.5",
    },

    // ---------- Facing a 3-bet after opening ----------
    EP_vs3b_IP: {
      raise: "KK+, QQ:0.5, AKs, AKo:0.5, A5s:0.25, A4s:0.25",
      call: "QQ:0.5, JJ-77, 66:0.5, AKo:0.5, AQs, AJs, ATs:0.5, KQs, KJs:0.5, QJs:0.5, JTs:0.5, T9s:0.25, AQo:0.5",
    },
    EP_vs3b_blind: {
      raise: "KK+, QQ:0.5, AKs:0.5, AKo:0.5, A5s:0.25",
      call: "QQ:0.5, JJ-66, 55:0.5, AKs:0.5, AKo:0.5, AQs, AJs, ATs, A9s:0.25, A5s:0.5, A4s:0.5, KQs, KJs, KTs:0.5, QJs, QTs:0.5, JTs, T9s, 98s:0.5, AQo",
    },
    MP_vs3b_IP: {
      raise: "QQ+, JJ:0.25, AKs, AKo, A5s:0.5, A4s:0.5",
      call: "JJ:0.75, TT-66, 55:0.5, AQs, AJs, ATs, A9s:0.25, KQs, KJs, KTs:0.5, QJs, QTs:0.5, JTs, T9s, 98s:0.5, 87s:0.25, AQo, AJo:0.25, KQo:0.5",
    },
    MP_vs3b_blind: {
      raise: "QQ+, JJ:0.25, AKs, AKo, A5s:0.5, A4s:0.5, A3s:0.25",
      call: "JJ:0.75, TT-44, 33:0.5, 22:0.5, AQs-ATs, A9s:0.75, A8s:0.5, KQs-KTs, K9s:0.5, QJs, QTs, Q9s:0.5, JTs, J9s:0.5, T9s, T8s:0.5, 98s, 87s, 76s:0.75, 65s:0.5, AQo, AJo:0.5, KQo",
    },
    BTN_vs3b: {
      raise: "QQ+, AKs, AKo, JJ:0.5, AQs:0.25, A5s:0.5, A4s:0.5, A3s:0.5, AQo:0.25",
      call: "JJ:0.5, TT-22, AQs:0.75, AJs-A6s, A2s:0.5, KQs-K8s, K7s:0.5, QJs-Q9s, Q8s:0.5, JTs-J8s, T9s-T8s, T7s:0.5, 98s-97s, 87s-86s, 76s-75s, 65s-64s, 54s, AQo:0.75, AJo, ATo:0.75, A9o:0.25, KQo, KJo:0.75, KTo:0.25, QJo:0.5",
    },
    SB_vs3b: {
      raise: "QQ+, AKs, AKo, JJ:0.5, A5s:0.5, A4s:0.5, AQo:0.25",
      call: "JJ:0.5, TT-33, 22:0.5, AQs-A6s, A3s:0.5, A2s:0.5, A5s:0.5, A4s:0.5, KQs-K8s, QJs-Q9s, JTs-J9s, T9s, T8s:0.5, 98s, 87s, 76s, 65s:0.5, AQo:0.75, AJo, ATo:0.5, KQo, KJo:0.5",
    },
  };

  const RANKS = "AKQJT98765432";
  const ri = (c) => RANKS.indexOf(c);

  function expand(tok) {
    let m;
    if ((m = tok.match(/^([2-9TJQKA])\1\+$/))) {
      const out = [];
      for (let i = ri(m[1]); i >= 0; i--) out.push(RANKS[i] + RANKS[i]);
      return out;
    }
    if ((m = tok.match(/^([2-9TJQKA])\1-([2-9TJQKA])\2$/))) {
      const a = ri(m[1]), b = ri(m[2]);
      const out = [];
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(RANKS[i] + RANKS[i]);
      return out;
    }
    if ((m = tok.match(/^([2-9TJQKA])\1$/))) return [tok];
    if ((m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so])\+$/))) {
      const hi = ri(m[1]), k = ri(m[2]);
      const out = [];
      for (let i = hi + 1; i <= k; i++) out.push(m[1] + RANKS[i] + m[3]);
      return out;
    }
    if ((m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so])-([2-9TJQKA])([2-9TJQKA])([so])$/))) {
      if (m[1] !== m[4] || m[3] !== m[6]) throw new Error("Bad range token " + tok);
      const a = ri(m[2]), b = ri(m[5]);
      const out = [];
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(m[1] + RANKS[i] + m[3]);
      return out;
    }
    if ((m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so])$/)) && ri(m[1]) < ri(m[2])) return [tok];
    throw new Error("Bad range token " + tok);
  }

  function parseAction(str) {
    const out = {};
    if (!str) return out;
    for (const raw of str.split(",")) {
      const t = raw.trim();
      if (!t) continue;
      const [hand, w] = t.split(":");
      const weight = w === undefined ? 1 : parseFloat(w);
      for (const h of expand(hand)) out[h] = weight;
    }
    return out;
  }

  const ALL_HANDS = [];
  for (let i = 0; i < 13; i++)
    for (let j = 0; j < 13; j++) {
      if (i === j) ALL_HANDS.push(RANKS[i] + RANKS[j]);
      else if (i < j) ALL_HANDS.push(RANKS[i] + RANKS[j] + "s");
      else ALL_HANDS.push(RANKS[j] + RANKS[i] + "o");
    }

  // Builds { hand: { raise, call, fold } } for a chart.
  function build(key) {
    const spec = R[key];
    if (!spec) throw new Error("Unknown chart " + key);
    const raise = parseAction(spec.raise);
    const call = parseAction(spec.call);
    const out = {};
    for (const h of ALL_HANDS) {
      const r = raise[h] || 0;
      const c = call[h] || 0;
      out[h] = { raise: r, call: c, fold: Math.max(0, +(1 - r - c).toFixed(4)) };
    }
    return out;
  }

  const combos = (h) => (h.length === 2 ? 6 : h[2] === "s" ? 4 : 12);

  const api = { CHARTS: R, RANKS, ALL_HANDS, build, combos };
  if (typeof module !== "undefined") module.exports = api;
  else root.PF = api;
})(this);
