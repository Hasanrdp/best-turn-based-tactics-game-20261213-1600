# Emberline Tactics

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Hasanrdp/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Hasanrdp/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser, built for the
[make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Six heroes hold the Emberline against the Ashen Company across three chapters:
a river ford with one bridge, the cinderpines where Captain Varg rallies his
raiders, and a wayfort at dusk that must survive two waves.

## How it plays

- **True turn order.** Every unit, hero and foe, acts in speed order along the
  bar at the top. The bar is the law: what you see is who acts next.
- **Move, then strike.** On a hero's turn, move on blue tiles (terrain costs
  apply), then attack a foe in red range or spend an ability. Undo is free
  until you commit.
- **Exact damage preview.** Hover any foe to see damage, hit chance, crit
  chance, the counterattack you would eat, and *why* — flank, forest, high
  ground, wither, rally. The preview and the resolution share one rules
  function, so the numbers never lie.
- **Terrain decides fights.** Cinderpines give +2 DEF and −18% to be hit,
  hills give +2 ATK and +1 range to bows and spells, wayforts give +3 DEF and
  heal 4 HP a round, and the meltwater river funnels everyone onto the bridge.
- **Flanking.** An ally standing beside your target pins it: +12% hit and +3
  damage, doubled for Tavi the Scout.
- **Six hero classes, six abilities:** Knight (stunning Shield Bash), Archer
  (Volley), Pyromancer (Fireball), Cleric (Mend), Scout (Dash), Spearman
  (Sweep) — each on a cooldown, each with a distinct silhouette.
- **An enemy that plans.** Foes score every reachable tile and target with the
  same preview maths, hunt clerics and mages, finish wounded heroes, take
  cover, wither armour, stun, pounce, and rally under Captain Varg.
- **Feedback everywhere:** animated moves, projectiles, floating damage,
  miss reasons in the battle log ("needed ≤72, rolled 88 — cinderpine −18%"),
  synthesized sound effects, and a star rating at each chapter's end.

Keyboard and mouse: click to move and attack, WASD/arrows for the cursor,
Enter to confirm, Tab to peek at the next hero, 1 for ability, Space to wait,
U to undo, Esc to cancel, M to mute, R to restart.

## Run it

```sh
node serve.ts        # serves game/ — open the printed address
```

The game is static files under `game/` with no build step and no network
requests; any static HTTP server works.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the kit's `buildDossier` from `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — page, HUD panels, turn-order bar, battle log
- `game/src/data.js` — terrain, unit classes, the three chapter maps
- `game/src/rules.js` — seeded dice, movement, ranges, combat maths (pure)
- `game/src/render.js` — canvas terrain, unit silhouettes, overlays, effects
- `game/src/main.js` — game state, turn engine, enemy AI, input, HUD
- `game/src/audio.js` — synthesized WebAudio sound effects, no audio files
- `screenshots/` — four real renders of the game (cover, fireball, wayfort, victory)
- `shots.json` — how each screenshot is staged (`?shot=…&seed=…`)

MIT licensed. Original idea, names, art and sounds.
