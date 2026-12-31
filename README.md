# Anthology Ascent

> Planning v2? Start with [DESIGN-BRIEF.md](DESIGN-BRIEF.md): the decisions and open questions for the redesign. [RESEARCH.md](RESEARCH.md) compares how other apps score workouts and proposes fixes and a launch plan.

Every sport, one field. A multi-sport training log that scores each session against your own normal, so 100 means an ordinary day for you in any sport. It's a static web app for GitHub Pages, with Firebase for sign-in and data.

**This version (v1):**
- Home: Field score, trend, sessions, load, the goal mountain, the Field score distribution, the 12-week burst, sport mix and recent sessions.
- Logging for every sport: lift sets (weight × reps × reps in reserve), accessory checklist, recovery tag, tennis games, golf score, performance rating and effort.
- Garmin import from the Activities CSV.
- Goals for runs and lifts, with camps up the mountain.
- Sessions list with filters and a detail sheet for each session.
- Profile: heart rate, fade period, units and weekly target.
- Routine: premade workouts with their targets, placed on a repeating week. Logging one fills in the form, the week ticks itself off, and the five pillars show planned against done.
- Friends is a placeholder.

## Try it locally

ES modules don't load from `file://`, so run a small local server from this folder:

```powershell
python serve.py
```

Then open http://localhost:8080. `serve.py` turns caching off, so edits show up on every reload.

Until you add a Firebase config, the app runs in **demo mode**: no sign-in, 12 weeks of sample sessions, and data saved only in that browser. *Profile → Reset demo* puts the samples back.

## Field score

Each session gets a score on an IQ-style scale: `100 + 15 × z`, capped at 55–145. 100 is your normal for that kind of session, 115 is one spread better, 85 one spread worse. The model is in `js/fieldscore.js`.

**Separate distributions.** A session is only compared with sessions of the same mode, and inside a mode with the same exercise, sport or distance:

| Mode | Tag | Raw measure | Compared within |
|---|---|---|---|
| Strength | STR | Estimated 1RM, `kg × (1 + (reps + RIR) / 30)`: the best main set and the sum over hard main sets (RIR ≤ 3), weighted by the effort scale | Exercise |
| Endurance | END | `(metres + 8 × ascent) / minutes / (avg HR − resting HR)`. Without HR: VDOT for runs, speed otherwise. Swims: metres per minute moving | Sport |
| Speed | SPD | Reps over the distance you did most. Speed work: fastest rep and average, weighted by the effort scale. Repeats, VO2 and threshold reps: average speed × reps^0.06. Without reps, Garmin's best pace | Sport and rep distance |
| Sport | SPT | Tennis: share of games won. Golf: score differential `113 / slope × (score − rating)`, lower is better. Others: your 1–10 performance rating | Sport |

Lifting never uses heart rate.

**One strength score.** Peak and volume are each compared with your normal for the exercise, then blended 70/30, at any rep range. Volume can move an exercise by 5 points at most, up or down, so extra sets can't stand in for getting stronger. Bodyweight exercises use reps + RIR in place of the estimated 1RM.

**Intention.** Change what a past session was for from its page. For lifts this doesn't change the score, unless it's recovery; for cardio it can switch endurance and speed.

**Reps.** Swims, sprints, runs and rides can be logged rep by rep, in metres or yards, with the same types as lift sets (warm-up, main, finisher, cool-down). They live in the session's `laps`; `js/reps.js` picks the rep that's scored. A blank distance is added up from the reps.

**Lift sessions.** Each exercise gets its own score. The session score averages the exercises' z, weighted by hard sets, and compares that average with your past lift sessions. The average is scaled by the square root of the number of exercises, so a 2-exercise day and a 5-exercise day are on the same footing. Exercises you tick as **accessories** are shown but not counted.

**The effort scale** (`js/scale.js`). Aerobic share = effort time ÷ (effort time + 75 s), averaged over the main sets or reps; the rest is anaerobic. Lifts count 4 s a rep. Short rest between reps carries over (half recovered every 60 s). Steady sessions use the whole session's time; sports stay off the scale. It weights the two halves of a score (anaerobic share × best effort + aerobic share × sustained; lift volume moves it 5 points at most), splits lift and rep minutes between Strength and Endurance in the training mix, and decides which past sessions count most: a bell curve, 89% at 5 points apart, 50% at 12, never under 10%. A score stays provisional until 4 of at least 8 earlier sessions are within 12 points. All of these are starting values.

