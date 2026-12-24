// Poker table engine: no-limit hold'em, pot-limit Omaha (4 or 5 cards), and
// bomb pots (everyone antes, no preflop betting, one or two boards).
// Chips are integers; the big blind is 100. The engine never waits: the UI calls
// act() / nextStreet() and paces itself by reading `phase`
// ("betting" | "street-end" | "done").
(function (root) {
  "use strict";
  const Cards = typeof module !== "undefined" ? require("./cards.js") : root.Cards;
  const SB = 50, BB = 100;

  const GAMES = {
    nlh:  { id: "nlh",  label: "Hold'em", name: "No-limit Hold'em",      holes: 2, pl: false, omaha: false },
    plo4: { id: "plo4", label: "PLO 4",   name: "Pot-limit Omaha",        holes: 4, pl: true,  omaha: true },
    plo5: { id: "plo5", label: "PLO 5",   name: "5-card Pot-limit Omaha", holes: 5, pl: true,  omaha: true },
  };

  // Seat labels and the chart seat each one uses (see ranges.js), by players dealt in.
  // Listed in preflop order starting with the first player after the big blind.
  const EARLY = {
    4: [["CO", "CO"]],
    5: [["HJ", "HJ"], ["CO", "CO"]],
    6: [["UTG", "LJ"], ["HJ", "HJ"], ["CO", "CO"]],
    7: [["UTG", "EP2"], ["LJ", "LJ"], ["HJ", "HJ"], ["CO", "CO"]],
    8: [["UTG", "EP1"], ["UTG+1", "EP2"], ["LJ", "LJ"], ["HJ", "HJ"], ["CO", "CO"]],
    9: [["UTG", "EP1"], ["UTG+1", "EP1"], ["UTG+2", "EP2"], ["LJ", "LJ"], ["HJ", "HJ"], ["CO", "CO"]],
  };

  class Game {
    constructor(size) {
      this.size = size;
      this.seats = new Array(size).fill(null);
      this.button = -1;
      this.handNo = 0;
      this.phase = "idle";
      this.boards = [[]];
      this.board = this.boards[0];
      this.events = [];
      this.cfg = Object.assign({ ante: 0, boards: 1 }, GAMES.nlh);
    }

    sit(i, player) {
      this.seats[i] = Object.assign({ stack: 100 * BB, sitOut: false }, player, this.blankHand(false));
    }
    blankHand(inHand) {
      return { inHand, cards: [], bet: 0, committed: 0, folded: !inHand, allIn: false, acted: false, seen: -1, shown: false, won: 0, last: "" };
    }
    next(from, pred) {
      for (let k = 1; k <= this.size; k++) {
        const j = (from + k + this.size) % this.size;
        if (pred(j)) return j;
      }
      return -1;
    }
    live(j) { const p = this.seats[j]; return !!p && p.inHand && !p.folded; }
    canAct(j) { return this.live(j) && !this.seats[j].allIn; }
    liveSeats() { return this.seats.map((_, j) => j).filter((j) => this.live(j)); }
    log(e) { e.street = this.street; this.events.push(e); }
    score(k, b) {
      const p = this.seats[k], bd = this.boards[b];
      return this.cfg.omaha ? Cards.evalOmaha(p.cards, bd) : Cards.evaluate(p.cards.concat(bd));
    }
    bestFive(k, b) {
      const p = this.seats[k], bd = this.boards[b];
      return this.cfg.omaha ? Cards.bestFiveOmaha(p.cards, bd) : Cards.bestFive(p.cards.concat(bd));
    }

    // opts: { game: "nlh" | "plo4" | "plo5", ante: chips (bomb pot when > 0), boards: 1 | 2 }
    startHand(opts = {}) {
      const game = GAMES[opts.game] || GAMES.nlh;
      const ante = Math.max(0, opts.ante | 0);
      this.cfg = Object.assign({}, game, { ante, boards: ante > 0 && opts.boards === 2 ? 2 : 1, bomb: ante > 0 });

      const dealt = this.seats.map((p, j) => (p && p.stack > 0 && !p.sitOut ? j : -1)).filter((j) => j >= 0);
      if (dealt.length < 2) return false;
      const n = dealt.length;
      if (n * game.holes + 5 * this.cfg.boards > 52) throw new Error("Not enough cards for " + n + " players");
      this.handNo++;
      this.seats.forEach((p, j) => { if (p) Object.assign(p, this.blankHand(dealt.includes(j))); });
      const inHand = (j) => this.seats[j] && this.seats[j].inHand;
      this.button = this.button < 0 ? dealt[Cards.rand(dealt.length)] : this.next(this.button, inHand);
      this.sb = n === 2 ? this.button : this.next(this.button, inHand);
      this.bb = this.next(this.sb, inHand);

      // Position labels.
      this.pos = {};
      this.chartPos = {};
      this.pos[this.button] = "BTN"; this.chartPos[this.button] = "BTN";
      if (n > 2) { this.pos[this.sb] = "SB"; this.chartPos[this.sb] = "SB"; }
      this.pos[this.bb] = "BB"; this.chartPos[this.bb] = "BB";
      let j = this.bb;
      for (const [lbl, ch] of EARLY[n] || []) {
        j = this.next(j, inHand);
        this.pos[j] = lbl; this.chartPos[j] = ch;
      }

      this.deck = Cards.shuffledDeck();
      this.boards = Array.from({ length: this.cfg.boards }, () => []);
      this.board = this.boards[0];
      this.street = "preflop";
      this.events = [];
      this.results = null;
      this.runout = false;
      this.currentBet = BB;
      this.minRaise = BB;
      this.raiseCount = 0; // full raises this street (re-opens action)
      for (let r = 0; r < game.holes; r++) {
        let k = this.sb;
        for (let c = 0; c < n; c++) { this.seats[k].cards.push(this.deck.pop()); k = this.next(k, inHand); }
      }

      if (this.cfg.bomb) {
        // Everyone antes straight into the pot; no preflop betting.
        for (const k of dealt) {
          const p = this.seats[k];
          const a = Math.min(ante, p.stack);
          p.stack -= a; p.committed += a;
          if (p.stack === 0) p.allIn = true;
          p.last = "";
        }
        this.log({ type: "bomb", ante, players: n, pot: this.pot(), boards: this.cfg.boards });
        this.currentBet = 0;
        this.endRound();
        return true;
      }

      this.post(this.sb, SB, "sb");
      this.post(this.bb, BB, "bb");
      this.phase = "betting";
      this.toAct = n === 2 ? this.sb : this.next(this.bb, (k) => this.canAct(k));
      if (this.toAct < 0 || !this.needsAction(this.toAct)) {
        const nx = this.next(this.bb - 1, (k) => this.needsAction(k));
        if (nx < 0) this.endRound(); else this.toAct = nx;
      }
      return true;
    }

    post(j, amt, kind) {
      const p = this.seats[j];
      const a = Math.min(amt, p.stack);
      p.stack -= a; p.bet += a; p.committed += a;
      if (p.stack === 0) p.allIn = true;
      p.last = kind.toUpperCase();
      this.log({ type: kind, seat: j, amount: a });
    }

    needsAction(j) {
      const p = this.seats[j];
      return this.canAct(j) && (!p.acted || p.bet < this.currentBet);
    }

    legal(j) {
      const p = this.seats[j];
      const owe = Math.max(0, this.currentBet - p.bet);
      const toCall = Math.min(owe, p.stack);
      const othersLive = this.seats.some((q, k) => k !== j && this.canAct(k));
      const canRaise = p.stack > owe && (!p.acted || p.seen < this.raiseCount) && othersLive;
      const allIn = p.bet + p.stack;
      // Pot limit: call first, then raise by the size of the pot.
      const potMax = this.currentBet + this.pot() + owe;
      const maxTo = this.cfg.pl ? Math.min(allIn, potMax) : allIn;
      const minTo = Math.min(this.currentBet + this.minRaise, maxTo);
      return { toCall, canCheck: owe === 0, canRaise, minTo, maxTo, allIn, isBet: this.currentBet === 0 };
    }

    pot() { return this.seats.reduce((s, p) => s + (p ? p.committed : 0), 0); }

    act(j, a) {
      if (this.phase !== "betting" || j !== this.toAct) throw new Error("Not seat " + j + "'s turn");
      const p = this.seats[j];
      const L = this.legal(j);
      let type = a.type;
      if (type === "check" && !L.canCheck) type = "call";
      if (type === "call" && L.canCheck) type = "check";
      if (type === "raise" && !L.canRaise) type = L.canCheck ? "check" : "call";

      if (type === "fold") {
        p.folded = true; p.last = "Fold";
        this.log({ type, seat: j });
      } else if (type === "check") {
        p.last = "Check";
        this.log({ type, seat: j });
      } else if (type === "call") {
        p.stack -= L.toCall; p.bet += L.toCall; p.committed += L.toCall;
        if (p.stack === 0) p.allIn = true;
        p.last = "Call";
        this.log({ type, seat: j, amount: L.toCall, to: p.bet, allIn: p.allIn });
      } else {
        const to = Math.max(L.minTo, Math.min(L.maxTo, Math.round(a.to)));
        const add = to - p.bet;
        const raiseBy = to - this.currentBet;
        const wasBet = this.currentBet === 0;
        p.stack -= add; p.bet = to; p.committed += add;
        if (p.stack === 0) p.allIn = true;
        if (raiseBy >= this.minRaise) { this.minRaise = raiseBy; this.raiseCount++; }
        this.currentBet = Math.max(this.currentBet, to);
        p.last = wasBet ? "Bet" : "Raise";
        this.log({ type: wasBet ? "bet" : "raise", seat: j, to, allIn: p.allIn, pot: this.cfg.pl && to === L.maxTo && !p.allIn });
      }
      p.acted = true;
      p.seen = this.raiseCount;
      this.afterAction(j);
    }

    afterAction(j) {
      const live = this.liveSeats();
      if (live.length === 1) return this.finishUncontested(live[0]);
      const nx = this.next(j, (k) => this.needsAction(k));
      if (nx < 0) this.endRound(); else this.toAct = nx;
    }

    returnUncalled() {
      let top = -1, topBet = -1, second = 0;
      this.seats.forEach((p, k) => {
        if (!p || !p.inHand) return;
        if (p.bet > topBet) { second = Math.max(second, topBet); topBet = p.bet; top = k; }
        else second = Math.max(second, p.bet);
      });
      if (top >= 0 && topBet > second) {
        const p = this.seats[top];
        const diff = topBet - second;
        p.stack += diff; p.bet -= diff; p.committed -= diff;
        if (p.stack > 0) p.allIn = false;
        this.log({ type: "uncalled", seat: top, amount: diff });
      }
    }

    endRound() {
      this.returnUncalled();
      this.seats.forEach((p) => { if (p) p.bet = 0; });
      this.toAct = -1;
      this.phase = "street-end";
      const actors = this.seats.filter((_, k) => this.canAct(k)).length;
      if (actors <= 1 && this.street !== "river") {
        this.runout = true;
        this.liveSeats().forEach((k) => (this.seats[k].shown = true));
      }
    }

    nextStreet() {
      if (this.phase !== "street-end") return;
      if (this.street === "river") return this.showdown();
      const count = this.street === "preflop" ? 3 : 1;
      const left = (this.street === "preflop" ? 5 : this.street === "flop" ? 2 : 1) * this.boards.length;
      if (this.deck.length > left) this.deck.pop(); // burn, when the deck can spare it
      for (const b of this.boards) for (let c = 0; c < count; c++) b.push(this.deck.pop());
      this.street = this.street === "preflop" ? "flop" : this.street === "flop" ? "turn" : "river";
      this.currentBet = 0;
      this.minRaise = BB;
      this.raiseCount = 0;
      this.seats.forEach((p) => { if (p) { p.acted = false; p.seen = -1; if (!p.folded && !p.allIn) p.last = ""; } });
      this.log({ type: "street", boards: this.boards.map((b) => b.slice()), pot: this.pot() });
      const actors = this.seats.filter((_, k) => this.canAct(k)).length;
      if (actors >= 2) {
        this.phase = "betting";
        this.toAct = this.next(this.button, (k) => this.canAct(k));
      } else if (!this.runout && this.liveSeats().length > 1) {
        this.runout = true;
        this.liveSeats().forEach((k) => (this.seats[k].shown = true));
      }
      // otherwise stay in "street-end" and the UI keeps dealing the runout.
    }

    finishUncontested(w) {
      this.returnUncalled();
      const amount = this.pot();
      const p = this.seats[w];
      p.stack += amount; p.won = amount; p.bet = 0;
      this.seats.forEach((q) => { if (q) q.bet = 0; });
      this.results = { uncontested: true, pots: [{ amount, winners: [w], eligible: [w], board: 0, side: 0 }], scores: this.boards.map(() => ({})) };
      this.log({ type: "win", seat: w, amount, uncontested: true });
      this.phase = "done";
      this.toAct = -1;
    }

    showdown() {
      const live = this.liveSeats();
      const nb = this.boards.length;
      const scores = this.boards.map((_, b) => {
        const s = {};
        for (const k of live) s[k] = this.score(k, b);
        return s;
      });
      live.forEach((k) => (this.seats[k].shown = true));

      // Main and side pots from what each player put in.
      const contrib = this.seats.map((p) => (p && p.inHand ? p.committed : 0));
      const levels = [...new Set(contrib.filter((c) => c > 0))].sort((a, b) => a - b);
      const layers = [];
      let prev = 0;
      for (const lvl of levels) {
        let amount = 0;
        for (const c of contrib) amount += Math.max(0, Math.min(c, lvl) - prev);
        const eligible = live.filter((k) => contrib[k] >= lvl);
        if (amount > 0) {
          const last = layers[layers.length - 1];
          if (!eligible.length && last) last.amount += amount;
          else if (last && last.eligible.join() === eligible.join()) last.amount += amount;
          else layers.push({ amount, eligible });
        }
        prev = lvl;
      }

      // Each pot is split evenly between the boards (odd chip to board 1),
      // then each share goes to the best hand on that board. Odd chips within
      // a share go to the first winner left of the button.
      const order = (k) => (k - this.button - 1 + this.size) % this.size;
      const pots = [];
      layers.forEach((layer, side) => {
        const base = Math.floor(layer.amount / nb);
        for (let b = 0; b < nb; b++) {
          const amount = base + (b < layer.amount - base * nb ? 1 : 0);
          const best = Math.max(...layer.eligible.map((k) => scores[b][k]));
          const winners = layer.eligible.filter((k) => scores[b][k] === best).sort((x, y) => order(x) - order(y));
          const share = Math.floor(amount / winners.length);
          let odd = amount - share * winners.length;
          for (const w of winners) {
            const amt = share + (odd > 0 ? 1 : 0);
            if (odd > 0) odd--;
            this.seats[w].stack += amt;
            this.seats[w].won += amt;
          }
          pots.push({ amount, eligible: layer.eligible, winners, hand: Cards.describe(best), board: b, side });
        }
      });
      this.results = { uncontested: false, pots, scores, sides: layers.length };
      pots.forEach((pot, i) => this.log({ type: "win", pot: i, side: pot.side, board: pot.board, winners: pot.winners, amount: pot.amount, hand: pot.hand }));
      this.phase = "done";
      this.toAct = -1;
    }
  }

  const api = { Game, SB, BB, GAMES };
  if (typeof module !== "undefined") module.exports = api;
  else root.Engine = api;
})(this);
