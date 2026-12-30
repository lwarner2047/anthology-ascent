// Goals: how far up the mountain you are, for three kinds of goal.
//
//   time  a time over a distance in any distance sport: a 4:40 mile, a 1:15 100 yd swim.
//         Stored with kind 'run' (the name from v1, which the Firestore rules know) and a sport.
//   lift  a heavier weight: the most you've actually lifted for at least one rep.
//   reps  more reps in one set: 20 pull-ups.
//
// Only results you logged count, and only from the day the goal was set: a time at the
// goal distance, a weight you lifted, reps you did. Nothing is estimated or converted,
// so the summit is reached only when you log it. (estimate.js shows a guess beside the climb.)
import { vdot, fmtRace, ZONES, zonePace } from './climb.js';
import { sportById } from './sports.js';

const DAY = 86400000;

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
export function effortDist(m, g) {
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

// Results count from the day the goal was set (goals from before this rule count everything).
const sinceOf = (g) => (g.createdMs ? new Date(g.createdMs).setHours(0, 0, 0, 0) : 0);

// ---------------------------------------------------------------- time goals
export const related = (s) => (s === 'run' || s === 'sprint' ? ['run', 'sprint'] : s === 'hike' || s === 'walk' ? ['hike', 'walk'] : [s]);
// How close a logged distance must be to the goal's. Pools and tracks are exact;
// GPS distances wander a little.
export const fits = (g, d, exact) => {
  const tol = exact || ['swim', 'sprint'].includes(goalSport(g)) ? 0.01 : 0.03;
  return Math.abs(d - g.distanceM) <= g.distanceM * tol;
};

// Every logged effort over the goal distance, oldest first: whole sessions of that
// distance (elapsed time), best reps and live-session laps of that distance.
export function timeEfforts(g, workouts, sinceMs = sinceOf(g)) {
  const sports = related(goalSport(g)), out = [];
  for (const w of [...workouts].sort((a, b) => a.startMs - b.startMs)) {
    if (!sports.includes(w.sport) || w.startMs < sinceMs) continue;
    let best = null;
    const take = (sec, txt) => { if (sec > 0 && (!best || sec < best.sec)) best = { w, sec, txt }; };
    if (w.distanceM > 0 && fits(g, w.distanceM)) take(w.durationSec, `${effortDist(w.distanceM, g)} in ${fmtT(w.durationSec)}`);
    if (w.repM > 0 && fits(g, w.repM, true)) take(w.repSec, `${effortDist(w.repM, g)} rep in ${fmtT(w.repSec)}`);
    // laps is a list of reps from live sessions; Garmin imports store a lap count instead
    for (const l of Array.isArray(w.laps) ? w.laps : []) if (l?.m > 0 && fits(g, l.m, true)) take(l.sec, `${effortDist(l.m, g)} rep in ${fmtT(l.sec)}`);
    if (best) out.push(best);
  }
  return out;
}

function timeInfo(g0, workouts) {
  // a goal saved without a base camp starts 10% slower than its summit
  const g = g0.startSec > 0 ? g0 : { ...g0, startSec: g0.targetSec * 1.1 };
  const D = g.distanceM;
  const E = timeEfforts(g, workouts);
  const bestE = E.reduce((b, e) => (!b || e.sec < b.sec ? e : b), null);
  const cur = Math.min(g.startSec, bestE?.sec ?? Infinity);
  // camps are even steps in speed between base camp and the summit
  const sS = D / g.startSec, sT = D / g.targetSec, span = sT - sS;
  const progress = cur <= g.targetSec ? 1 : span <= 0 ? 0 : Math.max(0, Math.min(0.999, (D / cur - sS) / span));
  const info = {
    kind: 'time', progress, best: bestE,
    at: (f) => fmtT(f >= 1 ? g.targetSec : D / (sS + f * span)),
    now: fmtT(cur),
    nowLabel: bestE && bestE.sec < g.startSec ? 'your best logged since setting the goal' : `base camp; no faster ${distName(g)} logged yet`,
    start: fmtT(g.startSec), target: fmtT(g.targetSec),
  };
  // Daniels' training paces for runs of 1500 m and up, from your best logged time
  if (goalSport(g) === 'run' && D >= 1500) {
    const vNow = vdot(D, cur), vGoal = vdot(D, g.targetSec);
    info.paces = ZONES.map((z) => ({ zone: z, now: zonePace(vNow, z), goal: zonePace(vGoal, z) }));
  }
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
const setsOf = (w, name) => (w.exercises || []).filter((e) => norm(e.name) === norm(name)).flatMap((e) => e.sets || []).filter((s) => !s.sec && !s.m); // holds and jumps aren't weight for reps
const topKg = (sets) => Math.max(0, ...sets.filter((s) => s.kg > 0 && s.reps >= 1).map((s) => s.kg));
const topReps = (sets) => Math.max(0, ...sets.filter((s) => s.reps > 0).map((s) => s.reps));

// The heaviest weight actually lifted (at least one rep), and the most reps in one set.
export function liftBest(workouts, name, sinceMs = 0) {
  let best = null;
  for (const w of workouts) {
    if (w.startMs < sinceMs) continue;
    const v = topKg(setsOf(w, name));
    if (v && (!best || v > best.kg)) best = { kg: v, w };
  }
  return best;
}
export function repsBest(workouts, name, sinceMs = 0) {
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
export function goalInfo(g, workouts, fmtW) {
  const k = goalKind(g);
  if (k === 'time') return timeInfo(g, workouts);
  // the summit only when it's logged; until then at most just short of it
  const lin = (start, target, cur) => (cur >= target ? 1 : target <= start ? 0 : Math.max(0, Math.min(0.999, (cur - start) / (target - start))));
  const since = sinceOf(g);
  if (k === 'lift') {
    const best = liftBest(workouts, g.exercise, since), cur = Math.max(g.startKg, best?.kg || 0);
    return { kind: k, progress: lin(g.startKg, g.targetKg, cur), at: (f) => fmtW(g.startKg + f * (g.targetKg - g.startKg)), now: fmtW(cur), nowLabel: best && best.kg > g.startKg ? 'heaviest you’ve lifted since setting the goal' : 'base camp; nothing heavier logged yet', start: fmtW(g.startKg), target: fmtW(g.targetKg) };
  }
  const best = repsBest(workouts, g.exercise, since), cur = Math.max(g.startReps || 0, best?.reps || 0);
  const r = (n) => `${Math.round(n)} reps`;
  return { kind: k, progress: lin(g.startReps || 0, g.targetReps, cur), at: (f) => r((g.startReps || 0) + f * (g.targetReps - (g.startReps || 0))), now: r(cur), nowLabel: best && best.reps > (g.startReps || 0) ? 'most in one set since setting the goal' : 'base camp; no more logged yet', start: r(g.startReps || 0), target: r(g.targetReps) };
}

// Sessions that moved you: each new best, newest first, then other logged attempts.
// Each: { w, txt, d (improvement, 0 if none), v (what it showed) }.
export function movers(g, workouts, fmtW, kgTo) {
  const k = goalKind(g), out = [], since = sinceOf(g);
  if (k === 'time') {
    let best = g.startSec || Infinity;
    for (const e of timeEfforts(g, workouts)) { out.push({ w: e.w, txt: e.txt, d: e.sec < best && best < Infinity ? best - e.sec : 0, v: fmtT(e.sec) }); best = Math.min(best, e.sec); }
  } else {
    const list = [...workouts].filter((w) => w.startMs >= since).sort((a, b) => a.startMs - b.startMs);
    let best = k === 'lift' ? g.startKg : g.startReps || 0;
    for (const w of list) {
      const sets = setsOf(w, g.exercise);
      if (!sets.length) continue;
      const v = k === 'lift' ? topKg(sets) : topReps(sets);
      const top = sets.filter((s) => s.reps > 0).sort((a, b) => (k === 'lift' ? (b.kg || 0) - (a.kg || 0) : b.reps - a.reps))[0];
      const txt = top ? `${top.kg ? fmtW(top.kg, 1) : 'bw'} × ${top.reps}${top.rir != null ? `, RIR ${top.rir}` : ''}` : '';
      out.push({ w, txt, d: v > best ? (k === 'lift' ? kgTo(v - best) : v - best) : 0, v: k === 'lift' ? (v ? fmtW(v) : '–') : `${v}` });
      best = Math.max(best, v);
    }
  }
  const moved = out.filter((m) => m.d > 0).reverse();
  return moved.slice(0, 5).concat(out.filter((m) => !m.d).reverse()).slice(0, 5);
}
