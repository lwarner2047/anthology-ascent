// TO FINISH: sessions that are missing something, and a guess at what each one was for.
//
// Two things can be missing:
//   intention  what the session was for. Imports never have one, and it decides the kind the
//              minutes count toward in the training mix (and, for cardio, endurance or speed).
//              Asked for sessions in the last 28 days, the period the mix covers.
//   details    what the Field score needs (games, a best rep, sets…). Asked for 120 days.
// "Leave it" stores finishSkip on the session, and it drops out of the list for good.

import { sportById } from './sports.js';
import { intentionsFor, intentionOf } from './routine.js';
import { cardioModeOf } from './fieldscore.js';

const DAY = 864e5;
export const INTENT_DAYS = 28;
export const DETAIL_DAYS = 120;

// Short labels for the amber marker on a session.
export const NEED_LABEL = {
  intention: 'intention?', sets: 'add sets', games: 'add games', golf: 'add score', par: 'add score', rating: 'rate it',
  mixed: 'endurance or speed?', rep: 'add best rep', dist: 'add distance',
};

// Whether a session should be asked what it was for: not yet set, and more than one answer.
// A session imported as recovery (yoga, breathing) in a sport with no Recovery choice isn't asked.
export function asksIntention(w) {
  if (intentionOf(w.sport, w.intention)) return false;
  const opts = intentionsFor(w.sport);
  if (opts.length < 2) return false;
  return !(w.recovery && !opts.some((i) => i.recovery));
}

// What the score is missing, from the session's score entry. null when nothing can be added.
export function detailNeed(w, s) {
  if (!s || s.status !== 'unscored' || !s.why) return null;
  const sp = sportById(w.sport);
  if (sp.kind === 'lift') return s.exercises ? null : 'sets'; // with exercises, nothing is missing; they're new or all accessories
  if (sp.kind === 'sport') return sp.outcome;
  const m = cardioModeOf(w);
  if (m === 'speed' && Array.isArray(w.laps) && w.laps.some((r) => r.sec > 0 && r.lvl > 0)) return null; // timed at a level: complete, just not scorable
  return m === 'mixed' ? 'mixed' : m === 'speed' ? 'rep' : 'dist';
}

// Every session with something to finish, newest first: [{ w, needs: ['intention', 'games'] }]
export function toFinish(workouts, scores, now = Date.now()) {
  const out = [];
  for (const w of workouts) {
    if (w.finishSkip) continue;
    const age = now - w.startMs, needs = [];
    if (age <= INTENT_DAYS * DAY && asksIntention(w)) needs.push('intention');
    const d = age <= DETAIL_DAYS * DAY ? detailNeed(w, scores.get(w.id)) : null;
    // choosing an intention settles endurance or speed, so don't ask twice
    if (d && !(d === 'mixed' && needs.length)) needs.push(d);
    if (needs.length) out.push({ w, needs });
  }
  return out.sort((a, b) => b.w.startMs - a.w.startMs);
}

