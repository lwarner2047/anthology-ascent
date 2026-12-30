// REPS: a swim, sprint, run or ride logged rep by rep, the way a lift is logged set by set.
//
// Stored on a session as `laps`: [{ m, sec, t?, rest? }], metres and seconds (sec null when untimed; rest is
// the seconds before that rep, which moves the effort scale), with the
// set types from sets.js: no mark = main rep. A planned workout keeps the same list as `reps`, where sec
// is the aim. repM / repSec stay the one rep speed is scored on, worked out here, so older sessions and
// newer ones share the same normal.
//
// While being edited a row is { m, sec, aim, t }: m in the unit shown (m or yd), sec and aim as text.

import { esc, numOr } from './fmt.js';
import { ic } from './icons.js';
import { isMain, typeField, typeOf, typeName, setLabels, typeBtn, typeMenu } from './sets.js';

const YD = 0.9144;
export const hasReps = (sp) => sp.kind === 'cardio' && !['walk', 'hike'].includes(sp.id);

// "50 yd" or "200 m". Yard distances are recognised from their metres, so nothing extra is stored.
const isYd = (m) => { const y = Math.round(m / YD / 5) * 5; return Math.round(m) !== 1609 && Math.round(m * 100) % 500 !== 0 && y > 0 && Math.abs(y * YD - m) < 0.5; };
export const repDist = (m) => (Math.round(m) === 1609 ? '1 mi' : isYd(m) ? `${Math.round(m / YD)} yd` : `${Math.round(m)} m`);

