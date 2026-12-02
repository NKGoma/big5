# Hollowbrook

A ~22-minute cozy farming and village life sim that shows which way a player's Big Five traits lean, from play alone. The player gets a week on a small farm: seven in-game days of about 3 minutes each. There's no score and no goal, so what players do with their time is the signal. The design is in [`../docs/hollowbrook-design.md`](../docs/hollowbrook-design.md).

This is the **pilot prototype**. It is unvalidated: players see a playful farm summary, never trait results.

## Run it

Plain JavaScript, no build step. Serve this folder with any static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. Mouse or touch: click the map to walk, or use the *Go to* buttons. P or Esc pauses.

| URL parameter | Purpose |
|---|---|
| `PROLIFIC_PID`, `STUDY_ID`, `SESSION_ID` | Stored with the session. |
| `endpoint=<url>` | POST the session JSON here at the end. |
| `mail=<url>` | Real gifts and notes from earlier players (default `data/mail.json`). |
| `next=<url>` | "Continue" link after the debrief, e.g. the IPIP-NEO-120. `{pid}` and `{session}` are substituted. |
| `scale=0.03` | Shrink real time per in-game minute (testing only). |
| `test=1`, `bot=N` | Expose `window.__hb`; let a built-in autopilot play the days (testing only). |

## How time works

Each day is 10 in-game hours (08:00–18:00). One clock runs everything: walking, working, reading, chatting, decorating. At normal speed one in-game hour is 18 real seconds, so a full day is 3 minutes. Every minute is credited to a place category (`farm`, `explore`, `learn`, `decor`, `village`, `help`, `post`, `travel`) and logged at the end of each day. Scripted screens (morning events, the storm, Clover the goat) pause the clock. The player can also go to bed early.

## Where each measure lives

| ID | Measure | Code |
|---|---|---|
| O1 | Exploring: woods time, 8 hidden glades, the ruin (from day 2) | `game.js` `walk` (discovery), glade and `ruin` actions |
| O2 | Lore books (6) and recipes | `library` and `workshop` actions, `book` view |
| O3 | Decorating the house: items and colors | `decor` view, `placeDecor` |
| C1 | Daily routine: watering, task order, tidying the shed | field and shed actions; `routine_sim` in `indicators.js` |
| C2 | Mara's tool rule (day 1), never checked | `take_tools` / `return_tools`; `day_end.toolsReturned` |
| C3 | Finishing accepted jobs, harvesting before crops rot | `finishRequest`, `overnight` (rot) |
| E1 | Village time and chats (days 1–6) | `square` chat actions |
| E2 | Day-7 festival: time and events | `fest_*` actions |
| E3 | Organizing invitations, days 2, 4 and 6 | `main.js` `morning` (`organize_offer`) |
| E4 | Free preset notes to real players; reading received notes | `post` views `write`, `notes` |
| A1 | Daily board requests plus Hal's 3-hour fence (day 2) | `board` actions, `morning` |
| A2 | Clover eats a plot (day 4): forgive / say nothing / confront; Otto's favors days 5–6 | `onTimed('goat')`, `morning` |
| A3 | Gift purse to real players, days 1, 4 and 7 | `giftScreen` |
| N1 | Storm (night 2), crows (day 2), broken can (day 6): replanting, latency, switch to hardy turnips | `storm`, `crows`, `breakCan`; `latency` events |
| N2 | Frost warning (day 5), frost never comes: forecast checks, straw covers on days 5–7 | `forecast`, `cover_*` |
| N3 | Bram's remarks (day 4): avoiding the square and Bram, mending the fence he criticized | `morning` (`criticism`) |

Every place pays roughly 10 coins per in-game hour (`CONFIG.pay`), money only buys decorations and seeds, and nothing is lost by ignoring something. Unwatered crops just grow at half speed. All numbers and the week plan are in [`js/config.js`](js/config.js), and all text is in [`js/content.js`](js/content.js).

**Every player gets the same observations.** The scripted asks (Hal's fence, Otto's favors, organizing invitations, gifts) come to the farmhouse door in the morning, so nobody misses them. Timed events the player slept through still fire at the end of that day. The previous owner's sunberries are in plots 1–4, so the storm always flattens crops.

## Real people

- **Gifts and notes** come from `data/mail.json` (format: `{"gifts": [{"coins": 5, "note": "Have a lovely week."}], "notes": [{"text": "Hello from Hollowbrook!"}]}`). Only the preset note texts are accepted. The file starts empty, because the design says to start with real playtester content and never invented content. Until it has some, the day 1 and 4 parcels say the first parcels are still on their way, and the player can still send one. Each session's sent notes and gifts are in `mailSent`. Copy them into the mail file so later players receive them, as the game promises.
- **Gift coins**: `final.toOthers` is what the player sent. The study must pay it to another participant (or set the real-money conversion, an open decision).

## Tendency profile

```bash
node hollowbrook/analysis/profile.mjs data/ pilot --covariates platform.csv --ipip ipip.csv
```

This writes:

- `pilot-scores.csv`: raw indicators, measure z-scores and trait scores.
- `pilot-profiles.md`: lean, confidence, and seeks and avoids per trait, per player.
- `pilot-norms.json`: the sample's means, SDs and cut points.

The steps:

1. Time shares enter as centered log-ratios, because the 10 hours always add up to 10.
2. Components are optionally residualized on platform covariates (age, gender, gaming experience).
3. Components are z-scored with preregistered signs and averaged into measures, then traits (equal weights).
4. **Lean** is the trait's sample third. **Confidence** is *clear* when at least 2/3 of the trait's measures agree: above 0 for a high lean, below 0 for a low lean, within ±1 SD for middle. Otherwise the trait is reported as *unclear*.
5. A seeks or avoids line comes from each measure at least 0.5 SD from the mean.

The rules are in `RULES` and `MEASURES`. Preregister them.

The script also prints reliability for days 1–3 vs days 5–7. With `--ipip` (columns `pid,O,C,E,A,N`) it prints the pilot's success checks:

- Hit rate vs the 33% chance level.
- The opposite-lean error rate.
- A multitrait-multimethod matrix.
- Each measure against each questionnaire domain.

Use `--norms pilot-norms.json` to score new players against the pilot's cut points instead of their own sample (covariate correction is skipped in that mode).

## Test

```bash
node tests/hollowbrook-playthrough.mjs 1
```

A headless bot with its own random tastes plays the whole week at 3% speed while the script answers scripted screens at random. It checks that every scripted event fired (3 gifts, 3 invitations, 2 Otto favors, the goat, criticism, frost warning and no frost, 4 setbacks, 17 requests), that pause logging works, and that there were no JS errors. It needs Playwright.
