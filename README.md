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
| Strength | STR | Estimated 1RM, `kg × (1 + (reps + RIR) / 30)`, best set (when median reps ≤ 5) | Exercise |
| Hypertrophy | HYP | Hard-set volume, Σ kg × reps over sets with RIR ≤ 3 | Exercise |
| Endurance | END | `(metres + 8 × ascent) / minutes / (avg HR − resting HR)`. Without HR: VDOT for runs, speed otherwise. Swims: metres per minute moving | Sport |
| Speed | SPD | Best rep speed (`repM / repSec`), or Garmin's best pace | Sport and rep distance |
| Sport | SPT | Tennis: share of games won. Golf: score differential `113 / slope × (score − rating)`, lower is better. Others: your 1–10 performance rating | Sport |

Lifting never uses heart rate.

**Lift sessions.** Each exercise gets its own score. The session score averages the exercises' z, weighted by hard sets, and compares that average with your past lift sessions. The average is scaled by the square root of the number of exercises, so a 2-exercise day and a 5-exercise day are on the same footing. Exercises you tick as **accessories** are shown but not counted.

**Recovery sessions** (walks and anything you tag) count toward load but are never scored and stay out of every baseline.

**Your normal fades.** The baseline is a weighted median of earlier sessions, with spread from the weighted MAD × 1.4826. Each session's weight halves every *fade period*: 12 weeks by default, set in Profile (3–16 weeks). As your fitness changes, your normal moves with it and re-centres on 100, so the live shift is always visible. A change to the fade period applies from that day on, and past scores stay as they were.

**Calibrating.** A group needs 8 earlier sessions before its scores are live. Before that the app shows a provisional `~` score, compared with the other sessions in the group.

Minimum spreads stop tiny differences from looking huge: 3% for endurance, swim and speed, 2% for VDOT, 4% for strength, 8% for volume, 0.08 for games won, 3 strokes for golf, 1 point for ratings, 0.5 for lift sessions.

### Load

`Load = effort (1–10) × minutes`. Effort comes from, in order:
1. Your effort rating (RPE).
2. Garmin Body Battery drain per hour ÷ 2.2.
3. Heart rate reserve: `1 + 9 × (HRR − 0.3) / 0.6`.

The Load tile compares this week with your average over the last 4 weeks.

## Routine

*Menu → Routine.* Write your regular workouts once: sport, intention (what it's for), days of the week, planned time, and the targets: sets × reps × RIR at a weight for lifts, a distance for steady cardio, or reps with an aim time for speed work. Free-text targets and notes are shown when you log it.

- **Logging from a workout** fills in the log form with its targets, so you only change what was different. The log form also offers your routine as chips at the top, today's first.
- **The week ticks itself off.** A session on a planned day ticks that workout: first one logged from it, otherwise any session of the same sport, including Garmin imports. Sessions you didn't plan are listed as extras. Days with nothing planned are rest days.
- **Pillars, planned and done.** Each intention feeds one of the five pillars (Strength, Endurance, Speed, Skill, Recovery); sessions without one are placed by how they were scored. A rest day counts as one Recovery. Counts are sessions.
- A workout joins the plan from the day it's written, so a new one doesn't mark past weeks as missed. Changing its days does change past weeks.

Every session can also carry an intention now (in the log form), which is shown on its detail sheet. It doesn't change the score yet.

## Goals and the mountain

A goal has a starting point (base camp), a target (summit) and three camps between.

- **Run goals**: a distance and target time. Your current level is your best recent run converted with Jack Daniels' VDOT. The page lists training paces (Easy, Steady, Threshold, Interval, Repetition) now and at the summit.
- **Lift goals**: an exercise and target weight. Your current level is your best estimated 1RM for that exercise.

The mountain is drawn fresh for each goal, with your route switchbacking up and a small amber dot where you are.

## Import from Garmin

*Menu → Import from Garmin.*
1. On connect.garmin.com open *Activities → All Activities*.
2. Click *Export CSV* (top right). It exports what's loaded on the page, so scroll down first to load older activities.
3. Choose that file in the app and set the distance unit to match your Garmin setting.

The file is read in your browser. Activities already imported are skipped, so you can import again later. Walks come in as recovery. Lifts need their sets added, and tennis its games, before they can be scored: open the session and tap *Edit*.

For everything Garmin has (laps, sets, sleep), request the full export at garmin.com → *Account → Data Management → Export Your Data*. Reading that archive is planned.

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
| `css/style.css` | Field-notebook look on green |
| `js/app.js` | Pages (home, sessions, goals, routine, friends, profile), charts, and the log, goal, detail and import sheets |
| `js/fieldscore.js` | Field score model, load, weekly summaries |
| `js/terrain.js` | Procedural mountain drawing |
| `js/climb.js` | VDOT, training paces, race-time predictions |
| `js/routine.js` | Pillars, intentions, matching a planned week to what was done |
| `js/garmin.js` | Garmin Activities CSV reader |
| `js/sports.js` | Sports, their kinds and outcome types, mode tags |
| `js/store.js` | Data: Firebase, or demo mode in localStorage |
| `js/firebase-config.js` | Your Firebase keys (public by design) |
| `firestore.rules` | Database security rules |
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
8. Strava sync (needs a Cloud Function)
9. Swim goals (CSS pace)
