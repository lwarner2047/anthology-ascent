// Goals: how far up the mountain you are, for three kinds of goal.
//
//   time  a time over a distance in any distance sport: a 4:40 mile, a 1:15 100 yd swim.
//         Stored with kind 'run' (the name from v1, which the Firestore rules know) and a sport.
//   lift  a heavier single lift (estimated 1RM).
//   reps  more reps in one set: 20 pull-ups.
//
// Progress is the share of the way from base camp to the summit. Runs of 1500 m and up
// use Jack Daniels' VDOT (running fitness); every other time goal uses speed over the
// goal distance, with efforts at other distances converted by Riegel: t2 = t1 · (d2/d1)^1.06.
import { vdot, raceTime, goalStatus, fmtRace } from './climb.js';
import { sportById } from './sports.js';

const DAY = 86400000;
const RECENT = 60 * DAY;

export const UNITS = { m: 1, yd: 0.9144, km: 1000, mi: 1609.344 };
export const TIME_SPORTS = ['run', 'sprint', 'swim', 'bike', 'hike', 'walk'];

const P = (name, n, unit) => ({ name, m: n * UNITS[unit], unit });
const ROAD = [P('5 km', 5, 'km'), P('10 km', 10, 'km'), P('5 mi', 5, 'mi')];
export const PRESETS = {
  run: [P('400 m', 400, 'm'), P('800 m', 800, 'm'), P('1500 m', 1500, 'm'), P('Mile', 1, 'mi'), P('5K', 5, 'km'), P('10K', 10, 'km'), P('Half marathon', 21.0975, 'km'), P('Marathon', 42.195, 'km')],
  sprint: [P('60 m', 60, 'm'), P('100 m', 100, 'm'), P('200 m', 200, 'm'), P('400 m', 400, 'm')],
  swim: [P('50 yd', 50, 'yd'), P('100 yd', 100, 'yd'), P('200 yd', 200, 'yd'), P('500 yd', 500, 'yd'), P('1650 yd', 1650, 'yd'), P('50 m', 50, 'm'), P('100 m', 100, 'm'), P('200 m', 200, 'm'), P('400 m', 400, 'm'), P('1500 m', 1500, 'm')],
  bike: [P('10 km', 10, 'km'), P('20 km', 20, 'km'), P('40 km', 40, 'km'), P('10 mi', 10, 'mi'), P('25 mi', 25, 'mi')],
  hike: ROAD,
  walk: ROAD,
};

export const goalKind = (g) => (g.kind === 'lift' || g.kind === 'reps' ? g.kind : 'time');
export const goalSport = (g) => g.sport || 'run';
export const presetOf = (g) => (PRESETS[goalSport(g)] || []).find((p) => Math.abs(p.m - g.distanceM) < 0.5 && (!g.unit || p.unit === g.unit));

const round = (n, d = 2) => +n.toFixed(d);
// Times: tenths under a minute (11.8), m:ss above (1:15, 4:40), h:mm:ss for long ones.
export const fmtT = (sec) => (sec < 60 ? `${Math.round(sec * 10) / 10}` : fmtRace(sec));
// "100 yd", "Mile", "12.5 km"
export function distName(g) {
  const p = presetOf(g);
  if (p) return p.name;
  const u = g.unit || (g.distanceM < 1000 ? 'm' : 'km');
  return `${round(g.distanceM / UNITS[u])} ${u}`;
}
// A distance as the goal would say it: yards for a yard goal, metres under 1 km.
function effortDist(m, g) {
  const u = g.unit === 'yd' ? 'yd' : g.unit === 'mi' && m >= 1000 ? 'mi' : m < 1000 ? 'm' : 'km';
  return `${round(m / UNITS[u], u === 'm' || u === 'yd' ? 0 : 2)} ${u}`;
}

export function defaultGoalName(g) {
  const k = goalKind(g);
  if (k === 'lift') return `${g.exercise} ${g.targetLabel || ''}`.trim();
  if (k === 'reps') { const e = String(g.exercise).toLowerCase(); return `${g.targetReps} ${/s$/.test(e) ? e : `${e}s`}`; }
  const s = goalSport(g), d = distName(g);
  return `The ${fmtT(g.targetSec)}${g.targetSec < 60 ? ' s' : ''} ${s === 'run' ? d.toLowerCase() : `${d} ${sportById(s).name.toLowerCase()}`}`;
}

