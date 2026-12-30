// MUSCLE INDEX: how strong each muscle is, with 100 as average, from everything that shows strength.
//
// 1. One scale. Every result (a lift for your bodyweight, a hold, a jump, a sprint) is placed on the same
//    marks: 33 beginner, 67 novice, 100 average, 133 advanced, 167 elite. Average is someone who trains
//    regularly (what lifting tables call intermediate), not the whole population. The marks below are this
//    app's own judgment, set beside published lifting tables (Denstar, Strength Level) and, for sprints,
//    the share of world-record speed. A shared yardstick, not a medical or research standard.
// 2. Time. Strength keeps well: a result counts in full for 4 weeks, then fades toward 70% of itself.
//    History counts too: a one-off is worth 90% of its mark, six sessions of the same thing 100%.
// 3. Muscles. A result speaks fully for the muscles it mainly works and less for its helpers. The best
//    one sets the muscle's index, and each other one closes a little of the gap to elite, so doing more
//    kinds of work can only raise it.
// 4. The heart is the one muscle that cardio feeds; steady cardio counts for nothing else here.
//
// Upkeep, the second number, is how much strength work the muscle has had lately: 100 is about 10 hard
// sets a week, with older weeks fading. A high index with low upkeep will drift down.

import { singleRange, liftKey } from './estimate.js';
import { isMain } from './sets.js';
import { MUSCLES, musclesOf, workOf } from './muscles.js';
import { byOf } from './measure.js';
import { vo2, vdot } from './climb.js';
import { sportById } from './sports.js';

const DAY = 86400000, HISTORY = 730;
export const AVG = 100, STEP = AVG / 3, TOP = STEP * 5;
export const HEART = 'he';
export const NAMES = { ...MUSCLES, [HEART]: 'Heart' };

// Single ÷ bodyweight for men, and what to multiply by for women. `total` counts your own weight as lifted.
// trust: how alike the exercise is from gym to gym and person to person.
const LIFTS = [
  [/romanian|\brdl\b|stiff.?leg/, [0.8, 1.2, 1.7, 2.25, 2.8], 0.68],
  [/deadlift/, [1, 1.5, 2, 2.5, 3], 0.7],
  [/split squat|lunge|step.?up/, [0.3, 0.6, 1, 1.5, 2], 0.72, 0.85], [/cossack|goblet/, [0.1, 0.25, 0.45, 0.7, 1], 0.72, 0.8],
  [/front squat/, [0.6, 1, 1.3, 1.8, 2.25], 0.72], [/squat/, [0.75, 1.25, 1.6, 2.2, 2.75], 0.72],
  [/leg press/, [1.25, 2, 3, 4.2, 5.5], 0.75, 0.85], [/hip thrust|glute bridge/, [1, 1.6, 2.3, 3.1, 4], 0.85, 0.9],
  [/leg curl|ham(string)? curl/, [0.3, 0.5, 0.8, 1.1, 1.5], 0.7, 0.85], [/leg ext/, [0.4, 0.7, 1.15, 1.6, 2.1], 0.7, 0.85], [/calf|calves/, [0.6, 1.1, 1.7, 2.5, 3.2], 0.75, 0.85],
  [/clean|snatch/, [0.4, 0.7, 1, 1.35, 1.7], 0.68],
  [/pull.?up|chin.?up/, [1, 1.15, 1.4, 1.7, 2.05], 0.8, 1, 'total'], [/\bdips?\b/, [1, 1.2, 1.5, 1.85, 2.2], 0.75, 1, 'total'],
  [/pull.?down/, [0.5, 0.7, 0.95, 1.2, 1.5], 0.65, 0.9], [/upright row/, [0.2, 0.35, 0.55, 0.8, 1.05], 0.58, 0.85], [/\brow/, [0.5, 0.75, 1.05, 1.4, 1.75], 0.6, 0.9],
  [/face pull|rear delt|reverse fly/, [0.25, 0.45, 0.7, 1, 1.35], 0.55, 0.8], [/shrug/, [0.6, 1.1, 1.7, 2.4, 3.1], 0.6, 0.85],
  [/reverse curl/, [0.15, 0.25, 0.4, 0.6, 0.8], 0.55, 0.85], [/curl/, [0.2, 0.35, 0.55, 0.8, 1.05], 0.55, 0.9],
  [/skull|tricep.*ext|jm press/, [0.15, 0.3, 0.5, 0.75, 1], 0.55, 0.9], [/push.?down/, [0.2, 0.4, 0.65, 0.95, 1.3], 0.55, 0.85],
  [/lateral raise|side raise|front raise/, [0.03, 0.07, 0.13, 0.2, 0.28], 0.6, 0.85], [/\bfly|\bflye|pec deck/, [0.45, 0.75, 1.15, 1.6, 2.1], 0.5, 0.8],
  [/overhead|military|\bohp\b/, [0.35, 0.55, 0.8, 1.1, 1.4], 0.63], [/push press/, [0.45, 0.7, 1, 1.35, 1.7], 0.63], [/shoulder press|arnold/, [0.35, 0.6, 0.9, 1.25, 1.6], 0.6, 0.9],
  [/incline/, [0.4, 0.65, 1, 1.4, 1.7], 0.58], [/bench|chest press/, [0.5, 0.75, 1.25, 1.75, 2], 0.6],
];
const REPS = [[/push.?up|press.?up/, [5, 15, 30, 50, 75], 0.6, 0.95], [/twist|sit.?up|crunch|v.?up/, [10, 25, 45, 70, 100], 0.9, 0.7], [/leg raise|knee raise|toes to bar/, [4, 10, 18, 28, 40], 0.8, 0.85], [/squat|lunge/, [15, 30, 50, 80, 120], 0.9, 0.65]];
const HOLDS = [
  [/reverse plank|rev\.? plank|superman/, [15, 40, 75, 120, 180], 1, 0.85], [/side plank/, [15, 35, 60, 90, 140], 1, 0.85], [/horse stance|wall sit/, [20, 45, 90, 150, 240], 1, 0.9],
  [/push.?up hold/, [15, 35, 60, 100, 150], 0.8, 0.85], [/hollow/, [10, 25, 45, 75, 120], 1, 0.9], [/l.?sit/, [3, 10, 20, 35, 60], 1, 0.95], [/hang/, [15, 40, 75, 110, 150], 0.85, 0.9], [/plank/, [20, 60, 120, 180, 300], 1, 0.85],
];
const JUMPS = [[/triple/, [4.6, 6, 7.1, 8.2, 9.3], 0.8, 0.95], [/broad|long jump/, [1.5, 1.95, 2.3, 2.65, 3], 0.8, 0.95], [/box jump/, [0.4, 0.6, 0.8, 1, 1.25], 0.8, 0.85], [/vertical/, [0.3, 0.4, 0.52, 0.65, 0.8], 0.75, 0.95]];