**Supporting work.** Warm-ups, drills, finishers, cool-downs, accessories and recovery never change a score. They're listed under "Supported it" and added up over 7 days.

**Muscle index** (`js/strength.js`). One number for each muscle, and one for the heart, where 100 is average for someone who trains regularly; the Body page shows them. Every lift, hold, jump and sprint is put on one scale (33 beginner, 67 novice, 100 average, 133 advanced, 167 elite) for your bodyweight, against marks that are this app's own judgment. A result counts in full for 4 weeks, then fades toward 70%; doing the same thing up to six times makes it count for more; helpers get less than main muscles. The best result sets a muscle's index and each other one closes a little of the gap to elite, so more kinds of work only ever raise it. Cardio feeds the heart and nothing else. Upkeep, the second number, is recent strength work: 100 is about 10 hard sets a week, or 150 minutes for the heart. It needs `bodyKg` and `standards` (men's or women's) in the profile. Sprints under 100 m (40 m swimming) can't be timed fairly by hand and bike sprints have no mark, so they only count toward upkeep.

**Muscles** (`js/muscles.js`). Every session gives hard-set credits: 1 to an exercise's main muscles, ½ to helpers (from lifting research); credits for running, swimming, cycling and sport are estimates. Exercises the app doesn't know can be given their muscles once; they're kept in the profile as `muscles`.

**Set types.** Tap a set's number to mark it warm-up, main, drill, finisher or cool-down. Only main sets are scored; the others are kept in the session but stay out of the Field score. Sets with no mark are main sets, so older sessions score as before.

**Recovery sessions** (walks and anything you tag) count toward load but are never scored and stay out of every baseline.

**Your normal fades.** The baseline is a weighted median of earlier sessions, with spread from the weighted MAD × 1.4826. Each session's weight halves every *fade period*: 12 weeks by default, set in Profile (3–16 weeks). As your fitness changes, your normal moves with it and re-centres on 100, so the live shift is always visible. A change to the fade period applies from that day on, and past scores stay as they were.

**Calibrating.** A group needs 8 earlier sessions before its scores are live. Before that the app shows a provisional `~` score, compared with the other sessions in the group.

Minimum spreads stop tiny differences from looking huge: 3% for endurance, swim and speed, 2% for VDOT, 4% for peak strength (and at least 1 rep for bodyweight), 8% for volume, 0.08 for games won, 3 strokes for golf, 1 point for ratings, 0.5 for lift sessions.

### Load

`Load = effort (1–10) × minutes`. Effort comes from, in order:
1. Your effort rating (RPE).
2. Garmin Body Battery drain per hour ÷ 2.2.
3. Heart rate reserve: `1 + 9 × (HRR − 0.3) / 0.6`.

The Load tile compares this week with your average over the last 4 weeks.

## Routine

