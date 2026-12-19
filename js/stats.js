// STATS: the numbers behind Current period, History and Insights, all from your own sessions.

import { mixOf, KINDS } from './routine.js';
import { sportById } from './sports.js';

export const DAY = 86400000;
export const dayStart = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
// Whole days between two midnights (safe across daylight-saving changes).
export const dayIndex = (ms, originMs) => Math.round((dayStart(ms) - dayStart(originMs)) / DAY);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---------------------------------------------------------------- the rolling 28 days
// Everything the Current period page shows, for the 28 days ending today (inclusive).
export function period(workouts, scores, templates, now = Date.now()) {
  const today = dayStart(now), start = today - 27 * DAY;
  const inside = (w) => w.startMs >= start && w.startMs < today + DAY;
  const list = workouts.filter(inside).sort((a, b) => a.startMs - b.startMs);
  const before = workouts.filter((w) => w.startMs >= start - 28 * DAY && w.startMs < start);
  const fsOf = (w) => scores.get(w.id)?.fs;
  const fsList = list.map(fsOf).filter((v) => v != null);
  const fsBefore = before.map(fsOf).filter((v) => v != null);
  const index = fsList.length ? Math.round(mean(fsList)) : null;
  const prev = fsBefore.length ? Math.round(mean(fsBefore)) : null;
  const days = new Set(list.map((w) => dayIndex(w.startMs, start)));
  const minutes = sum(list.map((w) => (w.durationSec || 0) / 60));

  // training mix: minutes by kind, as a share of all minutes
  const mix = { endurance: 0, strength: 0, technique: 0, accessory: 0 };
  const ticks = { endurance: [], strength: [], technique: [], accessory: [] };
  for (const w of list) { const m = mixOf(w); for (const k in mix) if (m[k] > 0) { mix[k] += m[k]; ticks[k].push(m[k]); } }
  const pct = Object.fromEntries(KINDS.map((k) => [k.id, minutes ? (mix[k.id] / minutes) * 100 : 0]));

  // average Field score by kind (accessory is never scored)
  const byKind = {};
  for (const w of list) {
    const v = fsOf(w);
    if (v == null) continue;
    const m = mixOf(w, 1);
    const k = Object.keys(m).filter((x) => x !== 'accessory').sort((a, b) => m[b] - m[a])[0];
    (byKind[k] ||= []).push(v);
  }
  const kindAvg = Object.fromEntries(Object.entries(byKind).map(([k, a]) => [k, Math.round(mean(a))]));

  // the Field index day by day: the mean of the 7 days up to that day
  const loop = [];
  for (let d = 0; d < 28; d++) {
    const dayMs = start + d * DAY;
    const todays = list.filter((w) => dayIndex(w.startMs, start) === d).map(fsOf).filter((v) => v != null);
    const win = workouts.filter((w) => w.startMs >= dayMs - 6 * DAY && w.startMs < dayMs + DAY).map(fsOf).filter((v) => v != null);
    loop.push({ dayMs, scores: todays, roll: win.length ? mean(win) : null, rest: !list.some((w) => dayIndex(w.startMs, start) === d) });
  }

  return {
    start, today, list, index, prev, fsList, minutes, mix, pct, ticks, kindAvg, loop,
    sessions: list.length, restDays: 28 - days.size, scored: fsList.length,
  };
}

// ---------------------------------------------------------------- daily load
// Effort × minutes per day. A session with no effort at all counts as moderate (4 × minutes).
export function dailyLoad(workouts, scores, firstMs, lastMs) {
  const n = dayIndex(lastMs, firstMs) + 1;
  const L = new Array(Math.max(0, n)).fill(0);
  for (const w of workouts) {
    const i = dayIndex(w.startMs, firstMs);
    if (i < 0 || i >= n) continue;
    const s = scores.get(w.id);
    L[i] += s?.load || 4 * ((w.durationSec || 0) / 60);
  }
  return L;
}

// Fitness (42-day average), fatigue (7-day average) and form (fitness − fatigue), day by day.
export function tide(load) {
  const a = 1 - Math.exp(-1 / 42), b = 1 - Math.exp(-1 / 7);
  let F = load.length ? mean(load.slice(0, 14)) : 0, G = F;
  return load.map((L) => { F += (L - F) * a; G += (L - G) * b; return [F, G, F - G]; });
}

