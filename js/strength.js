// STRENGTH: your best sets, how they compare with published levels for your bodyweight, and your records.
//
// Levels are community standards, single ÷ bodyweight (denstarfitness.com/strength-standards, December 2026).
// Chin-ups use Strength Level's averages for weight added to one rep, which aren't adjusted for bodyweight.
// Other tables put the lines elsewhere, so read them as a rough guide.

import { singleRange, liftKey } from './estimate.js';
import { isMain } from './sets.js';
import { musclesOf, sideOf } from './muscles.js';
import { byOf } from './measure.js';

const LB = 0.45359237, DAY = 86400000;
export const LEVELS = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];
const LIFTS = [
  { key: 'bench press', name: 'Bench press', side: 'front', men: [0.5, 0.75, 1.25, 1.75, 2], women: [0.25, 0.5, 0.75, 1, 1.5] },
  { key: 'overhead press', name: 'Overhead press', side: 'front', men: [0.35, 0.55, 0.8, 1.1, 1.4], women: [0.2, 0.35, 0.5, 0.75, 1] },
  { key: 'back squat', name: 'Back squat', side: 'front', men: [0.75, 1.25, 1.5, 2.25, 2.75], women: [0.5, 0.75, 1.25, 1.5, 2] },
  { key: 'deadlift', name: 'Deadlift', side: 'back', men: [1, 1.5, 2, 2.5, 3], women: [0.5, 1, 1.25, 1.75, 2.5] },
  { key: 'chin-up', name: 'Chin-up', side: 'back', added: true, men: [-20, 23, 75, 132, 193], women: [-37, -10, 21, 57, 94] },
];
const mid = (r) => (r[0] + r[1]) / 2;

// Moves where you lift yourself too, so the weight in the log is only what was added.
export const liftsBody = (name) => /pull.?up|chin.?up|\bdips?\b/i.test(name) && !/machine|assisted/i.test(name);

// Where a value sits on the five levels: 0 = Beginner, 4 = Elite. Even steps between them.
export function levelAt(v, marks) {
  if (v <= marks[0]) return 0;
  for (let i = 1; i < marks.length; i++) if (v < marks[i]) return i - 1 + (v - marks[i - 1]) / (marks[i] - marks[i - 1]);
  return marks.length - 1;
}

// Every lift with a published level that you've done in the last `days`:
// { name, side, s: the set, w, single (kg, or kg added), ratio, at (0 to 4), below: under Beginner }
export function strengthOf(workouts, bodyKg, who, days, now = Date.now()) {
  if (!(bodyKg > 0) || !['men', 'women'].includes(who)) return [];
  const out = [];
  for (const l of LIFTS) {
    let best = null;
    for (const w of workouts) {
      if (w.startMs < now - days * DAY || w.startMs > now) continue;
      for (const e of w.exercises || []) if (liftKey(e.name) === l.key) for (const s of e.sets || []) {
        if (!isMain(s)) continue;
        const r = singleRange(l.added ? { ...s, kg: bodyKg + (Number(s.kg) || 0) } : s);
        if (r && (!best || mid(r) > best.v)) best = { v: mid(r), s, w };
      }
    }
    if (!best) continue;
    const single = l.added ? best.v - bodyKg : best.v, val = l.added ? single / LB : single / bodyKg;
    out.push({ name: l.name, side: l.side, added: !!l.added, s: best.s, w: best.w, single, ratio: l.added ? null : val, at: levelAt(val, l[who]), below: val < l[who][0] });
  }
  return out;
}
export function levelText(x) {
  if (x.below) return 'Not yet Beginner';
  const i = Math.floor(x.at), f = Math.round((x.at - i) * 100);
  return i >= 4 ? 'Elite' : f < 1 ? LEVELS[i] : `${LEVELS[i]}, ${f}% of the way to ${LEVELS[i + 1]}`;
}

// The best set of every exercise and the best time at every rep distance in the last `days`.
// { front: [{ name, s, by, w, n }], back: [...], speed: [{ sport, m, sec, w }] }, most often done first,
// weighted ones before the rest.
export function recordsOf(workouts, bodyKg, own, days, now = Date.now()) {
  const ex = new Map(), sp = new Map();
  for (const w of workouts) {
    if (w.startMs < now - days * DAY || w.startMs > now) continue;
    for (const e of w.exercises || []) {
      const by = byOf(e), k = liftKey(e.name); let hit = false;
      for (const s of e.sets || []) {
        if (!isMain(s) || !(s.reps > 0)) continue;
        const kg = (Number(s.kg) || 0) + (liftsBody(e.name) ? bodyKg || 75 : 0);
        // held for longer or thrown farther with weight counts for more; reps by the single they point to
        const v = by ? (s.sec || s.m || 0) * (kg > 0 ? kg : 1) : kg > 0 ? kg * (1 + Math.min(s.reps, 30) / 30) : s.reps;
        if (!(v > 0)) continue;
        hit = true;
        const had = ex.get(k);
        if (!had) ex.set(k, { name: e.name.trim(), s, by, w, v, n: 0 }); else if (v > had.v) Object.assign(had, { s, by, w, v });
      }
      if (hit) ex.get(k).n++;
    }
    const laps = Array.isArray(w.laps) ? w.laps.filter((l) => isMain(l) && l.m > 0 && l.sec > 0) : [];
    for (const l of [...laps, ...(w.repM > 0 && w.repSec > 0 ? [{ m: w.repM, sec: w.repSec }] : [])]) {
      if (l.sec > 600) continue;
      const k = `${w.sport === 'sprint' ? 'run' : w.sport}:${Math.round(l.m)}`, had = sp.get(k);
      if (!had || l.sec < had.sec) sp.set(k, { sport: w.sport === 'sprint' ? 'run' : w.sport, m: l.m, sec: l.sec, w });
    }
  }
  const all = [...ex.values()].sort((a, b) => (b.s.kg > 0) - (a.s.kg > 0) || b.n - a.n || b.w.startMs - a.w.startMs), side = (x) => sideOf(musclesOf(x.name, own));
  return { front: all.filter((x) => side(x) === 'front'), back: all.filter((x) => side(x) === 'back'), speed: [...sp.values()].sort((a, b) => a.sport.localeCompare(b.sport) || a.m - b.m) };
}
