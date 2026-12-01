# TUG v1.1 — Balancing

All numbers come from `simulation/balance.sim.ts` (run with `npm run simulate`).
A bot plays **100 rounds with fixed seeds** (1…100). It looks for a spot where a
dragged node bridges several same-colour nodes and lets go once the preview
shows the group it wants.

To isolate the effect of **Merge on Release**, the same engine is driven with
two release policies:

- **BEFORE — "release-at-3"**: the bot lets go the instant the preview reaches 3.
  This reproduces v1, where a triple cleared immediately mid-drag, so 4+ groups
  were essentially impossible.
- **AFTER — "merge on release" (v1.1)**: the bot holds the node on a bridging
  spot so a 4th/5th node joins, then lets go.

## Results (100 seeds each)

| Metric | BEFORE (release-at-3) | AFTER (merge on release) |
|---|---|---|
| Moves — median | 52 | **65** |
| Moves — p10 / p90 | 33 / 69 | 40 / 91 |
| Score — median | 1080 | 1780 |
| Score — p10 / p90 | 540 / 1590 | 870 / 2810 |
| Average group size | 3.01 | **3.30** |
| **Groups with 4+ nodes** | **0.9 %** | **29.0 %** |
| Rounds > 150 moves | 0.0 % | 0.0 % |
| Cleared groups sampled | 3438 | 4341 |

## Targets vs. result

| Target | Goal | Result | ✓ |
|---|---|---|---|
| Share of 4+ groups clearly higher than before, ≥ 25 % | ≥ 25 % | 0.9 % → **29.0 %** | ✓ |
| Median moves | 35 … 70 | **65** | ✓ |
| Rounds longer than 150 moves | ≤ 5 % | **0.0 %** | ✓ |

All three targets are met. The share of 4+ groups rises from ~1 % to **29 %**,
which is the whole point of Merge on Release: a player can now deliberately build
bigger groups instead of clearing triples the instant they form.

## What was tuned

Per the brief, **only the spawn ramp was adjusted** to hit the move-count
target — physics and contact distance were left untouched. Because Merge on
Release keeps the board clearer (big groups remove more at once), the game was
too easy on the original ramp (median ≈ 76 moves). The ramp was pulled a little
earlier so the pressure arrives sooner:

| `gameConfig.spawnRamp` | v1 intent (30/60) | v1.1 shipped |
|---|---|---|
| `startMove` (every 2nd move spawns 3) | 30 | **24** |
| `fullMove` (every move spawns 3) | 60 | **48** |

Nothing else in the difficulty was changed: still 30 nodes max, warnings at 22
and 26, 4 colours, `minNodesFloor` = 4, colour assist only in the first 8 moves
(start 0.3).

## Honesty note

These are **self-play** numbers from the bundled bot, produced by actually
running `npm run simulate` (not estimated). A human reads the live preview and
routes around obstacles better than the bot, so real players should reach larger
groups more often than the 29 % above.
