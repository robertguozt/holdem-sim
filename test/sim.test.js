// Run: node test/sim.test.js
const assert = require("assert");
const Cards = require("../web/cards.js");
const { Game, BB, GAMES } = require("../web/engine.js");
const Bots = require("../web/bots.js");

const C = (s) => s.split(" ").map((t) => Cards.RANKS.indexOf(t[0]) * 4 + Cards.SUITS.indexOf(t[1]));
const ev = (s) => Cards.evaluate(C(s));
const name = (s) => Cards.describe(ev(s));

// ---------- evaluator ----------
assert.strictEqual(name("As Ks Qs Js Ts 2d 3c"), "Royal flush");
assert.strictEqual(name("5h 4h 3h 2h Ah Kd Kc"), "Five-high straight flush");
assert.strictEqual(name("9s 9h 9d 9c 2s 3d 4h"), "Four of a kind, Nines");
assert.strictEqual(name("9s 9h 9d 4c 4s 4d 2h"), "Nines full of Fours");
assert.strictEqual(name("9s 9h 9d 4c 4s 3d 3h"), "Nines full of Fours");
assert.strictEqual(name("Ah 9h 7h 4h 2h Kd Kc"), "Ace-high flush");
assert.strictEqual(name("Ad 2c 3h 4s 5d 9c Kh"), "Five-high straight");
assert.strictEqual(name("Td Jc Qh Ks Ad 2c 3h"), "Ace-high straight");
assert.strictEqual(name("7d 7c 7h Ks 2d 4c 9h"), "Three of a kind, Sevens");
assert.strictEqual(name("7d 7c 5h 5s 3d 3c 9h"), "Two pair, Sevens and Fives");
assert.strictEqual(name("7d 7c Ah Ks 3d 4c 9h"), "Pair of Sevens");
assert.strictEqual(name("2d 7c Ah Ks 3d 4c 9h"), "Ace high");
assert(ev("Ah Ad Kc Qs Js 2d 3c") > ev("Ah Ad Kc Qs Ts 9d 3c"), "kicker");
assert(ev("Ah Ad 3c 3s Js 2d 7c") > ev("Ah Ad 3c 3s Ts 9d 7c"), "two-pair kicker");
assert(ev("Kh Kd 3c 3s 2s 2d Ac") === ev("Kh Kd 3c 3s 2s 2d Ad"), "split");
assert(ev("6s 7s 8s 9s Ts") > ev("As Ks Qs Js 9s"), "SF beats flush");
assert(ev("Ad 2c 3h 4s 5d") < ev("2d 3c 4h 5s 6d"), "wheel lowest straight");
// two pair with three pairs takes best kicker from the third pair
assert.strictEqual(ev("Kh Kd Qc Qs Js Jd 2c"), ev("Kh Kd Qc Qs Jh 2d 3c"));

// Full category frequencies over random 7-card hands vs known odds.
const counts = new Array(9).fill(0);
const N = 200000;
for (let i = 0; i < N; i++) counts[Cards.category(Cards.evaluate(Cards.shuffledDeck().slice(0, 7)))]++;
const expect = [0.174, 0.438, 0.235, 0.0483, 0.0462, 0.0303, 0.026, 0.00168, 0.000311];
counts.forEach((c, k) => {
  const f = c / N;
  assert(Math.abs(f - expect[k]) < Math.max(0.004, expect[k] * 0.15), `category ${k}: ${f} vs ${expect[k]}`);
});
console.log("evaluator ok");

