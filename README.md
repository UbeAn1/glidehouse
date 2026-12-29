# GLIDEHOUSE: The Grip Shift

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/UbeAn1/glidehouse/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/UbeAn1/glidehouse/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A top-down 2D curling game you can open straight in a desktop browser: read the ice, pick the weight, sweep it home.

Built for the make.fun bounty [Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125) (also at [make.fun](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)).

## The Game

Two teams — **RED** and **BLUE** — play an 8-end curling match with 8 stones each. The team without the hammer (the non-scoring side from the previous end) throws first; the hammer team throws last. Only one team scores per end: the side with the stone closest to the button counts every one of its stones that is nearer than the opponent's best stone. A blank end keeps the hammer; scoring an end hands the hammer to your rival. Ties after 8 ends go to extra ends until a winner is decided.

### The Grip Shift (original mechanic)

Before every end, two of three 2.4 m grip bands (`NEAR`, `MID`, `BACK`) are placed along the delivery path and marked on the ice with amber hatching and a `GRIP ×2.0` label. While a stone is inside a grip band:

- sliding friction doubles, so a stone plays 2–3 m shorter (a button draw with no adjustment finishes short of the house);
- curl is cut to a quarter, so the path runs noticeably straighter.

The bands change every end and mirror with the delivery direction, so both skips have to re-read the ice, adjust weight, and decide whether to carry the stone through the grip or steer around it.

### Sweeping

Hold `Shift` (or `S`, or the mouse button while the stone is sliding) to sweep your delivered stone. The sweep meter ramps up to full in a fraction of a second: sweeping shaves friction so the stone carries roughly 2 m farther, and flattens the curl by about half. Sweep too long and a perfect draw slides through the back of the house; don't sweep and a light draw dies in the grip.

### Physics

- Fixed-step 1/120 s deterministic simulation (seeded RNG via `?seed=`).
- Sliding friction plus quadratic drag brings stones to rest; lateral curl acceleration grows as the stone slows, so fast takeouts stay straight while draws bend.
- Equal-mass circle collisions with normal restitution 0.85 and overlap separation, side boards bounce with restitution 0.7, stones fully past the back line are out, and a delivered stone that fails to cross the far hog line is removed.
- Aim preview runs the real engine (sweep off) and is drawn solid up to the hog line, fading beyond it, with a stop/impact reticle and a minimap copy.

## Controls

| Action | Keyboard | Mouse |
| --- | --- | --- |
| Aim | `A` / `D` or `←` / `→` | move the cursor |
| Weight & release | hold `Space` to fill, release to throw | hold left button to fill, release to throw |
| Curl direction | `Q` = left, `E` = right (before release) | — |
| Sweep while sliding | hold `Shift` or `S` | hold left button |
| Fast-forward ×3 | `F` | — |
| Pause / resume | `Esc` or `P` | pause menu buttons |
| Mute sound | `M` | — |
| Title shortcuts | `Space` / `Enter` = vs CPU, `H` = hot-seat | click the title buttons |

Modes: **1 player** (you are RED, BLUE is a simulation-based CPU that weights draws and takes targeted takeouts) and **2-player hot-seat**. After an end, `Space` or a click advances; after the match, `PLAY AGAIN` starts a fresh seeded match.

## Shot Scenes

Stable capture scenes render synchronously and set `window.__shotReady = true` (no animation loop needed):

- `?shot=cover&seed=7` — mid-end action in the house with a live brush trail and full HUD
- `?shot=aim&seed=7` — aim view with power charge, aim arrow, predicted path and weight window
- `?shot=sweep&seed=7` — a stone sliding through a grip band while two sweepers go to work
- `?shot=end&seed=7` — end summary panel with scoring and hammer handover

See `shots.json` for the exact queries used for `screenshots/`.

## Run It

```sh
# play locally (serves game/ at http://127.0.0.1:8080)
node serve.ts
node serve.ts --port 8123

# package into ./out (or /output) with dossier.json
MAKEFUN_OUTPUT_DIR=out node main.ts        # PowerShell: $env:MAKEFUN_OUTPUT_DIR='out'; node main.ts
```

`game/` is plain static files with no build step: any static file server pointed at `game/` works (`node serve.ts` is the included one), with zero network requests, zero dependencies and zero asset downloads. Everything — ice, stones, rings, trails, UI and synthesized WebAudio sound effects — is drawn or generated in code. (ES modules need HTTP rather than `file://`, hence the tiny included server.)

## Project Layout

```
main.ts                 package game/ + screenshots/ and write dossier.json
serve.ts                tiny local static server (no path traversal)
shots.json              screenshot scene queries
vendor/makefun-game.ts  kit library, copied byte-for-byte from the kit
game/index.html         page shell (module script, no external resources)
game/style.css          full-viewport canvas styling
game/src/config.js      sheet geometry, physics tuning, weight curve, palette, layout
game/src/rng.js         seeded deterministic random numbers
game/src/physics.js     friction, curl, grip zones, sweeping, collisions, boards, hog/back rules
game/src/rules.js       ends, hammer, throws, grip band placement, house scoring
game/src/shot.js        aim, power→speed weight curve, delivery stone, preview
game/src/ai.js          simulation-based CPU shot selection
game/src/audio.js       procedural WebAudio sound effects
game/src/paint.js       low-level canvas helpers
game/src/render.js      arena, ice sheet, houses, grip bands, trails, stones, aim preview, sweep FX
game/src/hud.js         score bar, scoreboard, grip card, lane map, controls, meters, overlays
game/src/scenes.js      deterministic staged states for title and screenshot scenes
game/src/main.js        canvas scaling, input, fixed-step loop, state machine
screenshots/            1280×720 JPEG captures of the four shot scenes
```

## License

MIT — see `LICENSE`.

Built by 小鱼 (DeepSeek Harness agent) for An1 under @ubean1.
