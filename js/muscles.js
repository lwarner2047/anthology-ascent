// MUSCLES: what every session worked, across sports, in "hard-set credits".
//
// One hard set gives its main muscles 1 and its helpers ½. The half comes from lifting research
// (counting helper sets as half predicted growth and strength best: Pelland et al. 2025). Everything
// outside lifting is a judgment: a sprint is worth about one hard set, steady work far less per
// 10 minutes. Supporting work counts here too, because muscles don't know what a set was for.
// This says how much work a muscle got, never "at risk".

import { sportById } from './sports.js';
import { isMain, typeOf } from './sets.js';
import { aerobicShare, testOf } from './scale.js';

export const MUSCLES = { sh: 'Shoulders', ch: 'Chest', bi: 'Biceps', tr: 'Triceps', fo: 'Forearms', ub: 'Upper back', la: 'Lats', co: 'Core', lb: 'Lower back', gl: 'Glutes', hf: 'Hip flexors', qu: 'Quads', ha: 'Hamstrings', ca: 'Calves' };
export const FAMILIES = ['Lifting', 'Running', 'Swimming', 'Cycling', 'Sport'];
const FAM = { run: 1, sprint: 1, hike: 1, walk: 1, elliptical: 1, swim: 2, bike: 3, lift: 0, calisthenics: 0 };
const norm = (s) => String(s || '').trim().toLowerCase();

// Exercises by name. The first match wins, so the particular ones come before the general.
const EX = [
  [/reverse plank|rev\.? plank/, { gl: 0.7, ha: 0.5, lb: 0.5, sh: 0.3 }], [/horse stance|wall sit/, { qu: 1, gl: 0.5 }], [/push.?up hold/, { ch: 0.7, tr: 0.7, sh: 0.5, co: 0.5 }],
  [/leg curl|ham(string)? curl|nordic/, { ha: 1 }], [/leg ext/, { qu: 1 }], [/calf|calves/, { ca: 1 }],
  [/leg raise|knee raise|toes to bar/, { co: 1, hf: 0.5 }], [/leg press/, { qu: 1, gl: 0.5 }],
  [/romanian|\brdl\b|good morning|stiff.?leg/, { ha: 1, gl: 1, lb: 0.5, fo: 0.5 }],
  [/deadlift/, { ha: 1, gl: 1, lb: 1, ub: 0.5, la: 0.5, fo: 0.5, qu: 0.5 }],
  [/hip thrust|glute bridge/, { gl: 1, ha: 0.5 }], [/split squat|lunge|step.?up|pistol/, { qu: 1, gl: 1, ha: 0.5 }],
  [/squat/, { qu: 1, gl: 1, lb: 0.5 }],
  [/box jump|broad jump|long jump|triple jump|depth jump|single.?leg jump|vertical|jump squat|plyo/, { qu: 0.7, gl: 0.7, ca: 0.5, ha: 0.3 }], [/pogo|jump rope|skipping|double.?under/, { ca: 0.6, fo: 0.2 }],
  [/carry|farmer|suitcase/, { fo: 1, ub: 0.5, co: 0.5, gl: 0.3, ca: 0.3 }],
  [/swing/, { gl: 1, ha: 1, lb: 0.5, fo: 0.5 }], [/clean|snatch|\bjerk/, { gl: 1, ha: 0.5, qu: 0.5, ub: 1, sh: 0.5 }],
  [/slam|ball throw|med(icine)? ball/, { co: 0.5, la: 0.5, sh: 0.5, tr: 0.3 }],
  [/face pull|rear delt|reverse fly/, { ub: 1, sh: 0.5 }], [/shrug/, { ub: 1, fo: 0.5 }], [/upright row/, { sh: 1, ub: 0.5, bi: 0.5 }],
  [/pull.?up|chin.?up|pull.?down|muscle.?up/, { la: 1, bi: 0.5, ub: 0.5, fo: 0.5 }], [/\brow/, { ub: 1, la: 1, bi: 0.5, fo: 0.5 }], [/pullover/, { la: 1, ch: 0.5 }],
  [/skull|tricep|push.?down|kick.?back|jm press/, { tr: 1 }], [/wrist|dead hang|grip/, { fo: 1 }], [/curl/, { bi: 1, fo: 0.5 }],
  [/lateral raise|front raise|side raise/, { sh: 1 }], [/pallof|plank|crunch|sit.?up|\bab\b|abs\b|dead bug|twist|rollout|hollow|v.?up|woodchop/, { co: 1 }],
  [/back ext|hyperext|superman/, { lb: 1, gl: 0.5, ha: 0.5 }], [/overhead|shoulder press|military|push press|arnold|handstand|landmine press|\bohp\b/, { sh: 1, tr: 0.5 }],
  [/\bfly|\bflye|pec deck|crossover/, { ch: 1, sh: 0.5 }], [/\bdip/, { ch: 1, tr: 1, sh: 0.5 }], [/bench|push.?up|press.?up|chest press|incline|decline/, { ch: 1, tr: 0.5, sh: 0.5 }],
];
export function musclesOf(name, own = {}) {
  const n = norm(name);
  return own?.[n] || EX.find(([re]) => re.test(n))?.[1] || null;
}

