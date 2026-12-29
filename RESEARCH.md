# Research: how workout apps normalise effort, and what Anthology Ascent should take from it

Written December 2026 for the owner, after the Routine page was built. Part 1 surveys how other apps turn a workout into a number. Part 2 draws conclusions for the Field score, with a simulation. Part 3 is a plan for making the app good enough, and smooth enough, to put on the market.

Nothing here is decided. Everything is **Proposed** in the sense of `DESIGN-BRIEF.md`, and some of it reopens choices made there; those are flagged.

A companion brainstorm, `research/field-plates.html`, shows sixteen ways to chart a month of training with statistics (Fourier, Kalman, changepoints, circular statistics, compositional data and more), each drawn from a synthetic year. Open it in a browser; it is not part of the app and is not served by it.

---

## Summary

1. **There's a gap in the market, and it's exactly where this app sits.** Every big app normalises *load*: how hard a workout was for your body (Garmin, Apple, Strava, WHOOP, Polar). Their "relative to you" features compare this week's *load* with your usual. Performance ratings (VDOT, UTR, golf handicap, age grading) exist, but each covers one sport and compares you with other people. Almost nobody scores *performance against your own recent normal, in every sport, on one scale*. That's the Field score. Keep it at the centre.
2. **Early scores swing more than they should, and the fix is small.** A simulation (below) shows the current method gives a score spread of about ±21 instead of ±15 after 3 sessions, and still about ±17 after 15. Most of the swing comes from not knowing your normal precisely yet. Widening each score by that uncertainty, plus a sensible starting spread per kind of session, keeps scores honest from session 3. That makes the decided cut from 8 sessions to 3 safe.
3. **Score hypertrophy on performance, not volume.** Scoring volume rewards doing more sets, which works against *sophrosyne*, and the research says growth comes from hard sets, not tonnage. Score how well you lifted at your working weights instead.
4. **Tennis should account for the opponent.** Share of games won says more about who you played than how you played. UTR's idea (expected games from the rating gap) can be borrowed in a simple form.
5. **Treat load ratios as description, not injury prediction.** Apple, Garmin and Polar all show a 7-day against 28-day ratio. The research behind its injury claims has been seriously challenged. Saying "well above your usual" is honest; "injury risk" is not.
6. **To launch, getting data in matters more than anything else.** Garmin has reportedly paused new API applications, and Strava now limits what third-party apps can do with its data. The realistic route: wrap the web app in a native shell (Capacitor) to read **Apple Health** and **Health Connect**, and keep file import for Garmin.
7. **The look needs one accessibility fix before anything else.** The muted label grey on the green is 2.56:1 contrast, well under the 4.5:1 minimum. The v2 bone-paper palette in the brief passes easily (10:1), which is one more reason to move to it.

---

## Part 1. How other apps normalise a workout

Two families come up again and again.

- **Load (cost):** how much stress a session put on you. It's normalised to your physiology: heart rate reserve, threshold, maximum heart rate. It answers "how hard was that for me?"
- **Rating (performance):** how good the result was. It's normalised to a reference: a race table, other players, a course. It answers "how good was that?"

