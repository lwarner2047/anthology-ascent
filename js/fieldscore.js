// FIELD SCORE: how you performed today compared with your own normal, like an IQ scale.
//
//   Field score = 100 + 15 × z        z = (today − your typical) ÷ your usual spread
//
// Every session is compared only with sessions of the same kind (bench with bench, your
// runs with your runs, tennis with tennis), so sports never compete with each other.
//
// Your "normal" is a fading average: recent sessions count most, and a session one period
// old (12 weeks unless you change it) counts half. Typical = weighted median, spread =
// weighted median absolute deviation, with a floor so tiny day-to-day variation can't
// blow scores up. Scores are capped at 55–145.
//
// Only earlier sessions count, so a session's score never changes when you log later ones.
// Until a kind has 8 earlier sessions it's "calibrating": the score shown is provisional
// (compared with every other session of that kind) and marked with a ~.
//
// Raw measure per mode (higher = better):
//   endurance   run/bike/hike: hill-adjusted metres per minute ÷ beats above resting HR
//               (no heart rate: running fitness (VDOT) for runs, speed otherwise)
//               swim: metres per minute of swimming
//   speed       reps over a set distance: fastest and average for speed work, average and how many
//               for repeats and threshold reps. GPS top speed for imported runs without reps
//   strength    per exercise, estimated 1-rep max: kg × (1 + (reps + reps in reserve) ÷ 30).
//               Your best main set, and that number added up over every hard main set.
//   sport       tennis: share of games won · golf: handicap differential (lower is better)
//               anything else: your 1–10 performance rating
//
// The two halves of a speed or strength score are weighted by the effort scale (scale.js), and
// earlier sessions count more the closer they sit on it.
//
// Lift sessions: each exercise gets its own score. The session is the hard-set-weighted mean
// of the counted exercises' z, re-scored against your past lift sessions. Accessories you
// tick are not counted, nor are sets marked warm-up, finisher or cool-down; recovery sessions are not scored and stay out of every baseline.

import { sportById } from './sports.js';
import { vdot } from './climb.js';
import { byOf, valueOf, fmtVal } from './measure.js';
import { isMain } from './sets.js';
import { repDist, fmtRep, bestRep, byClock } from './reps.js';
import { alike, cardioModeOf, mainReps, setsShare, repsShare, shareOf, testOf } from './scale.js';

export { cardioModeOf };

const DAY = 86400000;
export const MIN_N = 8;
export const DEFAULT_PERIOD_WEEKS = 12;
const MAX_KMH = 36; // GPS "best pace" faster than this is a spike, not a sprint
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const toFs = (z) => Math.round(clamp(100 + 15 * z, 55, 145));

// spread floors: rel = share of the typical value, abs = fixed amount
const FLOORS = {
  end: { rel: 0.03 }, swim: { rel: 0.03 }, vdot: { rel: 0.02 }, speed: { rel: 0.03 },
  hold: { rel: 0.08 }, jump: { rel: 0.03 }, par: { abs: 2 },
  str: { rel: 0.04 }, strbw: { rel: 0.04, abs: 1 }, work: { rel: 0.08 }, games: { abs: 0.08 }, golf: { abs: 3 }, perf: { abs: 1 },
  liftsession: { abs: 0.5 },
};

export const restHrOf = (profile) => Number(profile.restHr) || 60;

// The period in effect at a moment (changing it only affects sessions from then on).
export function periodWeeksAt(profile, ms) {
  const log = (profile.periodLog || []).filter((p) => p.fromMs <= ms).sort((a, b) => a.fromMs - b.fromMs);
  return log.length ? log[log.length - 1].weeks : Number(profile.periodWeeks) || DEFAULT_PERIOD_WEEKS;
}

const normName = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const hardSet = (s) => s.reps > 0 && (s.rir == null || s.rir === '' || Number(s.rir) <= 3);

