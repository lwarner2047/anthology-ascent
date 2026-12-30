// ROUTINE: premade workouts placed on a repeating week, and how the week went.
//
// A workout template has a sport, an intention and its targets (sets, reps, rep times, distance).
// The intention says which of the four kinds of training it is: Endurance, Strength, Technique or
// Accessory. Logging from a template fills the log, so you only change what was different. A session
// logged or imported on a planned day ticks that day's workout: first by the template it was logged
// from, otherwise by sport.

import { sportById } from './sports.js';
import { shareOf, testOf } from './scale.js';

// The training mix: where the time goes.
export const KINDS = [
  { id: 'endurance', name: 'Endurance', icon: 'run' },
  { id: 'strength', name: 'Strength', icon: 'lift' },
  { id: 'technique', name: 'Technique', icon: 'ball' },
  { id: 'accessory', name: 'Accessory', icon: 'leaf' },
];
export const kindById = (id) => KINDS.find((k) => k.id === id) || KINDS[0];

// cardioMode: how a cardio session with this intention is scored (endurance or speed).
// recovery: logged as a recovery session (counts toward load, not scored).
const I = (id, name, kind, cardioMode = null, recovery = false) => ({ id, name, kind, cardioMode, recovery });
const RECOVERY = I('recovery', 'Recovery', 'endurance', 'endurance', true);
const AEROBIC = I('aerobic', 'Aerobic base', 'endurance', 'endurance');
const LONG = I('long', 'Long', 'endurance', 'endurance');
const THRESHOLD = I('threshold', 'Threshold', 'endurance', 'endurance');
const VO2 = I('vo2', 'VO2 intervals', 'endurance', 'speed');
const MIDDLE = I('middle', 'Middle-distance repeats', 'endurance', 'speed');
const SPEED = I('speed', 'Speed', 'strength', 'speed');
const RACE = I('race', 'Race / time trial', 'endurance', 'speed');
const LIFT = [I('max', 'Max strength', 'strength'), I('hypertrophy', 'Hypertrophy', 'strength'), I('power', 'Power', 'strength'),
  I('technique', 'Technique / deload', 'technique'), I('mobility', 'Mobility and core', 'accessory')];
const SPORT = [I('match', 'Match', 'technique'), I('practice', 'Practice', 'technique')];

const BY_SPORT = {
  run: [RECOVERY, AEROBIC, LONG, THRESHOLD, VO2, MIDDLE, SPEED, RACE],
  sprint: [SPEED, MIDDLE, RACE],
  swim: [RECOVERY, I('aerobic', 'Aerobic', 'endurance', 'endurance'), THRESHOLD, VO2, MIDDLE, I('sprint', 'Sprint', 'strength', 'speed')],
  bike: [RECOVERY, AEROBIC, LONG, THRESHOLD, VO2, I('power', 'Power', 'strength', 'speed'), RACE],
  hike: [RECOVERY, AEROBIC, LONG],
  walk: [RECOVERY],
  lift: LIFT,
  calisthenics: LIFT,
};
export const intentionsFor = (sportId) => BY_SPORT[sportId] || SPORT;
export const intentionOf = (sportId, id) => (id ? intentionsFor(sportId).find((i) => i.id === id) || null : null);

// The kind a session is, before accessories are split out.
export function kindOfWorkout(w) {
  // cardio with timed reps goes by where it landed on the effort scale
  const a = sportById(w.sport).kind === 'cardio' && !w.recovery && testOf(w) !== 'steady' ? shareOf(w) : null;
  if (a != null) return a < 0.5 ? 'strength' : 'endurance';
  const it = intentionOf(w.sport, w.intention);
  if (it) return it.kind;
  const kind = sportById(w.sport).kind;
  return kind === 'lift' ? 'strength' : kind === 'sport' ? 'technique' : 'endurance';
}
export const kindOfTemplate = (t) => kindOfWorkout(t);

// Share of a lift's sets that were accessories (0–1).
function accShare(exercises) {
  let all = 0, acc = 0;
  for (const e of exercises || []) { const n = (e.sets || []).length; all += n; if (e.acc) acc += n; }
  return all ? acc / all : 0;
}

// Minutes of a session by kind. Accessory sets inside a lift move their share of the time to Accessory.
export function mixOf(w, minutes = (w.durationSec || 0) / 60) {
  const out = { endurance: 0, strength: 0, technique: 0, accessory: 0 };
  const k = kindOfWorkout(w);
  const a = k === 'accessory' ? 1 : accShare(w.exercises);
  // Lifts and reps are split by the effort scale: the anaerobic share is Strength, the aerobic share
  // Endurance. Steady cardio is all Endurance.
  const rest = minutes * (1 - a), cardio = sportById(w.sport).kind === 'cardio';
  const share = (k === 'strength' || k === 'endurance') && !w.recovery && !(cardio && testOf(w) === 'steady') ? shareOf(w) : null;
  if (share == null) out[k] += rest;
  else { out.strength += rest * (1 - share); out.endurance += rest * share; }
  out.accessory += minutes * a;
  return out;
}