// Times: 26.4, 1:05.2. Typed as seconds (65.2), with a colon, or with dots (1.05.2) where the
// phone's number pad has no colon.
export const fmtRep = (sec) => {
  if (!(sec > 0)) return '';
  const t = Math.round(sec * 100), m = Math.floor(t / 6000), r = (t - m * 6000) / 100;
  return m ? `${m}:${r < 10 ? '0' : ''}${r}` : `${r}`;
};
export function parseRep(text) {
  let s = String(text ?? '').trim().replace(',', '.');
  if (!s) return null;
  if (!s.includes(':') && s.split('.').length === 3) s = s.replace('.', ':');
  const p = s.split(':').map(Number);
  if (p.length > 3 || p.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const sec = p.reduce((a, n) => a * 60 + n, 0);
  return sec > 0 ? Math.round(sec * 100) / 100 : null;
}

// ------------------------------------------------------------ unit
const UKEY = 'ascent.repUnit';
export function repUnit(list) {
  const m = list?.find((r) => r.m > 0)?.m;
  if (m) return isYd(m) ? 'yd' : 'm';
  try { return localStorage.getItem(UKEY) === 'yd' ? 'yd' : 'm'; } catch (e) { return 'm'; }
}
export const setRepUnit = (u) => { try { localStorage.setItem(UKEY, u); } catch (e) { /* private mode */ } };
const shown = (m, u) => (m > 0 ? Math.round((u === 'yd' ? m / YD : m) * 10) / 10 : '');
const metres = (v, u) => { const n = numOr(v); return n > 0 ? Math.round((u === 'yd' ? n * YD : n) * 100) / 100 : null; };

// ------------------------------------------------------------ stored <-> edited
// A workout planned before reps had rows: "6 × 200 m" with a warm-up and a cool-down around it.
export function planOf(t) {
  if (t?.reps?.length) return t.reps;
  if (!(t?.repM > 0 && t?.repCount > 0)) return [];
  return [{ m: null, sec: 600, t: 'warm' }, ...Array.from({ length: t.repCount }, () => ({ m: t.repM, sec: t.repSec || null })), { m: null, sec: 600, t: 'cool' }];
}
// What was logged. A session with only a best rep starts from that one.
export function logged(w) {
  const list = Array.isArray(w?.laps) ? w.laps.filter((r) => r && (r.m > 0 || r.sec > 0)) : [];
  return w?.repM > 0 && !bestRep(list) ? [...list, { m: w.repM, sec: w.repSec || null }] : list;
}
export const toRows = (list, u, plan = false) => list.map((r) => ({ m: shown(r.m, u), sec: plan ? '' : fmtRep(r.sec), aim: plan ? fmtRep(r.sec) : '', t: typeOf(r), rest: r.rest ?? null, lvl: r.lvl ?? null }));
// Rest before each main rep after the first, as one number to show and edit.
export function restOf(rows) { const a = rows.filter((r, i) => i && isMain(r) && r.rest > 0).map((r) => r.rest).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; }
export function setRest(rows, sec) { let n = 0; for (const r of rows) r.rest = isMain(r) && n++ && sec > 0 ? Math.min(3600, Math.round(sec)) : null; }
// Resistance level, for a stationary bike or a rower: one number for the main reps.
export const lvlOf = (rows) => rows.find((r) => isMain(r) && r.lvl > 0)?.lvl ?? null;
export function setLvl(rows, v) { for (const r of rows) r.lvl = isMain(r) && v > 0 ? Math.min(999, v) : null; }
export const fromRows = (rows, u, k = 'sec') => rows.map((r) => ({ m: metres(r.m, u), sec: parseRep(r[k]), ...typeField(r), ...(r.rest > 0 ? { rest: r.rest } : {}), ...(r.lvl > 0 ? { lvl: r.lvl } : {}) })).filter((r) => r.m || r.sec);
export function convertRows(rows, from, to) { for (const r of rows) r.m = shown(metres(r.m, from), to); }

// ------------------------------------------------------------ the rep that's scored
// The fastest main rep over the distance you did most, so a stray short sprint in a set of
// hundreds isn't what the day is judged on. Equal counts go to the longer distance.
export function bestRep(list) {
  const by = new Map();
  for (const r of list) if (isMain(r) && r.m > 0 && r.sec > 0) { const k = Math.round(r.m); by.set(k, [...(by.get(k) || []), r]); }
  const main = [...by.values()].sort((a, b) => b.length - a.length || b[0].m - a[0].m)[0];
  return main ? main.reduce((a, r) => (r.sec < a.sec ? r : a)) : null;
}
export const totalM = (list) => Math.round(list.reduce((a, r) => a + (r.m || 0), 0));
// Reps run by the clock (4 × 4 minutes): the same time each, so the distance is what changes.
export function byClock(list) {
  const l = list.filter((r) => isMain(r) && r.m > 0 && r.sec > 0);
  const set = (m) => isYd(m) || Math.round(m) % 50 === 0; // a distance someone would choose to run
  return l.length > 1 && l.every((r) => Math.abs(r.sec - l[0].sec) <= 0.01 * l[0].sec) && (new Set(l.map((r) => Math.round(r.m))).size > 1 || !set(l[0].m)) ? l : null;
}
// A session's rep fields from its list.
export function repFields(list) {
  const b = bestRep(list);
  return { laps: list, repM: b ? b.m : null, repSec: b ? b.sec : null };
}
// A planned workout's: the list, and the old summary of its main reps.
export function planFields(list) {
  const mains = list.filter((r) => isMain(r) && r.m > 0), n = (m) => mains.filter((r) => r.m === m).length;
  const top = [...mains].sort((a, b) => n(b.m) - n(a.m) || b.m - a.m)[0];
  return { reps: list.length ? list : null, repM: top?.m || null, repCount: top ? n(top.m) : null, repSec: top?.sec || null };
}

// "Warm-up 200 m · 6 × 50 yd, aim 27 · Cool-down 10:00"
export function repSummary(list, aim = true) {
  const runs = [];
  for (const r of list) { const p = runs[runs.length - 1]; if (p && typeOf(p) === typeOf(r) && p.m === r.m && (!aim || p.sec === r.sec)) p.n++; else runs.push({ ...r, n: 1 }); }
  return runs.map((r) => {
    const what = r.m ? repDist(r.m) : r.sec ? fmtRep(r.sec) : '';
    return `${isMain(r) ? '' : `${typeName(r)} `}${r.n > 1 || (isMain(r) && r.m) ? `${r.n} × ` : ''}${what}${aim && r.m && r.sec ? `, aim ${fmtRep(r.sec)}` : ''}`;
  }).join(' · ');
}

// ------------------------------------------------------------ a whole set at once
// "4 × 4:00, 3:00 rest": fill in what's fixed (the distance, the time or both) and the rows appear.
// b: { n, m, sec, rest } as typed.
export function bulkHtml(b, unit, attr, plan = false) {
  const f = (k, name, ph, mode = 'decimal') => `<div class="field"><label class="lb" for="bulk_${k}">${name}</label><input id="bulk_${k}" data-bulk="${k}" inputmode="${mode}" value="${esc(b[k] ?? '')}" placeholder="${ph}"></div>`;
  return `<div class="bulk"><div class="grid2">${f('n', 'How many', '4', 'numeric')}${f('m', `Distance (${unit})`, 'if fixed')}</div>
    <div class="grid2">${f('sec', plan ? 'Aim time' : 'Time each (s)', 'if fixed')}${f('rest', 'Rest between (s)', 'seconds')}</div>
    <span class="hint">For 4 × 4 minutes: 4, time 240, rest 180. Then add how far each one went.</span>
    <button type="button" class="btn" ${attr}="bulk-go">Add these</button></div>`;
}
export function bulkRows(b, k = 'sec') {
  const n = Math.min(60, Math.round(numOr(b.n) || 0)), m = numOr(b.m) > 0 ? numOr(b.m) : '', sec = fmtRep(parseRep(b.sec)), rest = parseRep(b.rest);
  if (!(n > 0) || (m === '' && !sec)) return null;
  return Array.from({ length: n }, (_, i) => ({ m, sec: '', aim: '', [k]: sec, t: 'main', rest: i && rest ? Math.min(3600, Math.round(rest)) : null, lvl: null }));
}

// ------------------------------------------------------------ rows in the sheets
// o: the draft, with reps, repU and typeAt. plan: a routine's aims rather than logged times.
export function repsHtml(o, { plan = false, need = false, hint = '', level = false } = {}) {
  if (!o.reps.length && !need) return `<button type="button" class="addline" data-act="rep-add">+ ${plan ? 'plan' : 'log'} each rep</button>`; // a set of reps can be added once this is open
  if (!o.reps.length) o.reps.push({ m: '', sec: '', aim: '', t: 'main' });
  const k = plan ? 'aim' : 'sec', L = setLabels(o.reps);
  return `<fieldset><legend class="lb">Reps</legend><div class="ex" style="margin-top:4px">
    <div class="chips" style="margin:0" role="group" aria-label="Rep distance unit">${[['m', 'Metres'], ['yd', 'Yards']].map(([u, n]) => `<button type="button" class="chip" data-act="rep-unit" data-u="${u}" aria-pressed="${o.repU === u}">${n}</button>`).join('')}</div>
    <div class="sethead reprow"><span>#</span><span>${o.repU}</span><span>${plan ? 'aim' : 'time'}</span><span></span></div>
    ${o.reps.map((r, j) => `<div class="setrow reprow">${typeBtn('data-act', 'r', j, L[j], r, o.typeAt === `r:${j}`)}
      <input data-rep="${j}" data-k="m" inputmode="decimal" value="${esc(r.m)}" placeholder="–" aria-label="Rep ${j + 1} distance">
      <input data-rep="${j}" data-k="${k}" inputmode="decimal" value="${esc(r[k])}" placeholder="${plan ? '–' : r.aim ? `aim ${esc(r.aim)}` : '–'}" aria-label="Rep ${j + 1} ${plan ? 'aim' : 'time'}">
      <button type="button" class="mini" data-act="rep-del" data-rep="${j}" aria-label="Remove rep">${ic('close', 14)}</button></div>${o.typeAt === `r:${j}` ? typeMenu('data-act', 'r', j, r) : ''}`).join('')}
    <button type="button" class="addline" data-act="rep-add">+ rep</button><button type="button" class="addline" data-act="bulk" aria-expanded="${!!o.bulk}">${o.bulk ? '− never mind' : '+ a set of reps, like 4 × 4:00'}</button>${o.bulk ? bulkHtml(o.bulk, o.repU, 'data-act', plan) : ''}
    <div class="field"><label class="lb" for="repRest">Rest between main reps (seconds, optional)</label><input id="repRest" data-k="rest" data-rest="1" inputmode="numeric" placeholder="left blank: fully rested" value="${restOf(o.reps) ?? ''}"></div>${level ? `<div class="field"><label class="lb" for="repLvl">Resistance level (optional)</label><input id="repLvl" data-k="lvl" data-lvl="1" inputmode="decimal" placeholder="18" value="${lvlOf(o.reps) ?? ''}"><span class="hint">Kept with the session. Only a distance and a time can be scored.</span></div>` : ''}</div>
    <span class="hint">Tap a number to mark a warm-up, finisher or cool-down. Times in seconds: 65.2 is 1:05.2.${hint ? ` ${hint}` : ''}</span></fieldset>`;
}
export function repAct(o, act, b) {
  if (act === 'rep-add') { const p = o.reps[o.reps.length - 1]; o.reps.push(p ? { ...p, sec: '' } : { m: '', sec: '', aim: '', t: 'main' }); }
  else if (act === 'bulk') o.bulk = o.bulk ? null : {};
  else if (act === 'bulk-go') {
    const rows = bulkRows(o.bulk, b.closest('#tForm') ? 'aim' : 'sec'); if (!rows) { b.closest('.bulk').querySelector('.hint').textContent = 'Say how many, and a distance or a time.'; return 'wait'; }
    o.reps = o.reps.filter((r) => r.m || r.sec || r.aim); o.reps.push(...rows); o.bulk = null;
  }
  else if (act === 'rep-del') { o.reps.splice(+b.dataset.rep, 1); o.typeAt = null; }
  else if (act === 'rep-unit') { if (o.repU !== b.dataset.u) { convertRows(o.reps, o.repU, b.dataset.u); o.repU = b.dataset.u; setRepUnit(o.repU); } }
  else return false;
  return true;
}
// A logged session's reps as rows: number, distance, time.
export function repTable(list) {
  const L = setLabels(list), b = bestRep(list);
  return `<table class="extable"><tbody>${list.map((r, i) => `<tr class="${isMain(r) ? '' : 'acc'}"><td style="width:42px">${L[i]}</td><td>${r.m ? repDist(r.m) : ''}${r.lvl ? `${r.m ? ' · ' : ''}level ${r.lvl}` : ''}${isMain(r) ? '' : `<span class="lb">${typeName(r)}</span>`}</td><td>${r === b ? '<span class="lb" style="display:inline;margin-right:8px">best</span>' : ''}${fmtRep(r.sec) || '–'}</td></tr>`).join('')}</tbody></table>`;
}
