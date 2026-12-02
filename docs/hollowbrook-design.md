# Hollowbrook: Big Five Life-Sim Design

Dec 1, 2026 · @NK

## Summary

Hollowbrook is a cozy farming and village life sim of about 22 minutes: seven in-game days of about 3 minutes each. It shows a player's Big Five tendencies (which way each trait leans, and what the player seeks and avoids) from play alone, with no questions. It doesn't try to give exact scores.

It works because there is no right way to play. Nothing tells the player what to do, so what they do with their time is the signal. Six rules hold everywhere:

1. **No score, no winning, no failing.** The farm can't go bust. Money only unlocks new options and decorations.
2. **Time is the only currency.** Each day has 10 hours of energy. What a player spends them on is the main measure.
3. **Every activity is equally worthwhile.** Over the week, farming, exploring, socializing and helping pay about the same, so no path is "best".
4. **Many small choices.** Every measure is observed daily, giving seven or more observations each.
5. **The same events for everyone.** Scripted moments (a storm, a request for help, a criticism) happen on the same day for every player.
6. **Tendencies, not scores.** The output says which way a trait leans and how sure the game is.

## Why a life sim

Personality shows most in "weak situations", where nothing dictates what to do. Arcade games are strong situations: a clear goal and clear rules push everyone toward the same behavior. Open worlds are weak situations, and that is where the published evidence for reading personality from play comes from.

| Study | Game and sample | What it found |
|---|---|---|
| Yee et al. (2011), CHI | World of Warcraft, 1,040 players, behavior logged over 4 months | Many in-game behaviors related to personality. Conscientious players earned more non-combat achievements that take patience. |
| Minecraft studies (2 studies, N = 247 and N = 121) | Minecraft, self-reported play and a recorded lab session | Consistent but modest links. Openness had the broadest effects: more exploring, fewer weapons and armor. |
| Bunian et al. (2017) | Behavior sequences modeled from play | Predictive power for some traits, including Conscientiousness. |
| Yee et al. (2011), SPPS | Virtual world lab study | Explores how personality shows in virtual-world behavior, and discusses why some links come out weak. |

The common pattern: open games show real but modest tendencies. That's exactly the goal here, so Hollowbrook copies what made those games work: open choice, many small decisions, and a mix of activities that each appeal to a different trait.

## The game

The player inherits a small farm on the edge of Hollowbrook village. Each day starts at the farmhouse with 10 hours of energy. The player spends them anywhere, in any order, and the day ends when they run out. There is no goal beyond the ones the player picks.

| Place | What you can do there | Main trait it appeals to |
|---|---|---|
| The farm | Plant, water, harvest, mend fences, sort the tool shed | Conscientiousness |
| The wild woods and ruins | Explore, find odd objects, collect rare seeds | Openness |
| The library and workshop | Read lore books, try new recipes, decorate the house | Openness |
| The village square | Chat with villagers, join events, attend the Friday festival | Extraversion |
| The request board | Help villagers with jobs that cost hours or crops | Agreeableness |
| The post office | Send and receive gifts and notes with real players in other towns | Extraversion (notes), Agreeableness (gifts) |

Balancing rules:

- Every place pays about the same over the week. Crops, rare seeds, recipes and villager thank-you gifts are tuned so no activity is the money-maker.
- Nothing can be lost by ignoring something. Unwatered crops simply grow slower. Unvisited villagers don't get angry.
- Low skill demand. Point-and-click movement, no reflexes, no timing. That keeps gaming skill from driving behavior.
- Neuroticism has no place of its own. It shows in how players react to the scripted events in the week plan.

## The week

A 1-minute arrival scene, then seven in-game days of about 3 minutes each, the same for every player. Each day has free play plus at most one scripted event. The events give every player the same triggers for the traits that open play alone wouldn't reach.

| Day | Scripted event | What it triggers |
|---|---|---|
| 1 | Neighbor Mara shows you the farm and asks you to return borrowed tools to the shed. A first gift arrives from a real player. | Rule-keeping (C), first contact with real players (E, A) |
| 2 | A villager posts a big request: help rebuild a fence, 3 hours. A strange ruin appears at the edge of the woods. | Costly helping (A), novelty (O) |
| 3 | An overnight storm flattens a third of your crops. | Reaction to a setback (N) |
| 4 | Bram criticizes your farm in front of others. Later, a neighbor's goat eats part of your garden. | Reaction to criticism (N), forgiving vs. confronting (A) |
| 5 | The noticeboard warns of possible frost tomorrow. Protecting crops costs hours. | Worry and protective checking (N) |
| 6 | The frost never comes. The mayor asks for a volunteer to run the festival. | Worry without cause (N), taking the lead (E) |
| 7 | The festival in the village square. At the end, you can send a goodbye gift to a real player. | Socializing (E), generosity (A) |