// ---------- 5-card fast evaluator matches the general one ----------
for (let i = 0; i < 100000; i++) {
  const d = Cards.shuffledDeck();
  assert.strictEqual(Cards.eval5(d[0], d[1], d[2], d[3], d[4]), Cards.evaluate(d.slice(0, 5)), "eval5 " + d.slice(0, 5).map(Cards.str));
}
// ---------- Omaha: exactly two hole cards + three board cards ----------
const om = (h, b) => Cards.describe(Cards.evalOmaha(C(h), C(b)));
assert.strictEqual(om("Jh Th 9c 8c", "Ah Kh Qh 2c 3d"), "Royal flush");
assert.strictEqual(om("Jh 2s 9c 8c", "Ah Kh Qh 2c 3d"), "Pair of Twos", "one suited hole card is no flush");
assert.strictEqual(om("9h Ts 2c 2d", "5c 6d 7h 8s Kd"), "Ten-high straight");
assert.strictEqual(om("As Ad Ah Kc", "Ac Kd Ks 2h 3d"), "Aces full of Kings");
assert.strictEqual(om("Kh Qd 4c 5c", "Ac Ad As Ah 2d"), "Three of a kind, Aces", "board quads only play as trips");
assert.strictEqual(om("2c 3d 4h 5h", "Ac Kc Qc Jc Th"), "Ace high", "four-flush board needs two hole clubs");
assert.strictEqual(om("2c 3c 4d 5d", "Ac Kc Qc Jc Th"), "Ace-high flush");
// brute force over all 2+3 choices agrees on random hands
for (let i = 0; i < 3000; i++) {
  const d = Cards.shuffledDeck(), h = d.slice(0, 5), b = d.slice(5, 10);
  let best = -1;
  for (let a = 0; a < 5; a++) for (let c = a + 1; c < 5; c++)
    for (let x = 0; x < 5; x++) for (let y = x + 1; y < 5; y++) for (let z = y + 1; z < 5; z++)
      best = Math.max(best, Cards.evaluate([h[a], h[c], b[x], b[y], b[z]]));
  assert.strictEqual(Cards.evalOmaha(h, b), best);
}
console.log("omaha evaluator ok");

// ---------- equity sanity ----------
const eAA = Bots.equity(C("As Ah"), [], [1], 4000);
const eKK72 = Bots.equity(C("7c 2d"), [], [1], 4000);
assert(eAA > 0.82 && eAA < 0.88, "AA vs random " + eAA);
assert(eKK72 > 0.29 && eKK72 < 0.37, "72o vs random " + eKK72);
const eAAKK = Bots.equity(C("As Ah Ks Kh"), [], [1], 3000);
assert(eAAKK > 0.68 && eAAKK < 0.78, "AAKKds vs random PLO hand " + eAAKK);
// Nut flush vs a pair on a two-board runout: on board 1 it's locked, board 2 unknown -> between 0.5 and 1.
const eDB = Bots.equity(C("Ah Kh 2c 3d"), [C("Qh Jh 4h 9s 8c"), C("Qs Js 4d")], [1], 2000);
assert(eDB > 0.5 && eDB < 0.95, "double board share " + eDB);
console.log("equity ok", eAA.toFixed(3), eKK72.toFixed(3), eAAKK.toFixed(3), eDB.toFixed(3));

// ---------- PLO hand-strength model ----------
const pp = (h) => Bots.ploPct(C(h));
assert(pp("As Ah Ks Kh") < 0.005, "AAKKds " + pp("As Ah Ks Kh"));
assert(pp("Ks Qs Jh Th") < 0.03, "KQJTds " + pp("Ks Qs Jh Th"));
assert(pp("As Ad 7c 2h") < 0.2, "AA72 " + pp("As Ad 7c 2h"));
assert(pp("7c 2d 2h 2s") > 0.75, "7222 " + pp("7c 2d 2h 2s"));
assert(pp("Kc 8d 4h 2s") > 0.8, "K842r " + pp("Kc 8d 4h 2s"));
// The point count should track real all-in equity vs a random hand.
{
  const xs = [], ys = [];
  for (let i = 0; i < 150; i++) {
    const h = Cards.shuffledDeck().slice(0, 4);
    xs.push(-Bots.ploPct(h)); ys.push(Bots.equity(h, [], [1], 300));
  }
  const rank = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]); const r = new Array(a.length); o.forEach(([, i], k) => (r[i] = k)); return r; };
  const rx = rank(xs), ry = rank(ys), n = xs.length;
  const d2 = rx.reduce((s, v, i) => s + (v - ry[i]) ** 2, 0);
  const rho = 1 - (6 * d2) / (n * (n * n - 1));
  assert(rho > 0.55, "PLO score vs equity rank correlation " + rho);
  console.log("PLO strength ok; rank correlation with equity", rho.toFixed(2));
}

