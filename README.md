# Big Five game prototypes

Three pilot games that read the Big Five from play alone:

- **Courier of the Fog Valley** (this folder): a ~14-minute delivery game. Design: [`docs/design.md`](docs/design.md).
- **Arcade Trio** ([`arcade/`](arcade/README.md)): a ~12-minute arcade game with a platformer, a snake field and a maze chase. Design: [`docs/arcade-design.md`](docs/arcade-design.md).
- **Hollowbrook** ([`hollowbrook/`](hollowbrook/README.md)): a ~22-minute farming and village life sim that reports which way each trait leans, with a confidence level. Design: [`docs/hollowbrook-design.md`](docs/hollowbrook-design.md).

## Courier of the Fog Valley

A ~14-minute browser delivery game that scores the Big Five from play alone, with no questions. The full design is in [`docs/design.md`](docs/design.md).

This is the **pilot prototype**. It is unvalidated: players see game stats only, never trait scores.

## Run it

The game is plain JavaScript (ES modules, no build step). Modules don't load from `file://`, so serve the folder with any static server, for example:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.

### URL parameters

| Parameter | Purpose |
|---|---|
| `PROLIFIC_PID`, `STUDY_ID`, `SESSION_ID` | Stored with the session (Prolific passes these automatically). |
| `endpoint=<url>` | POST the session JSON here at the end. |
| `next=<url>` | "Continue" link after the debrief, e.g. the pilot's BFI-2 survey. `{pid}` and `{session}` are substituted. |
| `scale=0.05` | Shrink every duration (testing only). |
| `test=1` | Expose `window.__fog` for automated tests. |

If no endpoint is set, or the POST fails, the player gets a "Download data file" button, and a copy is kept in `localStorage`.

## Where each element lives

| ID | Element | Code |
|---|---|---|
| — | Practice baseline (speed, accuracy) | `stage0` in `js/main.js` |
| O1 | Mystery boxes (3 s to open) | `mysteryBox` |
| O2 | Fog scouting (2 s per patch), sights | map click handler in `delivery`, `ValleyMap.scout` |
| C1 | Fast vs careful deliveries | `delivery` (decision time, errors, selection changes) |
| C2 | Stamp rule (1 s, never enforced) | stamp button in `delivery` |
| E1 | Campfire chat, leave anytime | `campfire` |
| E2 | Bonus board, 6 easy/hard jobs | `stage3`, `tapTask` |
| A1 | Loot split, 3 piles | `stage2` |
| A2 | Robbed travelers, one per run | `traveler` |
| A3 | Pip's theft, then 3 team-up offers | `theft`, `teamUpOffer` |
| N1 | Scripted storms (2 in Run 2, 1 in Run 3) | `storm`, route choice in `delivery` |
| N2 | Outcome peek on relay crates | relay branch in `delivery` |

All tunable numbers (costs, pay, run lengths, which delivery each scripted event lands on) are in [`js/config.js`](js/config.js). Everyone gets the same crate sequence, events and content.

**Equal observations for every player.** Scripted events are tied to delivery numbers. If a slow player hasn't reached them when the run clock ends, the run continues with a few "last crates" until every scored event has fired. This is logged as `overtime_start`.

**Clock rules.** The run clock keeps running for choices that cost time (stamp checks, scouting, opening and reading boxes, helping, travel). It pauses for scripted interruptions the player didn't choose (storms, theft, prompts asking for a decision), so reading a prompt costs nothing. Decision times for C1 exclude stamp checks and scouting.

## Data and scoring

Each session is a JSON file with device info, input-type counts, tab-hidden time and a timestamped event log. Raw per-player indicators come from [`js/indicators.js`](js/indicators.js). The game computes them at the end and stores them in the file. Players never see them.

Score a folder of sessions:

```bash
node analysis/score.mjs data/ scores.csv
```

This follows the design's scoring steps: it z-scores each component across the sample, flips signs as preregistered (`ELEMENTS` in `analysis/score.mjs`), averages components into element scores, then averages equally weighted element z-scores into trait scores. It also prints split-half (odd/even, Spearman-Brown) reliability per element. The CSV includes the practice baseline latency and tap speed as skill covariates.

## Test

```bash
node tests/playthrough.mjs 1
```

A headless bot plays the whole game at 5% speed with random choices. It checks that every element logged its expected number of trials and that there were no JS errors. It needs Playwright installed.

## Before the pilot

- **Real transfers.** The game tells players truthfully that points given to Pip, travelers and team-ups are paid to another real participant. The study must actually do this: sum `final.toOthers` per session and pay it to randomly chosen participants.
- **Deception.** Storms are scripted. The debrief says so; get ethics approval for it.
- **Open decisions** from the design are still open: real-money amount (`pointsPerCurrencyUnit`), BFI-2 vs IPIP-NEO-120 (link it with `next=`), and whether to add a balloon task as a risk control.