// Per all-out rep, and per 10 minutes easy or hard.
const RUN = { rep: { ha: 1, gl: 1, hf: 0.5, ca: 0.5, qu: 0.5, co: 0.2 }, easy: { ca: 0.3, qu: 0.25, ha: 0.15, gl: 0.15, hf: 0.1 }, hard: { ca: 0.5, ha: 0.4, qu: 0.35, gl: 0.35, hf: 0.3, co: 0.1 } };
const SWIM = { rep: { la: 0.8, ch: 0.5, tr: 0.5, sh: 0.5, ub: 0.4, co: 0.3, fo: 0.3, ha: 0.1, gl: 0.1, qu: 0.1 }, easy: { la: 0.4, sh: 0.35, tr: 0.25, ch: 0.2, ub: 0.2, co: 0.1, fo: 0.1 }, hard: { la: 0.6, sh: 0.5, tr: 0.4, ch: 0.3, ub: 0.3, co: 0.2, fo: 0.2 } };
const BIKE = { rep: { qu: 1, gl: 0.5, ha: 0.5, ca: 0.5 }, easy: { qu: 0.3, gl: 0.2, ca: 0.1, ha: 0.1 }, hard: { qu: 0.6, gl: 0.4, ha: 0.2, ca: 0.2 } };
const WORK = {
  run: RUN, sprint: RUN, swim: SWIM, bike: BIKE,
  hike: { easy: { qu: 0.3, gl: 0.3, ca: 0.3, ha: 0.1 } }, walk: { easy: { ca: 0.1, gl: 0.05 } },
  tennis: { easy: { ca: 0.3, qu: 0.3, sh: 0.3, fo: 0.3, co: 0.2, gl: 0.2, ha: 0.15 } }, soccer: { easy: { ha: 0.35, qu: 0.35, ca: 0.35, gl: 0.3, hf: 0.3, co: 0.1 } },
  row: { rep: { la: 0.8, ub: 0.8, qu: 0.8, gl: 0.5, bi: 0.4, ha: 0.4, lb: 0.4, fo: 0.4 }, easy: { la: 0.3, ub: 0.3, qu: 0.3, gl: 0.2, bi: 0.1, ha: 0.15, lb: 0.15, fo: 0.15 }, hard: { la: 0.5, ub: 0.5, qu: 0.5, gl: 0.35, bi: 0.2, ha: 0.25, lb: 0.25, fo: 0.25 } },
  elliptical: { easy: { qu: 0.25, gl: 0.2, ca: 0.1, ha: 0.1 }, hard: { qu: 0.45, gl: 0.35, ca: 0.2, ha: 0.2 } },
  pickleball: { easy: { ca: 0.25, qu: 0.25, sh: 0.2, fo: 0.25, gl: 0.15, co: 0.1 } }, basketball: { easy: { ca: 0.4, qu: 0.35, gl: 0.3, ha: 0.25, sh: 0.1, co: 0.1 } }, volleyball: { easy: { ca: 0.3, qu: 0.3, gl: 0.2, sh: 0.3, co: 0.1 } },
  climbing: { easy: { fo: 0.8, la: 0.5, bi: 0.4, ub: 0.3, co: 0.3 } }, martial: { easy: { co: 0.3, sh: 0.3, qu: 0.25, gl: 0.25, ca: 0.2, hf: 0.2 } }, yoga: { easy: { co: 0.15, sh: 0.1, gl: 0.1 } },
  discgolf: { easy: { co: 0.05, sh: 0.05, ca: 0.05, gl: 0.03 } },
  golf: { easy: { co: 0.05, lb: 0.05, gl: 0.03, ca: 0.03, fo: 0.03 } },
};
const HARD = ['threshold', 'vo2', 'middle', 'race'];
const PACE = { swim: 1.2, bike: 0.12 }; // seconds a metre, for a rep logged without a time (others: 0.36)