// Acute:chronic workload ratio: this week's daily load against the last four weeks'.
export function acwr(load, end = load.length - 1) {
  if (end < 27) return null;
  const ac = mean(load.slice(end - 6, end + 1)), ch = mean(load.slice(end - 27, end + 1));
  return ch > 0 ? ac / ch : null;
}

// True form: a Kalman filter over every scored session. Each day adds a little uncertainty;
// each score pulls the estimate toward itself in proportion to how unsure we were.
export function trueForm(points, days) {
  // points: [[dayIndex, fs]] sorted
  let m = points.length ? points[0][1] : 100, P = 36;
  const out = [];
  let k = 0;
  for (let d = 0; d < days; d++) {
    P += 0.25;
    while (k < points.length && points[k][0] === d) {
      const K = P / (P + 64);
      m += K * (points[k][1] - m); P *= 1 - K; k++;
    }
    out.push([m, Math.sqrt(P)]);
  }
  return out;
}

// Odds of improving: the slope of Field score over time, with its standard error.
// Returns the slope per 4 weeks and the probability that the true slope is above zero.
export function odds(points) {
  const n = points.length;
  if (n < 6) return null;
  const mx = mean(points.map((q) => q[0])), my = mean(points.map((q) => q[1]));
  const sxx = sum(points.map((q) => (q[0] - mx) ** 2));
  if (!sxx) return null;
  const b = sum(points.map((q) => (q[0] - mx) * (q[1] - my))) / sxx;
  const res = sum(points.map((q) => (q[1] - my - b * (q[0] - mx)) ** 2)) / (n - 2);
  const se = Math.sqrt(res / sxx) || 1e-6;
  const cdf = (x) => 1 / (1 + Math.exp(-1.702 * x));
  return { b: b * 28, se: se * 28, p: Math.round(cdf(b / se) * 100), n };
}

// Effective number of sports (Hill numbers on time): all you did, the typical count, the main few.
export function effectiveSports(workouts) {
  const m = {};
  for (const w of workouts) { const k = sportById(w.sport).name; m[k] = (m[k] || 0) + (w.durationSec || 0) / 60; }
  const tot = sum(Object.values(m));
  if (!tot) return null;
  const ps = Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v / tot]).filter(([, p]) => p > 0);
  return { ps, q0: ps.length, q1: Math.exp(-sum(ps.map(([, p]) => p * Math.log(p)))), q2: 1 / sum(ps.map(([, p]) => p * p)) };
}

// When you train: the circular mean start time for each kind, and how consistent it is (R, 0–1).
export function rhythm(workouts) {
  const out = [];
  for (const k of KINDS) {
    const hs = workouts.filter((w) => { const m = mixOf(w, 1); return m[k.id] >= 0.5; }).map((w) => { const d = new Date(w.startMs); return d.getHours() + d.getMinutes() / 60; });
    if (hs.length < 2) continue;
    const th = hs.map((h) => (h / 24) * 2 * Math.PI), C = mean(th.map(Math.cos)), S = mean(th.map(Math.sin));
    let a = Math.atan2(S, C); if (a < 0) a += 2 * Math.PI;
    out.push({ kind: k, h: (a / (2 * Math.PI)) * 24, R: Math.hypot(C, S), n: hs.length, hours: hs });
  }
  return out;
}

