// ROUTINE: premade workouts placed on a repeating week, and how the week went.
//
// A workout template has a sport, an intention and its targets (sets, reps, rep times, distance).
// The intention says which of the five pillars it feeds. Logging from a template fills the log
// form, so you only change what was different. A session logged or imported on a planned day
// ticks that day's workout: first by the template it was logged from, otherwise by sport.

import { sportById } from './sports.js';
import { addDays } from './fieldscore.js';

export const PILLARS = [
  { id: 'strength', name: 'Strength', tag: 'STR' },
  { id: 'endurance', name: 'Endurance', tag: 'END' },
  { id: 'speed', name: 'Speed', tag: 'SPD' },
  { id: 'skill', name: 'Skill', tag: 'SKL' },
  { id: 'recovery', name: 'Recovery', tag: 'REC' },
];
export const pillarById = (id) => PILLARS.find((p) => p.id === id) || null;

// cardioMode: how a cardio session with this intention is scored (endurance or speed).
const I = (id, name, pillar, cardioMode = null) => ({ id, name, pillar, cardioMode });
const RECOVERY = I('recovery', 'Recovery', 'recovery', 'endurance');
const AEROBIC = I('aerobic', 'Aerobic base', 'endurance', 'endurance');
const LONG = I('long', 'Long', 'endurance', 'endurance');
const THRESHOLD = I('threshold', 'Threshold', 'endurance', 'endurance');
const VO2 = I('vo2', 'VO2 intervals', 'speed', 'speed');
const MIDDLE = I('middle', 'Middle-distance repeats', 'speed', 'speed');
const SPEED = I('speed', 'Speed', 'speed', 'speed');
const RACE = I('race', 'Race / time trial', 'speed', 'speed');
const LIFT = [I('max', 'Max strength', 'strength'), I('hypertrophy', 'Hypertrophy', 'strength'), I('power', 'Power', 'strength'), I('technique', 'Technique / deload', 'skill')];
const SPORT = [I('match', 'Match', 'skill'), I('practice', 'Practice', 'skill')];

const BY_SPORT = {
  run: [RECOVERY, AEROBIC, LONG, THRESHOLD, VO2, MIDDLE, SPEED, RACE],
  sprint: [SPEED, RACE],
  swim: [RECOVERY, I('aerobic', 'Aerobic', 'endurance', 'endurance'), THRESHOLD, I('sprint', 'Sprint', 'speed', 'speed')],
  bike: [RECOVERY, AEROBIC, LONG, THRESHOLD, VO2, RACE],
  hike: [RECOVERY, AEROBIC, LONG],
  walk: [RECOVERY],
  lift: LIFT,
  calisthenics: LIFT,
};
export const intentionsFor = (sportId) => BY_SPORT[sportId] || SPORT;
export const intentionOf = (sportId, id) => (id ? intentionsFor(sportId).find((i) => i.id === id) || null : null);

// The pillar a session fed: its intention if it has one, otherwise how it was scored.
export function pillarOfWorkout(w, score) {
  const it = intentionOf(w.sport, w.intention);
  if (it) return it.pillar;
  if (w.recovery) return 'recovery';
  const mode = score?.mode;
  if (mode === 'strength' || mode === 'hypertrophy' || mode === 'lift') return 'strength';
  if (mode === 'speed') return 'speed';
  if (mode === 'endurance') return 'endurance';
  if (mode === 'sport') return 'skill';
  const kind = sportById(w.sport).kind;
  return kind === 'lift' ? 'strength' : kind === 'sport' ? 'skill' : 'endurance';
}
export const pillarOfTemplate = (t) => intentionOf(t.sport, t.intention)?.pillar || pillarOfWorkout({ sport: t.sport }, null);

// One week of the plan against what was done. weekStartMs is a Monday at midnight.
// Returns 7 days: { dayMs, planned: [{ t, w }], extra: [w] }.
export function matchWeek(templates, workouts, weekStartMs) {
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dayMs = addDays(weekStartMs, i), end = addDays(weekStartMs, i + 1);
    const ws = workouts.filter((w) => w.startMs >= dayMs && w.startMs < end).sort((a, b) => a.startMs - b.startMs);
    // A workout is on the plan from the day it was written, so a new one doesn't mark past weeks as missed.
    const planned = templates.filter((t) => (t.days || []).includes(i) && !(t.createdMs >= end)).map((t) => ({ t, w: null }));
    const used = new Set();
    for (const p of planned) {
      const w = ws.find((x) => !used.has(x.id) && x.templateId === p.t.id);
      if (w) { p.w = w; used.add(w.id); }
    }
    for (const p of planned) {
      if (p.w) continue;
      const w = ws.find((x) => !used.has(x.id) && !x.templateId && x.sport === p.t.sport);
      if (w) { p.w = w; used.add(w.id); }
    }
    days.push({ dayMs, planned, extra: ws.filter((w) => !used.has(w.id)) });
  }
  return days;
}

// Planned and done per pillar, counted in sessions. A planned rest day counts as one Recovery;
// a day that has ended with nothing logged counts as one Recovery done.
export function balanceOf(days, scores, nowMs) {
  const plan = Object.fromEntries(PILLARS.map((p) => [p.id, 0]));
  const done = { ...plan };
  for (const d of days) {
    if (!d.planned.length) plan.recovery++;
    for (const p of d.planned) plan[pillarOfTemplate(p.t)]++;
    for (const p of d.planned) if (p.w) done[pillarOfTemplate(p.t)]++;
    for (const w of d.extra) done[pillarOfWorkout(w, scores.get(w.id))]++;
    const ended = addDays(d.dayMs, 1) <= nowMs;
    if (ended && !d.extra.length && !d.planned.some((p) => p.w)) done.recovery++;
  }
  return { plan, done };
}