// A guess at the intention from the data, with the reason in a few words: { id, why } or null.
// Signals, in order: a race-like title, how stop-start it was, length, then heart-rate zones.
const RACE = /\brace\b|parkrun|time trial|\btt\b|\b(5|10)\s?k\b|half marathon|marathon|triathlon|duathlon/;
export function guessIntention(w, profile = {}) {
  const sp = sportById(w.sport), opts = intentionsFor(w.sport);
  const ok = (id) => opts.some((i) => i.id === id);
  const title = String(w.title || '').toLowerCase();
  const mins = (w.durationSec || 0) / 60;
  const cands = [];
  const add = (id, why) => cands.push({ id, why });

  if (w.recovery) add('recovery', 'Imported as a recovery activity.');

  if (sp.kind === 'sport') {
    if (w.games || w.golf) add('match', 'A result is logged.');
    if (/match|\bgame\b|round|league|tournament|vs\.?\b/.test(title)) add('match', 'Named like a match.');
    if (/practice|drill|lesson|range|training|hit/.test(title)) add('practice', 'Named like practice.');
    add('practice', 'No result logged.');
  } else if (sp.kind === 'lift') {
    // reps per set, from the sets you logged or Garmin's totals in the notes ("3 × 15 reps" = 3 sets, 15 reps in all)
    let sets = 0, reps = 0;
    for (const e of w.exercises || []) for (const s of e.sets || []) if (s.reps > 0 && !s.sec && !s.m) { sets++; reps += +s.reps; }
    if (!sets) for (const [, s, r] of String(w.notes || '').matchAll(/(\d+) × (\d+) reps/g)) { sets += +s; reps += +r; }
    const per = sets ? reps / sets : null;
    if (/mobility|core|stretch|rehab|prehab/.test(title)) add('mobility', 'Named like mobility work.');
    if (/deload|technique/.test(title)) add('technique', 'Named like a deload.');
    if (/power|plyo|jump|olympic|clean|snatch/.test(title)) add('power', 'Named like power work.');
    if (per != null && per <= 5) add('max', `About ${Math.round(per)} reps a set.`);
    if (per != null) add('hypertrophy', `About ${Math.round(per)} reps a set.`);
    add('hypertrophy', 'No set data yet; the usual lift.');
  } else {
    const z = Array.isArray(w.hrZones) ? w.hrZones : null;
    const zt = z ? z.reduce((a, b) => a + (b || 0), 0) : 0;
    const share = (...i) => (zt ? i.reduce((a, k) => a + (z[k] || 0), 0) / zt : 0);
    const stopStart = w.movingSec && w.durationSec ? w.movingSec / w.durationSec < 0.85 : false;
    const longMin = { run: 90, bike: 150, hike: 180, swim: 75 }[sp.id] || 120;
    const max = Number(profile.maxHr) || 0, pct = w.avgHr && max ? w.avgHr / max : null;

    if (RACE.test(title)) add('race', 'Named like a race.');
    if (sp.speedOnly) add('speed', 'Sprints are speed work.');
    if (sp.id === 'swim') {
      // wrist heart rate in water is unreliable, so swims go by the title and length only
      if (/sprint/.test(title)) add('sprint', 'Named like a sprint set.');
      if (/css|threshold|tempo/.test(title)) add('threshold', 'Named like a threshold set.');
      if (/easy|recovery/.test(title)) add('recovery', 'Named like an easy swim.');
      add('aerobic', 'Most swims are steady. Heart rate in water isn’t used.');
    }
    if (/interval|repeats|reps|vo2|fartlek|track/.test(title)) add('vo2', 'Named like intervals.');
    if (/tempo|threshold/.test(title)) add('threshold', 'Named like a tempo.');
    if (/easy|recovery|shakeout/.test(title)) add('recovery', 'Named like an easy one.');
    if (/long/.test(title)) add('long', 'Named like a long one.');
    if (stopStart && sp.id === 'run') {
      if (zt && share(3, 4) < 0.15) add('aerobic', 'Stop-start but mostly easy: a run/walk.');
      else if ((w.distanceM || 0) < 5000) add('speed', 'Stop-start and under 5 km: short repeats.');
      else add('vo2', 'Stop-start with hard stretches: intervals.');
    }
    if (mins >= longMin) add('long', `Over ${longMin} minutes.`);
    if (zt) {
      if (share(3, 4) >= 0.4) add('threshold', 'Much of it in zones 4–5.');
      if (share(0) >= 0.6) add('recovery', 'Mostly in zone 1.');
      add('aerobic', 'Mostly in zones 2–3.');
    } else if (pct != null) {
      if (pct >= 0.86) add('threshold', 'Average heart rate near threshold.');
      if (pct <= 0.68) add('recovery', 'Very easy heart rate.');
    }
    add('aerobic', 'One steady effort.');
  }
  return cands.find((c) => ok(c.id)) || null;
}

// The session with an intention applied, the way the log form applies one: for cardio it
// also sets endurance or speed, and it sets the recovery flag.
export function withIntention(w, id) {
  const sp = sportById(w.sport), it = intentionOf(w.sport, id);
  if (!it) return { ...w, intention: null };
  const out = { ...w, intention: it.id, recovery: it.recovery || !!sp.recovery };
  if (sp.kind === 'cardio' && !sp.speedOnly && sp.id !== 'walk') out.cardioMode = it.cardioMode;
  return out;
}