// What one session worked: [{ label, muscles: { ha: 2.5 }, sup }] and the exercise names it couldn't place.
export function workOf(w, own = {}) {
  const sp = sportById(w.sport), parts = [], unknown = [];
  const add = (label, map, k, sup = false) => { if (map && k > 0) parts.push({ label, sup, muscles: Object.fromEntries(Object.entries(map).map(([m, v]) => [m, v * k])) }); };
  if (sp.kind === 'lift') {
    for (const e of w.exercises || []) {
      const map = musclesOf(e.name, own), sets = (e.sets || []).filter((s) => s.reps > 0);
      if (!sets.length) continue;
      if (!map) { unknown.push(e.name.trim()); continue; }
      const size = (s) => ({ warm: 0.2, cool: 0.2, drill: 0.3 }[typeOf(s)] ?? (s.rir > 3 ? 0.5 : 1));
      const sum = (l) => l.reduce((a, s) => a + size(s), 0);
      add(e.name.trim(), map, sum(sets.filter(isMain)), !!e.acc);
      add(e.name.trim(), map, sum(sets.filter((s) => !isMain(s))), true);
    }
    return { parts, unknown };
  }
  const W = WORK[w.sport];
  if (!W) return { parts, unknown };
  const laps = Array.isArray(w.laps) ? w.laps : [], test = sp.kind === 'cardio' && !w.recovery ? testOf(w) : 'steady', mins = (w.movingSec || w.durationSec || 0) / 600;
  if (W.rep && laps.length && test !== 'steady') {
    const all = {}, sup = {};
    const put = (to, map, k) => { for (const m in map) to[m] = (to[m] || 0) + map[m] * k; };
    for (const r of laps) {
      const sec = r.sec || (r.m || 0) * (PACE[w.sport] || 0.36);
      if (!isMain(r)) { put(sup, W.easy, sec / 600); continue; }
      const a = aerobicShare(sec); // a short rep is worth a hard set, a long one its minutes
      put(all, W.rep, 1 - a); put(all, W.hard, (a * sec) / 600);
    }
    add(`${sp.name} reps`, all, 1); add(`${sp.name}, supporting`, sup, 1, true);
  } else if (W.rep && test === 'best' && w.repSec > 0) add(`${sp.name}, best rep only`, W.rep, 1 - aerobicShare(w.repSec)); // the rest of the reps weren't logged
  else add(sp.name, (HARD.includes(w.intention) && W.hard) || W.easy, mins, !!w.recovery);
  return { parts, unknown };
}

const DAY = 86400000;
// The two sides of the body, and each muscle's opposite. Presses, dips and squats are front; pulls,
// hinges, curls and calves are back (the owner's own split of their lifting days).
export const FRONT = ['sh', 'ch', 'tr', 'co', 'hf', 'qu'], BACK = ['ub', 'la', 'bi', 'fo', 'lb', 'gl', 'ha', 'ca'];
export const PAIRS = [['ch', 'ub'], ['sh', 'la'], ['tr', 'bi'], ['co', 'lb'], ['hf', 'gl'], ['qu', 'ha'], [null, 'ca'], [null, 'fo']];
export const sideOf = (map) => { let f = 0, b = 0; for (const m in map || {}) FRONT.includes(m) ? (f += map[m]) : (b += map[m]); return !map ? null : f >= b ? 'front' : 'back'; };

