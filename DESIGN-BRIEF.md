# Anthology Ascent: design brief for v2

Decisions and open questions from the v2 brainstorm (December 2026). Read this with `README.md`, which describes how v1 works today. Nothing here is built yet: it's the plan for the next version.

Status key: **Decided** (the owner chose it), **Proposed** (suggested, not yet confirmed), **Open** (still to decide).

## Who it's for

Busy people who take their training very seriously, as part of a well-rounded, restrained life. The image is a Greek god or a rugged mountain climber who still lives with discipline and moderation. **Decided.**

- **Tagline (decided):** "Excellence, in proportion." with "Train seriously. Live well." underneath.
- **Ideas behind it:** *askesis* (Greek for athletic training, the root of "ascetic", and an echo of *Ascent*), *arete* (excellence), *sophrosyne* (restraint, knowing what is enough), *kalokagathia* (the well-rounded ideal).

## Look and feel

- **Ancient + technical (decided).** Heraldic copperplate engravings overlaid with technical drafting marks: hairline construction circles, wireframe globe, plus-sign crosshair marks at corners, tick marks. Real materials: paper grain, linen texture on photos, carved limestone for the emblem and app icon. Quiet, golden-hour photography. Lots of empty space.
- **Keep from v1:** the green field-notebook base, thin lines instead of dot plots for distributions, small dots instead of bulky markers, no diagonal hatching.
- **Mount Olympus (decided):** blend the mountain theme with Olympus. *Proposed:* camps named after the real route (Prionia trailhead, the refuge, Plateau of the Muses, Skala, Mytikas summit), a laurel at the summit instead of a flag, cloud below the top.
- **Emblem (proposed):** two rearing ibex flanking a mountain peak, inside a wireframe globe, laurel at the base, crosshair corners. Must be original; the reference images used a crest that belongs to another brand.
- **Classical touches (proposed):** serif inscription-style headings, a thin Greek key divider, Roman numerals for camps and weeks, a laurel mark for personal records. Mythology (Hermes for speed records, Heracles for strength, Athena for skill) only in small badges, never as a theme park.
- **Type (proposed):** classical serif for headings and the big number (e.g. Cormorant Garamond or Instrument Serif), clean sans for body (Inter Tight or Hanken Grotesk), monospace for small labels (Courier Prime or IBM Plex Mono).
- **Colour (proposed):** olive about #4A4B32, bone #D8D3BF, near-black #25251C, stone tan; dry grass #FFB94A as the one sparing accent.
- **Voice (proposed):** short and calm. No exclamation marks or emoji. "Logged." "Rest. Part of the work." "Held back. Well done." "Hold. The mountain will be there."

## Navigation

- **Bottom bar (decided):** Home and Goals on the left, a raised round **Log** button in the middle, Sessions, History and Friends on the right.
- **Open:** that's 2 + 3, and Sessions and History overlap. Option A (recommended): merge them into one History tab with list and trends views: Home · Goals · LOG · History · Friends. Option B: keep Sessions, fold History's charts into Home and Goals, and move Profile to an avatar in the top corner.
- **Sessions are grouped by month (done in v1).**

## Home

- **Decided:** the first thing on opening is a summary of your current Field index and your recent workouts.
- **Open:** which number is the headline. Recommended: rolling average of scored sessions over the last 7 days (never blank after a rest week). Alternatives: last session, or a fading 28-day average.
- **Proposed:** under the number, a small dotted trend line, then the five pillars, then recent sessions. The big mountain and the burst move to Goals and History so Home loads instantly.
- **Proposed:** a "Notable this week" row (new records, best session, camp reached).

## Five pillars

**Decided:** Strength · Endurance · Speed · Skill · Recovery.

| Pillar | Fed by |
|---|---|
| Strength | Max strength, hypertrophy, power |
| Endurance | Aerobic base, long, threshold, aerobic swims |
| Speed | VO2 intervals, middle-distance repeats, sprints, races |
| Skill | Tennis, golf, soccer and other matches or practice, technique days |
| Recovery | Rest days, recovery sessions, easy days kept easy |