// ---------------------------------------------------------------- time goals
const vdotMode = (g) => goalSport(g) === 'run' && g.distanceM >= 1500;
const related = (s) => (s === 'run' || s === 'sprint' ? ['run', 'sprint'] : s === 'hike' || s === 'walk' ? ['hike', 'walk'] : [s]);

// Every timed effort that says something about the goal distance, oldest first,
// each with the time it predicts at that distance.
export function timeEfforts(g, workouts) {
  const D = g.distanceM, sports = related(goalSport(g)), vm = vdotMode(g), out = [];
  const predict = (d, t) => {
    if (vm) return d >= 1000 && t >= 240 ? raceTime(D, vdot(d, t)) : null;
    return d >= D / 2.5 && d <= D * 2.5 ? t * (D / d) ** 1.06 : null;
  };
  for (const w of [...workouts].sort((a, b) => a.startMs - b.startMs)) {
    if (!sports.includes(w.sport)) continue;
    const cands = [];
    const t = w.movingSec || w.durationSec;
    if (w.distanceM > 0 && t > 0) cands.push([w.distanceM, t, `${effortDist(w.distanceM, g)} in ${fmtT(t)}`]);
    if (w.repM > 0 && w.repSec > 0) cands.push([w.repM, w.repSec, `${effortDist(w.repM, g)} rep in ${fmtT(w.repSec)}`]);
    // laps is a list of reps from live sessions; Garmin imports store a lap count instead
    for (const l of Array.isArray(w.laps) ? w.laps : []) if (l?.m > 0 && l.sec > 0) cands.push([l.m, l.sec, `${effortDist(l.m, g)} rep in ${fmtT(l.sec)}`]);
    let best = null;
    for (const [d, sec, txt] of cands) {
      const pred = predict(d, sec);
      if (pred && (!best || pred < best.pred)) best = { w, pred, txt };
    }
    if (best) out.push(best);
  }
  return out;
}

function timeInfo(g0, workouts, now) {
  // a goal saved without a base camp starts 10% slower than its summit
  const g = g0.startSec > 0 ? g0 : { ...g0, startSec: g0.targetSec * 1.1 };
  const D = g.distanceM, vm = vdotMode(g);
  const M = (t) => (vm ? vdot(D, t) : D / t); // bigger is better
  const fromM = (m) => (vm ? raceTime(D, m) : D / m);
  const E = timeEfforts(g, workouts);
  const recent = E.filter((e) => e.w.startMs >= now - RECENT && e.w.startMs >= (g.createdMs || 0) - RECENT);
  const bestE = recent.reduce((b, e) => (!b || e.pred < b.pred ? e : b), null);
  const cur = Math.min(g.startSec, bestE?.pred ?? Infinity);
  const mS = M(g.startSec), mT = M(g.targetSec), span = mT - mS;
  const progress = span <= 0 ? 1 : Math.max(0, Math.min(1, (M(cur) - mS) / span));
  const info = {
    kind: 'time', progress, best: bestE,
    at: (f) => fmtT(fromM(mS + f * span)),
    now: fmtT(cur), nowLabel: bestE ? 'predicted, from your best recent effort' : 'your base camp; no effort logged yet',
    start: fmtT(g.startSec), target: fmtT(g.targetSec),
  };
  if (vm) info.paces = goalStatus(g, workouts, now).paces; // Daniels' training paces, now and at the summit
  return info;
}

// Seconds per split for the pace table of a time goal that isn't a VDOT run.
export function splitOf(g) {
  const s = goalSport(g), u = g.unit === 'yd' ? 'yd' : 'm';
  if (s === 'swim') { const n = g.distanceM / UNITS[u] <= 100 ? 25 : 100; return { label: `per ${n} ${u}`, m: n * UNITS[u] }; }
  if (g.distanceM <= 800) return { label: 'per 100 m', m: 100 };
  return g.unit === 'mi' ? { label: 'per mile', m: UNITS.mi } : { label: 'per km', m: 1000 };
}

