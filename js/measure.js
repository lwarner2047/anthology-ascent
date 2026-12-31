// MEASURES: what a set of an exercise is counted in. `by` on the exercise:
//   (none)  reps, with weight and RIR
//   time    a hold or carry, in seconds: { kg, reps: 1, sec }
//   dist    a jump or throw, in metres:  { kg, reps: 1, m }
// A hold or a jump keeps reps: 1, so whatever counts sets needs no special case. While being edited,
// the row's `reps` box holds the time or distance as typed ("1:10", 7'10).

import { fmtW, wUnit, numOr } from './fmt.js';
import { fmtRep, parseRep } from './reps.js';

const TIME = /plank|stance|hang\b|\bhold|wall sit|l.?sit|superman|hollow|isometric|carry|farmer|suitcase/, DIST = /broad jump|box jump|long jump|triple jump|vertical|\bthrow|\btoss|shot ?put/;
export const guessBy = (name) => { const n = String(name || '').toLowerCase(); return DIST.test(n) ? 'dist' : TIME.test(n) ? 'time' : null; };
export const byOf = (ex) => (ex?.by === 'time' || ex?.by === 'dist' ? ex.by : null);
export const byField = (ex) => (byOf(ex) ? { by: byOf(ex) } : {});
export const nextBy = (by) => (by === 'time' ? 'dist' : by === 'dist' ? null : 'time');

const FT = 0.3048, feet = () => wUnit() === 'lb';
export const byLabel = (by) => (by === 'time' ? 'time' : by === 'dist' ? (feet() ? 'ft in' : 'metres') : 'reps');
export function fmtLen(m) {
  if (!(m > 0)) return '';
  if (!feet()) return `${Math.round(m * 100) / 100}`;
  const inch = Math.round((m / FT) * 12); return `${Math.floor(inch / 12)}'${inch % 12}`;
}
// To the half inch (7'10½), for a camp between two marks an inch or two apart.
export function fmtLenHalf(m) {
  if (!feet()) return `${Math.round(m * 100) / 100} m`;
  const h = Math.round((m / FT) * 24); return `${Math.floor(h / 24)}'${Math.floor((h % 24) / 2)}${h % 2 ? '½' : ''}`;
}
// 7'10, 7' 10", 7 10, 7.5 (feet); or metres
export function parseLen(text) {
  const p = String(text ?? '').replace(',', '.').match(/\d+(\.\d+)?/g)?.map(Number);
  if (!p || !(p[0] > 0 || p[1] > 0)) return null;
  if (feet() && p.length === 1 && /\d\s*(in|"|”|″|'')/i.test(text)) p.unshift(0); // 30", 30 in: inches alone
  return Math.round((feet() ? (p[0] + (p[1] || 0) / 12) * FT : p[0]) * 1000) / 1000;
}

// What a set measured, as a number (seconds, metres or reps) and as text.
export const valueOf = (s, by) => (by === 'time' ? s.sec : by === 'dist' ? s.m : s.reps) || 0;
export const fmtVal = (v, by) => (by === 'time' ? (v < 60 ? `${fmtRep(v)} s` : fmtRep(v)) : by === 'dist' ? `${fmtLen(v)}${feet() ? '' : ' m'}` : `${Math.round(v)}`);
// How much better one is than another: +2 in, +0.05 m, +10 s.
export const fmtGain = (d, by) => (by === 'time' ? `+${fmtRep(d)}${d < 60 ? ' s' : ''}` : feet() ? `+${Math.round((d / FT) * 120) / 10} in` : `+${Math.round(d * 100) / 100} m`);
export const shownSet = (s, by) => (by ? `${s.kg ? `${fmtW(s.kg)} · ` : ''}${fmtVal(valueOf(s, by), by)}` : `${s.kg ? fmtW(s.kg) : 'bw'} × ${s.reps}`);

// stored -> the row's box, and back. null when there's nothing in it.
export const toBox = (s, by) => (by === 'time' ? fmtRep(s.sec) : by === 'dist' ? fmtLen(s.m) : s.reps ?? '');
export function fromBox(v, by) {
  if (by === 'time') { const sec = parseRep(v); return sec ? { reps: 1, sec } : null; }
  if (by === 'dist') { const m = parseLen(v); return m ? { reps: 1, m } : null; }
  const n = numOr(v); return n > 0 ? { reps: n } : null;
}
export const step = (v, by, d) => (by === 'time' ? fmtRep(Math.max(0, (parseRep(v) || 0) + d * 5)) : by === 'dist' ? fmtLen(Math.max(0, (parseLen(v) || 0) + d * (feet() ? FT / 12 : 0.05))) : Math.max(0, (numOr(v) || 0) + d));
