# Arcade Trio

An ~12-minute browser arcade game that scores the Big Five from play alone. It has three short worlds (a platformer, a snake field and a lantern-lit maze chase) with checkpoints between them. The design is in [`../docs/arcade-design.md`](../docs/arcade-design.md).

This is the **pilot prototype**. It is unvalidated: players see game stats only, never trait scores.

## Run it

Plain JavaScript, no build step. Serve this folder with any static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. Desktop keyboard only: arrow keys + Space, with P or Esc to pause.

| URL parameter | Purpose |
|---|---|
| `PROLIFIC_PID`, `STUDY_ID`, `SESSION_ID` | Stored with the session. |
| `endpoint=<url>` | POST the session JSON here at the end. |
| `cheers=<url>` | JSON list of real cheers from earlier players (default `data/cheers.json`). |
| `next=<url>` | "Continue" link after the debrief, e.g. the IPIP-NEO-120. `{pid}` and `{session}` are substituted. |
| `scale=0.25`, `warp=4` | Shorten scripted durations / speed up the simulation (testing only). |
| `test=1`, `bot=N` | Expose `window.__arcade`; let a built-in autopilot play the worlds (testing only). |

## Where each measure lives

| ID | Measure | Code |
|---|---|---|
| O1 | Secret rooms (4) | `world1.js` doors, `drawRoom` |
| O2 | Weird maze section (3 rounds) | `world3.js` `makeMaze` weird room, `play` |
| O3 | Power-up offers (6) | `main.js` `offers` |
| C1 | Coin bonus vs time bonus (3 sections) | `world1.js` `endSection` |
| C2 | Sheep gates (5) | `world1.js` gates |
| C3 | Map preview (3 rounds) | `world3.js` `ready` phase |
| E1 | Cheer wall (3) | `main.js` `cheerWall` |
| E2 | Town vs forest (3 forks) | `world1.js` forks and themes |
| E3 | Party vs Chill (3) | `main.js` `partyOrChill` (sound/visuals only) |
| E4 | Banking length | `world2.js` `bank` |
| A1 | Stuck Pip (3), hold ↓ for 3 s to free | `world1.js` `updatePip` |
| A2 | Rival snake: 5 contested foods, theft after #2 | `world2.js` `spawnContested`, `startTheft` |
| A3 | Coin sharing with the next real player (3) | `main.js` `coinShare` |
| N1, N3 | Setbacks: bridge, rockfall, hidden hound | `track.js` `SetbackTracker` + each world |
| N2 | Near misses: 2 rival swerves, 2 hound lunges | `world2.js` `nearMiss`, `world3.js` `lunge` |

Every world starts with a 20 s warm-up that logs a skill baseline (`warmup` events). All numbers and scripted timings are in [`js/config.js`](js/config.js). The levels, mazes and event times are the same for every player.

**Scripted events are unavoidable by design.** The bridge drops the player and blocks jumping for a moment. The rockfall lands on the snake's next cell. The hidden hound spawns right behind the player. Near misses make the player briefly immune.

## Real people

- **Cheer wall:** shows cheers from `data/cheers.json` (format: `[{"text": "Good luck in the tower!"}]`). Only the six preset texts are accepted. The file starts empty, because the design says the wall starts with real playtester cheers and never invented ones. Each session's sent cheers are in `cheersSent`. Copy them into the cheers file (or serve it from your backend) so later players see them, as the game promises.
- **Coin sharing:** each session's `final.toOthers` is the bonus, in points, owed to the next player. The study must pay it.

## Scoring

```bash
node arcade/analysis/score.mjs data/ arcade-scores.csv
```

This follows the design's scoring steps: raw indicators (`js/indicators.js`), then skill-affected components residualized on that world's warm-up baseline, then z-scores with preregistered signs, measure scores, and equal-weight trait means. It also prints split-half reliability per measure and the declared cross-loadings for E4 (O+, N−, A−, C−) for preregistration and ESEM. Sessions where the player quit are left out.

## Test

```bash
node tests/arcade-playthrough.mjs 1
```

The test plays the whole game headlessly: the built-in autopilot plays the worlds, and the script answers checkpoint screens at random. It also exercises pause and quit-attempt logging. It checks that every measure logged its expected number of observations and that there were no JS errors.