// Chapters: steady stretches in your scores, found by splitting the record where the average
// shifts most (binary segmentation). A split needs 8 sessions each side and a real difference.
export function chapters(points) {
  // points: [[dayIndex, fs]] sorted
  const segs = [[0, points.length]];
  const vals = points.map((p) => p[1]);
  const split = (a, b) => {
    let best = null;
    for (let i = a + 8; i <= b - 8; i++) {
      const L = vals.slice(a, i), R = vals.slice(i, b), ml = mean(L), mr = mean(R);
      const v = (sum(L.map((x) => (x - ml) ** 2)) + sum(R.map((x) => (x - mr) ** 2))) / (b - a - 2);
      const t = Math.abs(ml - mr) / Math.sqrt(v * (1 / L.length + 1 / R.length) || 1e-6);
      if (Math.abs(ml - mr) >= 2.5 && t > 3 && (!best || t > best.t)) best = { i, t };
    }
    return best;
  };
  for (let round = 0; round < 3; round++) {
    let bestSeg = -1, best = null;
    segs.forEach(([a, b], k) => { const s = split(a, b); if (s && (!best || s.t > best.t)) { best = s; bestSeg = k; } });
    if (!best) break;
    const [a, b] = segs[bestSeg];
    segs.splice(bestSeg, 1, [a, best.i], [best.i, b]);
  }
  return segs.map(([a, b]) => ({ from: points[a][0], to: points[b - 1][0], fs: Math.round(mean(vals.slice(a, b))), n: b - a }));
}

// Easy, middle and hard: cardio minutes over the last 28 days, overall and by week (oldest first).
// Heart-rate zones split each session when the watch recorded them (1–2 easy, 3 middle, 4–5 hard);
// otherwise the intention places all of it. Swims go by intention only: wrist heart rate in water
// is unreliable. Easy days (Recovery, Aerobic, Long) with zones are checked: one drifted if less
// than 70% of it was in zones 1–2.
const EASY = new Set(['recovery', 'aerobic', 'long']), MID = new Set(['threshold']), HARD = new Set(['vo2', 'middle', 'speed', 'race', 'sprint']);
export function intensity(workouts, now = Date.now()) {
  const end = dayStart(now) + DAY, z0 = () => ({ easy: 0, mid: 0, hard: 0 });
  const weeks = [z0(), z0(), z0(), z0()], total = z0();
  let unknown = 0, fromZones = 0, easyDays = 0;
  const drifted = [];
  for (const w of workouts) {
    const sp = sportById(w.sport), age = end - w.startMs;
    if (sp.kind !== 'cardio' || age <= 0 || age >= 28 * DAY) continue;
    const mins = (w.durationSec || 0) / 60, wk = weeks[3 - Math.floor(age / (7 * DAY))];
    const z = Array.isArray(w.hrZones) && sp.id !== 'swim' ? w.hrZones : null, zt = z ? sum(z.map((v) => v || 0)) : 0;
    const part = {};
    if (zt) {
      Object.assign(part, { easy: mins * ((z[0] || 0) + (z[1] || 0)) / zt, mid: mins * (z[2] || 0) / zt, hard: mins * ((z[3] || 0) + (z[4] || 0)) / zt });
      fromZones += mins;
      if (EASY.has(w.intention)) { easyDays++; if (((z[0] || 0) + (z[1] || 0)) / zt < 0.7) drifted.push(w); }
    } else if (EASY.has(w.intention) || (w.recovery && !w.intention)) part.easy = mins;
    else if (MID.has(w.intention)) part.mid = mins;
    else if (HARD.has(w.intention)) part.hard = mins;
    else { unknown += mins; continue; }
    for (const k of ['easy', 'mid', 'hard']) { wk[k] += part[k] || 0; total[k] += part[k] || 0; }
  }
  return { weeks, total, minutes: total.easy + total.mid + total.hard, unknown, fromZones, easyDays, drifted };
}

// Trends by kind of training: each kind's Field scores over the last 12 weeks, with the odds that
// it's rising. A session counts toward the kind most of its minutes went to.
export function kindTrends(workouts, scores, now = Date.now()) {
  const start = dayStart(now) - 83 * DAY, out = [];
  for (const k of KINDS) {
    if (k.id === 'accessory') continue;
    const pts = workouts.filter((w) => w.startMs >= start && scores.get(w.id)?.fs != null && mixOf(w, 1)[k.id] >= 0.5)
      .map((w) => [dayIndex(w.startMs, start), scores.get(w.id).fs]).sort((a, b) => a[0] - b[0]);
    if (pts.length < 3) continue;
    const o = odds(pts);
    const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
    out.push({ kind: k, pts, o, fit: o ? [my - (o.b / 28) * mx, o.b / 28] : null, avg: my, trend: !o ? 'few' : o.p >= 75 ? 'up' : o.p <= 25 ? 'down' : 'flat' });
  }
  return { start, days: 84, rows: out };
}