// ---------------------------------------------------------------- strength goals
const norm = (s) => String(s || '').trim().toLowerCase();
export const e1rm = (kg, reps, rir = 0) => kg * (1 + (reps + (rir || 0)) / 30);
const setsOf = (w, name) => (w.exercises || []).filter((e) => norm(e.name) === norm(name)).flatMap((e) => e.sets || []);
const topE1rm = (sets) => Math.max(0, ...sets.filter((s) => s.kg > 0 && s.reps > 0 && s.reps <= 10).map((s) => e1rm(s.kg, s.reps, s.rir)));
const topReps = (sets) => Math.max(0, ...sets.filter((s) => s.reps > 0).map((s) => s.reps));

export function liftBest(workouts, name, sinceMs) {
  let best = null;
  for (const w of workouts) {
    if (w.startMs < sinceMs) continue;
    const v = topE1rm(setsOf(w, name));
    if (v && (!best || v > best.kg)) best = { kg: v, w };
  }
  return best;
}
export function repsBest(workouts, name, sinceMs) {
  let best = null;
  for (const w of workouts) {
    if (w.startMs < sinceMs) continue;
    const v = topReps(setsOf(w, name));
    if (v && (!best || v > best.reps)) best = { reps: v, w };
  }
  return best;
}

// ---------------------------------------------------------------- one interface for the Goals page
// fmtW formats kilograms in the person's unit.
export function goalInfo(g, workouts, fmtW, now = Date.now()) {
  const k = goalKind(g);
  if (k === 'time') return timeInfo(g, workouts, now);
  const lin = (start, target, cur) => { const span = target - start; return span <= 0 ? 1 : Math.max(0, Math.min(1, (cur - start) / span)); };
  if (k === 'lift') {
    const best = liftBest(workouts, g.exercise, now - RECENT), cur = Math.max(g.startKg, best?.kg || 0);
    return { kind: k, progress: lin(g.startKg, g.targetKg, cur), at: (f) => fmtW(g.startKg + f * (g.targetKg - g.startKg)), now: fmtW(cur), nowLabel: 'est. 1RM, last 60 days', start: fmtW(g.startKg), target: fmtW(g.targetKg) };
  }
  const best = repsBest(workouts, g.exercise, now - RECENT), cur = Math.max(g.startReps || 0, best?.reps || 0);
  const r = (n) => `${Math.round(n)} reps`;
  return { kind: k, progress: lin(g.startReps || 0, g.targetReps, cur), at: (f) => r((g.startReps || 0) + f * (g.targetReps - (g.startReps || 0))), now: r(cur), nowLabel: 'most in one set, last 60 days', start: r(g.startReps || 0), target: r(g.targetReps) };
}

// Sessions that moved you: each new best, newest first, then other recent efforts.
// Each: { w, txt, d (improvement, 0 if none), v (what it showed) }.
export function movers(g, workouts, fmtW, kgTo) {
  const k = goalKind(g), out = [];
  if (k === 'time') {
    let best = g.startSec;
    for (const e of timeEfforts(g, workouts)) { out.push({ w: e.w, txt: e.txt, d: e.pred < best ? best - e.pred : 0, v: fmtT(e.pred) }); best = Math.min(best, e.pred); }
  } else {
    const list = [...workouts].sort((a, b) => a.startMs - b.startMs);
    let best = k === 'lift' ? g.startKg : g.startReps || 0;
    for (const w of list) {
      const sets = setsOf(w, g.exercise);
      if (!sets.length) continue;
      const v = k === 'lift' ? topE1rm(sets) : topReps(sets);
      const top = sets.filter((s) => s.reps > 0).sort((a, b) => (k === 'lift' ? (b.kg || 0) - (a.kg || 0) : b.reps - a.reps))[0];
      const txt = top ? `${top.kg ? fmtW(top.kg, 1) : 'bw'} × ${top.reps}${top.rir != null ? `, RIR ${top.rir}` : ''}` : '';
      out.push({ w, txt, d: v > best ? (k === 'lift' ? kgTo(v - best) : v - best) : 0, v: k === 'lift' ? (v ? fmtW(v) : '–') : `${v}` });
      best = Math.max(best, v);
    }
  }
  const moved = out.filter((m) => m.d > 0).reverse();
  return moved.slice(0, 5).concat(out.filter((m) => !m.d).reverse()).slice(0, 5);
}
