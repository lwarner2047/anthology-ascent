// STATS: the numbers behind Current period and History, all from your own sessions.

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
  const mix = { endurance: 0, strength: 0, technique: 0 };
  const ticks = { endurance: [], strength: [], technique: [] };
  for (const w of list) { const m = mixOf(w); for (const k in mix) if (m[k] > 0) { mix[k] += m[k]; ticks[k].push(m[k]); } }
  const pct = Object.fromEntries(KINDS.map((k) => [k.id, minutes ? (mix[k.id] / minutes) * 100 : 0]));

  return {
    start, today, list, index, prev, fsList, minutes, mix, pct, ticks,
    sessions: list.length, restDays: 28 - days.size, scored: fsList.length,
  };
}