*Menu → Routine.* Write the workouts you do once: sport, intention (what it's for), planned time and the targets: sets × reps × RIR at a weight for lifts, a distance for steady cardio, or each rep with an aim time for speed work. There's no weekly plan; it's your library, grouped by kind (Endurance, Strength, Technique, Accessory).

- **Start** (the red +) lists your workouts. Tap one and choose **Start live** (clock, steps, sets with a rest timer) or **Just log it** (the log form with its targets filled in, so you only change what was different).
- The Saved screen compares the session with the last time you did that workout.
- Every set you plan is there when you start. Leave its reps blank to use last time's. If you add sets, change their type or reorder exercises during a workout, the Saved screen offers to keep that in the routine.
- Drag the dotted handle to reorder exercises, here or during a live workout.

## Goals and the mountain

A goal has a starting point (base camp), a target (summit) and three camps between, placed on the Matterhorn.

Only results you log count, from the day the goal is set, and nothing is estimated: the summit is reached only when you log it. *Log an attempt* on the goal opens the log form set up for it.

- **Time over a distance**: run, sprint, swim, bike, hike or walk; a preset (Mile, 5K, 100 yd, 1650 yd, 40 km…) or a custom distance in m, yd, km or mi. A time counts when its distance matches the goal's: a whole session (its elapsed time; within 3% for GPS sports, 1% for swims and sprints), a best rep, or a live-session lap. Runs of 1500 m and up also list Jack Daniels' training paces from your best logged time; other time goals list even splits for each camp.
- **Heavier lift**: an exercise and target weight. Progress is the heaviest weight you've actually lifted for at least one rep.
- **More reps**: an exercise and a rep target for one set, such as 20 pull-ups.
- **Further jump or throw**: an exercise and a distance, such as an 8 ft broad jump.
- **Longer hold**: an exercise and a time, such as a 2:00 plank.

**What training suggests.** Each goal also shows an estimate from the last 8 weeks, as a range. It never counts as progress. The model is in `js/estimate.js`.
- Lifts: a single from weight, reps and RIR, between the Brzycki and Epley formulas (355 lb × 6 at RIR 0 suggests 410–425 lb). Only main sets of 12 reps or fewer, counting RIR.
- Similar lifts (Romanian deadlift for a deadlift goal) are converted by your own ratio if you've trained both within three weeks of each other at least 3 times in the last year, otherwise by a typical one, marked rough. When you've done the goal lift too, it leads, and a similar one that points higher nudges the estimate up: a third of the way by your own ratio, a sixth by a typical one, 5% at most.
- Times: other distances converted with Riegel's formula. Hard efforts come first (a race, threshold or interval intention, effort 8+, or average heart rate at 85% of max). With only easy sessions it gives no verdict.

## Import from Garmin

*Menu → Import from Garmin.*
1. On connect.garmin.com open *Activities → All Activities*.
2. Click *Export CSV* (top right). It exports what's loaded on the page, so scroll down first to load older activities.
3. Choose that file in the app and set the distance unit to match your Garmin setting.

The file is read in your browser. Activities already imported are skipped, so you can import again later. Walks come in as recovery. Lifts need their sets added, and tennis its games, before they can be scored: open the session and tap *Edit*.

For everything Garmin has (laps, sets, sleep), request the full export at garmin.com → *Account → Data Management → Export Your Data*. Reading that archive is planned.

## Garmin sync

New activities from your Garmin arrive in the app about every 30 minutes, straight from Garmin Connect. A small script in `tools/garmin` does it, run by GitHub Actions (`.github/workflows/garmin-sync.yml`), using Garmin's free [Personal API](https://developer.garmin.com/gc-developer-program/personal/). It needs no paid plan anywhere and no server. Your keys stay in GitHub's encrypted secrets; the app never sees them.

(Strava was the first plan, but since June 2026 Strava's API needs a paid subscription, so the app uses Garmin's own API instead.)

One-time setup, about 10 minutes, easiest on a computer:

1. **Garmin key.** In Garmin Connect on the web, open [Personal API Key](https://connect.garmin.com/app/settings/personalApiToken), choose *Create Key*, accept the terms and pick how long it lasts (up to a year). Copy it straight away: Garmin shows it only once.
2. **Firebase key.** In the Firebase console open *Project settings → Service accounts* and click *Generate new private key*. A `.json` file downloads. It can read and write your whole database, so treat it like a password.
3. **GitHub secrets.** In this repository open *Settings → Secrets and variables → Actions* and add two repository secrets:
   - `GARMIN_API_KEY`: the Garmin key
   - `FIREBASE_SERVICE_ACCOUNT`: the whole contents of the `.json` file

   Then delete the `.json` file from your computer. Never commit it (`.gitignore` blocks the usual names).
4. **Rules.** Publish the current `firestore.rules` in Firestore's *Rules* tab (it adds the Garmin sync status and keeps the job's own data unreadable).
5. **Link.** In the app: *Menu → Garmin sync → Link this account*. The first sync runs within half an hour; to start it now, tap *Open GitHub* and press **Run workflow**.

How it behaves:
- The first sync brings in the last 60 days. Sessions already in the app (same start time and sport, say from a Garmin CSV) are skipped, and one you delete isn't brought back.
- Swims bring SWOLF, pool length and strokes per length; every session with heart rate brings minutes in each heart-rate zone.
- Garmin keeps only totals for strength exercises (sets, reps, heaviest weight), not each set. They go in the session's notes, and the sets stay yours to add, so nothing is guessed. Tennis comes in without games. Walks, yoga and pilates come in as recovery.
- One key reads one person's Garmin data, so only one account in the app can be linked.
- *Sync now on GitHub* runs it straight away. *Unlink* stops it at once; sessions already imported stay.
- **The key expires** after the time you chose. Garmin emails you about a week before: make a new key and replace the `GARMIN_API_KEY` secret. Until then the app's Garmin card shows what's wrong.
- The repository is public, so the job's logs are too: they show counts only.
- GitHub pauses scheduled jobs after 60 days with no commits to the repository. If syncing stops, open the Actions tab and re-enable *Garmin sync*.

## Set up Firebase (about 10 minutes)

1. **Create a project.** Go to https://console.firebase.google.com, click *Add project*, and name it (for example `anthology-ascent`). Google Analytics is optional.
2. **Register a web app.** In *Project settings → General → Your apps*, click the web icon `</>`, name it, and skip Firebase Hosting. Copy the `firebaseConfig` values into `js/firebase-config.js`. These values are public by design; your data is protected by the rules in step 6.
3. **Turn on Google sign-in.** *Build → Authentication → Get started → Sign-in method → Google → Enable*, pick a support email, and save.
4. **Authorize your domain.** *Authentication → Settings → Authorized domains → Add domain* and add `YOUR-GITHUB-USERNAME.github.io`. (`localhost` is already there.)
5. **Create the database.** *Build → Firestore Database → Create database*, choose a location near you, and start in **production mode**.
6. **Add the security rules.** In Firestore's *Rules* tab, replace everything with the contents of `firestore.rules` and click *Publish*. Each person can then only read and write their own data.

## Put it on GitHub Pages

1. Create a new repository on GitHub (for example `anthology-ascent`).
2. Push this folder to it.
3. In the repo, go to *Settings → Pages*, set *Source* to *Deploy from a branch*, pick `main` and `/ (root)`, and save.
4. After a minute it's live at `https://YOUR-GITHUB-USERNAME.github.io/anthology-ascent/`.

On your phone, open that link and choose *Add to Home Screen* so it opens like an app.

When you deploy changes, bump `VERSION` in `sw.js` so installed copies pick up the new files.

## Files

| File | What it does |
|---|---|
| `index.html` | Page shell: welcome, header and menu, view, log button, sheet |
| `css/style.css` | The look, with a day and a night theme chosen in the side menu |
| `js/app.js` | Pages (current period, history, start, goals, body, routine, settings), the menu, and the log, goal, detail, import and Garmin sync pieces |
| `js/live.js` | Live sessions: run, lift and sport screens, finish and saved |
| `js/goals.js` | Goal progress for time, lift, reps, jump and hold goals |
| `js/charts.js`, `js/stats.js` | Charts and the statistics behind them |
| `js/icons.js`, `js/fmt.js` | Icons; units and formatting |
| `js/fieldscore.js` | Field score model, load, weekly summaries |
| `js/scale.js` | The anaerobic to aerobic effort scale |
| `js/measure.js` | What a set is counted in: reps, time (holds, carries) or distance (jumps, throws) |
| `js/journal.js` | Loads a typed-up journal (a JSON file, or a link that carries it) and fills in sessions Garmin already brought in |
| `js/muscles.js` | Muscle credits across sports |
| `js/workings.js` | How a score was worked out, and what moved it |
| `js/climb.js` | VDOT, training paces, race-time predictions |
| `js/routine.js` | Intentions and the three kinds of training |
| `js/garmin.js` | Garmin Activities CSV reader |
| `js/sports.js` | Sports, their kinds and outcome types, mode tags |
| `js/store.js` | Data: Firebase, or demo mode in localStorage |
| `js/firebase-config.js` | Your Firebase keys (public by design) |
| `firestore.rules` | Database security rules |
| `tools/garmin`, `.github/workflows/garmin-sync.yml` | Garmin sync job |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline support and home-screen install |
| `serve.py` | Local dev server with caching off |

## Roadmap

1. ~~Base app~~
2. ~~Field score v2 (per-mode z-scores, fading baseline)~~
3. ~~Lifting: sets, reps, RIR, accessories, est. 1RM~~
4. ~~Garmin CSV import~~
5. ~~Routine page: planned week, templates~~
6. Friends: share scores, compare on the same 100 scale
7. Garmin full export: laps, per-set data, swim lengths
8. ~~Automatic Garmin sync (Garmin's Personal API, via GitHub Actions)~~
9. Swim goals (CSS pace)
