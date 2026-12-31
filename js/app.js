// Anthology Ascent: pages, sheets and events.
import * as store from './store.js';
import { SPORTS, CORE, sportById, MODES } from './sports.js';
import { scoreAll, MIN_N, ALIKE_N, DEFAULT_PERIOD_WEEKS, cardioModeOf } from './fieldscore.js';
import { fmtRace, parseRace } from './climb.js';
import * as G from './goals.js';
import { estimate, estimatedProgress } from './estimate.js';
import * as S from './strength.js';
import { garminToWorkouts } from './garmin.js';
import { KINDS, kindById, intentionsFor, intentionOf, kindOfWorkout, kindOfTemplate } from './routine.js';
import * as stats from './stats.js';
import * as charts from './charts.js';
import { ic, sportIcon } from './icons.js';
import { createLive } from './live.js';
import { pickerHtml, allNames, defaultGroup } from './exercises.js';
import { typeBtn, typeMenu, typeField, setLabels, fillSets, isMain, typeName, grip, sortable, moveItem } from './sets.js';
import * as R from './reps.js';
import * as X from './measure.js';
import { testOf } from './scale.js';
import { workings, splitHtml } from './workings.js';
import * as M from './muscles.js';
import { readJournal, matchJournal, unpackJournal } from './journal.js';
import { toFinish, guessIntention, withIntention, detailNeed, NEED_LABEL } from './inbox.js';
import {
  setUnits, esc, distUnit, wUnit, kgTo, toKg, fmtW, upUnit, upTo, fromUp, perUnit, signed, fmtDuration, fmtClock, fmtDist, fmtPace,
  fmtDate, fmtShort, fmtDayNum, fmtTime, toLocalInput, parseDuration, numOr, titleOf, DAY,
} from './fmt.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const VERSION = 'v3.4';

const state = {
  user: null, workouts: [], goals: [], templates: [], profile: {}, scores: null,
  tpl: null, goalIdx: 0, filter: 'all', showMonths: 3, form: null, imp: null, garmin: null,
};
const scores = () => (state.scores ||= scoreAll(state.workouts, state.profile));
const invalidate = () => { state.scores = null; };
// Sessions with something to finish, worked out once per set of scores.
const todo = () => {
  const sc = scores();
  if (state.todoFor !== sc) { state.todoFor = sc; state.todo = toFinish(state.workouts, sc); state.todoMap = new Map(state.todo.map((f) => [f.w.id, f.needs])); }
  return state.todo;
};
const needsOf = (id) => { todo(); return state.todoMap.get(id) || null; };
const needTag = (needs) => needs.map((n) => `<span class="need">${esc(NEED_LABEL[n])}</span>`).join('');
const allFs = () => state.workouts.map((w) => scores().get(w.id)?.fs).filter((v) => v != null);

function toast(msg) {
  const t = $('#toast'); t.innerHTML = `${ic('check', 16)}<span>${esc(msg)}</span>`; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
const tagOf = (s) => (s.status === 'recovery' ? 'REC' : MODES[s.mode]?.tag || '···');
function scoreHtml(s, { big = false } = {}) {
  if (s.status === 'recovery') return big ? '<span class="prov">Recovery</span>' : '<small>rec</small>';
  if (s.fs == null) return big ? '<span class="prov">Not scored</span>' : '<small>—</small>';
  const v = `${s.provisional ? '~' : ''}${s.fs}`;
  return s.fs >= 115 ? `<span class="hi">${v}</span>` : s.provisional ? `<span class="prov">${v}</span>` : v;
}
const lab = (text, n, cls = '') => `<div class="lab ${cls}"><span>${text}</span>${n != null ? `<span class="n">${String(n).padStart(2, '0')}</span>` : ''}</div>`;
const sec = (n, label, hd, sub, body) => `<section class="sec">${lab(label, n)}<h2 class="hd">${hd}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${body}</section>`;
const tile = (n, label, big, cap, cls = '') => `<div class="tile ${cls}">${lab(label, n)}<div class="big">${big}</div><div class="cap">${cap}</div></div>`;
const empty = (title, text, btn = '') => `<div class="empty"><b>${title}</b><span>${text}</span>${btn}</div>`;
const intentName = (w) => intentionOf(w.sport, w.intention)?.name;
const inkColor = () => getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#22243A';

// One row of a session list: icon, title, when and what, score.
function sessionLi(w, { date = true } = {}) {
  const s = scores().get(w.id) || {}, sp = sportById(w.sport);
  const what = [date ? fmtDayNum(w.startMs) : fmtTime(w.startMs), intentName(w) || kindById(kindOfWorkout(w)).name, fmtDuration(w.durationSec)].join(' · ');
  const need = needsOf(w.id);
  return `<button type="button" class="li" data-act="open" data-id="${esc(w.id)}"><span class="av">${ic(sportIcon(w.sport, sp.kind), 19)}</span><div><b>${esc(titleOf(w))}</b><span>${esc(what)}</span></div><em>${need && s.fs == null ? needTag(need) : `${scoreHtml(s)}${need ? needTag(need) : ''}`}</em>${ic('chev', 16)}</button>`;
}

// ------------------------------------------------------------ theme
// Day and night. index.html applies the saved one before anything draws.
const getTheme = () => document.documentElement.dataset.theme || 'day';
const THEME_NAMES = { day: 'Soft paper', night: 'Night' };
const THEME_COLORS = { day: '#EAE1C8', night: '#1C1D27' };
const themeName = () => THEME_NAMES[getTheme()];
function applyTheme() {
  $('meta[name="theme-color"]').content = THEME_COLORS[getTheme()];
  if (!$('#app').hidden) refresh();
  if (!$('#drawer').hidden) drawMenu();
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('ascent.theme', t); } catch (e) { /* private mode */ }
  applyTheme();
}