// ---------------------------------------------------------------- raw measures
// Returns the things a workout is measured by: { key, group, mode, raw, label, ex?, w }
function itemsOf(w, profile) {
  const sp = sportById(w.sport);
  const out = [];
  const mins = (w.durationSec || 0) / 60;
  if (sp.kind === 'cardio') {
    const mode = cardioModeOf(w), test = testOf(w), a = shareOf(w);
    if (mode === 'mixed') return { why: 'Run/walk mix: pace per heartbeat isn’t comparable. Set it to endurance or speed to score it.' };
    if (mode === 'speed' || test === 'held') {
      const best = bestRep(mainReps(w)), mains = mainReps(w).filter((r) => r.m > 0), count = (r) => mains.filter((x) => Math.round(x.m) === Math.round(r.m)).length;
      const clock = byClock(mainReps(w));
      if (clock) {
        const speed = (r) => (r.m / r.sec) * 3.6, avg = clock.reduce((s, r) => s + speed(r), 0) / clock.length, sec = Math.round(clock[0].sec), held = test === 'held';
        out.push({ group: `speed:${sp.id}:t${sec}${held ? ':held' : ''}`, floor: 'speed', mode: 'speed', test, a, raw: held ? avg * clock.length ** RIEGEL : Math.max(...clock.map(speed)), second: avg, floor2: 'speed', label: `${clock.length} × ${fmtRep(sec)}, averaging ${repDist((avg / 3.6) * sec)}` });
      } else if (test === 'held' && mains.length >= 3 && mains.every((r) => count(r) < 3) && new Set(mains.map((r) => Math.round(r.m))).size > 2) {
        // a ladder or pyramid: no distance is done often enough to stand for the day, so all of it counts
        const m = mains.reduce((s, r) => s + r.m, 0), sec = mains.reduce((s, r) => s + r.sec, 0), avg = (m / sec) * 3.6;
        out.push({ group: `speed:${sp.id}:mix:held`, floor: 'speed', mode: 'speed', test, a, raw: avg * (m / 1000) ** RIEGEL, second: avg, floor2: 'speed', label: `${mains.length} mixed reps, ${repDist(m)} in ${fmtRep(sec)}` });
      } else if (best) {
        // the reps over the distance you did most; an older session kept only its best one
        const all = Array.isArray(w.laps) ? mainReps(w).filter((r) => Math.round(r.m) === Math.round(best.m)) : [];
        const speed = (r) => (r.m / r.sec) * 3.6, avg = all.length ? all.reduce((s, r) => s + speed(r), 0) / all.length : null;
        const avgSec = avg ? (best.m / avg) * 3.6 : null, base = { group: `speed:${sp.id}:${Math.round(best.m)}`, floor: 'speed', mode: 'speed', test, a };
        if (test === 'held' && avg) out.push({ ...base, group: `${base.group}:held`, raw: avg * all.length ** RIEGEL, second: all.length > 1 ? avg : null, floor2: 'speed', label: `${all.length} × ${repDist(best.m)}, averaging ${fmtRep(avgSec)}` });
        else out.push({ ...base, raw: speed(best), second: all.length > 1 ? avg : null, floor2: 'speed', label: `${repDist(best.m)} in ${fmtRep(+best.sec)} · ${speed(best).toFixed(1)} km/h${all.length > 1 ? ` · averaged ${fmtRep(avgSec)}` : ''}`, count: all.length || 1 });
        // other distances the same day, each against its own past
        if (test === 'best') for (const d of new Set(mains.map((r) => Math.round(r.m)))) {
          if (d === Math.round(best.m)) continue;
          const same = mains.filter((r) => Math.round(r.m) === d), fast = same.reduce((x, r) => (r.sec < x.sec ? r : x)), mean = same.reduce((s, r) => s + speed(r), 0) / same.length;
          out.push({ group: `speed:${sp.id}:${d}`, floor: 'speed', mode: 'speed', test, a: repsShare(same), raw: speed(fast), second: same.length > 1 ? mean : null, floor2: 'speed', count: same.length, label: `${repDist(fast.m)} in ${fmtRep(+fast.sec)}${same.length > 1 ? ` · averaged ${fmtRep((fast.m / mean) * 3.6)}` : ''}` });
        }
      } else if (w.repM > 0 && w.repSec > 0) {
        const kmh = (w.repM / w.repSec) * 3.6;
        out.push({ group: `speed:${sp.id}:${Math.round(w.repM)}`, floor: 'speed', mode, raw: kmh, label: `${repDist(w.repM)} in ${fmtRep(+w.repSec)} · ${kmh.toFixed(1)} km/h` });
      } else if (w.bestPaceSec > 0) {
        const kmh = 3600 / w.bestPaceSec;
        if (kmh > MAX_KMH) return { why: `GPS top speed (${kmh.toFixed(0)} km/h) looks like a spike. Add your best rep to score it.` };
        out.push({ group: `speed:${sp.id}:gps`, floor: 'speed', mode, raw: kmh, label: `${kmh.toFixed(1)} km/h top speed (GPS)` });
      } else return { why: 'Add a main rep with its distance and time to score speed.' };
    } else if (sp.id === 'swim') {
      const sec = w.movingSec || w.durationSec;
      if (!(w.distanceM > 0 && sec > 0)) return { why: 'Add distance and time to score this swim.' };
      const mpm = w.distanceM / (sec / 60);
      out.push({ group: 'swim', floor: 'swim', mode, a, raw: mpm, label: `${Math.round(6000 / mpm)} s per 100 m` });
    } else {
      if (!(w.distanceM > 0 && mins > 0)) return { why: 'Add distance and time to score this session.' };
      const flat = w.distanceM + 8 * (w.ascentM || 0);
      const rest = restHrOf(profile);
      if (w.avgHr > rest + 10 && sp.eff) {
        const raw = flat / mins / (w.avgHr - rest);
        out.push({ group: `end:${sp.id}`, floor: 'end', mode, a, raw, label: `${raw.toFixed(2)} m/min per beat above rest` });
      } else if (sp.id === 'run' && w.distanceM >= 1000) {
        const v = vdot(w.distanceM, w.durationSec);
        out.push({ group: 'end:run:vdot', floor: 'vdot', mode, a, raw: v, label: `running fitness ${v.toFixed(1)} (no heart rate)` });
      } else {
        const raw = flat / mins;
        out.push({ group: `end:${sp.id}:speed`, floor: 'end', mode, a, raw, label: `${(raw * 0.06).toFixed(1)} km/h (no heart rate)` });
      }
    }
    return { items: out };
  }

  if (sp.kind === 'lift') {
    let unscored = false;
    for (const ex of w.exercises || []) {
      const name = normName(ex.name), by = byOf(ex);
      const all = (ex.sets || []).filter((s) => s.reps > 0);
      const sets = all.filter(isMain).map((s) => ({ kg: Number(s.kg) || 0, reps: Number(s.reps) || 0, rir: s.rir === '' || s.rir == null ? null : Number(s.rir) }));
      if (all.length && !sets.length) unscored = true;
      if (!name || !sets.length) continue;
      if (by) {
        // a hold on its longest set and its total time; a jump or throw on its furthest only
        const mine = (ex.sets || []).filter((s) => s.reps > 0 && isMain(s) && valueOf(s, by) > 0), load = mine.some((s) => s.kg > 0), v = (s) => valueOf(s, by) * (load ? Number(s.kg) || 0 : 1);
        if (!mine.length) continue;
        const top = Math.max(...mine.map(v)), best = mine.find((s) => v(s) === top);
        out.push({ group: `str:${name}:${by}${load ? ':kg' : ''}`, floor: by === 'time' ? 'hold' : 'jump', mode: 'strength', test: 'best', a: setsShare(mine), raw: top, ...(by === 'time' ? { second: mine.reduce((x, s) => x + v(s), 0), floor2: 'work', volume: true } : {}),
          ex: { name: ex.name.trim(), acc: !!ex.acc, by, best: `${by === 'time' ? 'longest' : 'best'} ${fmtVal(valueOf(best, by), by)}`, hard: mine.length, sets: mine.length, other: all.length - mine.length } });
        continue;
      }
      // One Strength score: the best set (peak) and the work (every hard set), on the same measure.
      const bw = sets.every((s) => !s.kg);
      const e1 = (s) => (bw ? s.reps + (s.rir ?? 0) : s.kg * (1 + (s.reps + (s.rir ?? 0)) / 30));
      const hardSets = sets.filter(hardSet), hard = hardSets.length;
      const item = { group: `str:${name}${bw ? ':bw' : ''}`, floor: bw ? 'strbw' : 'str', mode: 'strength', test: 'best', a: setsShare(sets), raw: Math.max(...sets.map(e1)), second: hardSets.reduce((a, s) => a + e1(s), 0), floor2: 'work', volume: true, kgRaw: !bw };
      out.push({ ...item, ex: { name: ex.name.trim(), acc: !!ex.acc, hard: Math.max(1, hard), sets: sets.length, other: all.length - sets.length } });
    }
    return out.length ? { items: out } : { why: unscored ? 'No main sets, so there’s nothing to score. Warm-ups, finishers and cool-downs aren’t counted.' : 'Add exercises with sets to score this lift.' };
  }

  // sport
  if (sp.outcome === 'games' && w.games && (w.games.won > 0 || w.games.lost > 0)) {
    const share = w.games.won / (w.games.won + w.games.lost);
    out.push({ group: `sport:${sp.id}:games`, floor: 'games', mode: 'sport', raw: share, label: `${w.games.won}–${w.games.lost} in games (${Math.round(share * 100)}%)` });
  } else if (sp.outcome === 'golf' && w.golf?.score > 0) {
    const g = w.golf;
    const diff = g.rating > 0 && g.slope > 0 ? (113 / g.slope) * (g.score - g.rating) : g.score;
    out.push({ group: g.rating > 0 && g.slope > 0 ? 'sport:golf:diff' : 'sport:golf:raw', floor: 'golf', mode: 'sport', raw: -diff, label: g.rating > 0 && g.slope > 0 ? `${g.score} · differential ${diff.toFixed(1)}` : `${g.score} strokes` });
  } else if (sp.outcome === 'par' && Number.isFinite(w.golf?.toPar)) {
    const p = w.golf.toPar;
    out.push({ group: `sport:${sp.id}:par`, floor: 'par', mode: 'sport', raw: -p, label: p === 0 ? 'level par' : `${Math.abs(p)} ${p > 0 ? 'over' : 'under'} par` });
  } else if (w.perf > 0) {
    out.push({ group: `sport:${sp.id}:perf`, floor: 'perf', mode: 'sport', raw: Number(w.perf), label: `performance ${w.perf}/10 (your rating)` });
  } else {
    const ask = { games: 'Add games won and lost', golf: 'Add your score (and course rating and slope)', par: 'Add your score against par', rating: 'Rate how well you played (1–10)' }[sp.outcome];
    return { why: `${ask} to score this session.` };
  }
  return { items: out };
}

