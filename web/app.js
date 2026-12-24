(function () {
  "use strict";
  const { Game, BB, GAMES } = Engine;
  const $ = (id) => document.getElementById(id);
  const START = 100 * BB;
  const HERO = 0;

  const fmt = (chips) => {
    const v = Math.round((chips / BB) * 10) / 10;
    return String(v);
  };
  const signed = (chips) => (chips > 0 ? "+" : chips < 0 ? "−" : "") + fmt(Math.abs(chips));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SUIT_NAMES = ["spades", "hearts", "diamonds", "clubs"];
  const RANK_NAMES = ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"];
  const rankChar = (c) => { const r = Cards.RANKS[c >> 2]; return r === "T" ? "10" : r; };
  const isRed = (c) => (c & 3) === 1 || (c & 3) === 2;
  const cardText = (c) => `<span class="c${isRed(c) ? " red" : ""}">${rankChar(c)}${Cards.SUIT_SYM[c & 3]}</span>`;
  const cardsText = (cs) => cs.map(cardText).join("");

  // ---------- persistence ----------
  function loadSaved() {
    try { if (window.__SAVED__ && typeof window.__SAVED__ === "object") return window.__SAVED__; } catch (e) {}
    try { const s = localStorage.getItem("holdem-sim"); if (s) return JSON.parse(s); } catch (e) {}
    return {};
  }
  const saved = loadSaved();
  const settings = Object.assign(
    { size: 6, mix: "mixed", speed: "normal", styles: true, hud: true, hintChart: true, hintEquity: false, reveal: false, autoDeal: true, sitOut: false,
      game: "nlh", bombEvery: 0, bombAnte: 2, bombBoards: 2 },
    saved.settings || {}
  );
  if (!GAMES[settings.game]) settings.game = "nlh";
  // PLO 5 deals 45 hole cards at nine-handed, too many to also run two boards.
  const maxSize = (game) => (game === "plo5" ? 8 : 9);
  settings.size = Math.min(maxSize(settings.game), Math.max(2, settings.size | 0 || 6));
  const freshStats = () => ({ hands: 0, pfHands: 0, vpip: 0, pfr: 0, sawFlop: 0, wtsd: 0, wsd: 0, biggest: 0, rebuys: 0, won: 0, byGame: {} });
  let stats = Object.assign(freshStats(), saved.stats || {});
  if (saved.stats && saved.stats.pfHands === undefined) stats.pfHands = stats.hands;
  let bombNext = false;
  let heroStack = Number.isInteger(saved.heroStack) ? saved.heroStack : START;
  let buyin = Number.isInteger(saved.buyin) ? saved.buyin : START;
  let history = Array.isArray(saved.history) ? saved.history : [];
  let heroHud = saved.heroHud || { n: 0, vpip: 0, pfr: 0 };
  function persist() {
    const p = g && g.seats[HERO];
    if (p && g.phase !== "betting" && g.phase !== "street-end") heroStack = p.stack;
    const data = JSON.stringify({ settings, stats, heroStack, buyin, history: history.slice(0, 60), heroHud, handNo: g ? g.handNo : 0 });
    try { window.webkit.messageHandlers.store.postMessage(data); } catch (e) {}
    try { localStorage.setItem("holdem-sim", data); } catch (e) {}
  }

  // ---------- table setup ----------
  let g = null;
  let pendingSize = null, pendingReseat = false;
  function newBotSeat(taken) {
    const b = Bots.newBot(settings.mix, taken);
    return Object.assign(b, { stack: START, hud: { n: 0, vpip: 0, pfr: 0 } });
  }
  function buildTable(size, reseat) {
    const oldBots = g && !reseat ? g.seats.filter((p) => p && !p.isHero) : [];
    const ng = new Game(size);
    ng.handNo = g ? g.handNo : saved.handNo | 0;
    ng.sit(HERO, { name: "You", isHero: true, stack: g ? g.seats[HERO].stack : heroStack, sitOut: settings.sitOut, hud: heroHud });
    const taken = ["You"];
    for (let i = 1; i < size; i++) {
      const b = oldBots.shift() || newBotSeat(taken);
      taken.push(b.name);
      ng.sit(i, { name: b.name, style: b.style, isBot: true, stack: b.stack, hud: b.hud });
    }
    g = ng;
    buildSeatDom();
  }

  // ---------- geometry ----------
  function seatXY(k, n, f = 1) {
    const a = ((90 + (k * 360) / n) * Math.PI) / 180;
    return [50 + 45 * f * Math.cos(a), 50 + 40 * f * Math.sin(a)];
  }

  // ---------- rendering ----------
  const seatEls = [];
  function buildSeatDom() {
    const root = $("seats");
    root.innerHTML = "";
    seatEls.length = 0;
    for (let k = 0; k < g.size; k++) {
      const [x, y] = seatXY(k, g.size);
      const el = document.createElement("div");
      el.className = "seat" + (k === HERO ? " hero" : "");
      el.style.left = x + "%"; el.style.top = y + "%";
      el.innerHTML = `<div class="hole"></div><div class="box"><div class="who"><span class="name"></span><span class="pos"></span></div><span class="stack"></span><span class="meta"></span></div><div class="tag"></div>`;
      const [bx, by] = seatXY(k, g.size, k === HERO ? 0.42 : 0.6); // hero's cards are big; keep their chips clear
      const bet = document.createElement("div");
      bet.className = "bet";
      bet.style.left = bx + "%"; bet.style.top = by + "%";
      const [dx, dy] = seatXY(k + 0.42, g.size, 0.74);
      const dealer = document.createElement("div");
      dealer.className = "dealer";
      dealer.textContent = "D";
      dealer.setAttribute("aria-label", "Dealer button");
      dealer.style.left = dx + "%"; dealer.style.top = dy + "%";
      root.append(el, bet, dealer);
      seatEls.push({ el, bet, dealer, hole: el.querySelector(".hole"), name: el.querySelector(".name"), pos: el.querySelector(".pos"),
        stack: el.querySelector(".stack"), meta: el.querySelector(".meta"), tag: el.querySelector(".tag"), cardsKey: null });
    }
  }

  function cardHTML(c, cls = "") {
    if (c === null) return `<div class="card back ${cls}" aria-label="Face-down card"></div>`;
    const label = `${RANK_NAMES[c >> 2]} of ${SUIT_NAMES[c & 3]}`;
    return `<div class="card ${isRed(c) ? "red" : ""} ${cls}" aria-label="${label}"><span class="r">${rankChar(c)}</span><span class="s">${Cards.SUIT_SYM[c & 3]}</span></div>`;
  }

  // Cards in the best five of each pot winner, for highlighting: hole cards
  // in `hole`, and board cards per board.
  function winningCards() {
    const out = { hole: new Set(), boards: g.boards.map(() => new Set()), any: false };
    if (!g.results || g.results.uncontested) return out;
    out.any = true;
    for (const pot of g.results.pots)
      for (const w of pot.winners)
        for (const c of g.bestFive(w, pot.board)) (g.seats[w].cards.includes(c) ? out.hole : out.boards[pot.board]).add(c);
    return out;
  }

  function render() {
    const done = g.phase === "done";
    const win = done ? winningCards() : { hole: new Set(), boards: g.boards.map(() => new Set()), any: false };
    const winners = new Set(done && g.results ? g.results.pots.flatMap((p) => p.winners) : []);
    const inProgress = g.phase !== "idle";
    for (let k = 0; k < g.size; k++) {
      const p = g.seats[k], s = seatEls[k];
      if (!p) continue;
      const dealt = inProgress && p.inHand;
      s.el.classList.toggle("folded", dealt && p.folded);
      s.el.classList.toggle("out", !dealt);
      s.el.classList.toggle("acting", g.phase === "betting" && g.toAct === k);
      s.el.classList.toggle("winner", winners.has(k));
      s.name.textContent = p.name;
      s.pos.textContent = dealt && g.pos ? g.pos[k] || "" : "";
      s.stack.textContent = p.stack === 0 && p.allIn && !done ? "All-in" : fmt(p.stack) + " bb";

      let meta = "";
      if (done && p.shown && g.results && g.results.scores[0][k] !== undefined) meta = g.results.scores.map((sc) => Cards.shortName(sc[k])).join(" / ");
      else if (!dealt && p.sitOut) meta = "Sitting out";
      else {
        const bits = [];
        if (p.isBot && settings.styles) bits.push(esc(Bots.STYLES[p.style].label));
        if (settings.hud && p.hud && p.hud.n > 0) bits.push(`<span class="hud" title="VPIP / PFR over ${p.hud.n} hands">${Math.round((100 * p.hud.vpip) / p.hud.n)}/${Math.round((100 * p.hud.pfr) / p.hud.n)}·${p.hud.n}</span>`);
        meta = bits.join(" · ");
      }
      s.meta.innerHTML = meta;

      let tag = "";
      if (done && p.won > 0) tag = "Wins " + fmt(p.won);
      else if (dealt && p.last && !(p.last === "SB" || p.last === "BB") ) tag = p.allIn && !p.folded ? "All-in" : p.last;
      else if (dealt && p.allIn) tag = "All-in";
      s.tag.textContent = tag;

      // hole cards
      let cards = [], key = "";
      if (dealt && p.cards.length && !(p.folded && k !== HERO)) {
        const faceUp = k === HERO || p.shown || settings.reveal;
        cards = p.cards.map((c) => (faceUp ? c : null));
        key = cards.join(",") + (p.folded ? "f" : "") + [...win.hole].filter((c) => p.cards.includes(c)).join(",");
      }
      if (key !== s.cardsKey) {
        s.cardsKey = key;
        const sm = k === HERO ? "" : "sm";
        s.hole.className = "hole" + (cards.length > 2 ? " many" : "");
        s.hole.innerHTML = cards.map((c) => cardHTML(c, `${sm} ${c !== null && win.hole.has(c) ? "win" : ""} ${p.folded ? "dim" : ""}`)).join("");
      }

      // bet in front
      if (dealt && p.bet > 0) {
        s.bet.hidden = false;
        s.bet.textContent = fmt(p.bet);
        s.bet.classList.toggle("raise", p.last === "Raise" || p.last === "Bet");
      } else s.bet.hidden = true;
      s.dealer.hidden = !(inProgress && g.button === k);
    }

    // board(s)
    const nb = g.boards.length;
    $("felt").classList.toggle("double", nb > 1);
    const bkey = g.boards.map((b, i) => b.join(",") + ":" + [...win.boards[i]].join(",")).join("|") + win.any;
    if ($("board").dataset.key !== bkey) {
      $("board").dataset.key = bkey;
      $("board").innerHTML = g.boards
        .map((b, bi) => {
          const ws = win.boards[bi];
          let row = b.map((c) => cardHTML(c, win.any && !ws.has(c) ? "dim" : ws.has(c) ? "win" : "")).join("");
          for (let i = b.length; i < 5; i++) row += `<div class="slot" aria-hidden="true"></div>`;
          return `<div class="row" role="group" aria-label="Board ${bi + 1}">${nb > 1 ? `<span class="bl">${bi + 1}</span>` : ""}${row}</div>`;
        })
        .join("");
    }

    const potNow = g.pot();
    const inBets = g.seats.reduce((s, p) => s + (p ? p.bet : 0), 0);
    if (!inProgress || (done && g.results)) $("pot").innerHTML = done ? `<b>${fmt(g.results.pots.reduce((s, p) => s + p.amount, 0))}</b>pot` : "";
    else if (potNow === inBets) $("pot").innerHTML = `<b>${fmt(potNow)}</b>pot`;
    else $("pot").innerHTML = `<b>${fmt(potNow - inBets)}</b>${inBets ? "pot · total " + fmt(potNow) : "pot"}`;

    $("banner").innerHTML = done ? bannerLines().map(esc).join("<br>") : "";
    renderTop();
  }

  // One line per board.
  function bannerLines() {
    const r = g.results;
    if (!r) return [];
    if (r.uncontested) return [`${g.seats[r.pots[0].winners[0]].name === "You" ? "You win" : g.seats[r.pots[0].winners[0]].name + " wins"} ${fmt(r.pots[0].amount)}`];
    const nb = g.boards.length;
    return g.boards.map((_, b) =>
      (nb > 1 ? `Board ${b + 1}: ` : "") +
      r.pots
        .filter((pot) => pot.board === b)
        .map((pot) => {
          const names = pot.winners.map((w) => g.seats[w].name);
          const who = names.length > 1 ? names.join(" & ") + " split" : names[0] === "You" ? "You win" : names[0] + " wins";
          return `${r.sides > 1 ? (pot.side === 0 ? "Main: " : "Side: ") : ""}${who} ${fmt(pot.amount)} · ${pot.hand}`;
        })
        .join("   ")
    );
  }
  const bannerText = () => bannerLines().join("   ");

  function renderTop() {
    const p = g.seats[HERO];
    const live = g.phase === "betting" || g.phase === "street-end";
    const stack = live ? heroStack : p.stack;
    const net = stack - buyin;
    $("ts-net").textContent = signed(net);
    $("ts-net").classList.toggle("neg", net < 0);
    $("ts-hands").textContent = stats.hands;
    $("ts-rate").textContent = stats.hands ? signed(Math.round((net / stats.hands) * 100)) : "–";
    const cfg = g.phase === "idle" ? GAMES[settings.game] : g.cfg;
    $("brand-mark").textContent = cfg.omaha ? "Omaha" : "Hold'em";
    $("brand-sub").textContent = `${cfg.name} · 0.5/1 · ${g.size}-handed${g.phase !== "idle" && g.cfg.bomb ? " · bomb pot" : ""}`;

    const pct = (a, n = stats.hands) => (n ? Math.round((100 * a) / n) + "%" : "–");
    const rows = [
      ["Hands played", stats.hands],
      ["Net", signed(net) + " bb", net < 0],
      ["Win rate", stats.hands ? signed(Math.round((net / stats.hands) * 100)) + " bb/100" : "–", net < 0],
    ];
    const games = [["nlh", "Hold'em"], ["plo4", "PLO 4"], ["plo5", "PLO 5"], ["bomb", "Bomb pots"]].filter(([k]) => stats.byGame[k] && stats.byGame[k].hands);
    if (games.length > 1 || (games.length === 1 && games[0][0] !== "nlh"))
      for (const [k, label] of games) {
        const b = stats.byGame[k];
        rows.push([`· ${label}`, `${signed(b.net)} bb / ${b.hands}`, b.net < 0]);
      }
    rows.push(
      ["VPIP / PFR", stats.pfHands ? `${pct(stats.vpip, stats.pfHands)} / ${pct(stats.pfr, stats.pfHands)}` : "–"],
      ["Saw flop", pct(stats.sawFlop)],
      ["Went to showdown", stats.sawFlop ? Math.round((100 * stats.wtsd) / stats.sawFlop) + "%" : "–"],
      ["Won at showdown", stats.wtsd ? Math.round((100 * stats.wsd) / stats.wtsd) + "%" : "–"],
      ["Biggest pot won", stats.biggest ? fmt(stats.biggest) + " bb" : "–"],
      ["Rebuys", stats.rebuys],
    );
    $("stats").innerHTML = rows.map(([k, v, neg]) => `<dt>${k}</dt><dd${neg ? ' class="neg"' : ""}>${v}</dd>`).join("");
  }

  // ---------- hand log ----------
  let lines = [], logIdx = 0, viewing = null;
  const who = (k) => `<b>${esc(g.seats[k].name)}</b>${g.pos && g.pos[k] ? ` <span class="pos">(${g.pos[k]})</span>` : ""}`;
  function addLine(html, cls = "") { lines.push({ html, cls }); }
  function flushLog() {
    for (; logIdx < g.events.length; logIdx++) {
      const e = g.events[logIdx];
      switch (e.type) {
        case "sb": addLine(`${who(e.seat)} posts SB ${fmt(e.amount)}`); break;
        case "bb": addLine(`${who(e.seat)} posts BB ${fmt(e.amount)}`); break;
        case "fold": addLine(`${who(e.seat)} folds`); break;
        case "check": addLine(`${who(e.seat)} checks`); break;
        case "call": addLine(`${who(e.seat)} calls ${fmt(e.amount)}${e.allIn ? " and is all-in" : ""}`); break;
        case "bet": addLine(`${who(e.seat)} bets ${fmt(e.to)}${e.allIn ? " all-in" : ""}`); break;
        case "raise": addLine(`${who(e.seat)} raises ${e.pot ? "pot " : ""}to ${fmt(e.to)}${e.allIn ? " all-in" : ""}`); break;
        case "bomb": addLine(`Bomb pot · ${e.players} players ante ${fmt(e.ante)} · ${e.boards > 1 ? "two boards" : "one board"} · pot ${fmt(e.pot)}`, "street"); break;
        case "uncalled": addLine(`Uncalled ${fmt(e.amount)} returned to ${who(e.seat)}`); break;
        case "street": {
          const len = e.boards[0].length;
          const name = len === 3 ? "Flop" : len === 4 ? "Turn" : "River";
          e.boards.forEach((b, bi) => addLine(`${name}${e.boards.length > 1 ? " " + (bi + 1) : ""} ${cardsText(b)}${bi === 0 ? " · pot " + fmt(e.pot) : ""}`, bi === 0 ? "street" : "street2"));
          break;
        }
        case "win":
          if (e.uncontested) addLine(`${who(e.seat)} wins ${fmt(e.amount)}`, "win");
          else {
            if (e.pot === 0) {
              addLine("Showdown", "street");
              const sc = g.results.scores;
              for (const k of g.liveSeats())
                addLine(`${who(k)} shows ${cardsText(g.seats[k].cards)} · ${sc.map((s, b) => (sc.length > 1 ? `${b + 1}: ` : "") + esc(Cards.describe(s[k]))).join(" · ")}`);
            }
            const label = [g.boards.length > 1 ? `board ${e.board + 1}` : "", g.results.sides > 1 ? (e.side ? "side pot" : "main pot") : ""].filter(Boolean).join(" ");
            addLine(`${e.winners.map(who).join(" and ")} ${e.winners.length > 1 ? "split" : "wins"}${label ? " " + label : ""} ${fmt(e.amount)}`, "win");
          }
          break;
      }
    }
    if (viewing === null) renderLog(lines, "This hand");
  }
  function renderLog(ls, title) {
    $("log-title").textContent = title;
    const el = $("log");
    el.innerHTML = ls.map((l) => `<li class="${l.cls}">${l.html}</li>`).join("");
    el.scrollTop = el.scrollHeight;
  }
  function renderHistory() {
    const el = $("history");
    if (!history.length) { el.innerHTML = `<li class="none">Hands you play show up here.</li>`; return; }
    el.innerHTML = history
      .map((h, i) => {
        const cls = h.net > 0 ? "pos" : h.net < 0 ? "neg" : "";
        return `<li><button data-i="${i}" aria-current="${viewing === i}"><span class="h-no">#${h.no}</span><span class="h-cards">${h.cards ? cardsText(h.cards) : "—"}</span><span>${esc(h.summary)}</span><span class="h-net ${cls}">${h.cards ? signed(h.net) : ""}</span></button></li>`;
      })
      .join("");
  }
  $("history").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (!b) return;
    const i = +b.dataset.i;
    if (viewing === i) { viewing = null; renderLog(lines, "This hand"); }
    else { viewing = i; renderLog(history[i].lines, `Hand #${history[i].no}`); }
    renderHistory();
  });

  // ---------- flow ----------
  const SPEED = {
    slow: { act: 1200, street: 1000, end: 3000 },
    normal: { act: 700, street: 700, end: 2200 },
    fast: { act: 280, street: 380, end: 1300 },
    turbo: { act: 40, street: 90, end: 450 },
  };
  let timer = null;
  let paused = false;
  let handFlags = null;
  const sp = () => SPEED[settings.speed] || SPEED.normal;
  function schedule(fn, ms) { clearTimeout(timer); timer = setTimeout(fn, ms); }

  function setStatus(html) { $("status").innerHTML = html; }

  function startHand() {
    clearTimeout(timer);
    if (pendingSize || pendingReseat) { buildTable(pendingSize || g.size, pendingReseat); pendingSize = null; pendingReseat = false; }
    // Busted bots leave; someone new sits down.
    for (let k = 1; k < g.size; k++) {
      const p = g.seats[k];
      if (p && p.stack === 0) {
        const nb = newBotSeat(g.seats.filter(Boolean).map((q) => q.name));
        g.sit(k, { name: nb.name, style: nb.style, isBot: true, stack: nb.stack, hud: nb.hud });
        seatEls[k].cardsKey = null;
      }
    }
    const hero = g.seats[HERO];
    hero.sitOut = settings.sitOut;
    if (hero.stack === 0 && !hero.sitOut) { $("busted").showModal(); return; }

    const bomb = bombNext || (settings.bombEvery > 0 && (g.handNo + 1) % settings.bombEvery === 0);
    setBombNext(false);
    const opts = { game: settings.game, ante: bomb ? settings.bombAnte * BB : 0, boards: settings.bombBoards };
    if (!g.startHand(opts)) { setStatus("Not enough players."); render(); return; }
    heroStack = hero.stack + hero.committed;
    lines = []; logIdx = 0;
    if (viewing !== null) { viewing = null; renderHistory(); }
    addLine(`Hand #${g.handNo}`, "street");
    if (hero.inHand) addLine(`You are dealt ${cardsText(hero.cards)} in the ${g.pos[HERO]}`);
    handFlags = { vp: {}, pr: {}, bomb, key: bomb ? "bomb" : settings.game };
    flushLog();
    hideControls();
    step();
  }

  function step() {
    render();
    if (g.phase === "betting") {
      const i = g.toAct;
      if (i === HERO) return showControls();
      setStatus(paused ? "Paused" : `<b>${esc(g.seats[i].name)}</b> to act…`);
      if (!paused) schedule(() => { if (g.phase === "betting" && g.toAct === i && i !== HERO) doAct(i, Bots.decide(g, i)); else step(); }, sp().act * (0.7 + Math.random() * 0.6));
    } else if (g.phase === "street-end") {
      setStatus(paused ? "Paused" : g.runout ? "All-in · running it out" : "");
      if (!paused) schedule(() => { g.nextStreet(); flushLog(); step(); }, sp().street * (g.runout ? 1.5 : 1));
    } else if (g.phase === "done") finishHand();
  }

  let heroInput = false;
  function doAct(i, a) {
    if (i === HERO && !heroInput) return; // the hero only acts from their own input
    heroInput = false;
    if (g.street === "preflop") {
      if (a.type === "call" || a.type === "raise") handFlags.vp[i] = 1;
      if (a.type === "raise") handFlags.pr[i] = 1;
    }
    g.act(i, a);
    flushLog();
    step();
  }

  function finishHand() {
    flushLog();
    const hero = g.seats[HERO];
    for (let k = 0; k < g.size; k++) {
      const p = g.seats[k];
      if (!p || !p.inHand || !p.hud || handFlags.bomb) continue;
      p.hud.n++; p.hud.vpip += handFlags.vp[k] || 0; p.hud.pfr += handFlags.pr[k] || 0;
    }
    let net = 0, summary = "";
    if (hero.inHand) {
      net = hero.won - hero.committed;
      const showdown = !g.results.uncontested;
      const foldedPre = g.events.some((e) => e.seat === HERO && e.type === "fold" && e.street === "preflop");
      stats.hands++;
      if (!handFlags.bomb) {
        stats.pfHands++;
        stats.vpip += handFlags.vp[HERO] || 0;
        stats.pfr += handFlags.pr[HERO] || 0;
      }
      const bg = (stats.byGame[handFlags.key] = stats.byGame[handFlags.key] || { hands: 0, net: 0 });
      bg.hands++; bg.net += net;
      const sawFlop = g.boards[0].length >= 3 && !foldedPre && g.events.some((e) => e.type === "street");
      if (sawFlop) stats.sawFlop++;
      if (showdown && !hero.folded) { stats.wtsd++; if (hero.won > 0) stats.wsd++; }
      if (hero.won > 0) stats.biggest = Math.max(stats.biggest, g.results.pots.filter((p) => p.winners.includes(HERO)).reduce((s, p) => s + p.amount, 0));
      summary = hero.won > 0 ? (showdown ? "Won at showdown" : "Won uncontested") : hero.folded ? `Folded ${g.events.find((e) => e.seat === HERO && e.type === "fold").street}` : "Lost at showdown";
    } else summary = g.results.pots.map((p) => p.winners.map((w) => g.seats[w].name).join(" & ") + " " + fmt(p.amount)).join(", ");
    heroStack = hero.stack;
    const tag = handFlags.bomb ? "Bomb" : handFlags.key === "nlh" ? "" : GAMES[handFlags.key].label;
    history.unshift({ no: g.handNo, cards: hero.inHand ? hero.cards.slice() : null, net, summary: (tag ? tag + " · " : "") + summary, lines: lines.slice() });
    if (history.length > 60) history.length = 60;
    renderHistory();
    render();
    persist();

    if (hero.inHand) setStatus(net > 0 ? `You won <b>${fmt(net)} bb</b>` : net < 0 ? `You lost <b>${fmt(-net)} bb</b>` : "Hand over");
    else setStatus("");
    if (settings.autoDeal && !paused) {
      schedule(startHand, sp().end * (g.results.uncontested ? 0.6 : 1));
      $("act-deal").hidden = true;
    } else {
      $("act-deal").hidden = false;
    }
  }

  // ---------- hero controls ----------
  let raiseTo = 0;
  function presetList() {
    const L = g.legal(HERO);
    const pot = g.pot();
    const p = g.seats[HERO];
    const potRaise = (f) => g.currentBet + Math.round(((pot + L.toCall) * f) / 10) * 10;
    let list;
    if (g.cfg.pl) {
      list = (L.isBet && g.street !== "preflop" ? [["⅓", 1 / 3]] : []).concat([["½", 0.5], ["¾", 0.75]]).map(([l, f]) => [l, Math.round(potRaise(f) / 10) * 10]);
      list = list.filter(([, v]) => v > L.minTo && v < L.maxTo);
      list.unshift(["Min", L.minTo]);
      list.push([L.maxTo === L.allIn && potRaise(1) >= L.allIn ? "All-in" : "Pot", L.maxTo]);
      return list;
    }
    if (g.street === "preflop" && g.currentBet === BB) list = [["2bb", 2 * BB], ["2.5bb", 2.5 * BB], ["3bb", 3 * BB], ["4bb", 4 * BB]];
    else if (g.street === "preflop") list = [["2.5x", g.currentBet * 2.5], ["3x", g.currentBet * 3], ["4x", g.currentBet * 4], ["Pot", potRaise(1)]];
    else if (L.isBet) list = [["⅓", pot / 3], ["½", pot / 2], ["⅔", (pot * 2) / 3], ["Pot", pot]];
    else list = [["½", potRaise(0.5)], ["⅔", potRaise(0.667)], ["Pot", potRaise(1)]];
    list = list.map(([l, v]) => [l, Math.round(v / 10) * 10]);
    list.unshift(["Min", L.minTo]);
    list.push(["All-in", p.bet + p.stack]);
    return list;
  }
  function defaultSize() {
    const L = g.legal(HERO);
    const pot = g.pot();
    let v;
    if (g.cfg.pl) v = g.street === "preflop" || !L.isBet ? L.maxTo : pot * 0.66;
    else if (g.street === "preflop") {
      if (g.currentBet === BB) {
        const limpers = g.events.filter((e) => e.street === "preflop" && e.type === "call").length;
        v = (g.pos[HERO] === "SB" ? 3 : 2.5) * BB + limpers * BB;
      } else v = g.currentBet * 3;
    } else v = L.isBet ? pot * 0.5 : g.currentBet * 3;
    if (v < L.maxTo) v = Math.round(v / 50) * 50; // defaults in half-bb steps
    return clampSize(v);
  }
  function clampSize(v) {
    const L = g.legal(HERO);
    return Math.max(L.minTo, Math.min(L.maxTo, Math.round(v / 10) * 10));
  }

  function showControls() {
    const L = g.legal(HERO);
    const p = g.seats[HERO];
    setStatus(`Your turn · ${L.canCheck ? "no bet to you" : `<b>${fmt(L.toCall)}</b> to call`} · pot ${fmt(g.pot())}`);
    $("actions").hidden = false;
    $("act-deal").hidden = true;
    for (const id of ["act-fold", "act-call", "act-raise"]) $(id).hidden = false;
    $("act-fold").disabled = L.canCheck;
    $("act-fold").title = L.canCheck ? "Checking is free" : "";
    $("act-call").disabled = false;
    $("act-call").querySelector("span").textContent = L.canCheck ? "Check" : L.toCall >= p.stack ? `Call all-in ${fmt(L.toCall)}` : `Call ${fmt(L.toCall)}`;
    $("act-raise").disabled = !L.canRaise;
    if (L.canRaise) {
      const r = $("size-range");
      r.min = L.minTo; r.max = L.maxTo;
      $("presets").innerHTML = presetList().map(([l, v], i) => `<button type="button" data-v="${v}" title="Key ${i + 1}">${l}</button>`).join("");
      setSize(defaultSize());
      $("sizing").hidden = L.minTo === L.maxTo;
    } else {
      $("sizing").hidden = true;
      $("act-raise").querySelector("span").textContent = "Raise";
    }
    showHints();
  }
  function setSize(v) {
    raiseTo = clampSize(v);
    const L = g.legal(HERO);
    $("size-range").value = raiseTo;
    if (document.activeElement !== $("size-input")) $("size-input").value = fmt(raiseTo);
    const allIn = raiseTo === L.allIn;
    const potSize = g.cfg.pl && raiseTo === L.maxTo;
    $("act-raise").querySelector("span").textContent = allIn ? `All-in ${fmt(raiseTo)}` : potSize ? `${L.isBet ? "Bet" : "Raise"} pot ${fmt(raiseTo)}` : `${L.isBet ? "Bet" : "Raise to"} ${fmt(raiseTo)}`;
  }
  function hideControls() {
    for (const id of ["act-fold", "act-call", "act-raise"]) $(id).hidden = true;
    $("sizing").hidden = true;
    $("hint").textContent = "";
  }
  let hintToken = 0;
  function showHints() {
    const parts = [];
    if (settings.hintChart && g.street === "preflop") {
      const adv = Bots.chartAdvice(g, HERO);
      if (adv) {
        const c = Bots.preflopContext(g, HERO);
        const rname = c.raises === 0 ? "Raise" : c.raises === 1 ? "3-bet" : "4-bet";
        const f = adv.freq;
        const bits = [];
        if (f.raise > 0) bits.push(`${rname} ${Math.round(f.raise * 100)}%`);
        if (f.call > 0) bits.push(`Call ${Math.round(f.call * 100)}%`);
        if (f.fold > 0) bits.push(`Fold ${Math.round(f.fold * 100)}%`);
        parts.push(`Chart · ${adv.code}: <b>${bits.join(" · ")}</b>`);
      } else if (g.cfg.omaha) {
        const pct = Bots.ploPct(g.seats[HERO].cards);
        const c = Bots.preflopContext(g, HERO);
        const open = Bots.PLO_OPEN[g.chartPos[HERO]];
        const typical = c.raises === 0 && c.limpers === 0 && g.chartPos[HERO] !== "BB" && open ? ` · ${g.pos[HERO]} usually opens the top ${Math.round(open * 100)}%` : "";
        const where = pct <= 0.5 ? `top ${Math.max(1, Math.round(pct * 100))}%` : `bottom ${Math.max(1, Math.round((1 - pct) * 100))}%`;
        parts.push(`Hand strength: <b>${where}</b> of ${g.cfg.label} hands${typical}`);
      }
    }
    const SEP = `<span class="sep" aria-hidden="true">·</span>`;
    $("hint").innerHTML = parts.join(SEP);
    if (settings.hintEquity) {
      const tok = ++hintToken;
      setTimeout(() => {
        if (tok !== hintToken || g.toAct !== HERO) return;
        const p = g.seats[HERO];
        const opps = Bots.oppRanges(g, HERO);
        const eq = Bots.equity(p.cards, g.boards, opps, { iters: g.cfg.omaha ? (g.boards.length > 1 ? 400 : 700) : 2000 });
        const L = g.legal(HERO);
        const need = L.toCall ? ` · need ${Math.round((100 * L.toCall) / (g.pot() + L.toCall))}% to call` : "";
        parts.push(`${g.boards.length > 1 ? "Pot share" : "Equity"} vs ${opps.length} range${opps.length > 1 ? "s" : ""}: <b>${Math.round(eq * 100)}%</b>${need}`);
        $("hint").innerHTML = parts.join(SEP);
      }, 0);
    }
  }
  function heroAct(type) {
    if (g.phase !== "betting" || g.toAct !== HERO) return;
    const L = g.legal(HERO);
    if (type === "fold" && L.canCheck) return;
    if (type === "raise" && !L.canRaise) return;
    hintToken++;
    hideControls();
    heroInput = true;
    doAct(HERO, type === "raise" ? { type, to: raiseTo } : { type });
  }

  $("act-fold").addEventListener("click", () => heroAct("fold"));
  $("act-call").addEventListener("click", () => heroAct("call"));
  $("act-raise").addEventListener("click", () => heroAct("raise"));
  $("act-deal").addEventListener("click", () => { $("act-deal").hidden = true; startHand(); });
  $("size-range").addEventListener("input", (e) => setSize(+e.target.value));
  $("size-input").addEventListener("input", (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) setSize(v * BB); });
  $("size-input").addEventListener("blur", () => setSize(raiseTo));
  $("presets").addEventListener("click", (e) => { const b = e.target.closest("button[data-v]"); if (b) setSize(+b.dataset.v); });

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const typing = e.target === $("size-input");
    if (typing && e.key === "Enter") { e.preventDefault(); setSize(parseFloat($("size-input").value) * BB); heroAct("raise"); return; }
    if (typing) return;
    const k = e.key.toLowerCase();
    const heroTurn = g.phase === "betting" && g.toAct === HERO;
    if (heroTurn && k === "f") heroAct("fold");
    else if (heroTurn && (k === "c" || k === "k")) heroAct("call");
    else if (heroTurn && (k === "r" || k === "b")) heroAct("raise");
    else if (heroTurn && (k === "arrowup" || k === "arrowdown")) {
      e.preventDefault();
      const stepSize = g.street === "preflop" ? BB / 2 : Math.max(BB / 2, Math.round(g.pot() / 10 / 10) * 10);
      setSize(raiseTo + (k === "arrowup" ? stepSize : -stepSize));
    } else if (heroTurn && /^[1-7]$/.test(k)) {
      const b = $("presets").children[+k - 1];
      if (b) setSize(+b.dataset.v);
    } else if (k === " " && !$("act-deal").hidden) { e.preventDefault(); $("act-deal").click(); }
    else if (k === "p") togglePause();
    else if (k === "o") toggleSitOut();
  });

  // ---------- header controls ----------
  function togglePause() {
    paused = !paused;
    $("btn-pause").setAttribute("aria-pressed", paused);
    $("btn-pause").textContent = paused ? "Resume" : "Pause";
    if (paused) { if (g.phase !== "done") clearTimeout(timer); else { clearTimeout(timer); $("act-deal").hidden = false; } }
    if (!paused && g.phase !== "done" && g.phase !== "idle") step();
    if (!paused && g.phase === "done" && settings.autoDeal) { $("act-deal").hidden = true; schedule(startHand, 300); }
    if (paused && g.phase !== "done" && g.toAct !== HERO) setStatus("Paused");
  }
  function toggleSitOut() {
    settings.sitOut = !settings.sitOut;
    $("btn-sitout").setAttribute("aria-pressed", settings.sitOut);
    $("btn-sitout").textContent = settings.sitOut ? "Sit in" : "Sit out";
    persist();
    if (g.phase === "idle") schedule(startHand, 50);
  }
  function setBombNext(v) {
    bombNext = v;
    $("btn-bomb").setAttribute("aria-pressed", v);
    $("btn-bomb").title = v ? "Next hand is a bomb pot" : "Make the next hand a bomb pot";
  }
  $("btn-bomb").addEventListener("click", () => {
    setBombNext(!bombNext);
    if (g.phase === "idle") schedule(startHand, 50);
  });
  $("btn-pause").addEventListener("click", togglePause);
  $("btn-sitout").addEventListener("click", toggleSitOut);

  $("btn-reset").addEventListener("click", () => {
    if (!confirm("Reset your session? Stats, history and your stack go back to the start, and new players sit down.")) return;
    clearTimeout(timer);
    stats = freshStats();
    history = [];
    heroHud = { n: 0, vpip: 0, pfr: 0 };
    heroStack = START; buyin = START;
    g = null;
    buildTable(settings.size, true);
    g.seats[HERO].stack = START;
    persist();
    renderHistory();
    startHand();
  });

  // ---------- settings dialog ----------
  function syncSettingsUI() {
    $("set-size").innerHTML = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" role="radio" data-v="${n}" aria-checked="${(pendingSize || g.size) === n}"${n > maxSize(settings.game) ? " disabled" : ""}>${n}</button>`).join("");
    for (const [id, key] of SEGS) for (const b of $(id).children) b.setAttribute("aria-checked", b.dataset.v === String(settings[key]));
    for (const b of $("set-opts").children) b.setAttribute("aria-pressed", !!settings[b.dataset.v]);
  }
  $("btn-settings").addEventListener("click", () => { syncSettingsUI(); $("settings").showModal(); });
  $("set-size").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const n = +b.dataset.v;
    settings.size = n;
    pendingSize = n === g.size ? null : n;
    if (g.phase === "idle") schedule(startHand, 50);
    syncSettingsUI(); persist();
  });
  const SEGS = [["set-mix", "mix"], ["set-speed", "speed"], ["set-game", "game"], ["set-bomb", "bombEvery"], ["set-ante", "bombAnte"], ["set-boards", "bombBoards"]];
  for (const [id, key] of SEGS) {
    $(id).addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      settings[key] = typeof settings[key] === "number" ? +b.dataset.v : b.dataset.v;
      if (key === "game" && (pendingSize || g.size) > maxSize(settings.game)) {
        settings.size = maxSize(settings.game);
        pendingSize = settings.size === g.size ? null : settings.size;
      }
      syncSettingsUI(); persist(); renderTop();
    });
  }
  $("btn-reseat").addEventListener("click", () => { pendingReseat = true; $("btn-reseat").textContent = "New players sit down next hand"; });
  $("set-opts").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    settings[b.dataset.v] = !settings[b.dataset.v];
    syncSettingsUI(); persist();
    seatEls.forEach((s) => (s.cardsKey = null));
    render();
    if (g.phase === "betting" && g.toAct === HERO) showHints();
  });
  $("settings").addEventListener("close", () => {
    $("btn-reseat").textContent = "Replace all bots now";
    if (g.phase === "done" && settings.autoDeal && !paused && !$("act-deal").hidden) { $("act-deal").hidden = true; schedule(startHand, 400); }
  });

  $("busted").addEventListener("close", () => {
    if ($("busted").returnValue === "rebuy") {
      g.seats[HERO].stack = START;
      buyin += START;
      stats.rebuys++;
    } else {
      settings.sitOut = true;
      $("btn-sitout").setAttribute("aria-pressed", "true");
      $("btn-sitout").textContent = "Sit in";
    }
    persist();
    startHand();
  });

  // ---------- boot ----------
  buildTable(settings.size, true);
  $("btn-sitout").setAttribute("aria-pressed", settings.sitOut);
  $("btn-sitout").textContent = settings.sitOut ? "Sit in" : "Sit out";
  renderHistory();
  render();
  schedule(startHand, 400);
})();