Smaller repeated moments run through the week, so every measure gets several observations:

- Small help requests are posted on the board every day.
- An invitation to organize a village event comes on days 2, 4 and 6 (the last is the festival).
- Small setbacks happen on day 2 (crows eat seeds) and day 6 (the watering can breaks).
- Gifts from real players arrive on days 1 and 4.

## Measure map

Sixteen measures, three or four per trait, covering 16 of the 30 IPIP-NEO-120 facets. Evidence says how much published work backs the link: Medium means direct evidence from games, Low means indirect or weak, and Untested means reasoned from theory, for the pilot to prove.

| ID | Measure | Trait (facet) | What we log | Why it should work | Evidence |
|---|---|---|---|---|---|
| O1 | Exploring: time in the woods and ruins, new areas found, visits to the strange ruin | Openness (Adventurousness) | Share of hours spent exploring, areas discovered | In Minecraft, Openness went with more exploring. | Medium (modest effects) |
| O2 | Lore and recipes: reading library books, trying new recipes | Openness (Intellect) | Books opened, reading time, recipes tried | Seeking knowledge with no payoff is intellectual curiosity. | Low |
| O3 | Decorating: arranging the house and farm | Openness (Artistic Interests) | Time decorating, variety of items and colors used | Caring about how things look is aesthetic interest. | Untested |
| C1 | Daily routine: watering, mending, keeping the shed sorted | Conscientiousness (Orderliness, Self-Discipline) | Days crops were watered, how similar each day's order of tasks is, shed tidiness | Conscientious WoW players favored achievements that take patience. | Low |
| C2 | Tool rule: Mara's request on day 1 to return borrowed tools to the shed; never checked | Conscientiousness (Dutifulness) | Tools returned each day, drop-off over the week | Keeping a rule nobody enforces is dutifulness. | Untested |
| C3 | Finishing: completing help requests you accepted, harvesting what you planted | Conscientiousness (Achievement Striving) | Share of accepted jobs finished, crops left to rot | Accepting help is Agreeableness; finishing is Conscientiousness. Splitting the two keeps them apart. | Untested |
| E1 | Village time: hours in the square, conversations started | Extraversion (Gregariousness) | Share of hours in the village, chats started | Seeking company when it pays nothing extra is sociability. | Low |
| E2 | Festival: time at the day-7 festival, events joined (dance, contests) | Extraversion (Excitement Seeking) | Time at the festival, events joined | Lively group events draw extraverts. | Untested |
| E3 | Organizing: 3 invitations to run a village event | Extraversion (Assertiveness) | Invitations accepted | Taking the lead in a group is assertiveness. | Untested |
| E4 | Notes to real players: free preset notes at the post office | Extraversion (Friendliness) | Notes sent, time reading notes received | Free contact with real people. Being free keeps it apart from gifts (A3). | Untested, but real social contact |
| A1 | Requests: daily help requests plus the day-2 fence | Agreeableness (Altruism) | Share accepted, hours and crops given | Helping at a cost to yourself is altruism. | Low |
| A2 | Goat incident: the neighbor whose goat ate your garden asks for favors on days 5 and 6 | Agreeableness (Cooperation) | Confronting on day 4; helping the neighbor afterward | Forgiving instead of retaliating is cooperation. Traits tied to anger predicted lower generosity. | Low |
| A3 | Gifts to real players: replies to gifts on days 1 and 4, plus the day-7 goodbye gift | Agreeableness (Altruism) | Share of crops or coins sent | A dictator-style choice with a real recipient. The politeness side of Agreeableness predicted sharing across games. | Medium |
| N1 | Setbacks: the day-3 storm plus small setbacks on days 2 and 6 | Neuroticism (Vulnerability) | Replanting vs. leaving the field, idle time, switch to "safe" crops | People high in Neuroticism changed behavior more after error feedback. | Low |
| N2 | Frost warning: day 5, the frost that never comes | Neuroticism (Anxiety) | Forecast checks, hours spent protecting crops, protecting again on days 6–7 | Worry shows as checking and protecting against a threat that may not come. | Low |
| N3 | Criticism: Bram's remarks on day 4 | Neuroticism (Self-Consciousness) | Avoiding Bram and the square on days 4–7, redoing the part he criticized | Avoiding the person who embarrassed you is self-consciousness. | Untested |