// ---------------------------------------------------------------- statistics
function wQuant(pairs, q) {
  const o = [...pairs].sort((a, b) => a[0] - b[0]);
  const tot = o.reduce((a, p) => a + p[1], 0);
  let c = 0;
  for (const [v, w] of o) { c += w; if (c >= q * tot - 1e-12) return v; }
  return o[o.length - 1][0];
}
function baseline(pairs, floorKey) {
  const med = wQuant(pairs, 0.5);
  const mad = wQuant(pairs.map(([v, w]) => [Math.abs(v - med), w]), 0.5) * 1.4826;
  const f = FLOORS[floorKey] || { rel: 0.05 };
  const spread = Math.max(mad, f.abs ?? 0, f.rel ? f.rel * Math.abs(med) : 0, 1e-9);
  return { med, spread };
}
const weight = (dtMs, weeks) => Math.pow(0.5, Math.abs(dtMs) / (weeks * 7 * DAY));

// Score one measurement against the others in its group. Recent sessions count most, and so do the
// ones closest to it on the effort scale, so a day of heavy doubles is mostly compared with other
// heavy days. It stays provisional until there are 8 earlier ones, 4 of them alike.
export const ALIKE_N = 4;
function scoreAgainst(it, group, profile) {
  const weeks = periodWeeksAt(profile, it.ms);
  const wt = (o) => weight(it.ms - o.ms, weeks) * alike(it.a, o.a);
  const usable = group.filter((o) => o !== it && o.raw != null);
  const earlier = usable.filter((o) => o.ms < it.ms), n = earlier.length;
  const near = earlier.filter((o) => alike(it.a, o.a) >= 0.5).length;
  if (n >= MIN_N) {
    const b = baseline(earlier.map((o) => [o.raw, wt(o)]), it.floor), z = (it.raw - b.med) / b.spread;
    return { z, fs: toFs(z), live: near >= ALIKE_N, n, near, ...b };
  }
  if (usable.length < 2) return { z: null, fs: null, live: false, n, near };
  const b = baseline(usable.map((o) => [o.raw, wt(o)]), it.floor), z = (it.raw - b.med) / b.spread;
  return { z, fs: toFs(z), live: false, n, near, ...b };
}