// ---------- pot limit ----------
{
  const g = new Game(6);
  for (let i = 0; i < 6; i++) g.sit(i, { name: "P" + i, style: "reg" });
  g.startHand({ game: "plo4" });
  const u = g.toAct;
  assert.strictEqual(g.seats[u].cards.length, 4);
  assert.strictEqual(g.legal(u).maxTo, 350, "UTG pot raise is 3.5bb");
  g.act(u, { type: "raise", to: 99999 });
  assert.strictEqual(g.seats[u].bet, 350, "raise capped at pot");
  assert.strictEqual(g.legal(g.toAct).maxTo, 1200, "re-pot after a pot raise");
  const g5 = new Game(8);
  for (let i = 0; i < 8; i++) g5.sit(i, { name: "P" + i, style: "reg" });
  g5.startHand({ game: "plo5" });
  assert(g5.seats.every((p) => p.cards.length === 5));
  console.log("pot limit ok");
}

// ---------- double-board bomb pot splits ----------
{
  const g = new Game(3);
  for (let i = 0; i < 3; i++) g.sit(i, { name: "P" + i, style: "reg" });
  g.startHand({ game: "plo4", ante: 500, boards: 2 });
  assert.strictEqual(g.phase, "street-end", "no preflop betting in a bomb pot");
  assert.strictEqual(g.pot(), 1500);
  while (g.street !== "river") { g.nextStreet(); while (g.phase === "betting") g.act(g.toAct, { type: "check" }); }
  assert.strictEqual(g.boards.length, 2);
  assert(g.boards.every((b) => b.length === 5));
  const all = new Set([...g.boards[0], ...g.boards[1], ...g.seats.flatMap((p) => p.cards)]);
  assert.strictEqual(all.size, 10 + 12, "no card dealt twice");
  // Rig the hands: P0 has the nuts on board 1, P1 on board 2, P2 nothing.
  g.boards[0].splice(0, 5, ...C("Ah Kh Qh 2c 3d"));
  g.boards[1].splice(0, 5, ...C("As Ks Qs 7c 8d"));
  g.seats[0].cards = C("Jh Th 4c 5c");
  g.seats[1].cards = C("Js Ts 4d 5d");
  g.seats[2].cards = C("9c 9d 6h 6d");
  g.nextStreet();
  assert.strictEqual(g.phase, "done");
  assert.strictEqual(g.seats[0].won, 750);
  assert.strictEqual(g.seats[1].won, 750);
  assert.strictEqual(g.seats[2].won, 0);
  console.log("double board split ok");
}

