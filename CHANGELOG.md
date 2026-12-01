# Changelog

## v1.1 — "Merge on Release"

The goal of this release: make **groups of 4 and 5 nodes actually buildable**,
while keeping everything else exactly as simple and calm as the first version.

### Added — the core change

- **Merge on Release.** Nothing resolves while you are dragging. The grabbed
  node shows a **live preview** of the same-colour group it is currently part of:
  - from 3 nodes, every node in the group gets a soft pulsing ring in its colour;
  - a small group-size number floats above the dragged node;
  - each time the group grows, a light haptic tick and a soft "grow" tone play.
  - When you **let go**, every group of 3+ resolves at once (combos as before).
    Chain reactions after release, and matches that form without a player move
    (e.g. after a spawn), still resolve immediately.
- **Big groups feel bigger** (kept subtle): more particles at 4, and from 5 a
  soft light pulse on the board edge in the group colour plus a **"GREAT"** (5) /
  **"PERFECT"** (6+) label on the score popup and stronger haptics. Three
  size-dependent match sounds (`match`, `match-big`, `match-great`) and a `grow`
  tick are synthesised by `scripts/generate-assets.py`.
- Tutorial step 3 now reads **"Bring 3 nodes of the same colour together – then
  let go."**

### Changed — small corrections

- **No spawn under the finger.** New nodes never appear within 5 radii of the
  current finger position (`spawn.fingerClearanceFactor`).
- **Gentle, invisible pressure** (config only, no new UI): from move 24 every
  2nd move spawns 3 nodes, from move 48 every move spawns 3 (`spawnRamp`). Colour
  assist now only runs for the first 8 moves (start 0.3). `minNodesFloor` lowered
  from 6 to **4**. Everything else unchanged (30 max, warnings at 22/26, 4
  colours, physics, contact distance).

### Removed — rolled back from the experimental "v2"

The project had grown a heavier "v2" layer; it was removed completely so the
game plays exactly like the first version apart from Merge on Release:

- **Level system** (levels, level HUD, level-up banner/sound, "highest level"
  stat).
- **5th colour (orange).** Back to the four colours Aqua, Violet, Yellow, Pink.
- **Grey blocker nodes** (and their bonus, sound and "blockers cleared" stat).
- **Grip-break while dragging** (the max-stretch slip, the warning line, the snap
  sound). You can pull freely again.
- **One-off hints** for max-stretch and blockers.
- **Extra v2 bonuses:** Board Clear (+500), the separate Perfect-move (+100)
  bonus, and the big-group spawn reduction.
- **Drag contact-duration (120 ms)** — superseded by Merge on Release.
- Physics/matching reset to v1 values: `contactToleranceFactor 0.5`,
  `compressionFactor 0.3`, `creepRate 0.5`, spring stiffness unchanged.

### Kept from the interim work (genuine improvements)

- Robustness: no double-restart (PLAY AGAIN / RESTART are guarded), no hanging
  timers after Main Menu, clean pause/resume, a second finger does not disturb a
  drag.
- Sound: the audio session is re-asserted on game start and when returning from
  the background (`AudioService.ensureAudioMode`); voice pool kept warm.
- Test infrastructure and the balancing bots (now adapted to the simple game).

### Storage migration

Save data keeps its key (`tug:data:v1`). Fields that belonged to removed
features (highest level, perfect moves, hint flags) are dropped on load; high
score, games played and settings are preserved. Covered by a test.

### Verified

`npm install`, `npx tsc --noEmit` (0), `npx eslint .` (0 errors/0 warnings),
`npm test` (62 tests), `npm run simulate` (targets met), and
`npx expo export` for android, ios and web all pass. Browser playtest done; see
README for exactly what was and was not checked.