// Two halves, one score. `raw` is the first half and `second` the other; each is compared with the
// same measure in earlier sessions. How they're blended depends on the test:
//   best   anaerobic share × best effort + aerobic share × what you sustained
//   held   average speed × reps ^ 0.06, so holding a pace for longer counts for more. Riegel's race
//          formula says speed drops by that power of distance; using it across reps is a starting value.
//          The average on its own is scored too, only to show what the amount added.
// On a lift, volume moves the score by 5 points at most, up or down.
const RIEGEL = 0.06;
const VOLUME_MAX = 5 / 15;
function scoreItem(it, group, profile) {
  const one = scoreAgainst(it, group, profile);
  if (one.z == null || it.second == null) return one;
  const as = (o) => ({ ms: o.ms, a: o.a, raw: o.second, floor: it.floor2 });
  const me = as(it), two = scoreAgainst(me, group.map((o) => (o === it ? me : as(o))), profile);
  if (two.z == null) return one;
  if (it.test === 'held') return { ...one, two: two.fs, amount: one.fs - two.fs };
  const a = it.a ?? 0, part = a * two.z, v = it.volume ? clamp(part, -VOLUME_MAX, VOLUME_MAX) : part;
  const w1 = 1 - a, z = w1 * one.z + v;
  return { ...one, z, fs: toFs(z), one: one.fs, two: two.fs, w1, w2: a, z1: one.z, z2: two.z, limit: v !== part, volPts: it.volume ? Math.round(15 * v) : null };
}