// Sprints: share of world-record speed at that distance. [metres, men's record, women's]
const RECORDS = { run: [[100, 9.58, 10.49], [200, 19.19, 21.34], [400, 43.03, 47.6], [800, 100.9, 113.28]], swim: [[50, 20.91, 23.61], [100, 46.4, 51.71], [200, 102, 112.2], [400, 220, 234.2]] };
const SHARE = { run: [0.56, 0.64, 0.71, 0.8, 0.88], swim: [0.36, 0.46, 0.57, 0.7, 0.84] };
const SPRINT = { run: { ha: 1, gl: 1, qu: 0.7, ca: 0.8, hf: 0.9, co: 0.3 }, swim: { la: 1, sh: 0.7, tr: 0.6, ub: 0.6, ch: 0.5, co: 0.4, fo: 0.4 } };
const MIN_M = { run: 100, swim: 40 }, MAX_SEC = 75; // shorter can't be timed fairly by hand; longer is more heart than muscle
const VO2 = { men: [30, 36, 44, 52, 62], women: [26, 32, 39, 47, 56] };
const BIKE = [18, 23, 28, 34, 40]; // km/h, steady
const mid = (r) => (r[0] + r[1]) / 2;

// A value on the shared scale: one step (33) at the first mark, 100 at the third, 167 at the last.
export function scoreOn(v, marks) {
  if (!(v > 0)) return 0;
  if (v < marks[0]) return (STEP * v) / marks[0];
  for (let i = 1; i < 5; i++) if (v < marks[i]) return STEP * (i + (v - marks[i - 1]) / (marks[i] - marks[i - 1]));
  return TOP;
}
export const markOf = (v, s = Math.round(v)) => (s < STEP ? 'Starting out' : s < 2 * STEP ? 'Beginner' : s < 90 ? 'Below average' : s < 110 ? 'Average' : s < 4 * STEP ? 'Above average' : s < TOP - 0.5 ? 'Advanced' : 'Elite');
function recordTime(sport, m, who) {
  const T = RECORDS[sport], j = who === 'women' ? 2 : 1; let i = 0;
  while (i < T.length - 2 && m > T[i + 1][0]) i++;
  const [a, b] = [T[i], T[i + 1]], k = Math.log(b[j] / a[j]) / Math.log(b[0] / a[0]);
  return a[j] * (m / a[0]) ** k;
}
const single = (kg, s) => { const n = Number(s.reps) + (Number(s.rir) || 0), r = singleRange({ kg, reps: s.reps, rir: s.rir }); return r ? mid(r) : kg * (1 + Math.min(20, n) / 30); };

