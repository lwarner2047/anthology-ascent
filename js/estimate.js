// ESTIMATE: what your recent training suggests you could do at a goal. A guide shown beside the
// goal; it never moves you up the mountain. Always a range, because no formula is exact.
//
//   lift  a set taken to n reps (reps + RIR) → a single. The range runs from Brzycki,
//         kg × 36 ÷ (37 − n), to Epley, kg × (1 + n ÷ 30). Sets above 12 reps say too little.
//   reps  reps + RIR in one set.
//   time  other distances, by Riegel: time × (goal ÷ distance)^1.06, with 1.04–1.10 as the range
//         (1.06–1.15 for single reps, which leave out the fade).
//
// Similar exercises are converted by your own ratio when you've trained both within three weeks of
// each other at least 3 times in the last year. Otherwise by a typical ratio, with a wider range, marked rough.
//
// The goal's own exercise leads. A similar one that points higher nudges it up: a third of the way by your
// own ratio, a sixth by a typical one, and never more than 5%. One that points lower changes nothing,
// since a light day isn't a weak one.

import { isMain } from './sets.js';
import { cardioModeOf } from './fieldscore.js';
import { goalKind, goalSport, related, fits, effortDist, fmtT } from './goals.js';

const DAY = 86400000, WEEKS = 8, PAIR_DAYS = 21, MIN_PAIRS = 3;
const ALIAS = { squat: 'back squat', 'barbell back squat': 'back squat', 'barbell squat': 'back squat', rdl: 'romanian deadlift', ohp: 'overhead press', 'military press': 'overhead press', bench: 'bench press', 'barbell bench press': 'bench press', 'conventional deadlift': 'deadlift', 'incline bench': 'incline bench press', pullup: 'pull-up', 'pull up': 'pull-up', chinup: 'chin-up', 'chin up': 'chin-up', 'push up': 'push-up', pushup: 'push-up' };
export const liftKey = (s) => { const n = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/(pull|chin|push)([- ]?)ups$/, '$1$2up'); 
  // "RDLs", "Barbell Romanian deadlift" and "Romanian deadlifts" are all the lift they name
  for (const x of [n, n.replace(/([^s])s$/, '$1'), n.replace(/^barbell /, ''), n.replace(/^barbell /, '').replace(/([^s])s$/, '$1')]) { if (ALIAS[x]) return ALIAS[x]; if (KNOWN.has(x)) return x; }
  return n;
};

// Lifts that train the same thing. The number is a typical max next to the others in its row;
// null means it varies too much between people and machines, so only your own ratio is used.
const FAMILIES = [
  { 'bench press': 1, 'incline bench press': 0.8, 'overhead press': 0.63, 'dumbbell bench press': null, 'incline dumbbell press': null, 'dumbbell shoulder press': null, 'push press': null },
  { 'back squat': 1, 'front squat': 0.82, 'leg press': null, 'bulgarian split squat': null, 'goblet squat': null },
  { deadlift: 1, 'romanian deadlift': 0.75, 'sumo deadlift': 1, 'trap bar deadlift': 1.05, 'hip thrust': null },
  { 'barbell row': null, 'dumbbell row': null, 'seated cable row': null, 'lat pulldown': null },
  { 'power clean': 1, 'hang clean': null, 'clean and jerk': null, snatch: null },
];
const REP_FAMILIES = [{ 'pull-up': 1, 'chin-up': 1.12 }, { 'push-up': null, dip: null }];
const KNOWN = new Set([...FAMILIES, ...REP_FAMILIES].flatMap((f) => Object.keys(f)));

const mid = (r) => (r[0] + r[1]) / 2;
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// [low, high] single from one set, or null if it can't say
export function singleRange(s) {
  const n = Number(s.reps) + (Number(s.rir) || 0);
  if (s.sec || s.m || !(s.kg > 0) || !(s.reps > 0) || n > 12 || Number(s.rir) > 4) return null;
  if (n === 1) return [s.kg, s.kg];
  const a = (s.kg * 36) / (37 - n), b = s.kg * (1 + n / 30);
  return [Math.min(a, b), Math.max(a, b)];
}
const repsRange = (s) => (s.reps > 0 && !s.sec && !s.m && !(Number(s.rir) > 4) ? [Number(s.reps), Number(s.reps) + (Number(s.rir) || 0)] : null);

