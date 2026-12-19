# Anthology Ascent

Multi-sport training log. Static web app (vanilla ES modules, no build step) on GitHub Pages, with Firebase Auth (Google) and Firestore.

- **Live:** https://lwarner2047.github.io/anthology-ascent/
- **How v1 works** (Field score model, Garmin import, goals, setup): `README.md`
- **Research** (how other apps normalise workouts, proposed Field score fixes with a simulation in `tools/score-sim.py`, and a market-readiness plan): `RESEARCH.md`. A gallery of sixteen statistical chart ideas: `research/field-plates.html`; the Terrain plate as a 3-D model, relief map and elevation profiles: `research/field-relief.html`. All proposals; nothing in either is decided.
- **Plans for v2** (brand, five pillars, intention, navigation, open questions): `DESIGN-BRIEF.md`. Read it before any design or feature work. It separates what the owner **decided** from what was only **proposed**; don't treat proposals as settled, and ask about **open** items.

## Working here

- **Run locally:** `python serve.py`, then http://localhost:8080. Without a Firebase config the app runs in demo mode with sample data; this repo has the real config, so it shows Google sign-in.
- **Deploy:** commit and push to `main`; Pages rebuilds in about a minute. Bump `VERSION` in `sw.js` on every deploy so installed copies update.
- **Git and GitHub CLI** were installed with winget. Shells opened before that may not have them on PATH: they live in `C:\Program Files\Git\cmd` and `C:\Program Files\GitHub CLI`.
- **Commits** use the GitHub no-reply address set in this repo's local git config, to keep the owner's personal email out of the public history. Keep it that way.
- **Firebase:** project `anthology-ascent` (free Spark plan). `js/firebase-config.js` is public by design; `firestore.rules` protects the data. If you change what's stored, update and republish the rules in the Firebase console.
- **Garmin sync:** `tools/garmin/sync.mjs`, run every 30 minutes by `.github/workflows/garmin-sync.yml` with two GitHub secrets, `GARMIN_API_KEY` (Garmin's free Personal API) and `FIREBASE_SERVICE_ACCOUNT` (setup in `README.md` → Garmin sync). Strava was dropped: its API needs a paid subscription since June 2026. The repo is public, so its logs are too: keep them to counts. The job's token and imported ids live in `garminSync/{uid}`, which the rules close to every app.
- **Private data:** Garmin exports and other personal files (`*.csv`, `*.zip`, `*.fit`) are git-ignored. Never commit or upload them.

## Design

- The owner likes to brainstorm before building. When they say "brainstorm", don't change code until they say to.
- The **Impeccable** design skill is installed. Use its guides (critique, audit, typeset, polish and so on) with `DESIGN-BRIEF.md` as the brand direction, so it refines this look instead of replacing it. Don't run its downloaded engine program or let it install hooks or shortcuts unless the owner asks.
- Settled taste from v1: thin lines rather than dot plots for distributions, small dots rather than bulky markers, no diagonal hatching.