// ---------- simulate bot-only games ----------
function runGame(size, hands, mix, game = "nlh", bombEvery = 0) {
  const g = new Game(size);
  for (let i = 0; i < size; i++) g.sit(i, Bots.newBot(mix, g.seats.filter(Boolean).map((p) => p.name)));
  let buyins = size * 100 * BB;
  const stat = {};
  let showdowns = 0, sidePots = 0, splits = 0, bombs = 0;
  for (let h = 0; h < hands; h++) {
    g.seats.forEach((p) => { if (p.stack === 0) { p.stack = 100 * BB; buyins += 100 * BB; } });
    const before = g.seats.reduce((s, p) => s + p.stack, 0);
    const bomb = bombEvery && h % bombEvery === 0;
    if (bomb) bombs++;
    assert(g.startHand({ game, ante: bomb ? [100, 200, 500][h % 3] : 0, boards: bomb && h % 2 === 0 ? 2 : 1 }));
    let guard = 0;
    const vp = {}, pr = {};
    while (g.phase !== "done") {
      assert(guard++ < 500, "runaway hand");
      if (g.phase === "betting") {
        const i = g.toAct;
        const a = Bots.decide(g, i);
        if (g.street === "preflop") {
          if (a.type === "call" || a.type === "raise") vp[i] = 1;
          if (a.type === "raise") pr[i] = 1;
        }
        if (a.type === "raise" && g.cfg.pl) assert(a.to <= g.legal(i).maxTo, "bot raise over pot limit");
        g.act(i, a);
      } else g.nextStreet();
      const now = g.seats.reduce((s, p) => s + p.stack + p.committed, 0);
      if (g.phase !== "done") assert.strictEqual(now, before, "chips leaked mid-hand");
    }
    const after = g.seats.reduce((s, p) => s + p.stack, 0);
    assert.strictEqual(after, before, "chips not conserved at hand " + h);
    g.seats.forEach((p) => assert(p.stack >= 0 && Number.isInteger(p.stack)));
    if (!g.results.uncontested) showdowns++;
    if (g.results.sides > 1) sidePots++;
    if (g.results.pots.some((p) => p.winners.length > 1)) splits++;
    if (!bomb) g.seats.forEach((p, i) => {
      const s = (stat[p.style] = stat[p.style] || { n: 0, vpip: 0, pfr: 0 });
      s.n++; s.vpip += vp[i] || 0; s.pfr += pr[i] || 0;
    });
  }
  const total = g.seats.reduce((s, p) => s + p.stack, 0);
  assert.strictEqual(total, buyins, "total chips equal total buy-ins");
  return { stat, showdowns, sidePots, splits, bombs };
}

// Default run (used by build.sh) is a short sample; pass --full for the long soak.
const full = process.argv.includes("--full");
const plans = full ? {
  nlh: [[2, 400, "tough"], [3, 300, "soft"], [6, 1500, "mixed"], [8, 800, "soft"], [9, 600, "tough"]],
  plo4: [[2, 200, "mixed"], [6, 800, "mixed"], [9, 200, "soft"]],
  plo5: [[6, 500, "mixed"], [8, 150, "tough"]],
  "plo4 bomb": [[6, 400, "mixed"]],
  "plo5 bomb": [[8, 200, "soft"]],
  "nlh bomb": [[9, 200, "mixed"]],
} : {
  nlh: [[2, 300, "tough"], [6, 1000, "mixed"], [9, 400, "soft"]],
  plo4: [[2, 60, "mixed"], [6, 120, "mixed"]],
  plo5: [[6, 70, "mixed"], [8, 30, "tough"]],
  "plo4 bomb": [[6, 60, "mixed"]],
  "plo5 bomb": [[8, 40, "soft"]],
  "nlh bomb": [[9, 150, "mixed"]],
};
let side = 0;
for (const [name, list] of Object.entries(plans)) {
  const [game, bombTag] = name.split(" ");
  const t0 = Date.now();
  const agg = {};
  let sd = 0, split = 0, hands = 0, bombs = 0;
  for (const [size, n, mix] of list) {
    const r = runGame(size, n, mix, game, bombTag ? 3 : 0);
    hands += n; sd += r.showdowns; side += r.sidePots; split += r.splits; bombs += r.bombs;
    for (const [k, v] of Object.entries(r.stat)) {
      const a = (agg[k] = agg[k] || { n: 0, vpip: 0, pfr: 0 });
      a.n += v.n; a.vpip += v.vpip; a.pfr += v.pfr;
    }
  }
  const ms = Date.now() - t0;
  console.log(`${name}: ${hands} hands (${bombs} bomb pots) in ${ms}ms, ${(ms / hands).toFixed(1)}ms/hand; showdowns ${sd}, splits ${split}`);
  for (const [k, v] of Object.entries(agg)) console.log(`  ${k.padEnd(8)} VPIP ${(100 * v.vpip / v.n).toFixed(0)}%  PFR ${(100 * v.pfr / v.n).toFixed(0)}%`);
}
assert(side > 0, "side pots exercised");
console.log("all tests passed");
