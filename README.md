# makefun-best-card-game
[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/zycy070111/makefun-best-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/zycy070111/makefun-best-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Lanternfall — a duel of tides.** An original three-lane card duel against the Keeper, who guards the last light. You and the Keeper each hold a hand from a 26-card deck of Ember, Tide and Root cards (Cinder Imps, Moon Abbesses, the Drowned Queen…) and spend Ink that grows each round to contest three lanes — two cards per side, per lane.

The depth is in the combos: a card in its own suit's lane is **Attuned** (+1 power), two of a suit together **Resonate** (+2), and Echo, Kindling, Hex, Pierce, Ward, Surge, Bloom and Mend bend the maths further. Win a lane and the margin becomes damage; win all three for a **Lantern Sweep**. The first move alternates every round, so both duelists take turns holding the powerful second answer. Drop the Keeper to 0 life, or outshine him after eight rounds.

The Keeper is a real opponent, not a dice roll: he simulates every card he could play in every lane, scores the swing in projected damage and lanterns, avoids overkill, holds his crown jewels early, and hunts lethal — and he says why, in the duel log ("The Keeper reaches for Brine Sprite — to flip the Tide Lane"). Three difficulties (Calm / Sharp / Ruthless) change his life total and how hard he presses.

Playable with mouse (click a card, then a lane; double-click for the attuned lane; drag and drop) and keyboard (`1`–`7` select, `Q`/`W`/`E` play to a lane, `Enter` end turn, `U` undo, `H` rules, `M` sound). Title screen, live projection of the round outcome, animated lane resolution, synthesized WebAudio sound effects, and win/defeat screens with duel statistics. Pure static files under `game/` — no build step, no network, no image or audio assets; every card face is CSS.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
MAKEFUN_OUTPUT_DIR=/tmp/mf-out-card node main.ts   # hand the game in (copies game/ + screenshots/, writes dossier.json)
```

Source is split by concern: `game/src/cards.js` (the card pool), `game/src/engine.js` (rules + Keeper AI, no DOM), `game/src/render.js` (the table), `game/src/main.js` (input and turn flow), `game/src/audio.js` (synthesized sound), plus `game/index.html` and `game/styles.css`. Screenshots in `screenshots/` are real browser renders of the game (staged through the engine via `?shot=table|title|win|loss`).

<sub>Entered on [make.fun](https://make.fun/?ref=6syxhnzg&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
