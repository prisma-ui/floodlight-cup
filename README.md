# floodlight-cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/prisma-ui/floodlight-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/prisma-ui/floodlight-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Floodlight Cup** — a 5-a-side soccer game under the lights. You are Ember FC's No. 9 striker against Harbor Utd: dribble, pass and shoot, most goals in 2:00 wins. A top-down canvas game with formation AI, a shot-saving keeper, tackles, kickoffs, goal celebrations and a full-time screen with match stats. No libraries, no network requests, no assets — the crowd, the floodlights and the whistle are all drawn or synthesised in code.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static server and open `game/index.html`. Node 22+ for `main.ts` (the make.fun entrypoint, which copies `game/` and `screenshots/` to `/output` and writes `dossier.json`).

## Play

- **Move:** WASD / arrow keys
- **Shoot:** Space (aims at the goal)
- **Pass:** X or click — passes to the teammate best placed in that direction
- **Pause:** P · **Mute:** M · **Rematch:** R at full time

## How it plays

- 5v5: keeper, two defenders, a midfielder and a striker per side, in formation.
- The keeper shadows the ball and dives across to cut out shots; the two nearest defenders press the ball carrier, and a tackle pops the ball loose.
- AI carriers shoot when they are in range and keepers clear upfield when they gather the ball, so goals come from shots, not scrums.
- 2:00 on the clock, counting down only while the ball is live. After every goal the teams reset for a kickoff; at 0:00 the full-time screen shows the result plus shots and passes.
- `?shot=start|play|end&seed=N` stages the title, mid-match and full-time scenes deterministically, for screenshots.

## Layout

- `main.ts` — the entrypoint: hands in `game/` + `screenshots/` + `dossier.json`.
- `game/index.html` — the page; `game/src/` — the game (`config`, `random`, `input`, `world`, `render`, `shots`, `main`).
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.
- `screenshots/` — real renders of this game's own code.

---

<sub>Entered on [make.fun](https://make.fun/?ref=xai-syndicate&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