| App or method | What it measures | How it's normalised | Public formula? |
|---|---|---|---|
| **Banister TRIMP** (1975, basis of most HR load scores) | Load | minutes × HRr × 0.64·e^(1.92·HRr), where HRr = fraction of heart rate reserve (women: 0.86·e^(1.67·HRr)) | Yes |
| **TrainingPeaks TSS** | Load | (seconds × NP × IF) ÷ (FTP × 3600) × 100, IF = NP ÷ FTP. 100 = one hour at threshold. Variants: rTSS (pace), hrTSS, swim TSS | Yes |
| **TrainingPeaks CTL / ATL / TSB** | Fitness, fatigue, form | Exponentially weighted averages of daily TSS, usually 42 and 7 days; form = CTL − ATL | Yes |
| **Foster session-RPE** | Load | effort 1–10 × minutes; also monotony = mean daily load ÷ SD, strain = weekly load × monotony | Yes |
| **Apple Training Load** (watchOS 11+) | Load | effort rating × duration; the last 7 days against a 28-day baseline, shown as Well Below → Well Above. No number, just a position. Strength asks you for effort | Yes, simple ([Apple](https://support.apple.com/guide/watch/apde4c07a6cf), [DC Rainmaker](https://dcrainmaker.com/2024/07/apples-training-load-vitals-watchos11.html)) |
| **Garmin (Firstbeat)** | Load | EPOC estimated from heart rate. Acute load = weighted sum over recent days. Ratio to chronic load: < 0.8 low, 0.8–1.4 optimal, 1.5–1.9 high, ≥ 2.0 very high. Load focus splits it into low aerobic, high aerobic and anaerobic | Partly ([Garmin manual](https://www8.garmin.com/manuals/webhelp/GUID-9B3E3E08-8A56-47B7-90E3-D5ECC3EE1390/EN-US/GUID-AEDB0872-C5A1-4378-86D5-2239734B59E8.html)) |
| **Strava Relative Effort** | Load | Time in HR zones, weighted towards intensity. Tuned on 10k races. Swims use ride zones with max HR minus 12. Default max HR 220 − age | Shape only ([Strava Engineering](https://medium.com/strava-engineering/quantifying-effort-through-heart-rate-data-e6a0e3dd6a52)) |
| **WHOOP Strain** | Load | 0–21, logarithmic (21 is very hard to reach), from HR zones relative to your max, plus a muscular part | No ([WHOOP](https://whoop.com/thelocker/how-does-whoop-strain-work-101)) |
| **Polar Training Load Pro** | Load, three ways | Cardio load = TRIMP; muscle load = mechanical work in kJ (needs power); perceived load = RPE × time. Strain (7-day) against tolerance (28-day): detraining, maintaining, productive, overreaching | Method yes ([Polar white paper](https://www.polar.com/sites/default/files/static/science/white-papers/polar-training-load-pro-white-paper.pdf)) |
| **Daniels VDOT** | Rating (running) | A race time → an equivalent VO2 level; any distance compares through it. Already used in Goals | Yes |
| **Riegel** | Rating (running) | T₂ = T₁ × (D₂ ÷ D₁)^1.06 | Yes |
| **Critical speed** | Rating (running, swimming) | distance = CS × time + D′. Works for reps near the model's range; poor for 200 m reps ([Galbraith et al.](https://repository.uel.ac.uk/download/09099d790f36af8b20b9c6594f1f7a586fe47231128b90c6be92f2fa7fbc9382/1315060/Galbraith_Manuscript_Final.pdf)) | Yes |
| **WMA age grading** | Rating | Your time against the age/sex world standard, as a percentage | Yes (tables) |
| **Strava GAP / Minetti** | Pace adjustment | Energy cost of running on a slope, from Minetti's polynomial | Yes (Minetti) |
| **Epley / Brzycki / RTS** | Rating (lifting) | Estimated 1RM from weight × reps. RTS adds reps in reserve. This app: kg × (1 + (reps + RIR) ÷ 30), which is Epley with RIR | Yes |
| **DOTS / IPF GL** | Rating (lifting) | Total relative to bodyweight, for comparing lifters | Yes |
| **UTR** | Rating (tennis) | Expected share of games from the rating gap; your actual share against expected moves the rating. Last 30 matches in 12 months, recent ones weighted more ([UTR](https://support.universaltennis.com/en/support/solutions/articles/9000151894)) | Logic yes, constants no |
| **World Handicap System** | Rating (golf) | Differential = 113 ÷ slope × (score − rating). Already used | Yes |
| **HRV readiness** (Oura, WHOOP, Garmin HRV status) | Recovery | ln rMSSD, a 7-day rolling average against your own normal band. The smallest worthwhile change is often 0.5 SD. Staying inside the band is good, whether high or low ([AIS](https://www.ais.gov.au/__data/assets/pdf_file/0013/1130260/HRV-BPG_FINAL.pdf)) | Method yes |

### What the survey shows

- **"Relative to you" means load everywhere.** Apple, Garmin, Polar and Strava all compare recent load with your usual. None of them says "that was a good tennis match *for you*" or "that bench session was above your normal". The Field score does, and that's the moat.
- **Nobody publishes their real formula.** WHOOP, Garmin and Strava keep their constants secret. Being open (the README already explains the score) is a trust feature in this category, and worth keeping in a product. "Here's exactly how your score works" in the app is a differentiator.
- **Load numbers don't travel between sports.** Heart-rate load undercounts lifting and sprints, which is why Polar added muscle load and perceived load, and Apple asks lifters for effort. Session-RPE (which this app already uses first) is the only load measure that works for every sport. Keep it as the primary.
- **Ratings that work have three things:** a stable reference, a clear unit, and an honest way to handle opponents or conditions (UTR handles the opponent, WHS handles the course, GAP handles the hill). The Field score has the first two; conditions are where it's weakest.

---

## Part 2. Conclusions for the Field score

### 2.1 Early scores: widen by the uncertainty of your normal (reopens the decided "baseline from 8 to 3")

The brief decides to start scoring after 3 sessions, and proposes starting from a typical spread so early scores don't swing. I simulated it.

**Setup:** sessions vary randomly around a true normal. A new session is scored against the earlier ones the way `fieldscore.js` does now (median, MAD × 1.4826, floor 3%). If scoring were perfect, scores would have a spread (SD) of 15, and about 5% would land more than 30 from 100. The script is `tools/score-sim.py` (run `python tools/score-sim.py`); the numbers below come from 40,000 trials each.

When sessions truly vary by 4% (typical for running efficiency):

| Earlier sessions | Now: SD | Now: beyond ±30 | Typical spread added: SD | Widened + typical spread: SD | Widened + typical spread: beyond ±30 |
|---|---|---|---|---|---|
| 3 | 20.7 | 16.6% | 19.3 | **16.0** | **6.4%** |
| 5 | 19.1 | 12.9% | 18.5 | **16.4** | **7.3%** |
| 8 | 17.8 | 10.2% | 17.6 | **16.2** | **7.0%** |
| 15 | 16.9 | 8.3% | 16.8 | **16.0** | **6.6%** |

**What this shows:**
- At 3 sessions today, one score in six is wildly off (more than 30 from 100). That would feel random to a new user, right when first impressions form.
- Adding a typical spread alone (the brief's proposal) barely helps. The bigger problem is that the *centre* (your normal) is itself uncertain when it rests on a few sessions.
- **Widening** each score by that uncertainty fixes most of it. That means dividing by the spread × √(1 + 1.57 ÷ n), where 1.57 reflects how noisy a median is. Together with a typical spread, the result is close to ideal from session 3.
- **The typical spread has to suit the measure.** When sessions truly varied by 8% and the assumed spread was 4%, it made things slightly worse. With the right assumption (8%), it was near ideal again. So set the starting spread per measure (runs, swims, each lift, games won), and once the app has many users, learn it from the anonymised spreads of everyone's groups. Statisticians call this empirical Bayes.
- **Side finding:** for very consistent athletes (2% true spread), the 3% floor squeezes scores to an SD of about 11 now, and about 9–10 once widened, so a genuinely great day looks ordinary. Widening makes this matter more, so change both together. Consider lowering the endurance floor to 2%, or making the floor a share of the athlete's own long-run spread.

**Proposed formula** (n = earlier sessions, weighted by the fade; s = their MAD × 1.4826; σ₀ = the typical spread for this measure; k ≈ 4 = how many sessions the typical spread is worth):

```
spread² = (k·σ₀² + (n − 1)·s²) ÷ (k + n − 1)
spread  = max(spread, floor) × √(1 + 1.57 ÷ n)
Field score = 100 + 15 × (today − median) ÷ spread
```

The widening fades on its own as n grows, so the separate provisional (`~`) score could eventually go away. Keep showing `~` until about 8 sessions as an honesty signal.

### 2.2 Hypertrophy: score performance, not volume (reopens how HYP scores work)

Today a hypertrophy exercise is scored on hard-set volume (Σ kg × reps over sets with RIR ≤ 3). Two problems:
- **It rewards doing more.** One extra set raises the score. That's the opposite of the brand: *sophrosyne*, knowing what is enough.
- **The evidence doesn't back tonnage.** Reviews count hypertrophy volume in hard sets (sets close to failure). Gains seem largely independent of load, and returns flatten above about 12–20 weekly sets per muscle. Very high volume did not help trained athletes ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC8884877), [Schoenfeld 2017](https://pubmed.ncbi.nlm.nih.gov/28755103/)).

**Proposal:** score hypertrophy exercises on **rep strength**: the best estimated 1RM from sets in the 6–15 rep range at RIR ≤ 3. That's the same formula as strength, but compared only within its own rep range. More reps at the same weight raises the score; more sets doesn't. Show hard sets per muscle per week *separately*, as a range ("12–20, in proportion"), not as a score. That's a restraint feature.

### 2.3 Endurance: adjust for hills properly, and use drift for easy days

- The current hill adjustment adds 8 m per metre of ascent. That's a reasonable average, but it ignores descent, and steep climbs cost more per metre. When Garmin's full export (laps or records) is readable, use Minetti's energy-cost polynomial for grade-adjusted pace. Until then, keep 8 × ascent.
- The current efficiency (metres per minute ÷ beats above resting) is close to TrainingPeaks' *efficiency factor*. That's a good, well-known choice; say so in the explainer.
- **For intention:** for "aerobic base" and "long" runs, the right check is *aerobic decoupling*: how much heart rate drifts up against pace from the first half to the second. Under about 5% is "on intent". That needs laps, so it's another reason to read the full Garmin export.
- **Heat** raises heart rate and lowers efficiency. Later, weather at the activity's start time could explain bad days ("Hot: 31°C. Efficiency usually drops in heat.").

### 2.4 Speed: merging rep distances (implements the decided "merge speed groups")

The brief decides to convert every rep to one common speed level so 200s, 400s and 800s share a group.
- **Use Riegel or VDOT for reps from about 400 m up.** For a personal touch, fit the Riegel exponent from the athlete's own reps once there are enough (default 1.06).
- **Don't use critical speed for short reps.** The research shows CS/D′ predictions break down around 200 m ([Galbraith et al.](https://repository.uel.ac.uk/download/09099d790f36af8b20b9c6594f1f7a586fe47231128b90c6be92f2fa7fbc9382/1315060/Galbraith_Manuscript_Final.pdf)). Keep pure sprints (60–300 m) as their own group, or merge them with a steeper sprint exponent fitted per athlete.
- **Swims:** merge distances with critical swim speed (CSS) from the athlete's 400 m and 200 m times. It's simple and well known among swimmers.

### 2.5 Tennis and other matches: account for the opponent

Share of games won mostly measures who you played. UTR's insight is to compare your games against what was *expected* from the rating gap.
- **Light version (proposed):** an optional "opponent: weaker / even / stronger" chip on the log form. Expected share 40/50/60%; the score uses actual − expected.
- **Fuller version:** keep a private, Elo-style rating per regular opponent (by name, stored only for this user), updated from games won. After a few matches against the same person, the expected share is learned automatically.
- Golf: the WHS differential is already the right method. No change.

### 2.6 Load: keep effort × minutes, describe ratios honestly

- The app's load is effort × minutes, the same core as Apple and Foster. It's the only load measure that works for lifting, tennis and running alike. Keep it.
- Compare the last 7 days with the last 28 using **exponentially weighted** averages rather than plain sums. They respond more smoothly and avoid some of the ratio's known statistical problems.
- **Don't claim injury prediction.** The acute:chronic workload ratio's link to injury has been seriously challenged: Impellizzeri and colleagues argue it should be disregarded as an injury metric ([2021](https://iris.univr.it/retrieve/e34cfb98-e922-4c2f-aab5-18583ab7e31b/Impellizzeri_What%20Role%20Do%20Chronic%20Workloads%20Play_SportMed_2021.pdf), [2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7534938/)). The proposed load guard should *describe*: "This week is well above your usual. Hold." That fits the voice anyway.
- **Add Foster's monotony as a restraint feature.** A week where every day is the same medium effort (high monotony) is a known pattern before staleness. "Every day was medium. Make the easy days easy." That's the brief's "too much middle", with a measure behind it.

### 2.7 Recovery pillar (for the open question in the brief)

The research supports the brief's recommended mix:
- **Recovery sessions:** on intent or drifted, no number. "Easy kept easy" = heart rate stayed under the athlete's aerobic threshold for most of the session (default about 75% of max HR until it can be estimated).
- **Weekly Recovery** from the week's shape: rest after hard days, easy days easy, monotony and load in range.
- **When watch data exists:** ln rMSSD as a 7-day rolling average against a 60-day normal band (± 0.5 SD). *Inside the band is good, whether high or low* ([AIS guidance](https://www.ais.gov.au/__data/assets/pdf_file/0013/1130260/HRV-BPG_FINAL.pdf)). That matters for the voice: no "your HRV is low!" scare messages. Resting heart rate the same way.

### 2.8 Pillar scores

- **Pillar index** = the fading average of the Field scores of sessions that fed that pillar over about 28 days. Same scale, same meaning: 100 = your normal Strength.
- **Pillar balance** = planned against done, which the Routine page now shows in sessions. Proposed: count minutes once Recovery is scored weekly, since one 3-hour golf round and one 20-minute sprint session aren't the same amount of Skill and Speed.
- Don't add pillars together into one "fitness" number. They're different units, and adding them hides the balance the pillars exist to show.

---

## Part 3. Making it market-ready: aesthetic and seamless

### 3.1 The pitch

> **Anthology Ascent: excellence, in proportion.**
> Every session, in every sport, scored against your own normal, so 100 means an ordinary day for you. Five pillars show whether your training is balanced. No streaks, no feed, no noise.

Who it's for: serious amateurs who play more than one sport, or one sport plus the gym, and feel that Strava is a social network and Garmin is a spreadsheet. The closest competitors each own one corner: Strava (social, endurance), Garmin Connect and WHOOP (physiology), Strong and Hevy (lifting), TrainingPeaks (coach-led endurance). None of them owns *balanced, multi-sport self-improvement*.

### 3.2 Getting data in (the biggest blocker to launch)

This changed a lot in the last two years:
- **Garmin:** new applications to the Connect Developer Program were reportedly paused in 2026 while Garmin reworks it ([the5krunner](https://the5krunner.com/2026/09/14/garmin-developer-api-access-paused/), [Terra](https://tryterra.co/blog/garmin-connect-developer-program-pause)). Garmin hasn't confirmed a reopening date. Apply anyway when it reopens; access is free once approved ([Garmin](https://developer.garmin.com/gc-developer-program/program-faq)).
- **Strava:** since November 2024, apps may show a user's Strava data only to that user, and may not use it in AI models ([Strava](https://support.strava.com/hc/en-us/articles/31798729397773-API-Agreement-Update-How-Data-Appears-on-3rd-Party-Apps), [DC Rainmaker](https://dcrainmaker.com/2024/11/stravas-changes-to-kill-off-apps.html)). A further 2026 tightening has been reported by one outlet only. Showing a user's own data to that user is allowed, so Strava sync still fits this app, though Friends couldn't show Strava-sourced sessions to others. Any future AI coaching must not use Strava data.
- **Apple Health and Health Connect:** a web app can't read them. A native shell (Capacitor) can, with plugins that read workouts, heart rate, HRV and sleep on both iOS and Android ([Capacitor Health & Fitness](https://capacitorjs.com/docs/v8/apis/health-fitness), [Capgo](https://capgo.app/docs/plugins/health/)). Most watches (Apple, Garmin via its app's sync, Polar, Coros, WHOOP) can write into Apple Health or Health Connect. **One integration reaches nearly everyone.**

**Recommendation:** wrap the existing app in Capacitor (the code stays the same vanilla web app inside) and make Apple Health / Health Connect the main sync. Keep CSV import, and add **.FIT file import** (Garmin's "Export Original", and the full-export archive), which gives laps, sets and per-second heart rate with no API approval needed. Strava sync can come later, through a small Cloud Function.

### 3.3 Seamless: remove every tap that isn't a decision

1. **Onboarding in three questions:** your sports, your rough week, your goal. That creates a starting Routine and pillar shape, and connects Health. No forms about resting heart rate: read it from Health, or estimate it from the first sessions.
2. **Sessions arrive by themselves** (Health sync), get an intention guessed from the data, tick off the Routine, and land in a small **"to finish" inbox** only when something is missing ("Tennis: games?"). The brief already decides this; it's the core of seamless.
3. **One tap to log a planned session.** Done with the Routine page.
4. **Live workout** (decided): from a Routine workout, with a rest timer, prefilled sets, and a live exercise score. Keep the screen on, save offline.
5. **Undo instead of confirm.** The app currently uses "Tap again to delete"; a toast with *Undo* is faster and safer.
6. **Instant first paint.** Show cached data immediately and sync behind it (Firestore's offline cache already allows this).
7. **One weekly summary** instead of notifications (decided). Make it the best screen in the app: the week's inscription.

### 3.4 Aesthetic: from field notebook to engraved plate

The brief sets the direction (ancient + technical). Concrete steps, in order of impact:
1. **Fix contrast first.** The muted grey `#9DA499` on the green `#536245` is **2.56:1**, and it's used for every 11 px label. WCAG AA needs 4.5:1 for small text. Amber on green is 3.84:1, which only passes for large text. The brief's bone paper is far better: near-black on bone is **10.3:1** and olive on bone 6.0:1.
2. **Make bone paper the main theme**, with the green as a dark mode. The paper-and-ink look sits more naturally on light paper, and it photographs better for share cards.
3. **Type:** the proposed pairing (Cormorant Garamond or Instrument Serif for headings and the big number, a clean sans for reading, monospace for labels) with **tabular figures** for every number so scores don't jiggle as they change. Raise labels from 11 px to at least 12 px.
4. **Motion with restraint:** lines draw in like ink (about 250 ms, ease-out), numbers count up once, no bounce. Respect "reduce motion". The camp marker on the mountain moves when a session lands.
5. **Haptics** (native shell): one light tick when a set is logged or a Routine workout ticks off; nothing else.
6. **Share cards:** a weekly "inscription", the five columns plus the Field index, engraved style, sized for stories. Shared images are a main way apps in this category spread (Strava's activity maps are the obvious example), and a card spreads the brand without a social feed.
7. **Widgets:** a home-screen widget with the Field index and the five columns; a lock-screen widget with today's planned workout. Later, an Apple Watch complication.
8. **The emblem and icon:** commission the original ibex-and-peak emblem (the brief notes the reference crest belongs to another brand). Carved limestone app icon. It's the first thing people see in the store.

### 3.5 Trust, legal and running costs

- **Privacy:** health data is sensitive. Write a clear privacy policy and an in-app **export everything** and **delete my account**. In the US, the FTC's Health Breach Notification Rule covers health apps outside HIPAA; in the EU and UK, GDPR treats health data as a special category needing explicit consent. The App Store's privacy label has to match.
- **Openness as a feature:** a "How your score works" page in the app, written in plain words.
- **Firebase:** the free Spark plan won't carry real users or Cloud Functions; move to Blaze (pay as you go) and set a budget alert. The Firestore rules already restrict each user to their own data; add tests for them before launch.
- **Price:** no ads (they clash with restraint). Free: logging, Routine, Field score. Paid, about $5 a month or $40 a year: pillars over time, Health sync history, full Garmin import, share cards, Friends. An annual plan suits training seasons.

### 3.6 A sensible order of work

1. **Scoring fixes (small, high value):** the widened early scores (2.1), the hypertrophy change (2.2), and the speed merge (2.4).
2. **Look:** contrast fix, then the v2 rebuild in bone paper, from the mockup critique the brief already plans.
3. **Seamless core:** the "to finish" inbox, intention guessing on import, undo.
4. **Native shell:** Capacitor, Apple Health and Health Connect sync, haptics, widgets.
5. **Data depth:** .FIT import, laps, decoupling, HRV for Recovery.
6. **Launch:** privacy, export and delete, the pricing paywall, share cards, App Store and Play listings, then a small paid beta with athletes who play several sports.
7. **Later:** Friends (compare on the 100 scale, cairns), Strava sync, opponent ratings, weather.

---

## Open questions for the owner

- Hypertrophy scoring (2.2) is settled: one blended strength score (see `DESIGN-BRIEF.md`, Field score changes).
- Should the provisional `~` score be retired once early scores are widened (2.1), or kept until about 8 sessions as an honesty signal?
- Light bone paper as the default, with green as the dark mode?
- Native app (Capacitor) before or after the v2 visual rebuild?
- Free and paid split, and price.