// One set on the scale, or null when there's no fair mark for it.
function setScore(name, s, by, kg, who) {
  const n = name.toLowerCase(), f = (r) => (who === 'women' ? r[2] : 1), on = (v, r) => ({ s: scoreOn(v, r[1].map((x) => x * f(r))), trust: r[3] ?? 1 });
  const find = (T) => T.find(([re]) => re.test(n));
  if (by === 'time') { const r = find(HOLDS); return r && s.sec > 0 ? on(s.sec, r) : null; }
  // beyond any human jump means a distance was logged as a height, so it says nothing
  if (by === 'dist') { const r = find(JUMPS); return r && s.m > 0 && s.m < r[1][4] * 1.35 ? on(s.m, r) : null; }
  if (!(s.reps > 0)) return null;
  const r = find(LIFTS), own = r?.[4] === 'total';
  if (r && (own || s.kg > 0)) {
    if (own && /assisted|machine/.test(n)) return null;
    // dumbbell presses and rows are logged per hand
    const load = (Number(s.kg) || 0) * (/dumbbell|\bdb\b/.test(n) && /press|bench|row/.test(n) ? 2 : 1) + (own ? kg : 0);
    return on(single(load, s) / kg, r);
  }
  const p = !(s.kg > 0) && find(REPS); return p ? on(Number(s.reps), p) : null;
}

// Every result: one per exercise (or rep distance, or kind of cardio) per session.
// { key, name, ms, id, s: its score, trust, map: muscle links, set | rep | cardio: what it was }
export function resultsOf(workouts, profile) {
  const kg = profile.bodyKg, who = profile.standards, own = profile.muscles || {}, out = [];
  const hrMax = Math.max(Number(profile.maxHr) || 190, ...workouts.filter((w) => w.sport === 'run').map((w) => (w.avgHr || 0) + 6)), hrRest = Number(profile.restHr) || 60;
  for (const w of workouts) {
    const best = new Map(), put = (key, r) => { const h = best.get(key); if (!h || r.s > h.s) best.set(key, { key, ms: w.startMs, id: w.id, ...r }); };
    for (const e of w.exercises || []) {
      const by = byOf(e);
      for (const s of e.sets || []) {
        if (!isMain(s)) continue;
        // a "box jump" of 7 feet was a jump forward, not up
        const name = by === 'dist' && s.m > 1.65 && /box jump/i.test(e.name) ? 'Broad jump' : e.name.trim(), raw = musclesOf(name, own), r = raw && setScore(name, s, by, kg, who); if (!r) continue;
        const main = Math.max(...Object.values(raw)); // links are next to the muscle it works most
        put(liftKey(name), { name, ...r, map: Object.fromEntries(Object.entries(raw).map(([m, c]) => [m, c / main])), set: s, by });
      }
    }
    const sp = w.sport === 'sprint' ? 'run' : w.sport, reps = Array.isArray(w.laps) ? w.laps.filter((l) => isMain(l)) : [];
    if (w.repM > 0 && w.repSec > 0) reps.push({ m: w.repM, sec: w.repSec });
    for (const l of reps) {
      if (!(l.m > 0 && l.sec > 0)) continue;
      if (SPRINT[sp] && l.sec <= MAX_SEC && l.m >= MIN_M[sp]) put(`rep:${sp}:${Math.round(l.m)}`, { name: sportById(sp).name, s: scoreOn(recordTime(sp, l.m, who) / l.sec, SHARE[sp]), trust: 1, map: SPRINT[sp], rep: l });
      // hard reps with rests flatter you a little next to one straight effort
      if (sp === 'run' && l.sec >= 150 && l.sec <= 1200) put('heart:reps', { name: 'Hard run reps', s: scoreOn(vdot(l.m, l.sec) * 0.95, VO2[who]), trust: 1, map: { [HEART]: 1 }, rep: l });
    }
    const sec = w.movingSec || w.durationSec, mins = sec / 60, kind = sportById(w.sport).kind;
    if (kind === 'cardio' && !w.recovery && !reps.length && w.distanceM > 0 && mins >= 10 && !['speed', 'mixed'].includes(w.cardioMode)) {
      const v = w.distanceM / mins, cardio = { m: w.distanceM, sec };
      if (sp === 'run') {
        const share = (w.avgHr - hrRest) / (hrMax - hrRest), raced = vdot(w.distanceM, sec);
        // pace for your heart rate says what an easy run hides; without it, only the pace counts
        put('heart:run', { name: 'Run', s: scoreOn(Math.max(raced, share >= 0.6 ? vo2(v) / Math.min(0.97, share) : 0), VO2[who]), trust: 0.95, map: { [HEART]: 1 }, cardio: { ...cardio, hr: w.avgHr } });
      } else if (sp === 'swim' && w.distanceM >= 300) put('heart:swim', { name: 'Swim', s: scoreOn(recordTime('swim', Math.min(1500, w.distanceM), who) / sec, SHARE.swim), trust: 0.85, map: { [HEART]: 1 }, cardio });
      else if (sp === 'bike') put('heart:bike', { name: 'Bike', s: scoreOn(v * 0.06, BIKE.map((x) => (who === 'women' ? x * 0.9 : x))), trust: 0.8, map: { [HEART]: 1 }, cardio });
    }
    out.push(...best.values());
  }
  return out.sort((a, b) => a.ms - b.ms);
}

