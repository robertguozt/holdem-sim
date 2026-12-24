# Hold'em Sim

A native Mac app for playing simulated poker against bots: No-limit Hold'em, Pot-limit Omaha (4 and 5 card), and single or double-board bomb pots.

The table runs in a WKWebView (`src/main.swift`) that loads the game in `web/`. Bots use preflop charts in Hold'em, a hand-strength count in PLO, and Monte Carlo equity after the flop, with five playing styles.

## Build

```sh
./build.sh
```

Runs the engine tests, then builds and installs `~/Applications/Holdem Sim.app`. For the longer soak test: `node test/sim.test.js --full`.
