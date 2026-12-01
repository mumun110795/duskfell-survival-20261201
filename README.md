# duskfell-survival-20261201

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/mumun110795/duskfell-survival-20261201/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/mumun110795/duskfell-survival-20261201/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**DUSKFELL** — a 3D third-person survival game in a pine valley, built with Three.js and played entirely offline from static files. By day you bow-hunt moose, deer and rabbits across a painted meadow and pond shore, gather wood, stone and berries, and craft arrows, a campfire and a lean-to. By night the wolves come down from the tree line, the cold closes in, and only the fire keeps you alive. Health, hunger, warmth and stamina all tick down; cook what you kill, eat, build, and see how many days the hollow lets you keep.

The world is fully procedural: a painted multi-layer ground (no alpha-card grass — vegetation is real geometry: pine forest, bushes, ferns, reeds, moss hummocks, wildflowers), PBR materials with procedural textures, image-based lighting baked from the game's own sky, soft shadows, a day/night cycle with golden hour, and a film post chain (bloom, grade, grain; depth of field in capture mode). All sound is synthesised live with WebAudio — wind, birds, fire crackle, the bow, and wolves in the dark.

## Run it

```sh
node serve.ts          # serves game/ at http://localhost:8080
# or hand in the entry the way the grader does:
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Open the page, click **PLAY**, and survive. WASD moves, the mouse looks, hold the left mouse button to draw the bow and release to loose. **E** gathers, takes and cooks; **1/2/3** craft arrows, a campfire and a lean-to; **Q** eats; **Shift** sprints.

Screenshots in `screenshots/` are deterministic renders of the game itself, staged with `?shot=cover|hunt|camp|title&seed=N`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vdsf53gd&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