const keep = (ms, now, heart) => { const d = (now - ms) / DAY, [full, floor, tau] = heart ? [14, 0.55, 90] : [28, 0.7, 180]; return d <= full ? 1 : floor + (1 - floor) * Math.exp(-(d - full) / tau); };
const link = (c) => Math.sqrt(Math.min(1, c)); // a half helper speaks for 71%, a tenth for 32%

// Every muscle on one date. { id: { index, from: [{ r: the result, n: sessions, now: what it's worth today, v: for this muscle }] } }
export function indexAt(results, now = Date.now()) {
  const ex = new Map();
  for (const r of results) {
    if (r.ms > now || r.ms < now - HISTORY * DAY) continue;
    const v = r.s * keep(r.ms, now, !!r.map[HEART]); let x = ex.get(r.key);
    if (!x) ex.set(r.key, (x = { r, best: 0, n: 0 }));
    x.n++; if (v >= x.best) { x.best = v; x.r = r; }
  }
  const out = Object.fromEntries(Object.keys(NAMES).map((k) => [k, { index: null, from: [] }]));
  for (const x of ex.values()) {
    const worth = x.best * (0.88 + 0.02 * Math.min(6, x.n)) * x.r.trust;
    for (const m in x.r.map) if (x.r.map[m] >= 0.1) out[m].from.push({ r: x.r, n: x.n, now: worth, v: worth * link(x.r.map[m]) });
  }
  for (const k in out) {
    const l = out[k].from.sort((a, b) => b.v - a.v); if (!l.length) continue;
    out[k].index = l.slice(1).reduce((i, x) => i + (TOP - i) * 0.06 * (x.v / TOP), l[0].v);
  }
  return out;
}

// Upkeep, 0 to 100, and when each was last worked. Strength work only: lifts, holds, jumps and short reps.
export function upkeepOf(workouts, own = {}, now = Date.now()) {
  const out = Object.fromEntries(Object.keys(NAMES).map((k) => [k, { week: 0, up: 0, last: null }])), TAU = 28;
  for (const w of workouts) {
    const d = (now - w.startMs) / DAY; if (d < 0 || d > 400) continue;
    const f = Math.exp(-d / TAU) / (TAU / 7), lift = sportById(w.sport).kind === 'lift', cardio = sportById(w.sport).kind === 'cardio';
    const add = (k, v, top = v) => { if (!(v > 0)) return; out[k].week += v * f; if (v >= 0.4 && v >= top * 0.3 && !(out[k].last > w.startMs)) out[k].last = w.startMs; };
    // hard minutes count double, as in the usual advice of 150 easy or 75 hard minutes a week
    if (cardio && w.sport !== 'walk') { const hard = ['threshold', 'vo2', 'middle', 'race', 'speed', 'sprint'].includes(w.intention) || w.avgHr >= 165; add(HEART, ((w.movingSec || w.durationSec || 0) / 60) * (hard ? 2 : 1)); }
    const short = Array.isArray(w.laps) ? w.laps.filter((l) => isMain(l) && (l.sec > 0 ? l.sec <= MAX_SEC : l.m <= 400)) : [];
    if (!lift && !short.length) continue;
    for (const p of workOf(lift ? w : { ...w, laps: short }, own).parts) if (lift || / reps$/.test(p.label)) for (const m in p.muscles) add(m, p.muscles[m], Math.max(...Object.values(p.muscles)));
  }
  for (const k in out) out[k].up = Math.min(100, (out[k].week / (k === HEART ? 150 : 10)) * 100);
  return out;
}

const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
export const averageOf = (I, ids) => mean(ids.map((k) => I[k].index).filter((v) => v != null));