**Proposed visual:** five Doric columns side by side like a temple front. Height = that pillar's recent Field score; width or shading = time spent. Even columns mean well-rounded. Replaces the 12-week burst.

## Intention

**Decided:** every session answers an intention question.

- **Before** a live workout; **after** an import, with a guess pre-filled from the data (equal laps suggest repeats, one long steady effort suggests aerobic base).
- **Proposed choices:**
  - Run: Recovery, Aerobic base, Long, Threshold, VO2 intervals, Middle-distance repeats, Speed, Race / time trial
  - Lift: Max strength, Hypertrophy, Power, Technique / deload
  - Swim: Aerobic, Threshold, Sprint
  - Sport: Match, Practice
- **Proposed:** the intention decides what the score measures and which pillar it feeds (threshold = faster at the same heart rate; easy = staying easy). Each session gets **on intent ✓** or **drifted**.
- **Proposed:** a week-balance card (about 80% easy / 20% hard for endurance), saying "too much middle" when it drifts.

## Recovery scoring

**Open:** the owner is unsure. Options discussed:
1. Score the session on discipline (stayed easy). Really yes/no.
2. Score bounce-back: next-morning resting heart rate, Body Battery or sleep against your normal. Needs watch data.
3. Score the week: rest after hard days, easy kept easy, load in a safe range. Weekly only.

**Recommended mix:** recovery sessions get only on intent ✓ / drifted, no number (so nobody pushes a recovery day). The Recovery pillar is scored weekly from option 3, plus option 2 when watch data exists.

## Field score changes

- **Baseline from 8 sessions to 3 (decided).** *Proposed method:* start each group's spread from a typical value for that kind of session (e.g. runs vary about 4%) and blend in the real spread as data arrives, so scores at 3 sessions don't swing wildly. Fully personal by about 10 sessions.
- **Merge speed groups (decided).** Convert every rep to one common speed level so 200s, 400s and 800s share a group. Same idea for swims of different distances.
- **Keep:** per-mode 100 + 15·z scores, fading baseline (default 12 weeks), lifting independent of heart rate, accessories and recovery excluded from session scores.

## Logging

- **Make missing info obvious (decided).** *Proposed:* an amber "needs games" / "add sets" marker on sessions; a "2 sessions to finish" card on Home that opens only the missing field; go straight to that list after a Garmin import.
- **Live workout (decided):** a timer, logging sets as you go.
  - *Proposed for lifting:* prefill from last time, auto rest timer after each set, exercise score updating live ("Bench 108 so far").
  - *Proposed for runs and intervals:* stopwatch with a tap at the end of each rep. Tennis: game counter. Golf: strokes per hole.
  - *Proposed:* the screen stays on, and the workout keeps saving with no signal.

## Restraint as features (proposed)

- No streaks. Show consistency over 12 weeks, with rest days drawn as part of the record.
- A load guard: if this week is far above your recent normal, say so.
- One weekly summary instead of daily notifications. No endless feed. Friends acknowledge each other with a cairn instead of likes, and compare on the same 100 scale ("how far above your own normal"), never raw numbers.

## Routine (built, December 2026)

**Decided and built:** premade workouts with prewritten targets so logging is quicker; each has a sport and an intention, which feeds a pillar; workouts sit on a repeating week; sessions logged or imported on a planned day tick it off; the page shows planned against done for the five pillars. Built in the v1 look; it moves to the v2 look with everything else.

**Open:** seasons or blocks (base, build, peak) that change the week's shape; whether pillar balance should count time rather than sessions; whether the intention should change how a session is scored (proposed above under Intention).

## Still to design

- Friends page.
- Goals beyond runs and lifts (swim pace, "break 85" in golf, tennis).
- Reading Garmin's full export (laps, per-set data, sleep, resting heart rate).

## Process

1. The owner makes mockups (ChatGPT image prompts in the ancient + tech style) and shares them.
2. Critique the mockups with the Impeccable design skill, using this brief as the brand direction, so it refines this look instead of replacing it.
3. Agree the direction, then rebuild.
4. Audit and polish the rebuilt app with Impeccable.
5. Bump `VERSION` in `sw.js` on every deploy.