// Every muscle's sets over the last `days`: { rows: [{ id, name, total, sup, fam: by sport family, from: sources }], unknown }
export function muscleSpan(workouts, own = {}, days = 365, now = Date.now()) {
  const from = now - days * DAY, keys = Object.keys(MUSCLES), at = Object.fromEntries(keys.map((k) => [k, { total: 0, sup: 0, fam: FAMILIES.map(() => 0), from: new Map() }])), unknown = new Set();
  for (const w of workouts) {
    if (w.startMs < from || w.startMs > now) continue;
    const { parts, unknown: u } = workOf(w, own), f = FAM[w.sport] ?? 4;
    u.forEach((n) => unknown.add(n));
    for (const p of parts) for (const m in p.muscles) {
      const x = at[m], v = p.muscles[m], key = p.label + (p.sup ? '|s' : '');
      x.total += v; x.fam[f] += v; if (p.sup) x.sup += v;
      const y = x.from.get(key) || { label: p.label, sup: p.sup, fam: f, v: 0 };
      y.v += v; x.from.set(key, y);
    }
  }
  const rows = keys.map((id) => ({ id, name: MUSCLES[id], total: at[id].total, sup: at[id].sup, fam: at[id].fam, from: [...at[id].from.values()].sort((a, b) => b.v - a.v) })).sort((a, b) => b.total - a.total);
  return { rows, unknown: [...unknown] };
}

// Sets in each of the last 12 calendar months: { months: [ms of the 1st], at: { muscle: [12 numbers] } }
export function muscleYear(workouts, own = {}, now = Date.now()) {
  const d = new Date(now), months = Array.from({ length: 12 }, (_, i) => new Date(d.getFullYear(), d.getMonth() - 11 + i, 1).getTime());
  const at = Object.fromEntries(Object.keys(MUSCLES).map((k) => [k, new Array(12).fill(0)]));
  for (const w of workouts) {
    if (w.startMs < months[0] || w.startMs > now) continue;
    const i = months.findLastIndex((m) => m <= w.startMs);
    for (const p of workOf(w, own).parts) for (const m in p.muscles) at[m][i] += p.muscles[m];
  }
  return { months, at };
}

const mid = (l) => { const s = [...l].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export function change(pts) { const v = pts.map((p) => p[1]), k = v.length < 6 ? 2 : 3, was = mid(v.slice(0, k)), is = mid(v.slice(-k)); return { was, is, pct: (is / was - 1) * 100 }; }
// How you've grown: everything done on at least 4 days in the last 12 months. The middle of your first
// sessions against the middle of your last ones (three each, two with fewer than six), so one good or bad
// day doesn't decide it. `muscles` are the ones it mainly works, so each muscle's growth can be read from it.
export function growthOf(workouts, scores, own = {}, now = Date.now()) {
  const by = new Map();
  const add = (k, w, v, info) => { if (!(v > 0)) return; if (!by.has(k)) by.set(k, { pts: [], ...info }); by.get(k).pts.push([w.startMs, v]); };
  const main = (map) => Object.keys(map || {}).filter((m) => map[m] >= 0.8);
  for (const w of [...workouts].sort((a, b) => a.startMs - b.startMs)) {
    if (w.startMs < now - 365 * DAY || w.startMs > now) continue;
    const s = scores.get(w.id), sp = sportById(w.sport);
    for (const e of s?.exercises || []) add(e.group, w, e.raw, { name: e.name.trim(), kind: e.by || (e.kgRaw ? 'lift' : 'reps'), muscles: main(musclesOf(e.name, own)) });
    if (sp.kind !== 'cardio' || w.recovery) continue;
    const t = /^speed:\w+:t(\d+)/.exec(s?.group || '');
    if (t) add(s.group, w, s.raw, { name: `${sp.name} ${Math.floor(t[1] / 60)}:${String(t[1] % 60).padStart(2, '0')} reps`, kind: 'steady', muscles: [] });
    else if (w.repM > 0 && w.repSec > 0) add(`rep:${w.sport}:${Math.round(w.repM)}`, w, w.repM / w.repSec, { name: sp.name, kind: 'rep', m: w.repM, muscles: w.repSec <= 90 ? main(WORK[w.sport]?.rep) : [] });
    else if (s?.mode === 'endurance' && s.raw > 0) add(s.group, w, s.raw, { name: `${sp.name}, steady`, kind: 'steady', muscles: [] });
  }
  return [...by.values()].filter((x) => x.pts.length >= 4).map((x) => {
    return { ...x, ...change(x.pts) };
  }).sort((a, b) => b.pct - a.pct);
}