No measure has more than medium evidence. That fits the goal: tendencies, not exact scores.

## Tendency profile

The game gives back a direction for each trait, never a number. A precise score would claim accuracy the game doesn't have; a direction with a confidence level is honest.

For each trait it reports:

- **Lean:** leans low, middle or leans high, meaning the bottom, middle or top third of the pilot sample.
- **Confidence:** clear when the trait's measures agree, unclear when they point different ways. An unclear trait is reported as unclear, not forced into a band.
- **Seeks and avoids:** plain-language lines taken from the measures behind the lean.

Example for one player:

| Trait | Lean | Confidence | Seeks | Avoids |
|---|---|---|---|---|
| Openness | Leans high | Clear | New places, odd objects, lore | Repeating the same day |
| Conscientiousness | Middle | Unclear | Finishing jobs | Daily chores |
| Extraversion | Leans low | Clear | Quiet farm time | The busy square, leading events |
| Agreeableness | Leans high | Clear | Helping, giving gifts | Confronting the goat's owner |
| Neuroticism | Middle | Clear | Some crop protection | Nothing notable |

Until the pilot shows the profile is valid, only researchers see it. Players get a playful end-of-week farm summary instead.

## Keeping the traits apart, and confounds

The main technical trap is the time budget: the 10 hours always add up to 10, so more time exploring automatically means less time in the village. Left alone, that creates fake negative links between traits. Four rules handle this and the other overlaps:

1. **Don't rely on time shares alone.** Every trait also has measures of what players do inside an activity (areas found, chats started, tools returned). Analyze the time shares with log-ratios, the standard method for parts of a fixed whole.
2. **Accepting vs. finishing.** Taking on a request counts for Agreeableness; finishing it counts for Conscientiousness.
3. **Free vs. costly contact with real players.** Free notes count for Extraversion, costly gifts for Agreeableness.
4. **Neuroticism comes only from reactions to the scripted events,** never from general play style.

| Confound | Where it bites | Fix |
|---|---|---|
| Experience with farming games | All | Players who know Stardew Valley may optimize for money. Balanced payoffs remove the reason to. Record gaming experience from the recruitment platform and control for it. |
| One-off events | N1, N3, A2 | Each event is observed over several days afterward, and small setbacks repeat. |
| Gifts with in-game value only | A3 | Real people receive them, but stakes are small. Optional: convert crops to a small real bonus. |
| Content from strangers | E4, A3 | Preset notes only, so no moderation and no personal data. Start with real notes from playtesters, never invented ones. |
| Scripted events | N1, N2, N3 | Mild deception. Explain it in the debrief and get ethics approval. |
| 22-minute session | All | Watch for fatigue in the late days. If it shows, split the week into two sessions. |
| Age and gender | All | Take them from the recruitment platform and control for them. |

## Validation plan for the pilot

The pilot needs about 200 players who play the week and then fill in the IPIP-NEO-120: free to use, 120 items, 30 facets. The questionnaire appears only in the pilot; the final game has none. 194 players give 80% power to detect r = .20 (two-sided, α = .05).

Since the goal is tendencies, success is judged the way the profile is used:

1. **Direction is right:** the game's lean matches the questionnaire's third more often than the 33% chance level.
2. **Rarely backwards:** a "leans high" player is seldom in the questionnaire's bottom third, and the other way round. This opposite-lean error rate is the key number.
3. **Correlations:** each measure and each trait score should correlate with its own trait (convergent) and less with the other four (discriminant), checked with a multitrait-multimethod matrix.

Also:

- Preregister the measure-to-trait predictions on OSF before collecting data.
- Reliability: compare days 1–3 with days 5–7. For test-retest, about 50 players play a second week two weeks later, with different scripted events, since repeated events would be predictable.
- Trim: drop measures that don't track their trait, and shorten the week if days 6–7 add nothing.
- Confirm the final version on a fresh sample.

## Honest risks and open decisions

The published game studies found modest links, so expect a profile that is right in direction more often than not, not one that is always right. That suits research and self-reflection, not high-stakes decisions such as hiring.