// ---------------------------------------------------------------- load (effort × minutes)
// Effort from your 1–10 rating if you gave one, else from Garmin's Body Battery drain,
// else from heart rate. Load = effort × minutes.
export function effortOf(w, profile) {
  const hrs = (w.durationSec || 0) / 3600;
  if (w.rpe > 0) return { effort: clamp(+w.rpe, 1, 10), from: 'rating' };
  if (w.bbDrain > 0 && hrs > 0) return { effort: clamp((w.bbDrain / hrs) / 2.2, 1, 10), from: 'Body Battery' };
  if (w.avgHr > 0) {
    const rest = restHrOf(profile), max = Number(profile.maxHr) || 190;
    const hrr = (w.avgHr - rest) / (max - rest);
    return { effort: clamp(1 + 9 * ((hrr - 0.3) / 0.6), 1, 10), from: 'heart rate' };
  }
  return { effort: null, from: null };
}
export function loadOf(w, profile) {
  const e = effortOf(w, profile).effort;
  return e == null ? 0 : Math.round(e * ((w.durationSec || 0) / 60));
}

// ---------------------------------------------------------------- everything
export function scoreAll(workouts, profile = {}) {
  const res = new Map();
  const groups = new Map();
  const add = (it) => { if (!groups.has(it.group)) groups.set(it.group, []); groups.get(it.group).push(it); };
  const perWorkout = [];

  for (const w of [...workouts].sort((a, b) => a.startMs - b.startMs)) {
    const sp = sportById(w.sport);
    const base = { load: loadOf(w, profile), effort: effortOf(w, profile), a: shareOf(w) };
    if (w.recovery) { res.set(w.id, { ...base, status: 'recovery', fs: null, mode: null, why: 'Recovery: counts toward load, not scored.' }); continue; }
    const r = itemsOf(w, profile);
    if (!r.items) { res.set(w.id, { ...base, status: 'unscored', fs: null, mode: sp.kind === 'lift' ? 'lift' : cardioModeOf(w) === 'speed' ? 'speed' : sp.kind === 'sport' ? 'sport' : 'endurance', why: r.why }); continue; }
    const items = r.items.map((it) => ({ ...it, ms: w.startMs, wid: w.id }));
    items.forEach(add);
    perWorkout.push({ w, sp, items, base });
  }

  for (const list of groups.values()) for (const it of list) Object.assign(it, { s: scoreItem(it, list, profile) });

  const liftSessions = [];
  for (const { w, sp, items, base } of perWorkout) {
    if (sp.kind !== 'lift') {
      const it = items[0];
      if (items.length > 1) {
        // several rep distances: averaged, each counting by how many you did
        const use = items.filter((x) => x.s.z != null), n = use.reduce((t, x) => t + x.count, 0), z = n ? use.reduce((t, x) => t + x.s.z * x.count, 0) / n : null, live = n > 0 && use.every((x) => x.s.live);
        const lead = use.includes(it) ? it : use[0] || it;
        res.set(w.id, { ...base, status: live ? 'live' : 'calibrating', mode: it.mode, fs: z == null ? null : toFs(z), z, raw: it.raw, label: it.label, group: it.group, test: it.test, base: { ...lead.s, w1: null, two: null }, provisional: !live, parts: items.map((x) => ({ label: x.label, n: x.count, fs: x.s.fs, live: x.s.live })) });
        continue;
      }
      res.set(w.id, { ...base, status: it.s.fs == null ? 'calibrating' : it.s.live ? 'live' : 'calibrating', mode: it.mode, fs: it.s.fs, z: it.s.z, raw: it.raw, label: it.label, group: it.group, test: it.test, base: it.s, provisional: !it.s.live });
      continue;
    }
    const exercises = items.map((it) => ({
      name: it.ex.name, acc: it.ex.acc, mode: it.mode, hard: it.ex.hard, sets: it.ex.sets, other: it.ex.other, by: it.ex.by, best: it.ex.best, raw: it.raw, kgRaw: it.kgRaw, volPts: it.s.volPts, s: it.s,
      fs: it.s.fs, z: it.s.z, live: it.s.live, n: it.s.n, group: it.group,
    }));
    const counted = exercises.filter((e) => !e.acc && e.z != null);
    const wsum = counted.reduce((a, e) => a + e.hard, 0);
    const meanZ = wsum ? counted.reduce((a, e) => a + e.z * e.hard, 0) / wsum : null;
    const top = counted.length ? counted.reduce((a, e) => (e.fs > a.fs ? e : a)) : null;
    // An average of several exercises varies less than one exercise does. Scaling by the
    // square root of the effective count puts 1-exercise and 5-exercise days on one footing
    // before they're compared with your past lift sessions.
    const w2 = counted.reduce((a, e) => a + e.hard * e.hard, 0);
    const statZ = meanZ == null ? null : meanZ * Math.sqrt((wsum * wsum) / w2);
    // the two halves across the whole session, for showing the working
    const halves = counted.filter((e) => e.s.z1 != null), hw = halves.reduce((a, e) => a + e.hard, 0), over = (f) => halves.reduce((a, e) => a + f(e.s) * e.hard, 0) / hw;
    if (hw) base.halves = { one: toFs(over((x) => x.z1)), two: toFs(over((x) => x.z2)), w1: over((x) => x.w1), w2: over((x) => x.w2), limit: halves.some((e) => e.s.limit) };
    const entry = { ...base, mode: 'lift', exercises, top, meanZ, statZ, allLive: counted.length > 0 && counted.every((e) => e.live), ms: w.startMs };
    res.set(w.id, entry);
    if (meanZ != null) liftSessions.push(entry);
    if (!exercises.some((e) => !e.acc)) entry.why = 'Every exercise is ticked as an accessory, so nothing is counted.';
  }

  // Lift sessions: re-score the weighted mean against your past lift sessions so a lift day
  // lands on the same scale as a run or a match.
  for (const e of liftSessions) {
    const weeks = periodWeeksAt(profile, e.ms);
    const earlier = liftSessions.filter((o) => o !== e && o.ms < e.ms), wt = (o) => weight(e.ms - o.ms, weeks) * alike(e.a, o.a);
    if (earlier.length >= MIN_N && e.allLive) {
      const b = baseline(earlier.map((o) => [o.statZ, wt(o)]), 'liftsession');
      e.z = (e.statZ - b.med) / b.spread;
      Object.assign(e, { fs: toFs(e.z), status: 'live', provisional: false, base: { ...b, n: earlier.length, live: true } });
    } else {
      e.z = e.meanZ;
      Object.assign(e, { fs: toFs(e.meanZ), status: 'calibrating', provisional: true, base: { n: earlier.length, live: false } });
    }
  }
  for (const [, v] of res) if (v.mode === 'lift' && v.fs == null && !v.status) { v.status = 'unscored'; v.why ||= 'No counted exercise has a score yet.'; }
  return res;
}

