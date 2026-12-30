// THE EFFORT SCALE: where a session sits between all-out (anaerobic) and steady (aerobic).
//
//   aerobic share = effort time ÷ (effort time + 75 s)
//
// 75 seconds is about where an all-out effort is half and half (Gastin 2001). The curve through that
// point is this app's simplification. A session is the average of its main sets or reps.
//
//   Reps      each rep's own time, plus what's left over from the reps before it: you're taken to
//             recover halfway every 60 seconds, so short rest slides a session toward aerobic.
//             Rest that wasn't logged counts as full.
//   Lifts     4 seconds a rep, or the length of a hold, fully rested between sets.
//   Steady    the whole session's time.
//   Sports    off the scale: stop and start, so effort length says little.
//
// The scale does three things: weights the two halves of a Field score (fieldscore.js), says how alike
// two sessions are, and splits minutes between Strength and Endurance (routine.js).
// MID, HALF_REST, REP_SEC, ALIKE and LEAST are starting values, kept here so they're easy to change.

import { sportById } from './sports.js';
import { isMain } from './sets.js';

const MID = 75, HALF_REST = 60, REP_SEC = 4;
const ALIKE = 12, LEAST = 0.1;

export const aerobicShare = (sec) => sec / (sec + MID);
export const setSec = (s) => (s.sec > 0 ? s.sec : (Number(s.reps) || 0) * REP_SEC); // a hold is as long as it's held
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function cardioModeOf(w) {
  const sp = sportById(w.sport);
  if (sp.kind !== 'cardio') return null;
  if (sp.id === 'swim') return w.cardioMode === 'speed' ? 'speed' : 'endurance';
  if (sp.speedOnly || w.cardioMode === 'speed') return 'speed';
  if (w.cardioMode === 'endurance') return 'endurance';
  const ratio = w.movingSec && w.durationSec ? w.movingSec / w.durationSec : 1;
  if (sp.id === 'run' && ratio < 0.85) return (w.distanceM || 0) >= 5000 ? 'mixed' : 'speed';
  return 'endurance';
}

// Main reps with a time, in order. An older session has only its best rep.
export function mainReps(w) {
  const list = Array.isArray(w.laps) ? w.laps.filter((r) => r && isMain(r) && r.sec > 0) : [];
  return list.length ? list : w.repSec > 0 ? [{ m: w.repM, sec: +w.repSec }] : [];
}

// What a cardio session is tested on. The intention picks it.
//   best    your fastest rep first, how well you held it second (speed, sprints, races)
//   held    average pace across the reps, and how many you did (repeats, VO2, threshold reps)
//   steady  one long effort
export function testOf(w) {
  const mode = cardioModeOf(w);
  if (!mode || mode === 'mixed') return null;
  if (mode === 'speed') return ['middle', 'vo2', 'threshold'].includes(w.intention) ? 'held' : 'best';
  return w.intention === 'threshold' && mainReps(w).filter((r) => r.m > 0).length >= 2 ? 'held' : 'steady';
}

export function repsShare(reps) {
  let left = 0;
  return mean(reps.map((r, i) => {
    const e = r.sec + (i && r.rest != null ? left * 0.5 ** (r.rest / HALF_REST) : 0);
    left = e;
    return aerobicShare(e);
  }));
}
export function setsShare(sets) {
  const m = (sets || []).filter((s) => isMain(s) && s.reps > 0);
  return mean(m.map((s) => aerobicShare(setSec(s))));
}

// A session's aerobic share, 0 to 1. null: a sport, or nothing to measure it by.
export function shareOf(w) {
  const sp = sportById(w.sport);
  if (sp.kind === 'lift') {
    const ex = (w.exercises || []).filter((e) => !e.acc), use = ex.length ? ex : w.exercises || [];
    return setsShare(use.flatMap((e) => e.sets || []));
  }
  if (sp.kind !== 'cardio') return null;
  const test = w.recovery ? 'steady' : testOf(w);
  if (!test) return null;
  if (test !== 'steady') return repsShare(mainReps(w));
  const sec = w.movingSec || w.durationSec;
  return sec > 0 ? aerobicShare(sec) : null;
}

// How much one session tells you about another, from how far apart they sit on the scale. A bell:
// nearly flat while they're close (5 points: 89%), half at 12 points, never below 10%.
export function alike(a, b) {
  if (a == null || b == null) return 1;
  return Math.max(LEAST, 0.5 ** ((((a - b) * 100) / ALIKE) ** 2));
}

export function scaleHtml(a) {
  if (a == null) return '';
  const p = Math.round(a * 100);
  return `<div class="escale"><div class="ebar" role="img" aria-label="${100 - p}% anaerobic, ${p}% aerobic"><b style="left:clamp(10px, ${p}%, calc(100% - 10px))"></b></div><div class="eends"><span><b>${100 - p}%</b> Anaerobic</span><span>Aerobic <b>${p}%</b></span></div></div>`;
}