// ------------------------------------------------------------ routing
const ROUTES = ['home', 'history', 'start', 'goals', 'body', 'routine', 'me'];
const ALIAS = { sessions: 'history', friends: 'home', insights: 'body' };
const route = () => { let r = (location.hash.replace(/^#\//, '') || 'home').split('/')[0]; r = ALIAS[r] || r; return ROUTES.includes(r) ? r : 'home'; };

function render() {
  const r = route();
  $$('#rud a[data-route]').forEach((a) => (a.dataset.route === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const view = $('#view');
  const views = { home: homeView, history: historyView, start: startView, goals: goalsView, body: bodyView, routine: routineView, me: meView };
  let out;
  try { out = views[r](); }
  catch (e) {
    console.error(e);
    out = { html: `<section class="sec" style="margin-top:12px">${empty('This page hit a snag', 'Something in your data tripped it up. Your sessions are safe; try again after the next update.')}</section>` };
  }
  $('#ctx').innerHTML = state.unsynced ? 'Saved here, <b>not synced</b>' : out.ctx || '';
  state.ctx = out.ctx || '';
  view.innerHTML = out.html;
  if (r === 'history' && state.sweet) sweetTo(...state.sweet.top);
  const noRud = r === 'start';
  $('#rud').hidden = noRud; $('#rudfade').hidden = noRud; view.classList.toggle('noRud', noRud);
}

// ------------------------------------------------------------ current period
function homeView() {
  const sc = scores(), P = stats.period(state.workouts, sc, state.templates);
  const dates = `${fmtShort(P.start)} – ${fmtShort(P.today)}`;
  const z = P.fsList.length ? ((P.fsList.reduce((a, b) => a + b, 0) / P.fsList.length - 100) / 15).toFixed(1) : null;
  const all = allFs();
  const last = [...P.list].reverse().slice(0, 8);
  const html = `
  ${hero(dates)}
  <div class="tiles">
    ${tile(1, 'Field index', P.index ?? '–', P.index == null ? 'nothing scored yet' : P.prev != null ? `${signed(P.index - P.prev)} on the 28 days before` : `${P.scored} scored · 100 = normal`)}
    ${tile(2, 'Sessions', P.sessions, `${(P.minutes / 60).toFixed(1)} hours · ${P.restDays} rest day${P.restDays === 1 ? '' : 's'}`)}
  </div>
  ${sec(3, 'All-time distribution', 'Your normal.', all.length >= 3 ? `Every session you’ve scored, with the last 28 days underneath.${z != null ? ` They sit at ${signed(+z)}σ.` : ''}` : '',
    all.length >= 3 ? `<div class="card">${charts.normalChart(all, P.fsList)}</div><div class="key"><span><i class="faint"></i>All time</span><span><i class="thick"></i>Last 28 days</span><span><i class="tri"></i>Their average</span></div>`
      : empty('Not enough yet', 'Your normal takes shape after a few scored sessions.'))}
  ${sec(4, 'Three kinds · 28 days', 'Training mix.', P.minutes ? 'Where the time went. Rings at 10, 25 and 50%.' : '',
    P.minutes ? `<div class="card">${charts.mixChart(P.pct, null, P.ticks, P.minutes, KINDS)}</div><p class="why">Lifts and reps are split by the effort scale: the anaerobic share is Strength, the aerobic share Endurance.</p>`
      : empty('No sessions yet', 'Tap + to start one, or import from Garmin in the menu.'))}
  ${sec(5, 'Last sessions', 'Sessions.', '', last.length ? `<table class="tb"><thead><tr><th>Date</th><th>Session</th><th class="n">Min</th><th class="n">Score</th></tr></thead><tbody>${last.map((w) => {
    const s = sc.get(w.id) || {};
    return `<tr data-act="open" data-id="${esc(w.id)}"><td>${fmtDayNum(w.startMs)}</td><td>${esc(titleOf(w))}<span>${esc(intentName(w) || kindById(kindOfWorkout(w)).name)}</span></td><td class="n">${Math.round((w.durationSec || 0) / 60)}</td><td class="n"><b>${needsOf(w.id) && s.fs == null ? needTag(needsOf(w.id)) : scoreHtml(s)}</b></td></tr>`;
  }).join('')}</tbody></table><div class="more"><span>Showing ${last.length} of ${P.sessions}</span><a href="#/history">All in History →</a></div>` : empty('Nothing in 28 days', 'Rest. Part of the work.'))}`;
  return { html, ctx: `Rolling <b>28 days</b>` };
}

// ------------------------------------------------------------ body
// One number for how strong each muscle is, from lifts, sprints, jumps and holds, and the heart from cardio.
// js/strength.js has the scale and how results are weighed.
const low1 = (s) => (/[A-Z]{2}/.test(s) ? s : s.toLowerCase()); // RDL stays RDL
const bodyWho = () => (['men', 'women'].includes(state.profile.standards) ? state.profile.standards : null);
const whoOptions = (v) => `<option value="" ${v ? '' : 'selected'}>Choose</option><option value="men" ${v === 'men' ? 'selected' : ''}>Men’s</option><option value="women" ${v === 'women' ? 'selected' : ''}>Women’s</option>`;
const kgField = (kg) => (kg > 0 ? +kgTo(kg).toFixed(1) : '');
const tapLine = (t) => `<div class="ro" aria-live="polite">${t}</div>`;
const resName = (r) => (r.rep && !r.map[S.HEART] ? `${r.name} ${R.repDist(r.rep.m)}` : r.name);
const resText = (r) => (r.set ? X.shownSet(r.set, r.by) : r.rep ? `${R.repDist(r.rep.m)} in ${R.fmtRep(+r.rep.sec)}` : `${r.name === 'Swim' ? `${Math.round(r.cardio.m)} m` : `${(r.cardio.m / perUnit()).toFixed(1)} ${distUnit()}`} in ${fmtClock(r.cardio.sec)}${r.cardio.hr ? ` at ${r.cardio.hr} bpm` : ''}`);
const ago = (ms) => { const d = Math.floor((Date.now() - ms) / DAY); return d < 1 ? 'today' : d < 14 ? `${d} day${d === 1 ? '' : 's'} ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30.4)} months ago`; };

function bodyData() {
  const sc = scores(), key = JSON.stringify([state.profile.bodyKg, state.profile.standards, state.profile.muscles, state.profile.maxHr, state.profile.restHr]);
  if (state.bodyFor === sc && state.bodyKey === key) return state.bodyRes;
  const results = S.resultsOf(state.workouts, state.profile), now = Date.now(), d = new Date(now);
  const months = Array.from({ length: 12 }, (_, i) => (i === 11 ? now : new Date(d.getFullYear(), d.getMonth() - 10 + i, 1).getTime() - 1)), past = months.map((t) => S.indexAt(results, t));
  const unknown = new Set(); state.workouts.forEach((w) => M.workOf(w, state.profile.muscles).unknown.forEach((n) => unknown.add(n)));
  state.bodyFor = sc; state.bodyKey = key;
  return (state.bodyRes = { results, months, past, I: past[11], U: S.upkeepOf(state.workouts, state.profile.muscles, now), unknown: [...unknown] });
}

function bodyView() {
  const top = `<h1 class="sr-only">Body</h1><section class="sec" style="margin-top:12px">`, ctx = '<b>100</b> = average';
  if (!(state.profile.bodyKg > 0) || !bodyWho()) return { ctx, html: `${top}${lab('Muscle index', 1)}<h2 class="hd">How strong you are.</h2><p class="sub">One number for every muscle, from your lifts, sprints, jumps and holds, and one for your heart.</p>
    <form class="form card" id="bwForm"><p style="margin:0">Lifts are judged for your size, so this needs your bodyweight first.</p>
    <div class="grid2"><div class="field"><label class="lb" for="bwKg">Bodyweight (${wUnit()})</label><input id="bwKg" name="body" inputmode="decimal" value="${kgField(state.profile.bodyKg)}"></div><div class="field"><label class="lb" for="bwWho">Compare with</label><select id="bwWho" name="who">${whoOptions(bodyWho())}</select></div></div>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save</button></div></form></section>` };
  const { I, U, past, months, unknown } = bodyData(), has = Object.keys(M.MUSCLES).filter((k) => I[k].index != null), all = S.averageOf(I, Object.keys(S.NAMES));
  if (all == null) return { ctx, html: `${top}${lab('Muscle index', 1)}<h2 class="hd">How strong you are.</h2>${empty('Nothing to judge yet', 'Log a lift, a hold, a jump, a timed sprint or a run and your muscles get a number.')}</section>` };
  const pos = (x) => (x / S.TOP) * 100, v = (k) => I[k].index ?? 0, n = (x) => (x == null ? '–' : Math.round(x)), F = S.averageOf(I, M.FRONT), B = S.averageOf(I, M.BACK), was = S.averageOf(past[8], Object.keys(S.NAMES));
  const rank = [...has].sort((a, b) => v(b) - v(a)), weak = rank.slice(-2).reverse(), idle = has.filter((k) => U[k].up < 20).length;
  const row = (k) => `<button type="button" class="mus" data-act="muscle" data-id="${k}" aria-label="${S.NAMES[k]}, index ${n(I[k].index)}, upkeep ${n(U[k].up)}"><span>${S.NAMES[k]}</span><span class="mb"><i style="width:${pos(v(k))}%"></i><em style="width:${pos(U[k].up)}%"></em>${[50, 100, 150].map((x) => `<u${x === 100 ? ' class="avg"' : ''} style="left:${pos(x)}%"></u>`).join('')}</span><b>${n(I[k].index)}</b></button>`;
  const group = (t, ids) => `<div class="lb ink" style="margin-top:14px">${t}</div>${[...ids].sort((a, b) => v(b) - v(a)).map(row).join('')}`;
  const lines = [['Overall', Object.keys(S.NAMES)], ['Front', M.FRONT], ['Back', M.BACK], ['Heart', [S.HEART]]].map(([name, ids]) => ({ name, v: past.map((P) => S.averageOf(P, ids)) }));
  const mon = months.map((t) => new Date(t)), ex = new Map();
  for (const m of Object.values(I)) for (const x of m.from) ex.set(x.r.key, x);
  const list = [...ex.values()].sort((a, b) => b.r.s * b.r.trust - a.r.s * a.r.trust), tr = (x) => `<tr data-act="open" data-id="${esc(x.r.id)}"><td>${esc(resName(x.r))}<span>${esc(resText(x.r))}, ${fmtShort(x.r.ms)}</span></td><td class="n"><b>${Math.round(x.r.s)}</b><span>${S.markOf(x.r.s)}</span></td></tr>`;
  state.bodyLines = { lines, mon };
  const html = `${top}${lab('Muscle index', 1)}<h2 class="hd">How strong you are.</h2>
    <div class="bix"><div><b>${n(all)}</b><span>${S.markOf(all)}${was == null ? '' : `, ${n(all) === n(was) ? 'level with' : `${signed(n(all) - n(was))} on`} 3 months ago`}</span></div><dl><div><dt>Front</dt><dd>${n(F)}</dd></div><div><dt>Back</dt><dd>${n(B)}</dd></div><div><dt>Heart</dt><dd>${n(I[S.HEART].index)}</dd></div></dl></div>
    ${has.length > 2 ? `<p class="why">100 is average for someone who trains regularly. ${S.NAMES[rank[0]]} ${/s$/.test(S.NAMES[rank[0]]) ? 'are' : 'is'} strongest; ${low1(S.NAMES[weak[0]])} and ${low1(S.NAMES[weak[1]])} have the most room.</p>` : ''}</section>
  ${sec(2, 'Tap one to see why', 'Every muscle.', '', `<div class="card"><div class="mkey"><span><i style="height:8px"></i>Index, how strong</span><span><i class="thin"></i>Upkeep, recent work</span></div>
    ${I[S.HEART].index == null ? '' : group('Heart', [S.HEART])}${group('Front', M.FRONT.filter((k) => I[k].index != null))}${group('Back', M.BACK.filter((k) => I[k].index != null))}
    <div class="levs">${[50, 100, 150].map((x) => `<span style="left:${pos(x)}%">${x}</span>`).join('')}</div>
    ${unknown.length ? `<div class="btns" style="margin-top:10px">${unknown.slice(0, 4).map((x) => `<button type="button" class="btn" data-act="mus-set" data-name="${esc(x)}">What does ${esc(x)} work?</button>`).join('')}</div>` : ''}</div>
    ${idle ? `<p class="why">${idle === has.length ? 'Every muscle has' : `${idle} muscle${idle === 1 ? ' has' : 's have'}`} low upkeep, so ${idle === 1 ? 'its' : 'their'} index is drifting down. A few hard sets bring it back.</p>` : ''}`)}
  ${sec(3, 'Last 12 months', 'How it has moved.', 'Your overall index at the end of each month.', `<div class="card ixl">${charts.indexBars(lines[0].v, mon.map((m) => m.toLocaleDateString(undefined, { month: 'short' })[0]), S.TOP)}${tapLine('Tap a month for front, back and heart.')}</div>`)}
  ${sec(4, 'One scale for everything', 'Your results.', 'Your best of each. 100 is average for someone who trains regularly, 133 is advanced and 167 is elite.', `<table class="tb res"><tbody>${list.slice(0, 6).map(tr).join('')}</tbody></table>${list.length > 6 ? `<details class="more-d"><summary>${list.length - 6} more</summary><table class="tb res"><tbody>${list.slice(6).map(tr).join('')}</tbody></table></details>` : ''}
    <p class="why">These are the scores on the day. A muscle’s index then allows for how long ago each was, how often you’ve done it and how directly it works that muscle. The marks are this app’s own judgment, a yardstick rather than a medical standard.</p>`)}`;
  return { html, ctx };
}
document.addEventListener('click', (e) => {
  const t = e.target.closest?.('.ixl [data-i]'); if (!t || !state.bodyLines) return;
  const i = +t.dataset.i, { lines, mon } = state.bodyLines;
  t.closest('.card').querySelector('.ro').textContent = `${mon[i].toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}: ${lines.map((l) => `${low1(l.name)} ${l.v[i] == null ? '–' : Math.round(l.v[i])}`).join(', ')}`;
});
async function saveBody(form) {
  const v = numOr(form.body.value), who = form.who.value;
  if (!(v > 0) || !who) { toast(v > 0 ? 'Choose which levels to compare with' : 'Enter your bodyweight'); return; }
  const patch = { bodyKg: toKg(v), standards: who };
  try { await store.saveProfile(patch); state.profile = { ...state.profile, ...patch }; toast('Saved'); render(); }
  catch (e) { console.error(e); toast("Couldn't save. Try again."); }
}
function muscleSheet(id) {
  const { I, U } = bodyData(), m = I[id]; if (!m || m.index == null) return;
  const heart = id === S.HEART, u = U[id], line = (x) => `<button type="button" class="msrc" data-act="open" data-id="${esc(x.r.id)}"><span>${esc(resName(x.r))}<small>${esc(resText(x.r))}, ${ago(x.r.ms)}${x.n > 1 ? `. Done ${x.n} times` : ''}</small></span><b>${Math.round(x.v)}</b><i style="width:${Math.max(2, (x.v / S.TOP) * 100)}%"></i></button>`;
  openSheet(`<div class="sheet-top"><span class="lb ink">Muscle index</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>${S.NAMES[id]} ${Math.round(m.index)}</h2>
  <p class="why">${S.markOf(m.index)}. ${esc(resName(m.from[0].r))} sets it${m.from.length > 1 ? `, and ${m.from.length - 1} other${m.from.length === 2 ? ' adds' : 's add'} ${Math.round(m.index) - Math.round(m.from[0].v)}` : ''}.</p>
  <p class="why"><b>Upkeep ${Math.round(u.up)}.</b> ${heart ? `About ${Math.round(u.week)} minutes a week lately, hard minutes counted double. 150 is full.` : `${u.week < 0.1 ? 'Almost no' : `About ${u.week.toFixed(1)}`} hard sets a week lately. 10 is full.`}${u.last ? ` Last worked ${ago(u.last)}.` : ''}</p>
  <section class="sec" style="margin-top:16px">${lab('What it’s made of')}${m.from.map(line).join('')}</section>
  <p class="why">Each number is what that result is worth to this muscle today: its score, less for age, for being a one-off, and for working it only as a helper.</p>`, S.NAMES[id]);
}
// Which muscles an exercise works, for a name the app doesn't know: tap once for main, twice for helper.
function muscleSetSheet(name) {
  const cur = state.musSet?.name === name ? state.musSet.map : { ...(M.musclesOf(name, state.profile.muscles) || {}) };
  state.musSet = { name, map: cur };
  openSheet(`<div class="sheet-top"><span class="lb ink">Muscles</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>${esc(name)}</h2><p class="why">Tap once for a main muscle, again for a helper, again to clear.</p>
  <div class="chips" style="margin-top:12px">${Object.entries(M.MUSCLES).map(([k, n]) => `<button type="button" class="chip" data-act="mus-tog" data-k="${k}" aria-pressed="${cur[k] === 1}">${n}${cur[k] === 0.5 ? ' · helper' : ''}</button>`).join('')}</div>
  <div class="btns"><button type="button" class="btn p" data-act="mus-save">Save</button></div>`, name);
}
async function saveMuscles() {
  const { name, map } = state.musSet, muscles = { ...(state.profile.muscles || {}), [normName(name)]: map };
  try { await store.saveProfile({ muscles }); state.profile = { ...state.profile, muscles }; state.musSet = null; closeSheet(); toast('Saved'); render(); }
  catch (e) { console.error(e); toast("Couldn't save. Try again."); }
}

// The header on the page the app opens on: a greeting under the Matterhorn.
function hero(dates) {
  const h = new Date().getHours(), part = h < 5 ? 'evening' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  const first = String(state.profile.name || state.user?.name || '').trim().split(/\s+/)[0];
  return `<header class="hero"><div class="hero-art" aria-hidden="true"><img class="art" src="matterhorn.webp" alt=""></div>
    <div class="hero-t">${lab(`Current period · ${dates}`)}<h1 class="hd">Good ${part}${first ? `,<br>${esc(first)}` : ''}.</h1></div></header>`;
}

// ------------------------------------------------------------ to finish
// The list: every session missing an intention or a detail the score needs, with the guess for each.
const guessesLeft = () => todo().filter((f) => f.needs.includes('intention')).map((f) => [f.w, guessIntention(f.w, state.profile)]).filter(([, g]) => g);
function finishSheet() {
  const list = todo();
  if (!list.length) { closeSheet(); toast('Nothing to finish'); return; }
  state.finQueue = list.map((f) => f.w.id); state.finDone = new Set();
  const guesses = guessesLeft();
  openSheet(`<div class="sheet-top"><span class="lb ink">To finish · ${list.length}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <p class="why">Each opens only what’s missing. The intention says which kind the minutes count toward; details let a session be scored.</p>
    ${guesses.length > 1 ? `<div class="btns" style="margin:12px 0 4px"><button class="btn p" type="button" data-act="fin-accept">Accept ${guesses.length} guesses</button><span class="hint">Each is shown below. Change any later.</span></div>` : ''}
    <div class="list">${list.map((f) => {
      const g = f.needs.includes('intention') && guessIntention(f.w, state.profile), it = g && intentionOf(f.w.sport, g.id);
      return `<button type="button" class="li" data-act="fin-open" data-id="${esc(f.w.id)}"><span class="av">${ic(sportIcon(f.w.sport, sportById(f.w.sport).kind), 19)}</span><div><b>${esc(titleOf(f.w))}</b><span>${esc(fmtDayNum(f.w.startMs))}${it ? ` · guess: ${esc(it.name)}` : ''}</span></div><em>${needTag(f.needs)}</em>${ic('chev', 16)}</button>`;
    }).join('')}</div>`, 'To finish');
}

async function acceptGuesses() {
  const items = guessesLeft();
  try {
    await Promise.all(items.map(([w, g]) => store.saveWorkout(withIntention(w, g.id))));
    invalidate(); toast(`${items.length} intentions set`);
    setTimeout(() => (todo().length ? finishSheet() : closeSheet()), 120);
  } catch (err) { console.error(err); toast("Couldn't save. Try again."); }
}

// One session: only the missing fields. The guess is chosen already, so Save accepts it.
const finNext = (id) => (state.finQueue || []).find((x) => x !== id && !state.finDone.has(x) && needsOf(x)) || null;
function finishOne(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  if (!state.finQueue?.includes(id)) { state.finQueue = todo().map((f) => f.w.id); state.finDone = new Set(); }
  const needs = needsOf(id) || [];
  const askInt = needs.includes('intention');
  const guess = askInt ? guessIntention(w, state.profile) : null;
  state.fin = { id, w, askInt, guess, d: guess ? withIntention(w, guess.id) : { ...w } };
  const sp = sportById(w.sport);
  const facts = [fmtDuration(w.durationSec), w.distanceM ? fmtDist(w.distanceM, w.sport) : null, w.avgHr ? `avg HR ${w.avgHr}` : null].filter(Boolean).join(' · ');
  openSheet(`<div class="sheet-top"><span class="lb ink">${esc(sp.name)} · ${fmtDate(w.startMs)} · ${fmtTime(w.startMs)}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <h2>${esc(titleOf(w))}</h2><p class="why">${esc(facts)}</p>
    <form class="form" id="fForm" novalidate><div id="fBody"></div><p class="err" id="fErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">${finNext(id) ? 'Save, next' : 'Save'}</button><button class="btn t" type="button" data-act="fin-skip">Leave it</button><button class="btn t" type="button" data-act="fin-full">Full edit</button></div></form>`, 'Finish a session');
  renderFinish();
  const f = $('#fForm');
  f.addEventListener('input', (e) => { if (e.target.dataset.k) setIn(state.fin.d, e.target); });
  f.addEventListener('click', onFinClick);
  f.addEventListener('submit', onFinSubmit);
}

// Against par: 3 over, 2 under (-2), or E.
const parField = (d) => `<div class="field"><label class="lb" for="fPar">Score against par</label><input id="fPar" data-k="toPar" inputmode="text" autocomplete="off" placeholder="+4, -2 or E" value="${Number.isFinite(d.golf?.toPar) ? (d.golf.toPar > 0 ? `+${d.golf.toPar}` : d.golf.toPar || 'E') : ''}"></div>`;
const parsePar = (v) => { const t = String(v).trim().replace('−', '-'); return /^e/i.test(t) ? 0 : /^[+-]?\d+$/.test(t) ? +t : null; };
const noGolf = (g) => !(g.score > 0) && !Number.isFinite(g.toPar);
function renderFinish() {
  const { d, askInt, guess } = state.fin, sp = sportById(d.sport);
  let body = '';
  if (askInt) {
    const it = intentionOf(d.sport, d.intention), g = guess && intentionOf(d.sport, guess.id);
    body += `<fieldset><legend class="lb">What was it for?</legend><div class="chips" style="margin-top:2px">${intentionsFor(d.sport).map((i) => `<button type="button" class="chip" data-act="fin-int" data-k="${i.id}" aria-pressed="${i.id === d.intention}">${esc(i.name)}</button>`).join('')}</div>
      <span class="hint">${g ? `Guess: ${esc(g.name)}. ${esc(guess.why)}` : 'No guess from the data.'}${it ? ` Counts toward ${kindById(it.kind).name}.` : ''}</span></fieldset>`;
  }
  const need = detailNeed(d, scoreAll([d], state.profile).get(d.id));
  const dUnit = sp.dist === 'm' ? 'm' : distUnit();
  const field = (k, label, val, mode = 'decimal', ph = '') => `<div class="field"><label class="lb" for="f_${k}">${label}</label><input id="f_${k}" data-k="${k}" inputmode="${mode}" placeholder="${ph}" value="${val ?? ''}"></div>`;
  if (need === 'rep') body += `<fieldset><legend class="lb">Best rep (speed is scored on it)</legend><div class="grid2">${field('repM', 'Distance (m)', d.repM, 'numeric', '200')}${field('repSec', 'Time (seconds)', d.repSec, 'decimal', '26.4')}</div><span class="hint">Use the same rep distance each time to compare like with like.</span></fieldset><div class="btns" style="margin-top:0"><button class="btn" type="button" data-act="fin-full">Log every rep instead</button></div>`;
  if (need === 'dist') body += field('dist', `Distance (${dUnit})`, d.distanceM ? (sp.dist === 'm' ? Math.round(d.distanceM) : +(d.distanceM / perUnit()).toFixed(2)) : '');
  if (need === 'games') body += `<div class="grid2">${field('won', 'Games won', d.games?.won, 'numeric')}${field('lost', 'Games lost', d.games?.lost, 'numeric')}</div>`;
  if (need === 'golf') body += `<div class="grid3">${field('gScore', 'Score', d.golf?.score, 'numeric')}${field('gRating', 'Course rating', d.golf?.rating)}${field('gSlope', 'Slope', d.golf?.slope, 'numeric')}</div><span class="hint">Rating and slope are on the scorecard; they make different courses comparable.</span>`;
  if (need === 'par') body += parField(d);
  if (need === 'rating') body += `<fieldset><legend class="lb">How well did you play?</legend><div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-act="fin-perf" data-n="${n}" aria-pressed="${d.perf === n}">${n}</button>`).join('')}</div></fieldset>`;
  if (need === 'mixed') body += `<fieldset><legend class="lb">Score it as</legend><div class="chips" style="margin-top:2px">${[['endurance', 'Endurance'], ['speed', 'Speed']].map(([k, n]) => `<button type="button" class="chip" data-act="fin-mode" data-k="${k}">${n}</button>`).join('')}</div><span class="hint">A run/walk mix can’t be compared on pace per heartbeat.</span></fieldset>`;
  if (need === 'sets') body += `<p class="note" style="margin:0">${d.notes ? `${esc(d.notes)}\n` : ''}Sets are added in the full log.</p><div class="btns" style="margin-top:0"><button class="btn" type="button" data-act="fin-full">Add sets</button></div>`;
  $('#fBody').innerHTML = body;
}

async function onFinClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const F = state.fin, act = b.dataset.act;
  if (act === 'fin-int') { F.d = withIntention(F.d, b.dataset.k); renderFinish(); }
  else if (act === 'fin-mode') { F.d.cardioMode = b.dataset.k; renderFinish(); }
  else if (act === 'fin-perf') { const n = +b.dataset.n; F.d.perf = F.d.perf === n ? null : n; $$('[data-act="fin-perf"]', $('#fForm')).forEach((x) => x.setAttribute('aria-pressed', +x.dataset.n === F.d.perf)); }
  else if (act === 'fin-full') { const { w, d } = F; closeSheet(); formSheet(w, { ...draftFrom(d), existingId: w.id }); }
  else if (act === 'fin-skip') {
    try { await store.saveWorkout({ ...F.w, finishSkip: true }); invalidate(); finishDone(F.id, 'Left as it is'); }
    catch (err) { console.error(err); $('#fErr').textContent = "Couldn't save. Try again."; }
  }
}

async function onFinSubmit(e) {
  e.preventDefault();
  const { d, id } = state.fin, err = $('#fErr');
  err.textContent = '';
  const w = { ...d };
  if (w.games && !(w.games.won > 0 || w.games.lost > 0)) w.games = null;
  if (w.golf && noGolf(w.golf)) w.golf = null;
  if (w.repM > 0 && !(w.repSec > 0)) return (err.textContent = 'Add the rep’s time too.');
  if (w.repSec > 0 && !(w.repM > 0)) return (err.textContent = 'Add the rep’s distance too.');
  try { await store.saveWorkout(w); invalidate(); finishDone(id, 'Saved'); }
  catch (ex) { console.error(ex); err.textContent = "Couldn't save. Try again."; }
}

function finishDone(id, msg) {
  state.finDone?.add(id);
  const next = finNext(id);
  closeSheet(); toast(next ? msg : 'All finished');
  if (next) setTimeout(() => finishOne(next), 60);
}

// ------------------------------------------------------------ history
// What's near a spot on the sweet spot map: sessions of about that length, and how they scored.
function sweetRead(m, v) {
  const near = state.sweet.pts.filter((p) => Math.abs(p[0] - m) <= 8), here = near.filter((p) => Math.abs(p[1] - v) <= 6).length;
  return `<b class="sr">About ${Math.round(m)} minutes, scoring near ${Math.round(v)}</b><div class="so"><div><b>${here}</b>session${here === 1 ? '' : 's'} here</div><div><b>${near.length ? Math.round(near.reduce((a, p) => a + p[1], 0) / near.length) : '–'}</b>average score at this length</div></div>`;
}
function sweetTo(m, v) {
  const [x, y] = state.sweet.spot(m, v);
  $('#sweet .cur').setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
}
function sweetTap(e) {
  const g = e.target.closest?.('#sweet svg'); if (!g || !state.sweet || (e.type === 'pointermove' && !e.buttons)) return;
  const r = g.getBoundingClientRect(), [m, v] = state.sweet.at((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  sweetTo(m, v); $('#sweetOut').innerHTML = sweetRead(m, v);
}
document.addEventListener('pointerdown', sweetTap); document.addEventListener('pointermove', sweetTap);

function historyView() {
  const sc = scores(), today = stats.dayStart(Date.now());
  const scored = state.workouts.filter((w) => sc.get(w.id)?.fs != null);
  const pts = scored.filter((w) => w.startMs >= today - 364 * DAY && w.durationSec > 0).map((w) => [w.durationSec / 60, sc.get(w.id).fs]);
  const map = pts.length >= 5 ? charts.sweetMap(pts, inkColor()) : null;
  state.sweet = map && { ...map, pts };

  const sports = [...new Set(state.workouts.map((w) => w.sport))];
  const list = state.workouts.filter((w) => state.filter === 'all' || w.sport === state.filter).sort((a, b) => b.startMs - a.startMs);
  const byMonth = new Map();
  for (const w of list) { const d = new Date(w.startMs), k = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(w); }
  const keys = [...byMonth.keys()], shown = keys.slice(0, state.showMonths), thisYear = new Date().getFullYear();
  const monthName = (k) => { const d = new Date(k); return d.toLocaleDateString(undefined, d.getFullYear() === thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' }); };

  const html = `<h1 class="sr-only">History</h1>
  <section class="sec" style="margin-top:12px">${lab('Length and score · last 12 months', 1)}<h2 class="hd">Sweet spot.</h2>
    ${map ? `<p class="sub">Session length across, Field score up. Contours gather where your sessions land. Tap the map to read a spot.</p>
      <div class="card sweet" id="sweet">${map.html}<div id="sweetOut" aria-live="polite">${sweetRead(...map.top)}</div></div>
      ${map.long ? `<div class="hint">${map.long} session${map.long === 1 ? '' : 's'} longer than ${map.max} minutes ${map.long === 1 ? 'is' : 'are'} left off.</div>` : ''}`
      : empty('The ground is still flat', 'The map appears after five scored sessions.')}
  </section>
  <section class="sec">${lab('Every session, newest first', 2)}<h2 class="hd">Recent.</h2>
    ${sports.length > 1 ? `<div class="chips">${[['all', 'All'], ...sports.map((s) => [s, sportById(s).name])].map(([k, n]) => `<button type="button" class="chip" data-act="filter" data-k="${k}" aria-pressed="${state.filter === k}">${esc(n)}</button>`).join('')}</div>` : ''}
    ${list.length ? shown.map((k) => {
      const ms = byMonth.get(k), fs = ms.map((w) => sc.get(w.id)?.fs).filter((v) => v != null);
      return `<div class="group"><b>${esc(monthName(k))}</b><span>${ms.length} session${ms.length === 1 ? '' : 's'}${fs.length ? ` · index ${Math.round(fs.reduce((a, b) => a + b, 0) / fs.length)}` : ''}</span></div><div class="list">${ms.map((w) => sessionLi(w)).join('')}</div>`;
    }).join('') : empty('Nothing logged yet', 'Tap + to start a session, or import from Garmin in the menu.')}
    ${keys.length > shown.length ? `<div class="btns" style="justify-content:center"><button class="btn" type="button" data-act="more">Show older months</button></div>` : ''}
  </section>`;
  return { html, ctx: `<b>${state.workouts.length}</b> session${state.workouts.length === 1 ? '' : 's'}` };
}

// ------------------------------------------------------------ start a session
const dayStart = stats.dayStart;
const sortedTemplates = () => [...state.templates].sort((a, b) => (a.createdMs || 0) - (b.createdMs || 0));
const intentText = (t) => intentionOf(t.sport, t.intention)?.name || sportById(t.sport).name;
function lastOf(t) {
  return [...state.workouts].filter((w) => w.templateId === t.id || (!w.templateId && w.sport === t.sport && titleOf(w) === t.name)).sort((a, b) => b.startMs - a.startMs)[0] || null;
}
// One routine workout as a list row. act = what a tap does.
function tplLi(t, act = 'live-tpl') {
  const lw = lastOf(t), s = lw ? scores().get(lw.id) || {} : null;
  return `<button type="button" class="li" data-act="${act}" data-tpl="${esc(t.id)}"><span class="av">${ic(sportIcon(t.sport, sportById(t.sport).kind), 19)}</span><div><b>${esc(t.name)}</b><span>${esc([intentText(t), t.durationMin ? `${t.durationMin} min` : null].filter(Boolean).join(' · '))}</span></div><em>${lw ? `${scoreHtml(s)}<small>${esc(fmtDayNum(lw.startMs))}</small>` : '<small>new</small>'}</em>${ic('chev', 16)}</button>`;
}
// Routine workouts grouped by kind.
const tplGroups = (act) => KINDS.map((k) => [k, sortedTemplates().filter((t) => kindOfTemplate(t) === k.id)]).filter(([, a]) => a.length)
  .map(([k, a]) => `<div class="group"><b>${k.name}</b><span>${a.length}</span></div><div class="list">${a.map((t) => tplLi(t, act)).join('')}</div>`).join('');

function startView() {
  const used = new Set(state.workouts.map((w) => w.sport)), near = SPORTS.filter((s) => (state.moreSports || CORE.includes(s.id) || used.has(s.id)) && s.id !== 'other');
  const now = Date.now();
  const head = `<div class="btns" style="margin:6px 0 0;justify-content:space-between"><a class="btn t" href="#/home" style="padding-left:0">${ic('close', 18)}Close</a></div>`;
  const routine = state.templates.length
    ? `<section class="sec" style="margin-top:12px">${lab('From your routine', 1)}<h2 class="hd sm">Your workouts.</h2><p class="sub">Tap one to do it live, or to log it after.</p>${tplGroups('start-tpl')}</section>`
    : `<div class="today">${lab('Your routine', 1)}<div class="tn">No workouts yet.</div><div class="tm">Write the workouts you do, with their targets, and start them from here.</div><div class="tf"><span></span><a class="btn p" href="#/routine">Write a workout</a></div></div>`;
  const html = `<h1 class="sr-only">Start a session</h1>${head}${routine}
  <section class="sec">${lab('Or start one fresh', 2)}<h2 class="hd sm">Fresh.</h2>
    <div class="chips">${near.map((s) => `<button type="button" class="chip" data-act="start-sport" data-sport="${s.id}">${ic(sportIcon(s.id, s.kind), 15)}${esc(s.name)}</button>`).join('')}<button type="button" class="chip" data-act="more-sports" aria-expanded="${!!state.moreSports}">${state.moreSports ? 'Fewer' : 'More'}</button></div>
    <div class="list" style="margin-top:16px">
      <button type="button" class="li" data-act="log-past"><span class="av">${ic('edit', 19)}</span><div><b>Log a past session</b><span>Type in one you’ve already done</span></div><em></em>${ic('chev', 16)}</button>
      <button type="button" class="li" data-act="import"><span class="av">${ic('import', 19)}</span><div><b>Import</b><span>A Garmin CSV, or a journal file</span></div><em></em>${ic('chev', 16)}</button>
    </div>
  </section>`;
  return { html, ctx: `<b>${esc(fmtDate(now))}</b>` };
}

// Live or log: the choice when starting from the Start page.
function startChoice({ t, sport }) {
  const sp = sportById(t ? t.sport : sport);
  const what = t ? [intentText(t), t.durationMin ? `${t.durationMin} min` : null, kindById(kindOfTemplate(t)).name].filter(Boolean).join(' · ') : kindById(sp.kind === 'lift' ? 'strength' : sp.kind === 'sport' ? 'technique' : 'endurance').name;
  const liveText = sp.kind === 'lift' ? 'Log sets as you go, with a rest timer.' : sp.kind === 'sport' ? 'A running clock and the score as you play.' : 'A running clock, with steps or reps to tap through.';
  const data = t ? `data-tpl="${esc(t.id)}"` : `data-sport="${esc(sport)}"`;
  openSheet(`<div class="sheet-top"><span class="lb ink">${t ? 'From your routine' : 'Fresh session'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <h2>${esc(t ? t.name : sp.name)}</h2><p class="why" style="margin-top:2px">${esc(what)}</p>
    ${t?.target ? `<p class="note">${esc(t.target)}</p>` : ''}
    <div class="list" style="margin-top:16px">
      <button type="button" class="li" data-act="${t ? 'live-tpl' : 'live-sport'}" ${data}><span class="av" style="background:var(--ac);color:var(--onac)">${ic('play', 19)}</span><div><b>Start live</b><span>${liveText}</span></div><em></em>${ic('chev', 16)}</button>
      <button type="button" class="li" data-act="${t ? 'tpl-log' : 'log-sport'}" ${data}><span class="av">${ic('edit', 19)}</span><div><b>Just log it</b><span>${t ? 'Fill in what you did; its targets are already in.' : 'Type in the time, distance and the rest.'}</span></div><em></em>${ic('chev', 16)}</button>
    </div>`, t ? t.name : sp.name);
}

// ------------------------------------------------------------ goals
const CAMPS = [[0, 'Base camp'], [0.25, 'Camp I'], [0.5, 'Camp II'], [0.75, 'Camp III'], [1, 'Summit']];
const CAMP_SHORT = ['Base', 'Camp I', 'Camp II', 'Camp III', 'Summit'];
const normName = (s) => String(s || '').trim().toLowerCase();
const goalInfo = (g) => G.goalInfo(g, state.workouts, fmtW);
const nextCamp = (p) => CAMPS.find(([f]) => p < f);
const campName = (p) => CAMPS.filter(([f]) => p >= f).pop()[1];
const fmtSecs = (sec) => (sec < 60 ? `${sec.toFixed(sec < 10 ? 2 : 1)} s` : fmtRace(sec));

// What recent training suggests for a goal: a range, where it comes from, and how it sits with the target.
function estimateSec(g, kind) {
  const e = estimate(g, state.workouts, state.profile);
  const step = wUnit() === 'lb' ? 5 : 2.5, wt = (kg) => Math.round(kgTo(kg) / step) * step;
  const span = ([a, b]) => {
    const [x, y] = kind === 'time' ? [G.fmtT(a), G.fmtT(b)] : kind === 'lift' ? [wt(a), wt(b)] : [Math.round(a), Math.round(b)];
    return x === y ? `${x}` : `${x}–${y}`;
  };
  if (!e) return sec(8, 'An estimate', 'What training suggests.', '', empty('Nothing to go on yet', kind === 'time' ? 'Log another distance in this sport and it shows here.' : `Log main sets of ${esc(g.exercise)}${kind === 'lift' ? ' (12 reps or fewer, counting RIR)' : ''} and it shows here.`));
  const { best, reach, target } = e, [lo, hi] = best.r, unit = kind === 'lift' ? ` ${wUnit()}` : kind === 'reps' ? ' reps' : '';
  const gap = kind === 'time' ? `${fmtSecs(lo - target)} slower at best` : kind === 'lift' ? `about ${Math.max(step, wt(target) - wt(hi))} ${wUnit()} short at best` : `about ${Math.max(1, Math.round(target - hi))} short at best`;
  const goalTxt = kind === 'time' ? G.fmtT(target) : kind === 'lift' ? fmtW(target) : `${target} reps`;
  const say = { easy: 'Only easier sessions so far, so you could likely go faster. A hard effort tells you more.', yes: `${goalTxt} looks within reach.`, maybe: `${goalTxt} is borderline.`, no: `${goalTxt} is not there yet: ${gap}.` }[reach];
  const name = { own: 'by your own ratio', rough: 'typical ratio, rough' };
  return sec(8, 'An estimate · last 8 weeks', 'What training suggests.', '', `<div class="tile" style="margin-top:12px"><div class="big">${span(best.r)}${kind === 'time' ? '' : `<small>${unit}</small>`}</div><div class="cap">${kind === 'lift' ? 'for one rep. ' : kind === 'reps' ? 'in one set. ' : `over ${esc(G.distName(g))}. `}${esc(say)}${e.best.nudge ? ` Your ${esc(low1(g.exercise))} alone says ${span(e.rows[0].r)}, with a small nudge up from ${esc(low1(e.best.nudge.name))}.` : ''}</div></div>
    <table class="tb"><tbody>${e.rows.map((r) => `<tr data-act="open" data-id="${esc(r.w.id)}"><td>${fmtShort(r.w.startMs)}</td><td>${esc(r.txt || r.name)}<span>${r.s ? `${esc(setText(r.s))}${name[r.how] ? ` · ${name[r.how]}` : ''}` : esc(titleOf(r.w))}</span></td><td class="n"><b>${span(r.r)}</b></td></tr>`).join('')}</tbody></table>
    <div class="hint">${kind === 'time' ? 'Other distances converted to this one. Hard efforts come first; single reps can read fast.' : kind === 'lift' ? 'From weight, reps and RIR. Lower reps give a closer guess, and heavy singles take practice.' : 'Your reps, up to your reps plus RIR.'} It doesn’t move you up the mountain; logging it does.</div>`);
}

// Where training says you are now, as a share of the climb. What you've logged is the floor.
function progressTile(g, kind, p) {
  const e = G.BY[kind] ? null : estimate(g, state.workouts, state.profile), x = estimatedProgress(g, e), pc = (f) => `${Math.floor(f * 100 + 1e-6)}%`;
  if (!x) return tile(3, 'Progress', pc(p), p >= 1 ? 'Summit reached' : `${campName(p)} reached${G.BY[kind] ? '' : '. An estimate needs recent training'}`);
  const v = kind === 'time' ? G.fmtT(x.v) : kind === 'lift' ? fmtW(x.v) : `${Math.round(x.v)} reps`;
  if (p >= 1) return tile(3, 'Progress', '100%', 'Summit reached');
  if (x.f <= p) return tile(3, 'Progress', pc(p), e.reach === 'easy' ? 'from your logged best. Recent sessions were easy, so there’s no estimate yet' : `from your logged best. Training suggests ${esc(v)} today`);
  return tile(3, 'Estimated progress', `~${pc(x.f)}`, `about ${esc(v)} in you today${e.reach === 'easy' ? ', likely more' : e.best.how === 'rough' ? ', a rough guess' : e.best.nudge ? `, helped by ${esc(low1(e.best.nudge.name))}` : ''}. Logged so far: ${pc(p)}`);
}
function goalsView() {
  const gs = state.goals;
  if (!gs.length) {
    return { ctx: '<b>No climbs</b>', html: `<h1 class="sr-only">Goals</h1><section class="sec" style="margin-top:12px">${lab('Goals', 1)}<h2 class="hd">Set a summit.</h2>
      <p class="sub">A time over a distance, a heavier lift, more reps, a further jump or a longer hold. Every session is then placed on the way up, camp by camp.</p>
      <div class="card" style="padding:0;overflow:hidden">${charts.mountain(0.12, ['', '', '', '', ''], '', ['', '', '', '', ''])}</div>
      <div class="btns"><button class="btn p" type="button" data-act="goal-new">${ic('plus', 16)}New goal</button></div></section>` };
  }
  const i = Math.min(state.goalIdx, gs.length - 1), g = gs[i], kind = G.goalKind(g);
  const gi = goalInfo(g), p = gi.progress, nc = nextCamp(p);
  const daysLeft = g.targetDateMs ? Math.ceil((g.targetDateMs - Date.now()) / DAY) : null;
  const camps = CAMPS.map(([f]) => (f === 0 ? gi.start : f === 1 ? gi.target : gi.at(f)));
  const kindLine = kind === 'lift' ? `Lift · ${esc(g.exercise)}` : kind === 'reps' ? `Reps · ${esc(g.exercise)}` : G.BY[kind] ? `${kind === 'jump' ? 'Distance' : 'Hold'} · ${esc(g.exercise)}` : `${esc(sportById(G.goalSport(g)).name)} · ${esc(G.distName(g))}`;
  const when = g.targetDateMs ? fmtShort(g.targetDateMs) : 'no date';
  const since = g.createdMs ? Math.max(1, Math.round((Date.now() - g.createdMs) / (7 * DAY))) : null;
  const mv = G.movers(g, state.workouts, fmtW, kgTo);
  let rest = '';
  if (gi.paces) {
    rest += sec(6, 'Run goal · zones', 'Training paces.', '', `<table class="tb"><thead><tr><th>Zone</th><th class="n">Now</th><th class="n">At the summit</th></tr></thead><tbody>${gi.paces.map((z) => `<tr><td>${esc(z.zone.name)}</td><td class="n">${fmtClock((z.now * perUnit()) / 1000)}</td><td class="n"><b>${fmtClock((z.goal * perUnit()) / 1000)}</b></td></tr>`).join('')}</tbody></table><div class="hint">Per ${distUnit()}. From Jack Daniels’ VDOT and your best run in the last 60 days.</div>`);
  } else if (kind === 'time') {
    const sp = G.splitOf(g), per = (t) => fmtSecs((t * sp.m) / g.distanceM);
    const nowSec = parseRace(gi.now);
    const rows = [['Now', nowSec], ...CAMPS.slice(1).filter(([f]) => f > p).map(([f, n]) => [n, parseRace(gi.at(f))])];
    rest += sec(6, 'Even pace', 'Splits.', '', `<table class="tb"><thead><tr><th>Stage</th><th class="n">Time</th><th class="n">${esc(sp.label.replace('per ', 'Per '))}</th></tr></thead><tbody>
      ${rows.map(([n, t], j) => `<tr><td>${n}</td><td class="n">${esc(G.fmtT(t))}</td><td class="n">${j === rows.length - 1 ? `<b>${per(t)}</b>` : per(t)}</td></tr>`).join('')}</tbody></table>
      <div class="hint">The even split for each camp on the way to the summit.</div>`);
  }
  const unitHint = kind === 'lift' ? `Heavier than your best before, in ${wUnit()}. Only what you lifted counts.` : kind === 'reps' ? 'More reps than your best before.' : G.BY[kind] ? `${kind === 'jump' ? 'Further' : 'Longer'} than your best before.` : `Seconds off your best ${esc(G.distName(g))}. Only times logged over ${esc(G.distName(g))} count.`;
  const fmtD = (d) => (G.BY[kind] ? X.fmtGain(d, G.BY[kind]) : kind === 'time' ? `−${fmtSecs(d)}` : kind === 'reps' ? `+${Math.round(d)}` : `+${d.toFixed(1)}`);
  const emptyText = kind === 'time' ? `Log a ${esc(G.distName(g))} ${esc(sportById(G.goalSport(g)).name.toLowerCase())} (a whole session or a rep of that distance) and it shows here.` : `Log ${esc(g.exercise)} and it shows here.`;
  rest += sec(7, 'Newest first', 'What moved you.', '', mv.length ? `<table class="tb"><tbody>${mv.map((m) => `<tr data-act="open" data-id="${esc(m.w.id)}"><td>${fmtDayNum(m.w.startMs)}</td><td>${esc(titleOf(m.w))}<span>${esc(m.txt)}</span></td><td class="n"><b>${m.d ? fmtD(m.d) : esc(m.v)}</b></td></tr>`).join('')}</tbody></table><div class="hint">${unitHint}</div>`
    : empty('Nothing yet', emptyText));
  if (!G.BY[kind]) rest += estimateSec(g, kind); // a jump or a hold says what it is; nothing to work out
  const html = `<h1 class="sr-only">Goals</h1>
  <div class="tabs" role="group" aria-label="Goals">${gs.map((x, k) => `<button type="button" data-act="goal-pick" data-idx="${k}" aria-pressed="${k === i}">${esc(x.name)}</button>`).join('')}<button type="button" data-act="goal-new">+ New</button></div>
  <div style="margin-top:16px">${lab(`${kindLine} · ${esc(when)}`, 1)}</div>
  <h2 class="hd">${esc(g.name)}.</h2>
  ${charts.mountain(p, camps.map(esc), esc(gi.now), CAMP_SHORT)}
  <div class="tiles">
    ${tile(2, 'Now', esc(gi.now), esc(gi.nowLabel))}
    ${progressTile(g, kind, p)}
    ${tile(4, daysLeft != null ? 'Time left' : 'Since start', daysLeft != null ? (daysLeft > 0 ? `${Math.ceil(daysLeft / 7)} wk` : 'Due') : since != null ? `${since} wk` : '–', daysLeft != null ? `target ${esc(fmtShort(g.targetDateMs))}` : 'no target date')}
    ${tile(5, nc ? 'Next camp' : 'Summit', nc ? esc(gi.at(nc[0])) : esc(gi.target), nc ? nc[1] : 'reached. Well done.', 'inv')}
  </div>
  ${rest}
  <div class="btns"><button class="btn p" type="button" data-act="goal-log" data-id="${esc(g.id)}">${ic('flag', 16)}Log an attempt</button><button class="btn" type="button" data-act="goal-edit" data-id="${esc(g.id)}">${ic('edit', 16)}Edit goal</button><button class="btn t" type="button" data-act="goal-new">${ic('plus', 16)}New goal</button></div>`;
  return { html, ctx: `<b>${gs.length}</b> climb${gs.length === 1 ? '' : 's'}` };
}

const TIME_HINT = { run: ['4:40', '5:15'], sprint: ['11.8', '12.6'], swim: ['1:15', '1:24'], bike: ['32:00', '36:00'], hike: ['55:00', '1:02:00'], walk: ['55:00', '1:02:00'] };
function goalSheet(existing) {
  const g = existing ? { ...existing } : { kind: 'run', sport: 'run', distanceM: 1609.344, unit: 'mi' };
  const kind = G.goalKind(g), sport = G.goalSport(g);
  const exNames = exerciseNames();
  const kgVal = (v) => (v ? Math.round(kgTo(v)) : '');
  openSheet(`
  <div class="sheet-top"><span class="lb ink">${existing ? 'Edit goal' : 'New goal'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <form class="form" id="goalForm" novalidate>
    <fieldset><legend class="lb">What kind of summit?</legend><div class="chips" style="margin-top:2px">${[['time', 'Time over a distance'], ['lift', 'Heavier lift'], ['reps', 'More reps'], ['jump', 'Further jump or throw'], ['hold', 'Longer hold']].map(([k, n]) => `<button type="button" class="chip" data-gk="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div></fieldset>
    <div data-kind="time" ${kind !== 'time' ? 'hidden' : ''} class="form" style="margin:0">
      <div class="grid2"><div class="field"><label class="lb" for="gSport">Sport</label><select id="gSport" name="sport">${G.TIME_SPORTS.map((s) => `<option value="${s}" ${s === sport ? 'selected' : ''}>${esc(sportById(s).name)}</option>`).join('')}</select></div>
      <div class="field"><label class="lb" for="gDist">Distance</label><select id="gDist" name="preset"></select></div></div>
      <div class="grid2" id="gCustom" hidden><div class="field"><label class="lb" for="gDistN">Custom distance</label><input id="gDistN" name="distN" inputmode="decimal" placeholder="300"></div>
      <div class="field"><label class="lb" for="gUnit">Unit</label><select id="gUnit" name="unit">${Object.keys(G.UNITS).map((u) => `<option value="${u}">${{ m: 'metres', yd: 'yards', km: 'kilometres', mi: 'miles' }[u]}</option>`).join('')}</select></div></div>
      <div class="grid2"><div class="field"><label class="lb" for="gTarget">Summit time</label><input id="gTarget" name="targetSec" inputmode="decimal" value="${g.targetSec ? G.fmtT(g.targetSec) : ''}"></div>
      <div class="field"><label class="lb" for="gStart">Base camp (best now)</label><input id="gStart" name="startSec" inputmode="decimal" value="${g.startSec ? G.fmtT(g.startSec) : ''}"></div></div>
      <span class="hint" id="gTimeHint">Minutes and seconds like 1:15, or just seconds like 75.</span>
    </div>
    <div data-kind="lift reps jump hold" ${kind === 'time' ? 'hidden' : ''} class="form" style="margin:0">
      <div class="field"><label class="lb" for="gEx">Exercise</label><input id="gEx" name="exercise" list="exNames" value="${esc(g.exercise || '')}" ></div>
      <div class="chips" id="gPick"></div>
    </div>
    <div data-kind="lift" ${kind !== 'lift' ? 'hidden' : ''} class="grid2">
      <div class="field"><label class="lb" for="gStartKg">Base camp: heaviest now (${wUnit()})</label><input id="gStartKg" name="startKg" inputmode="decimal" value="${kgVal(g.startKg)}"></div>
      <div class="field"><label class="lb" for="gTargetKg">Summit weight (${wUnit()})</label><input id="gTargetKg" name="targetKg" inputmode="decimal" value="${kgVal(g.targetKg)}"></div>
    </div>
    <div data-kind="reps" ${kind !== 'reps' ? 'hidden' : ''} class="grid2">
      <div class="field"><label class="lb" for="gStartR">Base camp (reps now)</label><input id="gStartR" name="startReps" inputmode="numeric" value="${g.startReps ?? ''}"></div>
      <div class="field"><label class="lb" for="gTargetR">Summit (reps in one set)</label><input id="gTargetR" name="targetReps" inputmode="numeric" value="${g.targetReps ?? ''}"></div>
    </div>
    <div data-kind="jump hold" ${G.BY[kind] ? '' : 'hidden'} class="grid2">
      <div class="field"><label class="lb" for="gStartV">Base camp (best now)</label><input id="gStartV" name="startV" value="${G.BY[kind] ? esc(X.toBox({ m: g.startReps, sec: g.startReps }, G.BY[kind])) : ''}"></div>
      <div class="field"><label class="lb" for="gTargetV">Summit</label><input id="gTargetV" name="targetV" value="${G.BY[kind] ? esc(X.toBox({ m: g.targetReps, sec: g.targetReps }, G.BY[kind])) : ''}"></div>
    </div>
    <span class="hint" data-kind="jump hold" id="gHow"></span>
    <span class="hint" id="gSuggest"></span>
    <div class="field"><label class="lb" for="gName">Name (optional)</label><input id="gName" name="name" value="${esc(existing?.name || '')}"></div>
    <div class="field"><label class="lb" for="gDate">Target date (optional)</label><input id="gDate" type="date" name="targetDate" value="${g.targetDateMs ? new Date(g.targetDateMs - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : ''}"></div>
    <datalist id="exNames">${exNames.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <p class="err" id="goalErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save goal</button>${existing ? `<button class="btn t" type="button" data-act="goal-delete" data-id="${esc(existing.id)}">Delete</button>` : ''}</div>
  </form>`, existing ? 'Edit goal' : 'New goal');
  const f = $('#goalForm');
  let k = kind;
  // the distance as the form stands: a preset, or the custom number and unit
  const distOf = () => {
    if (f.preset.value !== 'custom') { const pr = G.PRESETS[f.sport.value][+f.preset.value]; return pr ? { distanceM: pr.m, unit: pr.unit } : null; }
    const n = numOr(f.distN.value);
    return n > 0 ? { distanceM: n * G.UNITS[f.unit.value], unit: f.unit.value } : null;
  };
  const fillPresets = (keep) => {
    const list = G.PRESETS[f.sport.value];
    const at = keep ? list.findIndex((pr) => Math.abs(pr.m - g.distanceM) < 0.5 && (!g.unit || pr.unit === g.unit)) : 0;
    f.preset.innerHTML = list.map((pr, j) => `<option value="${j}">${esc(pr.name)}</option>`).join('') + '<option value="custom">Custom distance…</option>';
    if (keep && at < 0 && g.distanceM) { f.preset.value = 'custom'; f.unit.value = g.unit || 'm'; f.distN.value = +(g.distanceM / G.UNITS[f.unit.value]).toFixed(2); }
    else f.preset.value = String(Math.max(0, at));
    $('#gCustom').hidden = f.preset.value !== 'custom';
    const [t, st] = TIME_HINT[f.sport.value]; f.targetSec.placeholder = t; f.startSec.placeholder = st;
  };
  const suggest = () => {
    const out = $('#gSuggest'); out.textContent = '';
    const use = (field, v, text) => { out.innerHTML = `${esc(text)} <button type="button" class="chip" data-fill="${field}" data-v="${esc(v)}" style="padding:3px 10px;margin-left:4px">Use ${esc(v)}</button>`; };
    if (k === 'time') {
      const d = distOf(); if (!d) return;
      const tmp = { kind: 'run', sport: f.sport.value, ...d, startSec: 1e9, targetSec: 1 };
      const best = G.timeEfforts(tmp, state.workouts, 0).sort((a, b) => a.sec - b.sec)[0];
      if (best) use('startSec', G.fmtT(best.sec), `Your best logged (${fmtShort(best.w.startMs)}):`);
    } else if (k === 'lift') {
      const b = G.liftBest(state.workouts, f.exercise.value, Date.now() - 60 * DAY); // the last 60 days
      if (b) use('startKg', Math.round(kgTo(b.kg)), `Heaviest in the last 60 days, in ${wUnit()}:`);
    } else if (G.BY[k]) {
      const b = G.measuredBest(k, state.workouts, f.exercise.value);
      if (b) use('startV', X.toBox({ m: b.v, sec: b.v }, G.BY[k]), `Your best logged (${fmtShort(b.w.startMs)}):`);
    } else {
      const b = G.repsBest(state.workouts, f.exercise.value, Date.now() - 60 * DAY);
      if (b) use('startReps', b.reps, 'Most in one set, last 60 days:');
    }
  };
  const showKind = () => {
    $$('[data-gk]', f).forEach((b) => b.setAttribute('aria-pressed', b.dataset.gk === k));
    $$('[data-kind]', f).forEach((el) => (el.hidden = !el.dataset.kind.split(' ').includes(k)));
    f.exercise.placeholder = { reps: 'Pull-up', jump: 'Broad jump', hold: 'Plank' }[k] || 'Bench press';
    const ft = wUnit() === 'lb';
    $('#gPick').innerHTML = (G.MEASURED[k] || []).map((n) => `<button type="button" class="chip" data-pick="${esc(n)}" aria-pressed="${n === f.exercise.value.trim()}">${esc(n)}</button>`).join('');
    if (G.BY[k]) {
      f.startV.placeholder = k === 'hold' ? '1:00' : ft ? "7'6" : '2.3'; f.targetV.placeholder = k === 'hold' ? '1:30' : ft ? "8'0" : '2.45';
      $('#gHow').textContent = k === 'hold' ? 'Minutes and seconds like 1:30, or just seconds like 45.' : ft ? "Feet and inches like 7'10, just feet like 8, or inches like 30 in." : 'In metres.';
    }
    suggest();
  };
  fillPresets(true);
  showKind();
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gk]'); if (b) { k = b.dataset.gk; showKind(); }
    const x = e.target.closest('[data-pick]'); if (x) { f.exercise.value = x.dataset.pick; showKind(); }
    const u = e.target.closest('[data-fill]'); if (u) f[u.dataset.fill].value = u.dataset.v;
  });
  f.sport.addEventListener('change', () => { fillPresets(false); suggest(); });
  f.preset.addEventListener('change', () => { $('#gCustom').hidden = f.preset.value !== 'custom'; suggest(); });
  f.distN.addEventListener('change', suggest);
  f.unit.addEventListener('change', suggest);
  // a jump or a hold typed under reps or weight moves to its own kind
  f.exercise.addEventListener('change', () => { const by = X.guessBy(f.exercise.value); if (by && !G.BY[k]) k = by === 'dist' ? 'jump' : 'hold'; showKind(); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = (t) => ($('#goalErr').textContent = t);
    const out = { id: existing?.id, targetDateMs: f.targetDate.value ? new Date(f.targetDate.value + 'T12:00').getTime() : null };
    if (k === 'time') {
      const d = distOf();
      if (!d) return err('Enter the distance.');
      Object.assign(out, { kind: 'run', sport: f.sport.value, ...d }); // 'run' is how the rules name every time goal
      out.targetSec = parseRace(f.targetSec.value); out.startSec = parseRace(f.startSec.value);
      if (!out.targetSec || !out.startSec) return err(`Enter both times, like ${TIME_HINT[out.sport][0]} and ${TIME_HINT[out.sport][1]}.`);
      if (out.targetSec >= out.startSec) return err('The summit time should be faster than base camp.');
    } else if (k === 'lift') {
      Object.assign(out, { kind: 'lift', exercise: f.exercise.value.trim(), startKg: toKg(numOr(f.startKg.value)), targetKg: toKg(numOr(f.targetKg.value)) });
      if (!out.exercise || !(out.startKg > 0) || !(out.targetKg > 0)) return err('Enter the exercise, the heaviest you lift now and the summit weight.');
      if (out.targetKg <= out.startKg) return err('The summit should be heavier than base camp.');
      out.targetLabel = `${Math.round(kgTo(out.targetKg))}`;
    } else if (G.BY[k]) {
      const read = (v) => { const s = X.fromBox(v, G.BY[k]); return s ? s.m || s.sec : 0; };
      Object.assign(out, { kind: 'reps', by: G.BY[k], exercise: f.exercise.value.trim(), startReps: read(f.startV.value), targetReps: read(f.targetV.value) });
      if (!out.exercise || !out.targetReps) return err(`Enter the exercise and ${k === 'jump' ? 'how far' : 'how long'} you’re aiming for.`);
      if (out.targetReps <= out.startReps) return err(`The summit should be ${k === 'jump' ? 'further' : 'longer'} than base camp.`);
    } else {
      Object.assign(out, { kind: 'reps', exercise: f.exercise.value.trim(), startReps: Math.round(numOr(f.startReps.value) ?? 0), targetReps: Math.round(numOr(f.targetReps.value) ?? 0) });
      if (!out.exercise || !(out.targetReps > 0)) return err('Enter the exercise and how many reps you’re aiming for.');
      if (out.targetReps <= out.startReps) return err('The summit should be more reps than base camp.');
    }
    out.name = f.name.value.trim() || G.defaultGoalName(out);
    delete out.targetLabel;
    try { await store.saveGoal(out); closeSheet(); toast('Goal saved'); if (!existing) state.goalIdx = state.goals.length; render(); }
    catch (ex) {
      console.error(ex);
      err((k === 'reps' || G.BY[k]) && ex?.code === 'permission-denied' ? 'This kind of goal needs the updated Firestore rules. See the README.' : "Couldn't save. Try again.");
    }
  });
}

// ------------------------------------------------------------ routine
function routineView() {
  const n = state.templates.length;
  const html = `<h1 class="sr-only">Routine</h1><section class="sec" style="margin-top:12px">${lab('The workouts you do', 1)}<h2 class="hd">Routine.</h2>
    ${n ? `<p class="sub">Write each workout once, with its targets. Start any of them from the red +.</p>${tplGroups('tpl-open')}`
      : empty('No workouts yet', 'Write the workouts you do regularly, with their targets: an upper-body day, a long run, intervals. Start them from the red + and they fill in for you.')}
    <div class="btns"><button class="btn p" type="button" data-act="tpl-new">${ic('plus', 16)}New workout</button></div></section>`;
  return { html, ctx: `<b>${n}</b> workout${n === 1 ? '' : 's'}` };
}

// ------------------------------------------------------------ profile
function meView() {
  const p = state.profile, weeks = Number(p.periodWeeks) || DEFAULT_PERIOD_WEEKS;
  const hasSamples = state.workouts.some((w) => w.source === 'sample');
  const html = `<h1 class="sr-only">Profile and settings</h1>
  <section class="sec" style="margin-top:12px">${lab(`${esc(state.user?.name || p.name || '')}${store.isDemo ? ' · demo mode' : ''}`, 1)}<h2 class="hd">Profile.</h2>
  <form class="form" id="meForm">
    <div class="field"><label class="lb" for="pName">Name</label><input id="pName" name="name" value="${esc(p.name || '')}"></div>
    <div class="grid2"><div class="field"><label class="lb" for="pRest">Resting heart rate</label><input id="pRest" name="restHr" inputmode="numeric" value="${p.restHr ?? ''}" placeholder="60"><span class="hint">Used for endurance scores${p.restHr ? '' : ' (60 assumed)'}.</span></div>
    <div class="field"><label class="lb" for="pMax">Max heart rate</label><input id="pMax" name="maxHr" inputmode="numeric" value="${p.maxHr ?? ''}" placeholder="190"></div></div>
    <div class="grid2"><div class="field"><label class="lb" for="pBody">Bodyweight (${wUnit()})</label><input id="pBody" name="body" inputmode="decimal" value="${kgField(p.bodyKg)}"></div>
    <div class="field"><label class="lb" for="pWho">Strength levels</label><select id="pWho" name="who">${whoOptions(bodyWho())}</select></div></div>
    <div class="field"><label class="lb" for="pPeriod">How long your normal remembers</label><select id="pPeriod" name="periodWeeks">${[3, 6, 10, 12, 16].map((n) => `<option value="${n}" ${n === weeks ? 'selected' : ''}>${n} weeks${n === 12 ? ' (default)' : ''}</option>`).join('')}</select>
      <span class="hint">A session this old counts half as much as today’s. Changes apply from today on, so past scores stay as they were.</span></div>
    <div class="grid3"><div class="field"><label class="lb" for="pDist">Distance</label><select id="pDist" name="distUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>km</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>miles</option></select></div>
    <div class="field"><label class="lb" for="pW">Weight</label><select id="pW" name="weightUnit"><option value="lb" ${wUnit() === 'lb' ? 'selected' : ''}>lb</option><option value="kg" ${wUnit() === 'kg' ? 'selected' : ''}>kg</option></select></div>
    <div class="field"><label class="lb" for="pGoal">Sessions/wk</label><input id="pGoal" name="goalSessions" inputmode="numeric" value="${p.goalSessions ?? 6}"></div></div>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save</button></div>
  </form></section>
  <section class="sec">${lab('Day and night', 2)}<h2 class="hd sm">Theme.</h2>
    <div class="card" style="display:flex;align-items:center;gap:12px">${ic(getTheme() === 'night' ? 'moon' : 'sun', 20)}<span style="flex:1">${themeName()}<span class="hint" style="display:block;margin:0">Day is soft paper; night is dark slate.</span></span><button type="button" class="tg" role="switch" aria-checked="${getTheme() === 'night'}" aria-label="Night theme" data-act="theme"><i></i></button></div></section>
  ${garminCard()}
  <section class="sec">${lab('Data', 4)}<h2 class="hd sm">Your sessions.</h2>
  <div class="btns" style="margin-top:6px"><button class="btn" type="button" data-act="import">${ic('import', 16)}Import from Garmin</button>
  ${store.isDemo && hasSamples ? '<button class="btn t" type="button" data-act="clear-samples">Remove sample data</button>' : ''}
  ${store.isDemo ? '<button class="btn t" type="button" data-act="reset-demo">Reset demo</button>' : ''}
  <button class="btn t" type="button" data-act="sign-out">${ic('out', 16)}Sign out</button></div>
  <p class="why" style="margin-top:14px">${store.isDemo ? 'Demo mode: everything is saved in this browser only.' : 'Signed in: your sessions sync through Firebase.'} Anthology Ascent ${VERSION}.</p></section>`;
  return { html, ctx: 'Settings' };
}
// ------------------------------------------------------------ Garmin sync
// Garmin's free Personal API: the key sits in a GitHub secret, and the sync job in tools/garmin
// (GitHub Actions, every 30 minutes) imports new activities into the account linked here
// (users/{uid}/private/garmin). Unlinking deletes that document.
const SYNC_ACTIONS = 'https://github.com/lwarner2047/anthology-ascent/actions/workflows/garmin-sync.yml';
const SYNC_GUIDE = 'https://github.com/lwarner2047/anthology-ascent#garmin-sync';
const garminState = () => { const s = state.garmin; return !s ? 'off' : s.state === 'error' ? 'error' : s.lastSyncMs ? 'linked' : 'pending'; };

function garminCard() {
  const s = state.garmin || {}, st = garminState();
  const when = (ms) => `${fmtDayNum(ms)}, ${fmtTime(ms)}`;
  const guide = `<a href="${SYNC_GUIDE}" target="_blank" rel="noopener">setup steps in the README</a>`;
  let body;
  if (store.isDemo) body = '<p class="why" style="margin:0">Garmin sync needs a signed-in account. Demo mode keeps everything in this browser.</p>';
  else if (st === 'off') {
    body = `<p class="why" style="margin:0 0 4px">New activities from your Garmin arrive here on their own, about every 30 minutes, with SWOLF, heart-rate zones and more. It uses Garmin’s free Personal API: first do the one-time ${guide}, then link this account.</p>
      <div class="btns" style="margin-top:10px"><button class="btn p" type="button" data-act="garmin-link">Link this account</button></div>`;
  } else if (st === 'pending') {
    body = `<p style="margin:0"><b>Linked.</b></p><p class="why" style="margin:4px 0 0">The first sync brings in your last 60 days within half an hour. To start it now, open GitHub and press <b>Run workflow</b>.</p>
      <div class="btns" style="margin-top:12px"><a class="btn p" href="${SYNC_ACTIONS}" target="_blank" rel="noopener">Open GitHub</a><button class="btn t" type="button" data-act="garmin-unlink">Unlink</button></div>`;
  } else if (st === 'linked') {
    body = `<p style="margin:0"><b>Syncing.</b></p>
      <p class="why" style="margin:4px 0 0">Last checked ${esc(when(s.lastSyncMs))}: ${s.lastAdded || 0} new. ${s.total || 0} imported in all. New activities arrive about every 30 minutes.</p>
      <div class="btns" style="margin-top:12px"><a class="btn" href="${SYNC_ACTIONS}" target="_blank" rel="noopener">Sync now on GitHub</a><button class="btn t" type="button" data-act="garmin-unlink">Unlink</button></div>`;
  } else {
    body = `<p class="err" style="margin:0 0 8px">${esc(s.error || 'Garmin sync stopped.')}</p><p class="why" style="margin:0">Once it’s fixed, run the sync again on GitHub. See the ${guide}.</p>
      <div class="btns" style="margin-top:12px"><a class="btn p" href="${SYNC_ACTIONS}" target="_blank" rel="noopener">Open GitHub</a><button class="btn t" type="button" data-act="garmin-unlink">Unlink</button></div>`;
  }
  return `<section class="sec" id="sync">${lab('Automatic import', 3)}<h2 class="hd sm">Garmin sync.</h2><div class="card">${body}</div></section>`;
}

async function saveMe(form) {
  const p = state.profile;
  const patch = {
    name: form.name.value.trim(), restHr: numOr(form.restHr.value), maxHr: numOr(form.maxHr.value),
    distUnit: form.distUnit.value, weightUnit: form.weightUnit.value, goalSessions: numOr(form.goalSessions.value) || 6,
    bodyKg: numOr(form.body.value) > 0 ? (form.body.value === String(kgField(p.bodyKg)) ? p.bodyKg : toKg(numOr(form.body.value))) : null, standards: form.who.value || null,
  };
  const weeks = Number(form.periodWeeks.value), old = Number(p.periodWeeks) || DEFAULT_PERIOD_WEEKS;
  if (weeks !== old) {
    const log = [...(p.periodLog || [])];
    if (!log.length) log.push({ fromMs: 0, weeks: old });
    log.push({ fromMs: Date.now(), weeks });
    patch.periodWeeks = weeks; patch.periodLog = log;
  }
  try { await store.saveProfile(patch); state.profile = { ...p, ...patch }; setUnits(state.profile); invalidate(); toast('Saved'); render(); }
  catch (e) { console.error(e); toast("Couldn't save. Try again."); }
}

// ------------------------------------------------------------ session detail
function groupName(group) {
  const [kind, a, b] = String(group || '').split(':');
  const sp = (id) => sportById(id).name.toLowerCase();
  if (kind === 'end') return b === 'vdot' ? 'runs (by running fitness)' : `${sp(a)} sessions (endurance)`;
  if (kind === 'swim') return 'swims';
  if (kind === 'speed') return /^t\d+$/.test(b) ? `${sp(a)} sessions of ${fmtClock(+b.slice(1))} reps` : b === 'mix' ? `${sp(a)} sessions of mixed reps` : b === 'gps' ? `${sp(a)} speed sessions (GPS)` : `${sp(a)} ${R.repDist(+b)} reps`;
  if (kind === 'str') return `${a} sessions (strength)`;
  if (kind === 'sport') return `${sp(a)} sessions`;
  return 'sessions of this kind';
}

// Does what you did match what you said it was for? Only said when it's well off.
function offTarget(w, s) {
  if (s.a == null || !['speed', 'sprint', 'power'].includes(w.intention) || sportById(w.sport).kind !== 'cardio' || s.a < 0.5) return '';
  const opts = intentionsFor(w.sport), to = opts.find((i) => i.id === 'middle') || opts.find((i) => i.id === 'vo2');
  return to ? `<p class="why">These reps came out ${Math.round(s.a * 100)}% aerobic, more like ${to.name} than ${intentName(w)}. If that was the plan, change the intention below.</p>` : '';
}

function detailSheet(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  const s = scores().get(id) || {};
  const sp = sportById(w.sport);
  let scoreBlock;
  if (s.status === 'recovery') scoreBlock = `<div class="big prov">Recovery</div><p class="why">Counts toward load, not scored, and kept out of your baselines.</p>`;
  else if (s.fs == null) scoreBlock = `<div class="big prov">—</div><p class="why">${esc(s.why || 'Not scored yet.')}</p>${s.why ? `<div class="btns" style="margin-top:12px"><button class="btn dng" type="button" data-act="${needsOf(w.id) ? 'fin-open' : 'edit'}" data-id="${esc(w.id)}">Add the missing details</button></div>` : ''}${s.a != null ? workings({ a: s.a }) : ''}`;
  else {
    const b = s.base || {};
    const explain = s.mode === 'lift'
      ? (s.provisional ? `${b.n >= MIN_N ? 'Provisional: an exercise here has few similar days yet.' : `Calibrating: ${b.n || 0} of ${MIN_N} earlier lift sessions.`} Until then this is the hard-set-weighted average of your exercises.` : `Your exercises averaged together, then compared with your ${b.n} earlier lift sessions.`)
      : s.provisional && b.n >= MIN_N ? `Provisional: only ${b.near} of your ${b.n} earlier ${groupName(s.group)} were alike enough on the effort scale. It firms up at ${ALIKE_N}.`
        : s.provisional ? `Calibrating: ${b.n} of ${MIN_N} earlier ${groupName(s.group)}. Provisional: compared with all your ${groupName(s.group)} so far.`
        : `Compared with your ${b.n} earlier ${groupName(s.group)}. Recent ones count most, and so do the ones closest on the effort scale.`;
    scoreBlock = `<div class="big">${scoreHtml(s)}</div><div class="lb ink">${esc(MODES[s.mode]?.name || '')} · 100 = your normal</div>
      ${s.label ? `<p class="why" style="color:var(--fg)">${esc(s.label)}</p>` : ''}<p class="why">${explain}</p>
      ${workings(s)}${offTarget(w, s)}
      <div class="well" style="margin-top:12px;--pa:var(--bg)">${charts.normalMini(allFs(), s.fs)}</div>`;
  }
  const exTable = s.exercises?.length ? `<section class="sec" style="margin-top:20px">${lab('Exercises · score')}
    <table class="extable"><tbody>${s.exercises.map((e) => {
      const ex = (w.exercises || []).find((x) => x.name.trim() === e.name) || { sets: [] };
      const top = ex.sets.filter((x) => x.reps > 0 && isMain(x)).sort((a, b) => (b.kg || 0) - (a.kg || 0))[0];
      const desc = e.by ? `${e.best}${e.volPts ? ` · total time ${signed(e.volPts)}` : ''}` : `${e.kgRaw ? `est. 1RM ${fmtW(e.raw)}` : `${Math.round(e.raw)} reps max`}${e.volPts ? ` · volume ${signed(e.volPts)}` : ''}`;
      return `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">· accessory</span>' : ''}<span class="lb">${MODES[e.mode].tag} · ${e.sets} set${e.sets === 1 ? '' : 's'}${e.other ? ` + ${e.other} not scored` : ''}${top && !e.by ? ` · top ${top.kg ? fmtW(top.kg) : 'bw'} × ${top.reps}` : ''} · ${esc(desc)}</span></td><td>${e.fs == null ? '—' : `${e.live ? '' : '~'}${e.fs}`}</td></tr>`;
    }).join('')}</tbody></table>
    ${s.top ? `<p class="why">Standout: ${esc(s.top.name)} ${s.top.live ? '' : '~'}${s.top.fs}. Accessories are shown but not counted.</p>` : ''}</section>` : '';
  const repList = Array.isArray(w.laps) && w.laps.length ? `<section class="sec" style="margin-top:20px">${lab('Reps · time')}${R.repTable(w.laps)}</section>` : '';
  const intent = intentionOf(w.sport, w.intention);
  const stats2 = [
    ['Kind', kindById(kindOfWorkout(w)).name],
    ['Time', fmtDuration(w.durationSec)],
    w.movingSec ? ['Moving', fmtDuration(w.movingSec)] : null,
    w.distanceM ? ['Distance', fmtDist(w.distanceM, w.sport)] : null,
    fmtPace(w) && sp.kind !== 'sport' && !repList ? ['Pace', fmtPace(w)] : null,
    w.repM ? ['Best rep', `${R.repDist(w.repM)} · ${R.fmtRep(w.repSec)}`] : null,
    !Array.isArray(w.laps) && w.laps > 0 ? ['Laps', w.laps] : null,
    w.swolf ? ['SWOLF', `${w.swolf}${w.poolM ? ` · ${w.poolM} m pool` : ''}`] : null,
    w.strokesPerLen ? ['Strokes per length', w.strokesPerLen] : null,
    w.avgHr ? ['Avg HR', w.avgHr] : null,
    w.maxHr ? ['Max HR', w.maxHr] : null,
    Array.isArray(w.hrZones) ? ['HR zones 1–5', w.hrZones.map((z) => `${Math.round(z / 60)}`).join(' · ') + ' min'] : null,
    w.ascentM ? ['Ascent', `${Math.round(upTo(w.ascentM))} ${upUnit()}`] : null,
    w.games ? ['Games', `${w.games.won}–${w.games.lost}`] : null,
    w.golf && Number.isFinite(w.golf.toPar) ? ['Against par', w.golf.toPar ? signed(w.golf.toPar) : 'E'] : w.golf ? ['Golf', `${w.golf.score}${w.golf.rating ? ` · ${w.golf.rating}/${w.golf.slope}` : ''}`] : null,
    w.perf ? ['Performance', `${w.perf}/10`] : null,
    s.effort?.effort != null ? ['Effort', `${s.effort.effort.toFixed(1)} · ${s.effort.from}`] : null,
    ['Load', s.load ? s.load.toLocaleString() : '–'],
    w.bbDrain ? ['Body Battery', `−${w.bbDrain}`] : null,
    w.kcal ? ['Calories', Math.round(w.kcal).toLocaleString()] : null,
  ].filter(Boolean);
  openSheet(`
  <div class="sheet-top"><span class="lb ink">${esc(sp.name)} · ${fmtDate(w.startMs)} · ${fmtTime(w.startMs)}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>${esc(titleOf(w))}</h2>
  ${scoreBlock}
  ${exTable}${repList}
  ${splitHtml(w)}
  <div class="field" style="margin-top:18px"><label class="lb" for="dInt">Intention: what was it for?</label><select id="dInt" data-id="${esc(w.id)}"><option value="">Not set</option>${intentionsFor(w.sport).map((i) => `<option value="${i.id}" ${i.id === intent?.id ? 'selected' : ''}>${esc(i.name)} · ${kindById(i.kind).name}</option>`).join('')}</select></div>
  <div class="kv">${stats2.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${w.notes ? `<p class="note">${esc(w.notes)}</p>` : ''}
  ${w.source === 'garmin' ? '<p class="lb" style="margin-top:14px">Imported from Garmin</p>' : w.source === 'strava' ? '<p class="lb" style="margin-top:14px">Imported from Strava</p>' : w.source === 'journal' ? '<p class="lb" style="margin-top:14px">From your journal</p>' : w.source === 'live' ? '<p class="lb" style="margin-top:14px">Logged live</p>' : ''}
  <div class="btns">${needsOf(w.id) && s.fs != null ? `<button class="btn p" type="button" data-act="fin-open" data-id="${esc(w.id)}">Finish: ${esc(needsOf(w.id).map((n) => NEED_LABEL[n]).join(', '))}</button>` : ''}<button class="btn" type="button" data-act="edit" data-id="${esc(w.id)}">${ic('edit', 16)}Edit</button><button class="btn t" type="button" data-act="delete" data-id="${esc(w.id)}">Delete</button></div>`, titleOf(w));
}

// ------------------------------------------------------------ log form (past sessions and edits)
const ISOLATION = /(curl|raise|extension|fly|flye|calf|shrug|pushdown|push-down|kickback|crunch|face pull|pec deck|abductor|adductor|wrist|plank|hang|mobility|stretch)/i;
function exerciseNames() {
  const seen = new Map();
  for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) { const n = e.name.trim(); if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n); }
  for (const t of state.templates) for (const e of t.exercises || []) { const n = e.name.trim(); if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n); }
  return [...seen.values()];
}
function accDefault(name) {
  const n = normName(name);
  if (!n) return false;
  for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) if (normName(e.name) === n) return !!e.acc;
  return ISOLATION.test(n);
}
function lastEx(name) {
  const n = normName(name);
  if (n) for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) if (normName(e.name) === n && e.sets?.length) return e;
  return null;
}
// Your last sets of an exercise, if they were counted the same way.
function lastSetsFor(name, by = null) { const e = lastEx(name); return e && X.byOf(e) === by ? e.sets : null; }
// What a new exercise is counted in: as last time, or a guess from its name.
function byDefault(name) { const e = lastEx(name); return e ? X.byOf(e) : X.guessBy(name); }

// Picking from the list: add the exercise (into a blank row if there is one), or take it out
// again if no reps have been entered for it yet.
function pickExercise(list, name) {
  const i = list.findIndex((e) => normName(e.name) === normName(name));
  if (i >= 0) {
    if (list[i].sets.every((s) => s.reps === '' || s.reps == null)) list.splice(i, 1);
    else toast(`${list[i].name} has sets. Remove it with ×.`);
    return;
  }
  const blank = list.findIndex((e) => !e.name.trim() && e.sets.every((s) => (s.reps === '' || s.reps == null) && (s.kg === '' || s.kg == null)));
  const ex = { name, by: byDefault(name), acc: accDefault(name), sets: [{ kg: '', reps: '', rir: '' }] };
  if (blank >= 0) list[blank] = ex; else list.push(ex);
}
function pickAct(o, act, b, redraw) {
  let rows;
  if (act === 'pick-open') o.pick = o.pick ? null : defaultGroup(exerciseNames());
  else if (act === 'pick-group') o.pick = b.dataset.k;
  else if (act === 'pick-ex') pickExercise(o.exercises, b.dataset.name);
  else if (act === 'ex-by') {
    const ex = o.exercises[+b.dataset.ex]; ex.by = X.nextBy(X.byOf(ex)); ex.byTouched = true;
    for (const x of ex.sets) { x.reps = ''; x.rir = ''; }
  }
  else if ((rows = R.repAct(o, act, b))) { if (rows === 'wait') return true; }
  else if (act === 'set-type') { const at = `${b.dataset.ex}:${b.dataset.set}`; o.typeAt = o.typeAt === at ? null : at; }
  else if (act === 'set-kind') { (b.dataset.ex === 'r' ? o.reps : o.exercises[+b.dataset.ex].sets)[+b.dataset.set].t = b.dataset.t; o.typeAt = null; }
  else return false;
  redraw(); return true;
}

// An exercise's rows. The third column's heading switches it between reps, time and distance.
function setRows(ex, i, o) {
  const by = X.byOf(ex), L = setLabels(ex.sets), what = by === 'time' ? 'time' : by === 'dist' ? 'distance' : 'reps';
  return `<div class="sethead${by ? ' by' : ''}"><span>#</span><span>${wUnit()}</span><button type="button" class="unit" data-act="ex-by" data-ex="${i}" aria-label="Counted in ${what}. Switch between reps, time and distance">${X.byLabel(by)} ⇄</button>${by ? '' : '<span>RIR</span>'}<span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow${by ? ' by' : ''}">${typeBtn('data-act', i, j, L[j], s, o.typeAt === `${i}:${j}`)}
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="${by === 'dist' ? 'text' : by ? 'decimal' : 'numeric'}" value="${esc(s.reps ?? '')}" placeholder="${by === 'time' ? '45' : by === 'dist' ? (wUnit() === 'lb' ? "7'10" : '2.4') : ''}" aria-label="Set ${j + 1} ${what}">
        ${by ? '' : `<input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">`}
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">${ic('close', 14)}</button></div>${o.typeAt === `${i}:${j}` ? typeMenu('data-act', i, j, s) : ''}`).join('')}
      ${by === 'time' ? '<span class="hint">Seconds, or 1:10.</span>' : ''}`;
}

function draftFrom(w) {
  const d = w ? JSON.parse(JSON.stringify(w)) : { sport: state.workouts[0]?.sport || 'run', startMs: Date.now() - 3600000, recovery: false };
  d.exercises = (d.exercises || []).map((e) => ({ ...e, accTouched: true, sets: e.sets.map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: X.toBox(s, X.byOf(e)), rir: s.rir ?? '', t: s.t })) }));
  const reps = R.logged(w);
  d.repU = R.repUnit(reps); d.reps = R.toRows(reps, d.repU);
  return d;
}

function formSheet(existing, preset) {
  state.form = preset || draftFrom(existing);
  state.form.existingId = existing?.id || null;
  openSheet(`<div class="sheet-top"><span class="lb ink">${existing ? 'Edit session' : 'Log a past session'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <form class="form" id="wForm" novalidate><div id="wBody"></div><p class="err" id="wErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save</button><button class="btn t" type="button" data-act="close">Cancel</button></div>
    ${existing ? '' : '<div class="btns" style="margin-top:8px"><button class="btn t" type="submit" data-more="1" style="padding-left:0">Save and add another part</button></div><span class="hint">For a mixed day, like swim then lift. Each part is scored as what it is.</span>'}</form>`, existing ? 'Edit session' : 'Log a past session');
  renderForm();
  const f = $('#wForm');
  f.addEventListener('input', onFormInput);
  f.addEventListener('change', onFormChange);
  f.addEventListener('click', onFormClick);
  f.addEventListener('submit', onFormSubmit);
  sortable(f, '.ex', (a, b) => { state.form.typeAt = null; moveItem(state.form.exercises, a, b); renderForm(); });
}

const HAS_LEVEL = ['bike', 'row', 'elliptical'];
function renderForm() {
  const d = state.form, sp = sportById(d.sport);
  const cm = cardioModeOf(d);
  const speed = sp.kind === 'cardio' && (sp.speedOnly || d.cardioMode === 'speed');
  const dUnit = sp.dist === 'm' ? 'm' : distUnit();
  const distVal = d.distanceM ? (sp.dist === 'm' ? Math.round(d.distanceM) : +(d.distanceM / perUnit()).toFixed(2)) : '';
  const tpl = d.templateId ? state.templates.find((t) => t.id === d.templateId) : null;
  let body = '';
  if (!d.existingId && state.templates.length) {
    body += `<fieldset><legend class="lb">From your routine</legend><div class="chips" style="margin-top:2px">${sortedTemplates().map((t) => `<button type="button" class="chip" data-act="tpl-fill" data-tpl="${esc(t.id)}" aria-pressed="${t.id === d.templateId}">${esc(t.name)}</button>`).join('')}</div></fieldset>`;
  }
  if (tpl) body += `<p class="note" style="margin:0">${esc(tpl.name)}: targets filled in. Change what was different.${tpl.target ? `\n${esc(tpl.target)}` : ''}</p>`;
  body += `
  <div class="grid2"><div class="field"><label class="lb" for="fSport">Sport</label><select id="fSport" data-k="sport">${SPORTS.map((s) => `<option value="${s.id}" ${s.id === d.sport ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
  <div class="field"><label class="lb" for="fTitle">Title</label><input id="fTitle" data-k="title" value="${esc(d.title || '')}" placeholder="${esc(sp.name)}"></div></div>
  <div class="field"><label class="lb" for="fInt">Intention: what was it for?</label><select id="fInt" data-k="intention"><option value="" ${!d.intention ? 'selected' : ''}>Not set</option>${intentionsFor(d.sport).map((i) => `<option value="${i.id}" ${i.id === d.intention ? 'selected' : ''}>${i.name} · ${kindById(i.kind).name}</option>`).join('')}</select></div>
  <div class="grid2"><div class="field"><label class="lb" for="fWhen">When</label><input id="fWhen" type="datetime-local" data-k="when" value="${toLocalInput(d.startMs)}"></div>
  <div class="field"><label class="lb" for="fDur">Duration</label><input id="fDur" data-k="dur" inputmode="numeric" placeholder="45 or 1:05:00" value="${d.durationSec ? fmtClock(d.durationSec) : ''}"><span class="hint">minutes, or h:mm:ss</span></div></div>`;

  if (sp.kind === 'cardio') {
    if (!sp.speedOnly && sp.id !== 'walk') body += `<div class="field"><label class="lb" for="fMode">Scored as</label><select id="fMode" data-k="cardioMode">
      <option value="" ${!d.cardioMode ? 'selected' : ''}>Auto${cm && cm !== 'mixed' ? ` (${cm})` : ''}</option><option value="endurance" ${d.cardioMode === 'endurance' ? 'selected' : ''}>Endurance</option><option value="speed" ${d.cardioMode === 'speed' ? 'selected' : ''}>Speed</option></select></div>`;
    body += `<div class="grid3"><div class="field"><label class="lb" for="fDist">Distance (${dUnit})</label><input id="fDist" data-k="dist" inputmode="decimal" value="${distVal}"></div>
      <div class="field"><label class="lb" for="fAvg">Avg HR</label><input id="fAvg" data-k="avgHr" inputmode="numeric" value="${d.avgHr ?? ''}"></div>
      <div class="field"><label class="lb" for="fMax">Max HR</label><input id="fMax" data-k="maxHr" inputmode="numeric" value="${d.maxHr ?? ''}"></div></div>`;
    if (sp.eff || sp.id === 'walk') body += `<div class="grid2"><div class="field"><label class="lb" for="fUp">Ascent (${upUnit()})</label><input id="fUp" data-k="ascent" inputmode="numeric" value="${d.ascentM ? Math.round(upTo(d.ascentM)) : ''}"></div>
      <div class="field"><label class="lb" for="fMov">Moving time</label><input id="fMov" data-k="mov" inputmode="numeric" placeholder="optional" value="${d.movingSec ? fmtClock(d.movingSec) : ''}"></div></div>`;
    if (R.hasReps(sp)) body += R.repsHtml(d, { need: speed, level: HAS_LEVEL.includes(sp.id), hint: speed ? (testOf(d) === 'held' ? 'Scored on your average main rep and how many you held it for.' : 'Scored on your fastest main rep first, then your average. Each distance is compared with itself.') : 'This session is scored as endurance; reps are kept with it.' });
  }

  if (sp.kind === 'lift') {
    const exs = d.exercises.length ? d.exercises : (d.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    if (d.pick === undefined) d.pick = exs.some((e) => e.name.trim()) ? null : defaultGroup(exerciseNames());
    body += `<fieldset><legend class="lb">Exercises · weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top">${grip(ex.name)}<input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">${ic('close', 16)}</button></div>
      ${setRows(ex, i, d)}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button><button type="button" class="addline" data-act="pick-open">${d.pick ? '− hide the list' : '+ from the list'}</button>${d.pick ? pickerHtml({ group: d.pick, yours: exerciseNames(), chosen: d.exercises.map((e) => e.name) }) : ''}</div></fieldset>
      <fieldset id="accBox"></fieldset>
      <datalist id="exNames">${allNames(exerciseNames()).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }

  if (sp.outcome === 'games') body += `<div class="grid2"><div class="field"><label class="lb" for="fWon">Games won</label><input id="fWon" data-k="won" inputmode="numeric" value="${d.games?.won ?? ''}"></div><div class="field"><label class="lb" for="fLost">Games lost</label><input id="fLost" data-k="lost" inputmode="numeric" value="${d.games?.lost ?? ''}"></div></div>`;
  if (sp.outcome === 'par') body += parField(d);
  if (sp.outcome === 'golf') body += `<div class="grid3"><div class="field"><label class="lb" for="fScore">Score</label><input id="fScore" data-k="gScore" inputmode="numeric" value="${d.golf?.score ?? ''}"></div><div class="field"><label class="lb" for="fRating">Course rating</label><input id="fRating" data-k="gRating" inputmode="decimal" value="${d.golf?.rating ?? ''}"></div><div class="field"><label class="lb" for="fSlope">Slope</label><input id="fSlope" data-k="gSlope" inputmode="numeric" value="${d.golf?.slope ?? ''}"></div></div><span class="hint">Rating and slope are on the scorecard; they make different courses comparable.</span>`;
  if (sp.outcome === 'rating' || (sp.kind === 'sport' && !['golf', 'par'].includes(sp.outcome))) body += `<fieldset><legend class="lb">How well did you play? ${sp.outcome === 'games' ? '(optional if you have games)' : ''}</legend><div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-act="perf" data-n="${n}" aria-pressed="${d.perf === n}">${n}</button>`).join('')}</div></fieldset>`;

  body += `<fieldset><legend class="lb">Effort: how hard was it? (for load, optional)</legend><div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-act="rpe" data-n="${n}" aria-pressed="${d.rpe === n}">${n}</button>`).join('')}</div></fieldset>
  <label class="toggle"><input type="checkbox" data-k="recovery" ${d.recovery ? 'checked' : ''}><span>Recovery session<br><span class="hint">Counts toward load, but isn’t scored and stays out of your baselines.</span></span></label>
  <div class="field"><label class="lb" for="fNotes">Notes</label><textarea id="fNotes" data-k="notes" maxlength="2000">${esc(d.notes || '')}</textarea></div>`;
  $('#wBody').innerHTML = body;
  renderAcc();
}

function renderAcc() {
  const box = $('#accBox');
  if (!box) return;
  const named = state.form.exercises.map((e, i) => [e, i]).filter(([e]) => e.name.trim());
  box.innerHTML = named.length ? `<legend class="lb">Which were accessories? (not counted in the session score)</legend>
    ${named.map(([e, i]) => `<label class="toggle"><input type="checkbox" data-ex="${i}" data-k="acc" ${e.acc ? 'checked' : ''}><span>${esc(e.name)}</span></label>`).join('')}` : '';
}

function setIn(d, el) {
  const k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.bulk) { d.bulk[el.dataset.bulk] = v; return; }
  if (el.dataset.lvl) { R.setLvl(d.reps, numOr(v)); return; }
  if (el.dataset.rest) { R.setRest(d.reps, numOr(v)); return; }
  if (el.dataset.rep != null) { d.reps[+el.dataset.rep][k] = v; return; }
  if (el.dataset.ex != null) {
    const ex = d.exercises[+el.dataset.ex];
    if (el.dataset.set != null) { ex.sets[+el.dataset.set][k] = v; return; }
    if (k === 'acc') { ex.acc = v; ex.accTouched = true; return; }
    ex[k] = v; return;
  }
  if (k === 'when') { const t = new Date(v).getTime(); if (t) d.startMs = t; return; }
  if (k === 'dur') { d.durationSec = parseDuration(v); return; }
  if (k === 'mov') { d.movingSec = parseDuration(v); return; }
  if (k === 'dist') { const n = numOr(v); d.distanceM = n == null ? null : sportById(d.sport).dist === 'm' ? n : n * perUnit(); return; }
  if (k === 'ascent') { const n = numOr(v); d.ascentM = n == null ? null : Math.round(fromUp(n)); return; }
  if (k === 'won' || k === 'lost') { d.games = { won: 0, lost: 0, ...(d.games || {}) }; d.games[k] = numOr(v) ?? 0; return; }
  if (k === 'toPar') { d.golf = { toPar: parsePar(v) }; return; }
  if (k === 'gScore' || k === 'gRating' || k === 'gSlope') { d.golf = { ...(d.golf || {}) }; d.golf[{ gScore: 'score', gRating: 'rating', gSlope: 'slope' }[k]] = numOr(v); return; }
  if (['avgHr', 'maxHr', 'repM', 'repSec'].includes(k)) { d[k] = numOr(v); return; }
  d[k] = v;
}
function onFormInput(e) { if (e.target.dataset.k || e.target.dataset.bulk) setIn(state.form, e.target); }
function onFormChange(e) {
  const el = e.target;
  if (!el.dataset.k) return;
  setIn(state.form, el);
  if (el.dataset.k === 'sport') {
    const sp = sportById(state.form.sport);
    state.form.recovery = !!sp.recovery;
    if (!intentionOf(state.form.sport, state.form.intention)) state.form.intention = null;
    renderForm();
  } else if (el.dataset.k === 'intention') {
    const d = state.form, sp = sportById(d.sport), it = intentionOf(d.sport, d.intention);
    if (!it) d.intention = null;
    if (it && sp.kind === 'cardio' && !sp.speedOnly && sp.id !== 'walk') d.cardioMode = it.cardioMode;
    if (it) d.recovery = it.recovery || !!sp.recovery;
    renderForm();
  } else if (el.dataset.k === 'cardioMode') renderForm();
  else if (el.dataset.k === 'name' && el.dataset.ex != null) {
    const ex = state.form.exercises[+el.dataset.ex];
    if (!ex.accTouched) ex.acc = accDefault(ex.name);
    const by = byDefault(ex.name);
    if (!ex.byTouched && by !== X.byOf(ex) && ex.sets.every((x) => x.reps === '' || x.reps == null)) { ex.by = by; renderForm(); $(`[data-ex="${el.dataset.ex}"][data-set="0"][data-k="kg"]`)?.focus(); }
    else renderAcc();
  }
}
function onFormClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const d = state.form, act = b.dataset.act;
  if (act === 'close') { closeSheet(); return; }
  if (pickAct(d, act, b, renderForm)) return;
  if (act === 'tpl-fill') {
    const t = state.templates.find((x) => x.id === b.dataset.tpl);
    if (t) { state.form = { ...draftFromTemplate(t), existingId: null }; renderForm(); }
    return;
  }
  if (act === 'rpe' || act === 'perf') { const n = +b.dataset.n; d[act] = d[act] === n ? null : n; $$(`[data-act="${act}"]`, $('#wForm')).forEach((x) => x.setAttribute('aria-pressed', +x.dataset.n === d[act])); return; }
  if (act === 'set-add') { const ex = d.exercises[+b.dataset.ex]; const last = ex.sets[ex.sets.length - 1] || {}; ex.sets.push({ kg: last.kg ?? '', reps: last.reps ?? '', rir: last.rir ?? '', t: last.t }); renderForm(); focusLast(`[data-ex="${b.dataset.ex}"][data-k="reps"]`); return; }
  if (act === 'set-del') { const ex = d.exercises[+b.dataset.ex]; ex.sets.splice(+b.dataset.set, 1); d.typeAt = null; if (!ex.sets.length) ex.sets.push({ kg: '', reps: '', rir: '' }); renderForm(); return; }
  if (act === 'ex-add') { d.exercises.push({ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }); renderForm(); focusLast('.exname'); return; }
  if (act === 'ex-del') { d.exercises.splice(+b.dataset.ex, 1); renderForm(); }
}
const focusLast = (sel) => { const els = $$(sel, $('#wForm')); els[els.length - 1]?.focus(); };

async function onFormSubmit(e) {
  e.preventDefault();
  const d = state.form, sp = sportById(d.sport), err = $('#wErr');
  err.textContent = '';
  if (!(d.durationSec > 0)) return (err.textContent = 'Enter a duration, like 45 (minutes) or 1:05:00.');
  if (d.startMs > Date.now() + 3600000) return (err.textContent = 'That time is in the future.');
  const w = { ...d, id: d.existingId || undefined };
  delete w.existingId;
  if (sp.kind === 'lift') {
    w.exercises = d.exercises.filter((ex) => ex.name.trim()).map((ex) => ({
      name: ex.name.trim(), acc: !!ex.acc, ...X.byField(ex),
      sets: ex.sets.map((s) => [s, X.fromBox(s.reps, X.byOf(ex))]).filter(([, v]) => v).map(([s, v]) => ({ kg: numOr(s.kg) ? Math.round(toKg(numOr(s.kg)) * 100) / 100 : 0, rir: X.byOf(ex) ? null : numOr(s.rir), ...v, ...typeField(s) })),
    })).filter((ex) => ex.sets.length);
  } else w.exercises = null;
  if (sp.kind !== 'cardio') { w.cardioMode = null; w.repM = w.repSec = null; w.laps = null; }
  else if (R.hasReps(sp)) {
    const reps = R.fromRows(d.reps, d.repU);
    if (reps.length) {
      Object.assign(w, R.repFields(reps));
      if (!(w.distanceM > 0)) w.distanceM = R.totalM(reps) || null; // added up when you left it blank
    } else { w.repM = w.repSec = null; if (Array.isArray(w.laps)) w.laps = null; } // a Garmin lap count stays
  }
  if (!intentionOf(w.sport, w.intention)) w.intention = null;
  if (w.templateId && !state.templates.some((t) => t.id === w.templateId)) w.templateId = null;
  if (sp.outcome !== 'games') w.games = null;
  if (!['golf', 'par'].includes(sp.outcome)) w.golf = null;
  if (sp.kind !== 'sport') w.perf = null;
  if (w.games && !(w.games.won > 0 || w.games.lost > 0)) w.games = null;
  if (w.golf && noGolf(w.golf)) w.golf = null;
  if (w.avgHr && (w.avgHr < 30 || w.avgHr > 230)) return (err.textContent = 'Average heart rate looks off.');
  try {
    const id = await store.saveWorkout(w);
    if (e.submitter?.dataset.more) {
      invalidate(); closeSheet(); toast(`${sp.name} saved. Now the next part`);
      const next = { ...draftFrom(null), sport: sp.kind === 'lift' ? 'run' : 'lift', title: d.title || '', startMs: Math.min(Date.now(), d.startMs + d.durationSec * 1000) };
      setTimeout(() => formSheet(null, next), 60); return;
    }
    closeSheet(); toast(d.existingId ? 'Session updated' : 'Logged');
    invalidate(); setTimeout(() => detailSheet(id), 60);
  } catch (ex) { console.error(ex); err.textContent = "Couldn't save. Try again."; }
}

// ------------------------------------------------------------ import
// A journal link waits here, through sign-in if need be, until its sheet is closed or imported.
const JKEY = 'ascent.journal';
let pendingJournal = null;
function catchJournal() {
  if (!location.hash.startsWith('#/journal/')) return false;
  pendingJournal = location.hash; try { localStorage.setItem(JKEY, pendingJournal); } catch (e) { /* private mode */ }
  history.replaceState(null, '', '#/home'); return true;
}
function dropJournal() { pendingJournal = null; try { localStorage.removeItem(JKEY); } catch (e) { /* private mode */ } }
function openJournal() {
  try { pendingJournal ||= localStorage.getItem(JKEY); } catch (e) { /* private mode */ }
  if (!pendingJournal) return;
  const link = pendingJournal; dropJournal(); importSheet(link);
}
const countOf = (k, one, many) => `${k} ${k === 1 ? one : many}`;
function matchNow(json) {
  const { fresh, fill, had } = matchJournal(readJournal(json), state.workouts);
  state.imp = fresh; state.impFill = fill; return had;
}
function importSheet(link = '') {
  state.imp = null; state.impFill = []; state.impJson = null;
  const hasSamples = state.workouts.some((w) => w.source === 'sample');
  openSheet(`<div class="sheet-top"><span class="lb ink">Import</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  ${link ? '<h2>Add your journal.</h2>' : `<ol class="stub"><li>On connect.garmin.com open Activities → All Activities.</li><li>Click <b>Export CSV</b> (top right).</li><li>Choose that file here.</li></ol>`}
  <form class="form" id="impForm">
    ${link ? '' : `<div class="field"><label class="lb" for="impFile">Garmin CSV, or a journal file</label><input id="impFile" type="file"></div>
    <div class="field"><label class="lb" for="impPaste">Or paste a journal link</label><input id="impPaste" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
    <div class="field"><label class="lb" for="impUnit">Distances in the file are in</label><select id="impUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>Kilometres</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>Miles</option></select><span class="hint">Match your Garmin Connect unit setting.</span></div>`}
    ${store.isDemo && hasSamples ? '<label class="toggle"><input type="checkbox" id="impClear" checked><span>Remove the sample sessions and goals<br><span class="hint">So your scores compare you with you, not with demo data.</span></span></label>' : ''}
    <div id="impPreview" class="why"></div>
    <p class="err" id="impErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit" id="impGo" disabled>Import</button></div>
  </form>`, 'Import from Garmin');
  const f = $('#impForm');
  const parse = async () => {
    $('#impErr').textContent = ''; $('#impPreview').textContent = ''; $('#impGo').disabled = true; state.imp = null; state.impFill = []; state.impJson = null;
    const file = $('#impFile')?.files[0], pasted = link || (file ? '' : $('#impPaste').value.trim());
    if (!file && !pasted) return;
    try {
      const text = pasted ? await unpackJournal(pasted) : await file.text();
      if (!f.isConnected) return;
      if (/^\s*\{/.test(text)) {
        const had = matchNow(text), { imp: fresh, impFill: fill } = state, n = countOf;
        state.impJson = text;
        $('#impPreview').innerHTML = `Journal: ${n(fresh.length, 'session', 'sessions')} to add.${fill.length ? ` ${n(fill.length, 'session you already have gets its', 'sessions you already have get their')} missing sets, reps or notes filled in.` : ''}${had ? ` ${n(had, 'is', 'are')} already here.` : ''}`;
        $('#impGo').disabled = !fresh.length && !fill.length;
        return;
      }
      const { workouts, skipped } = garminToWorkouts(text, $('#impUnit').value);
      const have = new Set(state.workouts.map((w) => w.garminKey).filter(Boolean));
      const fresh = workouts.filter((w) => !have.has(w.garminKey));
      const by = {};
      fresh.forEach((w) => (by[w.sport] = (by[w.sport] || 0) + 1));
      state.imp = fresh;
      $('#impPreview').innerHTML = `${fresh.length} new activit${fresh.length === 1 ? 'y' : 'ies'}: ${Object.entries(by).map(([s, n]) => `${n} ${esc(sportById(s).name.toLowerCase())}`).join(', ') || 'none'}.${workouts.length - fresh.length ? ` ${workouts.length - fresh.length} already imported.` : ''}${skipped.length ? ` ${skipped.length} rows skipped.` : ''}<br>Walks come in as recovery. Lifts and tennis need sets or games added to be scored.`;
      $('#impGo').disabled = !fresh.length;
    } catch (ex) { console.error(ex); $('#impErr').textContent = ex.message || "Couldn't read that file."; }
  };
  if (link) parse();
  else {
    $('#impFile').addEventListener('change', () => { $('#impPaste').value = ''; parse(); });
    $('#impPaste').addEventListener('input', () => { $('#impFile').value = ''; parse(); });
    $('#impUnit').addEventListener('change', parse);
  }
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.imp?.length && !state.impFill.length) return;
    $('#impGo').disabled = true;
    try {
      if ($('#impClear')?.checked) await store.deleteSamples();
      if (state.impJson) matchNow(state.impJson); // sessions may have arrived since the count was shown
      if (state.imp.length) await store.saveMany(state.imp);
      await Promise.all(state.impFill.map((w) => store.saveWorkout(w)));
      const n = state.imp.length + state.impFill.length;
      closeSheet(); location.hash = '#/home';
      // straight to what the import left to finish
      setTimeout(() => { const left = todo().length; toast(`Imported ${n} session${n === 1 ? '' : 's'}${left ? `. ${left} to finish` : ''}`); if (left) finishSheet(); }, 400);
    } catch (ex) { console.error(ex); $('#impErr').textContent = "Couldn't import. Try again."; $('#impGo').disabled = false; }
  });
}

// ------------------------------------------------------------ how the score works
function scoreInfoSheet() {
  openSheet(`<div class="sheet-top"><span class="lb ink">How the score works</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>Field score = 100 + 15 × z.</h2>
  <p class="why" style="color:var(--fg)">Every session is compared only with your own sessions of the same kind: bench with bench, your runs with your runs, tennis with tennis. 100 is you on an ordinary day. 115 is a day better than five in six; 85, worse than five in six.</p>
  <p class="why">z is how far today sits from your typical result, in units of your usual spread. Your normal fades: recent sessions count most, and one 12 weeks old counts half.</p>
  <table class="extable" style="margin-top:14px"><tbody>
    <tr><td>Endurance<span class="lb">metres per minute per heartbeat above resting, hill-adjusted</span></td><td></td></tr>
    <tr><td>Speed<span class="lb">your best rep over a set distance</span></td><td></td></tr>
    <tr><td>Strength<span class="lb">70% your best set’s estimated 1-rep max, 30% your hard sets added up. Volume moves it 5 points at most</span></td><td></td></tr>
    <tr><td>Sport<span class="lb">share of games won, golf differential, or your 1–10 rating</span></td><td></td></tr>
  </tbody></table>
  <p class="why" style="margin-top:14px">The Field index is the average of the scores in a stretch of days. Recovery sessions and accessories are kept out, so nobody pushes a rest day. Until a kind has ${MIN_N} earlier sessions its score is provisional, marked ~.</p>`, 'How the score works');
}

// ------------------------------------------------------------ routine sheets
const setText = (s, by) => `${isMain(s) ? '' : `${typeName(s)}: `}${!(s.reps > 0) ? 'as last time' : `${X.shownSet(s, by)}${s.rir != null && s.rir !== '' ? ` · RIR ${s.rir}` : ''}`}`;

function draftFromTemplate(t, dayMs) {
  const sp = sportById(t.sport), it = intentionOf(t.sport, t.intention);
  const durationSec = t.durationMin ? t.durationMin * 60 : null;
  const today = dayStart(Date.now());
  const startMs = dayMs != null && dayMs < today ? dayMs + 12 * 3600000 : Date.now() - (durationSec || 3600) * 1000;
  const exercises = sp.kind === 'lift' ? (t.exercises || []).map((e) => ({ ...e, sets: e.sets?.length ? fillSets(e.sets, lastSetsFor(e.name, X.byOf(e))) : lastSetsFor(e.name, X.byOf(e)) || [{ kg: '', reps: '', rir: '' }] })) : null;
  const d = draftFrom({ sport: t.sport, title: t.name, exercises, startMs, recovery: false });
  Object.assign(d, { intention: it ? it.id : null, templateId: t.id, durationSec, notes: '' });
  if (sp.kind === 'cardio') {
    if (it?.cardioMode && !sp.speedOnly && sp.id !== 'walk') d.cardioMode = it.cardioMode;
    const plan = R.planOf(t);
    d.repU = R.repUnit(plan); d.reps = R.toRows(plan, d.repU, true);
    d.distanceM = t.distanceM || null; // with reps, it's added up from the ones you log
  }
  d.recovery = !!it?.recovery || !!sp.recovery;
  return d;
}
function logFromTemplate(id, dayMs) {
  const t = state.templates.find((x) => x.id === id);
  if (!t) return;
  closeSheet();
  formSheet(null, draftFromTemplate(t, dayMs));
}

function tplSheet(id) {
  const t = state.templates.find((x) => x.id === id);
  if (!t) return;
  const sp = sportById(t.sport);
  const ex = sp.kind === 'lift' && t.exercises?.length ? `<section class="sec" style="margin-top:18px">${lab('Exercises · sets')}
    <table class="extable"><tbody>${t.exercises.map((e) => `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">· accessory</span>' : ''}${e.sets.length ? e.sets.map((s) => `<span class="lb">${esc(setText(s, X.byOf(e)))}</span>`).join('') : '<span class="lb">sets from last time</span>'}</td><td>${e.sets.length || '–'}</td></tr>`).join('')}</tbody></table></section>` : '';
  const kv = [
    ['Sport', sp.name], ['Intention', intentText(t)], ['Kind', kindById(kindOfTemplate(t)).name],
    t.durationMin ? ['Time', `${t.durationMin} min`] : null,
    t.distanceM ? ['Distance', fmtDist(t.distanceM, t.sport)] : null,
  ].filter(Boolean);
  openSheet(`
  <div class="sheet-top"><span class="lb ink">Routine · ${esc(sp.name)}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>${esc(t.name)}</h2>
  <div class="kv">${kv.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${sp.kind === 'cardio' && R.planOf(t).length ? `<div style="margin-top:14px"><span class="lb">Reps</span><div style="margin-top:3px">${esc(R.repSummary(R.planOf(t)))}</div></div>` : ''}
  ${t.target ? `<p class="note">${esc(t.target)}</p>` : ''}
  ${ex}
  <div class="btns"><button class="btn dng" type="button" data-act="live-tpl" data-tpl="${esc(t.id)}">${ic('play', 16)}Start now</button><button class="btn" type="button" data-act="tpl-log" data-tpl="${esc(t.id)}">Log it</button><button class="btn t" type="button" data-act="tpl-edit" data-tpl="${esc(t.id)}">Edit</button><button class="btn t" type="button" data-act="tpl-delete" data-tpl="${esc(t.id)}">Delete</button></div>`, t.name);
}

// Template editor. Weights in the draft are in display units, like the log form.
function tplEditSheet(existing) {
  const t = existing ? JSON.parse(JSON.stringify(existing)) : { sport: 'lift', intention: 'max', exercises: [] };
  t.exercises = (t.exercises || []).map((e) => ({ ...e, accSet: true, sets: (e.sets?.length ? e.sets : [{}]).map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: X.toBox(s, X.byOf(e)), rir: s.rir ?? '', t: s.t })) }));
  const plan = R.planOf(existing);
  t.repU = R.repUnit(plan); t.reps = R.toRows(plan, t.repU, true);
  state.tpl = t;
  openSheet(`<div class="sheet-top"><span class="lb ink">${existing ? 'Edit workout' : 'New workout'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <form class="form" id="tForm" novalidate><div id="tBody"></div><p class="err" id="tErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save workout</button><button class="btn t" type="button" data-act="close">Cancel</button></div></form>`, existing ? 'Edit workout' : 'New workout');
  renderTplForm();
  const f = $('#tForm');
  f.addEventListener('input', (e) => { if (e.target.dataset.k || e.target.dataset.bulk) setTpl(e.target); });
  f.addEventListener('change', onTplChange);
  f.addEventListener('click', onTplClick);
  f.addEventListener('submit', onTplSubmit);
  sortable(f, '.ex', (a, b) => { state.tpl.typeAt = null; moveItem(state.tpl.exercises, a, b); renderTplForm(); });
}

function renderTplForm() {
  const t = state.tpl, sp = sportById(t.sport), it = intentionOf(t.sport, t.intention);
  const speed = sp.kind === 'cardio' && (sp.speedOnly || it?.cardioMode === 'speed');
  const dUnit = sp.dist === 'm' ? 'm' : distUnit();
  const distVal = t.distanceM ? (sp.dist === 'm' ? Math.round(t.distanceM) : +(t.distanceM / perUnit()).toFixed(2)) : '';
  let body = `
  <div class="field"><label class="lb" for="tName">Name</label><input id="tName" data-k="name" value="${esc(t.name || '')}" placeholder="${sp.kind === 'lift' ? 'Upper' : sp.kind === 'sport' ? sp.name : 'Long run'}"></div>
  <div class="grid2"><div class="field"><label class="lb" for="tSport">Sport</label><select id="tSport" data-k="sport">${SPORTS.map((s) => `<option value="${s.id}" ${s.id === t.sport ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
  <div class="field"><label class="lb" for="tInt">Intention</label><select id="tInt" data-k="intention">${intentionsFor(t.sport).map((i) => `<option value="${i.id}" ${i.id === t.intention ? 'selected' : ''}>${i.name}</option>`).join('')}</select><span class="hint">Counts as ${esc(kindById(it?.kind).name)}</span></div></div>
  <div class="field"><label class="lb" for="tDur">Planned time (minutes)</label><input id="tDur" data-k="durationMin" inputmode="numeric" value="${t.durationMin ?? ''}" placeholder="60"></div>`;
  if (sp.kind === 'cardio' && !speed) body += `<div class="field"><label class="lb" for="tDist">Distance (${dUnit}, optional)</label><input id="tDist" data-k="dist" inputmode="decimal" value="${distVal}"></div>`;
  if (R.hasReps(sp)) body += R.repsHtml(t, { plan: true, need: speed, level: HAS_LEVEL.includes(sp.id) });
  if (sp.kind === 'lift') {
    const exs = t.exercises.length ? t.exercises : (t.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    if (t.pick === undefined) t.pick = exs.some((e) => e.name.trim()) ? null : defaultGroup(exerciseNames());
    body += `<fieldset><legend class="lb">Exercises · target weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top">${grip(ex.name)}<input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">${ic('close', 16)}</button></div>
      ${setRows(ex, i, t)}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button>
      <label class="toggle"><input type="checkbox" data-ex="${i}" data-k="acc" ${ex.acc ? 'checked' : ''}><span>Accessory <span class="hint">(not counted in the session score)</span></span></label></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button><button type="button" class="addline" data-act="pick-open">${t.pick ? '− hide the list' : '+ from the list'}</button>${t.pick ? pickerHtml({ group: t.pick, yours: exerciseNames(), chosen: t.exercises.map((e) => e.name) }) : ''}</div></fieldset>
      <datalist id="exNames">${allNames(exerciseNames()).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }
  body += `<div class="field"><label class="lb" for="tTarget">Targets and notes</label><textarea id="tTarget" data-k="target" maxlength="500" placeholder="${speed ? 'Full recovery between reps.' : sp.kind === 'lift' ? 'Top sets at RIR 1.' : 'Easy. Heart rate under 150.'}">${esc(t.target || '')}</textarea><span class="hint">Shown when you start it.</span></div>`;
  $('#tBody').innerHTML = body;
}

function setTpl(el) {
  const t = state.tpl, k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.bulk) { t.bulk[el.dataset.bulk] = v; return; }
  if (el.dataset.lvl) { R.setLvl(t.reps, numOr(v)); return; }
  if (el.dataset.rest) { R.setRest(t.reps, numOr(v)); return; }
  if (el.dataset.rep != null) { t.reps[+el.dataset.rep][k] = v; return; }
  if (el.dataset.ex != null) {
    const ex = t.exercises[+el.dataset.ex];
    if (el.dataset.set != null) ex.sets[+el.dataset.set][k] = v;
    else ex[k] = v;
    return;
  }
  if (k === 'dist') { const n = numOr(v); t.distanceM = n == null ? null : sportById(t.sport).dist === 'm' ? n : n * perUnit(); return; }
  if (k === 'durationMin') { t[k] = numOr(v); return; }
  t[k] = v;
}
function onTplChange(e) {
  const el = e.target;
  if (!el.dataset.k) return;
  setTpl(el);
  const t = state.tpl;
  if (el.dataset.k === 'sport') {
    if (!intentionOf(t.sport, t.intention)) t.intention = intentionsFor(t.sport)[0].id;
    if (sportById(t.sport).kind === 'lift' && el.dataset.ex == null) t.exercises = t.exercises || [];
    renderTplForm();
  } else if (el.dataset.k === 'intention') renderTplForm();
  else if (el.dataset.k === 'name' && el.dataset.ex != null) {
    const ex = t.exercises[+el.dataset.ex];
    if (!ex.byTouched && ex.sets.every((x) => x.reps === '' || x.reps == null)) ex.by = byDefault(ex.name);
    if (!ex.accTouched && !ex.accSet) ex.acc = accDefault(ex.name);
    renderTplForm();
  } else if (el.dataset.k === 'acc') t.exercises[+el.dataset.ex].accSet = true;
}
function onTplClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const t = state.tpl, act = b.dataset.act;
  if (act === 'close') { closeSheet(); return; }
  if (act === 'set-add') { const ex = t.exercises[+b.dataset.ex]; const last = ex.sets[ex.sets.length - 1] || {}; ex.sets.push({ kg: last.kg ?? '', reps: last.reps ?? '', rir: last.rir ?? '', t: last.t }); renderTplForm(); return; }
  if (act === 'set-del') { const ex = t.exercises[+b.dataset.ex]; ex.sets.splice(+b.dataset.set, 1); t.typeAt = null; if (!ex.sets.length) ex.sets.push({ kg: '', reps: '', rir: '' }); renderTplForm(); return; }
  if (pickAct(t, act, b, renderTplForm)) return;
  if (act === 'ex-add') { t.exercises.push({ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }); renderTplForm(); $$('#tForm .exname').pop()?.focus(); return; }
  if (act === 'ex-del') { t.exercises.splice(+b.dataset.ex, 1); renderTplForm(); }
}
// Every row you made is kept, so a workout planned as 4 sets starts with 4. A row without reps
// takes them from last time. One untouched row means "same sets as last time".
function plannedSets(rows, by) {
  const blank = (s) => !X.fromBox(s.reps, by);
  if (rows.length === 1 && blank(rows[0]) && !numOr(rows[0].kg) && isMain(rows[0])) return [];
  return rows.map((s) => ({ kg: numOr(s.kg) ? Math.round(toKg(numOr(s.kg)) * 100) / 100 : 0, reps: null, ...X.fromBox(s.reps, by), rir: by ? null : numOr(s.rir), ...typeField(s) }));
}
async function onTplSubmit(e) {
  e.preventDefault();
  const t = state.tpl, sp = sportById(t.sport), err = $('#tErr');
  err.textContent = '';
  const it = intentionOf(t.sport, t.intention);
  const speed = sp.kind === 'cardio' && (sp.speedOnly || it?.cardioMode === 'speed');
  const out = {
    id: t.id, name: String(t.name || '').trim(), sport: t.sport, intention: it?.id || null, days: [], // the rules still expect a list
    durationMin: t.durationMin > 0 ? Math.round(t.durationMin) : null, target: String(t.target || '').trim().slice(0, 500),
    distanceM: sp.kind === 'cardio' && !speed && t.distanceM > 0 ? t.distanceM : null,
    ...R.planFields(R.hasReps(sp) ? R.fromRows(t.reps, t.repU, 'aim') : []),
    exercises: null,
  };
  if (!out.name) return (err.textContent = 'Give the workout a name, like Upper or Long run.');
  if (sp.kind === 'lift') {
    out.exercises = t.exercises.filter((ex) => ex.name.trim()).map((ex) => ({
      name: ex.name.trim(), acc: !!ex.acc, ...X.byField(ex),
      sets: plannedSets(ex.sets, X.byOf(ex)),
    })); // a named exercise stays even with no sets yet: it starts from last time's sets
  }
  try {
    const id = await store.saveTemplate(out);
    closeSheet(); toast(t.id ? 'Workout updated' : 'Workout saved');
    setTimeout(() => tplSheet(id), 60);
  } catch (ex) { console.error(ex); err.textContent = "Couldn't save. Try again."; }
}

// ------------------------------------------------------------ sheets
let lastFocus = null;
function openSheet(html, label) {
  lastFocus = document.activeElement;
  const p = $('#sheetPanel');
  p.innerHTML = html; p.setAttribute('aria-label', label || 'Details'); p.scrollTop = 0;
  $('#sheet').hidden = false; document.body.style.overflow = 'hidden';
  p.focus();
}
function closeSheet() {
  $('#sheet').hidden = true; document.body.style.overflow = '';
  $('#sheetPanel').innerHTML = ''; state.form = null; state.tpl = null; state.fin = null;
  if (state.dirty) { state.dirty = false; const y = window.scrollY; render(); window.scrollTo(0, y); }
  lastFocus?.focus?.({ preventScroll: true });
}
// Data that arrives while a sheet is open is rendered when it closes, so typing isn't interrupted.
function refresh() {
  if (!$('#sheet').hidden) { state.dirty = true; return; }
  const y = window.scrollY; render(); window.scrollTo(0, y);
}

// ------------------------------------------------------------ side menu
function drawMenu() {
  const r = route(), night = getTheme() === 'night';
  const item = (href, icon, text, rt) => `<a class="item" href="${href}" ${rt === r ? 'aria-current="page"' : ''}>${ic(icon, 20)}${text}</a>`;
  $('#drawer').innerHTML = `<div class="who"><b>Ascent</b><span>${esc(state.user?.name || state.profile.name || '')}${store.isDemo ? ' · demo' : ''}</span></div>
    ${item('#/routine', 'cal', 'Routine', 'routine')}
    ${item('#/me', 'user', 'Profile and settings', 'me')}
    <button type="button" class="item" data-act="sync-open">${ic('import', 20)}<span style="flex:1">Garmin sync</span><small style="color:var(--mu)">${{ linked: 'On', pending: 'Starting', error: 'Needs you' }[garminState()] || 'Set up'}</small></button>
    <button type="button" class="item" data-act="import">${ic('import', 20)}Import from Garmin</button>
    <button type="button" class="item" data-act="score-info">${ic('info', 20)}How the score works</button>
    <hr>
    <div class="item" style="cursor:default">${ic(night ? 'moon' : 'sun', 20)}<span>${themeName()}</span><button type="button" class="tg" role="switch" aria-checked="${night}" aria-label="Night theme" data-act="theme"><i></i></button></div>
    <hr>
    <button type="button" class="item" data-act="sign-out">${ic('out', 20)}Sign out</button>
    <div class="foot">Anthology Ascent ${VERSION}. Excellence, in proportion.</div>`;
}
function setMenu(open) {
  if (open) drawMenu();
  $('#drawer').hidden = !open; $('#scrim').hidden = !open;
  $('#menuBtn').setAttribute('aria-expanded', String(open));
  if (open) $('#drawer').focus();
}

// ------------------------------------------------------------ live sessions
const live = createLive({
  state, scores, store, toast, exerciseNames, lastSetsFor, byDefault, parsePar, accDefault, allScores: allFs,
  done(id, openIt) { invalidate(); if (openIt) { location.hash = '#/history'; render(); setTimeout(() => detailSheet(id), 60); } else { location.hash = '#/home'; render(); } },
});

// ------------------------------------------------------------ events
$('#menuBtn').addEventListener('click', (e) => { e.stopPropagation(); setMenu($('#drawer').hidden); });
$('#scrim').addEventListener('click', () => setMenu(false));
// A session's intention, changed from its page. It can move the session to another kind, or in or out of recovery.
$('#sheet').addEventListener('change', async (e) => {
  if (e.target.id !== 'dInt') return;
  const el = e.target, id = el.dataset.id, w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  el.disabled = true;
  try {
    await store.saveWorkout(withIntention(w, el.value || null));
    invalidate(); toast('Intention changed');
    // redraw with the new score, unless you've moved on
    setTimeout(() => { if ($('#dInt')?.dataset.id !== id) return; const y = $('#sheetPanel').scrollTop, f = lastFocus; detailSheet(id); lastFocus = f; $('#sheetPanel').scrollTop = y; }, 120);
  } catch (err) { console.error(err); toast("Couldn't save. Try again."); detailSheet(id); }
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (el?.closest('#drawer') && el.dataset.act !== 'theme') setMenu(false);
  if (e.target.closest('#drawer a')) setMenu(false);
  if (!el || el.closest('#wForm') || el.closest('#tForm') || el.closest('#fForm') || el.closest('#live')) return;
  const { act, id } = el.dataset;
  if (act === 'open') { closeSheet(); detailSheet(id); }
  else if (act === 'close') closeSheet();
  else if (act === 'edit') { closeSheet(); formSheet(state.workouts.find((w) => w.id === id)); }
  else if (act === 'delete' || act === 'goal-delete') {
    if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; el.classList.add('dng'); return; }
    try {
      if (act === 'delete') { await store.deleteWorkout(id); toast('Session deleted'); }
      else { await store.deleteGoal(id); state.goalIdx = 0; toast('Goal deleted'); }
      closeSheet(); render();
    } catch (err) { console.error(err); toast("Couldn't delete. Try again."); }
  }
  else if (act === 'sync-open') { if (route() !== 'me') location.hash = '#/me'; setTimeout(() => $('#sync')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120); }
  else if (act === 'garmin-link') {
    try { await store.saveGarmin({ state: 'pending', linkedMs: Date.now(), error: null }); toast('Linked. The first sync runs within half an hour.'); }
    catch (err) { console.error(err); toast("Couldn't link. Publish the updated Firestore rules, then try again."); }
  }
  else if (act === 'garmin-unlink') {
    if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again to unlink'; el.classList.add('dng'); return; }
    try { await store.unlinkGarmin(); toast('Unlinked. Sessions already imported stay.'); } catch (err) { console.error(err); toast("Couldn't unlink. Try again."); }
  }
  else if (act === 'theme') setTheme(getTheme() === 'night' ? 'day' : 'night');
  else if (act === 'fin-open') { closeSheet(); finishOne(id); }
  else if (act === 'fin-accept') acceptGuesses();
  else if (act === 'score-info') scoreInfoSheet();
  else if (act === 'live-tpl') { const t = state.templates.find((x) => x.id === el.dataset.tpl); if (t) { closeSheet(); live.startTemplate(t); } }
  else if (act === 'live-sport') { closeSheet(); live.startSport(el.dataset.sport); }
  else if (act === 'start-tpl') { const t = state.templates.find((x) => x.id === el.dataset.tpl); if (t) startChoice({ t }); }
  else if (act === 'start-sport') startChoice({ sport: el.dataset.sport });
  else if (act === 'log-sport') {
    const sp = sportById(el.dataset.sport), d = draftFrom(null);
    Object.assign(d, { sport: sp.id, recovery: !!sp.recovery, intention: null, title: '' });
    closeSheet(); formSheet(null, d);
  }
  else if (act === 'log-past') formSheet();
  else if (act === 'tpl-open') tplSheet(el.dataset.tpl);
  else if (act === 'tpl-new') tplEditSheet();
  else if (act === 'tpl-edit') { const t = state.templates.find((x) => x.id === el.dataset.tpl); closeSheet(); tplEditSheet(t); }
  else if (act === 'tpl-log') logFromTemplate(el.dataset.tpl);
  else if (act === 'tpl-delete') {
    if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; el.classList.add('dng'); return; }
    try { await store.deleteTemplate(el.dataset.tpl); toast('Workout deleted'); closeSheet(); render(); }
    catch (err) { console.error(err); toast("Couldn't delete. Try again."); }
  }
  else if (act === 'filter') { state.filter = el.dataset.k; state.showMonths = 3; render(); }
  else if (act === 'more') { state.showMonths += 3; render(); }
  else if (act === 'goal-new') goalSheet();
  else if (act === 'goal-edit') goalSheet(state.goals.find((g) => g.id === id));
  else if (act === 'muscle') muscleSheet(id);
  else if (act === 'mus-set') { state.musSet = null; muscleSetSheet(el.dataset.name); }
  else if (act === 'mus-tog') { const m = state.musSet.map, k = el.dataset.k; if (m[k] === 1) m[k] = 0.5; else if (m[k]) m[k] = 0; else m[k] = 1; muscleSetSheet(state.musSet.name); }
  else if (act === 'mus-save') saveMuscles();
  else if (act === 'goal-log') {
    const g = state.goals.find((x) => x.id === id);
    if (g) {
      // the log form, set up for this goal; what you did is yours to fill in
      const d = draftFrom(null);
      if (G.goalKind(g) === 'time') {
        const sp = sportById(G.goalSport(g));
        Object.assign(d, { sport: sp.id, recovery: false, intention: null, title: `${G.distName(g)} attempt`, distanceM: g.distanceM, startMs: Date.now() - 1800000 });
        if (R.hasReps(sp) && sp.dist === 'm') { d.repU = R.repUnit([{ m: g.distanceM }]); d.reps = R.toRows([{ m: g.distanceM }], d.repU); d.distanceM = null; }
      } else {
        Object.assign(d, { sport: 'lift', recovery: false, intention: null, title: g.exercise, exercises: [{ name: g.exercise, ...(G.BY[G.goalKind(g)] ? { by: G.BY[G.goalKind(g)], byTouched: true } : {}), acc: false, accTouched: true, sets: [{ kg: '', reps: '', rir: '' }] }] });
      }
      formSheet(null, d);
    }
  }
  else if (act === 'goal-pick') { state.goalIdx = Number(el.dataset.idx); render(); }
  else if (act === 'import') importSheet();
  else if (act === 'more-sports') { state.moreSports = !state.moreSports; render(); }
  else if (act === 'clear-samples') { await store.deleteSamples(); toast('Sample data removed'); }
  else if (act === 'reset-demo') { await store.resetDemo(); toast('Demo reset'); }
  else if (act === 'sign-out') store.signOut();
});
document.addEventListener('submit', (e) => { if (e.target.id === 'meForm') { e.preventDefault(); saveMe(e.target); } else if (e.target.id === 'bwForm') { e.preventDefault(); saveBody(e.target); } });
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#drawer').hidden) { setMenu(false); $('#menuBtn').focus(); }
  else if (!$('#sheet').hidden) closeSheet();
});
window.addEventListener('hashchange', () => { const j = catchJournal(); setMenu(false); if (!$('#sheet').hidden) closeSheet(); render(); $('#view').focus({ preventScroll: true }); window.scrollTo(0, 0); if (j && ready) openJournal(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
  let saved = null; try { saved = localStorage.getItem('ascent.theme'); } catch (err) { /* private mode */ }
  if (!saved) { document.documentElement.dataset.theme = e.matches ? 'night' : 'day'; applyTheme(); }
});

// ------------------------------------------------------------ boot
function showWelcome() {
  $('#app').hidden = true;
  $('#welcome').hidden = false;
  applyTheme();
  $('#welcomeMode').textContent = store.isDemo ? 'Demo mode' : VERSION;
  $('#signInLabel').textContent = store.isDemo ? 'Try the demo' : 'Sign in with Google';
}

const SIGNIN_ERRORS = {
  'auth/unauthorized-domain': "This site isn't on Firebase's authorized domains list yet. See the README.",
  'auth/network-request-failed': "Couldn't reach Google. Check your connection and try again.",
  'auth/operation-not-allowed': 'Google sign-in is turned off in the Firebase console. See the README.',
};
$('#signInBtn').addEventListener('click', async () => {
  const btn = $('#signInBtn');
  btn.disabled = true; $('#signInErr').textContent = '';
  try { await store.signIn(); }
  catch (e) { console.error(e); $('#signInErr').textContent = SIGNIN_ERRORS[e.code] || "Sign-in didn't work. Try again."; }
  finally { btn.disabled = false; }
});

const fontsReady = Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);
let resumed = false, ready = false; // ready: signed in, with your sessions loaded
catchJournal();

store.watchSync((on) => {
  if (state.unsynced === on) return; state.unsynced = on;
  $('#ctx').innerHTML = on ? 'Saved here, <b>not synced</b>' : state.ctx || '';
}, () => toast("A save was refused. Check it in History."));

// Only the very first open needs the network. If that's slow, say so instead of showing a blank page.
let started = false;
const slow = (msg) => { if (started) return; let el = $('#slow'); if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="slow" class="slow" role="status"><p></p><button type="button" class="btn p">Try again</button></div>'); el = $('#slow'); $('button', el).onclick = () => location.reload(); } $('p', el).textContent = msg; };
setTimeout(() => slow('Still connecting. The signal looks weak.'), 6000);

store.init(async (user) => {
  started = true; $('#slow')?.remove();
  state.unsub?.(); state.goalUnsub?.(); state.tplUnsub?.(); state.garminUnsub?.(); state.profileUnsub?.();
  state.unsub = state.goalUnsub = state.tplUnsub = state.garminUnsub = state.profileUnsub = null; state.garmin = null;
  state.user = user; ready = false;
  invalidate();
  if (!user) { state.workouts = []; state.goals = []; state.templates = []; state.profile = {}; await fontsReady; return showWelcome(); }
  // The copy on this phone comes at once. On a new phone, wait a moment for the server, then start without it.
  await new Promise((go) => {
    const t = setTimeout(go, 2500); let last = null;
    state.profileUnsub = store.watchProfile((p) => {
      const now = JSON.stringify(p); if (now === last) return; last = now;
      const changed = JSON.stringify({ ...state.profile, ...p }) !== JSON.stringify(state.profile);
      state.profile = { ...p }; if (!state.profile.name && user.name) state.profile.name = user.name;
      setUnits(state.profile); clearTimeout(t); go();
      if (changed && ready) { invalidate(); refresh(); }
    }, (e) => { console.error(e); clearTimeout(t); go(); });
  });
  if (state.user !== user) return;
  if (!state.profile.name && user.name) state.profile.name = user.name;
  $('#welcome').hidden = true; $('#app').hidden = false;
  if (!location.hash) history.replaceState(null, '', '#/home');
  render();
  let first = true;
  state.unsub = store.watchWorkouts(
    (list) => { state.workouts = list; invalidate(); refresh(); if (first) { first = false; if (!resumed) { resumed = true; live.resume(); } ready = true; openJournal(); } },
    (err) => { console.error(err); toast("Couldn't load sessions. Retrying…"); },
  );
  state.goalUnsub = store.watchGoals(
    (list) => { state.goals = list; refresh(); },
    (err) => { console.error(err); toast("Couldn't load goals."); },
  );
  state.garminUnsub = store.watchGarmin(
    (s) => { state.garmin = s; if (route() === 'me') refresh(); },
    (err) => console.warn('Garmin sync status unavailable', err),
  );
  state.tplUnsub = store.watchTemplates(
    (list) => { state.templates = list; refresh(); },
    (err) => { console.error(err); toast("Couldn't load your routine."); },
  );
}).catch((e) => {
  console.error(e);
  if (started) toast('Something went wrong. Reload to try again.');
  else { slow("Couldn't connect. It will try again when the signal is back."); window.addEventListener('online', () => location.reload(), { once: true }); }
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW registration failed', e));
}