// The score a session is on course for, judged against your others in the same sport.
export function forecast(w, workouts, profile) {
  const x = { ...w, id: '~now' };
  return scoreAll([...workouts.filter((o) => o.sport === w.sport && o.id !== w.id), x], profile).get('~now') || {};
}

// A kind's history (for trend lines): [{ms, raw, fs}]
export function historyOf(group, workouts, scores) {
  const out = [];
  for (const w of workouts) {
    const s = scores.get(w.id);
    if (!s) continue;
    if (s.group === group) out.push({ ms: w.startMs, raw: s.raw, fs: s.fs });
    for (const e of s.exercises || []) if (e.group === group) out.push({ ms: w.startMs, raw: e.raw, fs: e.fs });
  }
  return out.sort((a, b) => a.ms - b.ms);
}

// ---------------------------------------------------------------- weeks
export function weekStart(ms) {
  const d = new Date(ms);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day).getTime();
}
export const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };

export function summarize(workouts, scores, startMs, endMs) {
  const list = workouts.filter((w) => w.startMs >= startMs && w.startMs < endMs);
  const fss = [];
  let load = 0, best = null;
  const bySport = {};
  for (const w of list) {
    const s = scores.get(w.id);
    load += s?.load || 0;
    bySport[w.sport] = (bySport[w.sport] || 0) + (w.durationSec || 0) / 60;
    if (s?.fs == null) continue;
    fss.push(s.fs);
    if (!best || s.fs > best.fs) best = { w, fs: s.fs, provisional: s.provisional };
  }
  return {
    list, sessions: list.length, hours: list.reduce((a, w) => a + (w.durationSec || 0), 0) / 3600,
    fs: fss.length ? Math.round(fss.reduce((a, b) => a + b, 0) / fss.length) : null, scored: fss.length,
    load, best, bySport,
  };
}
