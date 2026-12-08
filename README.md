# Floodlight Cup v2 — 5-a-side soccer under the lights

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/prisma-ui/floodlight-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/prisma-ui/floodlight-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Floodlight Cup v2** — Ember FC vs Crown Athletic. Ninety seconds, 5-a-side,
one signature system: **FLOODLIGHT STRIKE**.

## How it plays

- **WASD / arrows** — move (and bend a charged shot with W/S).
- **X** — smart pass to the best open mate. Control switches to the receiver
  and the passer darts forward on a give-and-go run.
- **Space** — tap for a quick shot; hold to charge and bend the live curved
  aim ribbon, release to fire. On defence, Space is a lunge tackle.
- **P** pause · **M** mute · **R** rematch. Click also passes.

## The signature: Floodlight Strike

Every pass paints a **contracting golden timing ring** onto the arriving ball.
Tap **X** inside the ring for a one-touch tiki-taka pass — the chain grows
(`CHAIN x2`, `x3`…), defenders are wrong-footed, and the stadium chimes climb.
Hit **Space** inside the ring and it becomes a **Floodlight Strike**: the
floodlights snap onto the striker, time dilates, and a curved thunderbolt
leaves the boot, stronger with every chain link.

Every goal gets a **TV broadcast replay**: the game records a 150-frame ring
buffer of exact 60 Hz snapshots, then replays the last 1.8 seconds in
slow motion with a zoomed camera, the golden pass-chain vectors, the curved
shot arc drawn on the grass, and a lower-third chyron
(`VANCE #9 · 124 KM/H · 2-PASS VOLLEY · CURVE 31°`). Space skips it.

## The match

- 90-second match; a draw goes to a 15-second **Golden Goal**.
- No fouls, no set pieces, no stoppages: the ball banks off the glowing
  **LED perimeter boards** and play never stops.
- Crown Athletic adapts — it presses when chasing the game late and sits
  in a low block when protecting a lead — and its keeper dives, claims
  crosses, and picks short outlets or long punts.
- Procedural WebAudio stadium soundscape: crowd bed, pea-whistle, kick
  thumps, chain chimes, the strike bass drop, and the goal roar. No audio files.
- Full-time card shows **BEST STRIKE (KM/H)**, **MAX CHAIN**, shots on
  target, passes, and possession.

## Determinism

Fixed 60 Hz simulation with a seeded PRNG (`?seed=N` is bit-identical at any
display rate). Visual effects run on a separate PRNG, so slow-mo, particles
and crowd never consume simulation randomness.

## Play it

Open `game/index.html` in a browser (or any static server over `game/`).
`?shot=start|play|end` stages a screenshot scene; `?seed=N` fixes the seed.

`main.ts` is the entrypoint the grader runs (Node 22, standard library
only): it copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json`.