// The best set of one exercise in each session, oldest first.
function bests(workouts, name, range) {
  const out = [];
  for (const w of workouts) {
    let best = null;
    for (const e of w.exercises || []) if (liftKey(e.name) === name) for (const s of e.sets || []) {
      const r = isMain(s) ? range(s) : null;
      if (r && (!best || mid(r) > mid(best.r))) best = { w, r, s, name: e.name.trim() };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.w.startMs - b.w.startMs);
}
const top = (list) => list.reduce((b, x) => (!b || mid(x.r) >= mid(b.r) ? x : b), null);

// Your own goal-to-other ratio, from sessions of both close together. Null with too few.
function ownRatio(goal, other) {
  const rs = [];
  for (const g of goal) {
    const o = other.reduce((b, x) => (!b || Math.abs(x.w.startMs - g.w.startMs) < Math.abs(b.w.startMs - g.w.startMs) ? x : b), null);
    if (o && Math.abs(o.w.startMs - g.w.startMs) <= PAIR_DAYS * DAY) rs.push(mid(g.r) / mid(o.r));
  }
  return rs.length >= MIN_PAIRS ? median(rs) : null;
}

function fromSets(g, workouts, from, now) {
  const lift = goalKind(g) === 'lift', range = lift ? singleRange : repsRange, k = liftKey(g.exercise);
  const half = workouts.filter((w) => w.startMs > now - 365 * DAY && w.startMs <= now);
  const recent = (l) => l.filter((x) => x.w.startMs >= from);
  const mine = bests(half, k, range), rows = [];
  recent(mine).sort((a, b) => mid(b.r) - mid(a.r)).slice(0, 2).forEach((x) => rows.push({ ...x, how: 'same' }));
  const fam = (lift ? FAMILIES : REP_FAMILIES).find((f) => k in f) || {};
  const sim = [];
  for (const other of Object.keys(fam)) {
    if (other === k) continue;
    const all = bests(half, other, range), b = top(recent(all));
    if (!b) continue;
    const own = ownRatio(mine, all), ratio = own ?? (fam[k] && fam[other] ? fam[k] / fam[other] : null);
    if (!ratio) continue;
    const pad = own ? 0.03 : 0.1;
    sim.push({ ...b, r: [b.r[0] * ratio * (1 - pad), b.r[1] * ratio * (1 + pad)], how: own ? 'own' : 'rough' });
  }
  sim.sort((a, b) => (a.how === b.how ? mid(b.r) - mid(a.r) : a.how === 'own' ? -1 : 1));
  const out = rows.concat(sim.slice(0, 3)), own = rows[0], up = own && sim.filter((x) => mid(x.r) > mid(own.r))[0];
  if (up) {
    const by = Math.min(mid(own.r) * 0.05, (mid(up.r) - mid(own.r)) * (up.how === 'own' ? 1 / 3 : 1 / 6));
    out.best = { ...own, r: own.r.map((v) => v + by), nudge: { name: up.name, by } };
  }
  return out;
}

// Was it a hard effort? Easy sessions say little about what you could race.
const HARD = ['race', 'threshold', 'vo2', 'middle', 'speed'], EASY = ['recovery', 'aerobic', 'long'];
function isHard(w, profile) {
  if (w.recovery || EASY.includes(w.intention)) return false;
  return HARD.includes(w.intention) || w.rpe >= 8 || w.avgHr >= 0.85 * (Number(profile.maxHr) || 190);
}

function fromTimes(g, workouts, from, now, profile) {
  const sports = related(goalSport(g)), D = g.distanceM, by = new Map();
  for (const w of workouts) {
    if (!sports.includes(w.sport) || w.startMs < from || w.startMs > now) continue;
    const take = (m, sec, rep) => {
      if (!(m > 0 && sec > 0) || fits(g, m, rep)) return;
      const x = D / m, hard = rep || isHard(w, profile);
      if (x > (rep ? 2.5 : 4) || x < 0.2) return; // too far from the goal to say much
      const a = sec * x ** (rep ? 1.06 : 1.04), b = sec * x ** (rep ? 1.15 : 1.1), r = [Math.min(a, b), Math.max(a, b)];
      const id = Math.round(Math.log(m) * 10);
      const had = by.get(id);
      if (!had || (hard === had.hard ? mid(r) < mid(had.r) : hard)) by.set(id, { w, r, how: 'time', hard, txt: `${effortDist(m, g)}${rep ? ' rep' : ''} in ${fmtT(sec)}` });
    };
    // a session of reps has rests in its time, so only its reps count
    if (!w.repM && !Array.isArray(w.laps) && !['speed', 'mixed'].includes(cardioModeOf(w))) take(w.distanceM, w.durationSec, false);
    take(w.repM, w.repSec, true);
    for (const l of Array.isArray(w.laps) ? w.laps.filter(isMain) : []) take(l?.m, l?.sec, true);
  }
  return [...by.values()].sort((a, b) => b.hard - a.hard || mid(a.r) - mid(b.r)).slice(0, 4);
}

// { rows: [{ w, r: [low, high], how, name?, s?, txt? }], best, reach } or null with nothing to go on.
// reach: 'yes' the whole range meets the goal, 'maybe' part of it does, 'no' none does,
// 'easy' only easy sessions to go on, so no verdict.
export function estimate(g, workouts, profile = {}, now = Date.now()) {
  const from = now - WEEKS * 7 * DAY, time = goalKind(g) === 'time';
  const rows = (time ? fromTimes : fromSets)(g, workouts, from, now, profile);
  if (!rows.length) return null;
  const best = rows.best || rows[0], [lo, hi] = best.r; // the goal's own exercise first, then your own ratios, then rough ones
  const target = time ? g.targetSec : goalKind(g) === 'lift' ? g.targetKg : g.targetReps;
  const reach = time ? (hi <= target ? 'yes' : !best.hard ? 'easy' : lo <= target ? 'maybe' : 'no') : lo >= target - 1e-6 ? 'yes' : hi >= target - 1e-6 ? 'maybe' : 'no';
  return { rows, best, reach, target };
}

// How far up you'd be if today's estimate were logged: its middle, on the same way from base camp to
// summit that logged bests use. { f: 0 to 1, v: seconds, kg or reps }
export function estimatedProgress(g, e) {
  if (!e) return null;
  const v = mid(e.best.r), k = goalKind(g), cap = (f) => Math.max(0, Math.min(1, f));
  if (k === 'time') { const a = 1 / (g.startSec > 0 ? g.startSec : g.targetSec * 1.1), b = 1 / g.targetSec; return { v, f: v <= g.targetSec ? 1 : b > a ? cap((1 / v - a) / (b - a)) : 0 }; }
  const [a, b] = k === 'lift' ? [g.startKg || 0, g.targetKg] : [g.startReps || 0, g.targetReps];
  return { v, f: v >= b ? 1 : b > a ? cap((v - a) / (b - a)) : 0 };
}