- **Weakest trait:** Neuroticism, because it rests on a few scripted events rather than continuous play.
- **What's new compared with WoW and Minecraft:** those studies observed existing games over long play. Hollowbrook is built for the purpose: a 22-minute week with balanced payoffs and the same scripted triggers for everyone. Also set it apart from the GAB5 project at Tampere University.
- **Facets not covered (14 of 30):** Imagination, Emotionality, Liberalism; Self-Efficacy, Cautiousness; Activity Level, Cheerfulness; Trust, Morality, Modesty, Sympathy; Anger, Depression, Immoderation.

Open decisions:

- [ ] Platform: web-based (Phaser, easiest for online recruitment) or Unity?
- [ ] One 22-minute session or two shorter ones?
- [ ] Real-money bonus for gifts to real players, or in-game value only?
- [ ] Ethics approval for the scripted events.

## References

Games and personality:

- Yee, Ducheneaut, Nelson & Likarish (2011), Introverted elves & conscientious gnomes: personality in World of Warcraft (CHI)
- Summary of WoW findings on Conscientiousness (Psychology Today)
- Yee, Harris, Jabon & Bailenson (2011), The expression of personality in virtual worlds (SPPS)
- Minecraft and personality: two studies, N = 247 and N = 121 (abstract)
- Bunian, Canossa, Colvin & Seif El-Nasr (2017), Modeling individual differences in game behavior using HMM
- Habibi, Pfau & Seif El-Nasr (2023), Modeling player personality from in-game behavior
- GAB5: Game-based Assessment of Big Five (Tampere University)
- McCord et al., choice-based Big Five game (BPS Research Digest)

Behavior and personality in general:

- Judge & Zapata (2015), situation strength and trait activation
- Azucar, Marengo & Settanni (2018), predicting the Big Five from digital footprints: meta-analysis
- Digital data and personality: systematic review and meta-analysis (University of Bath)
- Thielmann, Spadaro & Balliet (2020), personality and prosocial behavior meta-analysis
- Prosocial traits predict egalitarianism, generosity and reciprocity (Frontiers, 2016)
- Neuroticism and behavior after error feedback
- Why do people seek information? Personality and situation perception

Questionnaire:

- Johnson (2014), development of the IPIP-NEO-120
- IPIP-NEO-120 items and facet scoring key
- Kajonius & Johnson (2019), structure of the IPIP-NEO-120 (N = 320,128)

---

## Implementation notes (prototype)

The prototype in [`../hollowbrook/`](../hollowbrook/README.md) makes these concrete choices where the design leaves room. All are open to change before preregistration.

- **Platform:** plain JavaScript and Canvas 2D (no Phaser yet), web-based for online recruitment. One 22-minute session.
- **One clock:** 1 in-game minute = 0.3 real seconds. Walking, working, reading, chatting and decorating all spend it. Scripted screens pause it.
- **Tools must be fetched from the shed** before planting or watering. This makes Mara's rule a real daily choice: put them back, or leave them out. The game never checks or reminds.
- **Scripted asks come to the door.** Hal's fence (day 2), Otto's favors (days 5–6), the organizing invitations and the gifts appear as morning screens, so every player is observed. Daily board requests are optional visits. A1's accept share counts all posted requests, so players who never visit the board count as not accepting.
- **Goat response (A2):** three options: forgive, say nothing (scored 0.5), or confront (Otto pays 10 coins).
- **Bram criticizes the fence and rows.** "Redoing the part he criticized" is fence mending on days 4–5 vs days 2–3.
- **Frost (N2):** straw covers are offered on days 5–7. Forecast checks on days 1–4 give each player's own baseline.
- **Setback idle time (N1):** the real time from closing a setback screen to the next command, relative to the player's median after neutral morning screens (log ratio).
- **Gifts (A3):** a fixed 20-coin gift purse on days 1, 4 and 7, so stakes are the same for everyone. Parcels from real players come from `data/mail.json`, which starts empty. Until then the parcel screen says the first parcels are still on their way, and never invents a sender.
- **Fatigue:** an end-of-game question ("Did the last days feel long or tiring?") and per-day real durations support the one-session vs two-session decision.
- **Profile rules** (preregister): lean = sample third; confidence is clear when at least 2/3 of the trait's measures agree (sign for high/low leans, |z| < 1 for middle); seeks and avoids lines at |z| ≥ 0.5.
- **Not yet verified:** the payoff balance across places (about 10 coins per in-game hour by design) should be checked with playtest data before the pilot.
