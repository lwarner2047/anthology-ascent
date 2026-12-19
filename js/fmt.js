// Formatting shared by every page. Units follow the profile (setUnits is called when it loads).
import { sportById } from './sports.js';
import { addDays } from './fieldscore.js';
import { parseRace } from './climb.js';

const LB = 0.45359237;
export const DAY = 86400000;
let units = { dist: 'km', weight: 'lb' };
export function setUnits(profile) { units = { dist: profile.distUnit === 'mi' ? 'mi' : 'km', weight: profile.weightUnit === 'kg' ? 'kg' : 'lb' }; }

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const distUnit = () => units.dist;
export const wUnit = () => units.weight;
export const kgTo = (kg) => (wUnit() === 'lb' ? kg / LB : kg);
export const toKg = (v) => (wUnit() === 'lb' ? v * LB : v);
export const fmtW = (kg, d = 0) => `${(Math.round(kgTo(kg) * 10 ** d) / 10 ** d).toLocaleString()} ${wUnit()}`;
export const upUnit = () => (distUnit() === 'mi' ? 'ft' : 'm');
export const upTo = (m) => (distUnit() === 'mi' ? m / 0.3048 : m);
export const fromUp = (v) => (distUnit() === 'mi' ? v * 0.3048 : v);
export const perUnit = () => (distUnit() === 'mi' ? 1609.344 : 1000);
export const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);

export function fmtDuration(sec) {
  if (!sec) return '–';
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
export const fmtClock = (sec) => { const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`; };
export function fmtDist(m, sport) {
  if (!m) return '–';
  if (sportById(sport).dist === 'm') return `${Math.round(m).toLocaleString()} m`;
  return `${(m / perUnit()).toFixed(2)} ${distUnit()}`;
}
export function fmtPace(w) {
  if (!(w.distanceM > 0 && w.durationSec > 0)) return null;
  const sec = w.movingSec || w.durationSec;
  if (w.sport === 'swim') return `${fmtClock(sec / (w.distanceM / 100))} /100 m`;
  if (w.sport === 'bike') return `${((w.distanceM / sec) * 3.6 * (distUnit() === 'mi' ? 0.621371 : 1)).toFixed(1)} ${distUnit() === 'mi' ? 'mph' : 'km/h'}`;
  return `${fmtClock(sec / (w.distanceM / perUnit()))} /${distUnit()}`;
}
export const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short' });
export const fmtDate = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export const fmtShort = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const fmtDayNum = (ms) => `${fmtDay(ms)} ${new Date(ms).getDate()}`;
export const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export function isoWeek(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - w1) / DAY - 3 + ((w1.getDay() + 6) % 7)) / 7);
}
export function fmtRange(ws) {
  const a = new Date(ws), b = new Date(addDays(ws, 6));
  const ma = a.toLocaleDateString(undefined, { month: 'short' }), mb = b.toLocaleDateString(undefined, { month: 'short' });
  return ma === mb ? `${ma} ${a.getDate()}–${b.getDate()}` : `${ma} ${a.getDate()}–${mb} ${b.getDate()}`;
}
export const toLocalInput = (ms) => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
export function parseDuration(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (!t.includes(':')) { const m = parseFloat(t); return m > 0 ? Math.round(m * 60) : null; }
  return parseRace(t);
}
export const numOr = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
export const titleOf = (w) => w.title || sportById(w.sport).name;
