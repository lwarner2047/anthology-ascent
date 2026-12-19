// Anthology Ascent: pages, sheets and events.
import * as store from './store.js';
import { SPORTS, sportById, MODES } from './sports.js';
import { scoreAll, weekStart, addDays, MIN_N, DEFAULT_PERIOD_WEEKS, cardioModeOf } from './fieldscore.js';
import { DISTANCES, goalStatus, defaultGoalName, fmtRace, parseRace, raceTime, vdot } from './climb.js';
import { garminToWorkouts } from './garmin.js';
import { KINDS, kindById, intentionsFor, intentionOf, kindOfWorkout, kindOfTemplate, mixOf, planMix, matchWeek } from './routine.js';
import * as stats from './stats.js';
import * as charts from './charts.js';
import { ic, sportIcon } from './icons.js';
import { createLive } from './live.js';
import {
  setUnits, esc, distUnit, wUnit, kgTo, toKg, fmtW, upUnit, upTo, fromUp, perUnit, signed, fmtDuration, fmtClock, fmtDist, fmtPace,
  fmtDate, fmtShort, fmtDayNum, fmtTime, isoWeek, fmtRange, toLocalInput, parseDuration, numOr, titleOf, DAY,
} from './fmt.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const VERSION = 'v2.0';

const state = {
  user: null, workouts: [], goals: [], templates: [], profile: {}, scores: null,
  routineOffset: 0, tpl: null, goalIdx: 0, filter: 'all', showMonths: 3, form: null, imp: null,
};
const scores = () => (state.scores ||= scoreAll(state.workouts, state.profile));
const invalidate = () => { state.scores = null; };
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
  const fix = s.status === 'unscored' && s.why;
  return `<button type="button" class="li" data-act="open" data-id="${esc(w.id)}"><span class="av">${ic(sportIcon(w.sport, sp.kind), 19)}</span><div><b>${esc(titleOf(w))}</b><span>${esc(what)}</span></div><em>${fix ? '<span class="hi">Fix</span>' : scoreHtml(s)}</em>${ic('chev', 16)}</button>`;
}

// ------------------------------------------------------------ theme
const getTheme = () => document.documentElement.dataset.theme || 'day';
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('ascent.theme', t); } catch (e) { /* private mode */ }
  $('meta[name="theme-color"]').content = t === 'night' ? '#1C1D27' : '#EAE1C8';
  if (!$('#app').hidden) refresh();
  if (!$('#drawer').hidden) drawMenu();
}

// ------------------------------------------------------------ routing
const ROUTES = ['home', 'history', 'start', 'goals', 'insights', 'routine', 'me'];
const ALIAS = { sessions: 'history', friends: 'home' };
const route = () => { let r = (location.hash.replace(/^#\//, '') || 'home').split('/')[0]; r = ALIAS[r] || r; return ROUTES.includes(r) ? r : 'home'; };

function render() {
  const r = route();
  $$('#rud a[data-route]').forEach((a) => (a.dataset.route === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const view = $('#view');
  const views = { home: homeView, history: historyView, start: startView, goals: goalsView, insights: insightsView, routine: routineView, me: meView };
  const out = views[r]();
  $('#ctx').innerHTML = out.ctx || '';
  view.innerHTML = out.html;
  const noRud = r === 'start';
  $('#rud').hidden = noRud; $('#rudfade').hidden = noRud; view.classList.toggle('noRud', noRud);
}

// ------------------------------------------------------------ current period
function homeView() {
  const sc = scores(), P = stats.period(state.workouts, sc, state.templates);
  const dates = `${fmtShort(P.start)} – ${fmtShort(P.today)}`;
  // the one to lift: the kind furthest below the rest, in red
  const kinds = Object.entries(P.kindAvg);
  let t4;
  if (kinds.length) {
    const [k, v] = kinds.sort((a, b) => a[1] - b[1])[0];
    t4 = tile(4, 'The one to lift', kindById(k).name, `Averaging ${v}, ${signed(v - 100)} on your normal`, 'inv');
  } else {
    const g = state.goals[0];
    const gi = g && goalInfo(g), nc = gi && nextCamp(gi.progress);
    t4 = g && nc ? tile(4, 'Next camp', esc(gi.at(nc[0])), `${nc[1]} · ${esc(g.name)}`, 'inv') : `<a class="tile inv" href="#/start">${lab('Next', 4)}<div class="big">Start</div><div class="cap">Tap + to begin a session</div></a>`;
  }
  const fix = needsFix();
  const z = P.fsList.length ? ((P.fsList.reduce((a, b) => a + b, 0) / P.fsList.length - 100) / 15).toFixed(1) : null;
  const all = allFs();
  const plan = planMix(state.templates), planTot = Object.values(plan).reduce((a, b) => a + b, 0);
  const planPct = planTot ? Object.fromEntries(KINDS.map((k) => [k.id, (plan[k.id] / planTot) * 100])) : null;
  const last = [...P.list].reverse().slice(0, 8);
  const html = `
  <h1 class="sr-only">Current period</h1>
  <div class="tiles">
    ${tile(1, 'Field index', P.index ?? '–', P.index == null ? 'nothing scored yet' : P.prev != null ? `${signed(P.index - P.prev)} on the 28 days before` : `${P.scored} scored · 100 = normal`)}
    ${tile(2, 'Sessions', P.sessions, `${P.restDays} rest day${P.restDays === 1 ? '' : 's'} · ${P.scored} scored`)}
    ${tile(3, 'Hours', (P.minutes / 60).toFixed(1), `about ${(P.minutes / 240).toFixed(1)} a week`)}
    ${t4}
  </div>
  ${fix.length ? `<button type="button" class="alert" data-act="fix-list">${ic('info', 20)}<span><b>${fix.length} session${fix.length === 1 ? ' needs' : 's need'} details</b><span>Add them and ${fix.length === 1 ? 'it' : 'they'}’ll be scored.</span></span><u>Fix</u></button>` : ''}
  ${sec(5, 'All-time distribution', 'Your normal.', all.length >= 3 ? `Every session you’ve scored, with the last 28 days underneath.${z != null ? ` They sit at ${signed(+z)}σ.` : ''}` : '',
    all.length >= 3 ? `<div class="card">${charts.normalChart(all, P.fsList)}</div><div class="key"><span><i class="faint"></i>All time</span><span><i class="thick"></i>Last 28 days</span><span><i class="tri"></i>Their average</span></div>`
      : empty('Not enough yet', 'Your normal takes shape after a few scored sessions.'))}
  ${sec(6, `Field index · ${dates}`, 'Field index.', 'The 7-day index, day by day around the circle from the top. Thin spokes are single sessions; the red dot is today.',
    `<div class="card">${charts.loopChart(P.loop, P.index, (d) => fmtShort(P.start + d * DAY))}</div><div class="key"><span><i class="thick"></i>7-day index</span><span><i></i>A session</span><span><i class="o"></i>Rest day</span></div>`)}
  ${sec(7, 'Four kinds · 28 days', 'Training mix.', P.minutes ? (planPct ? 'Where the time went, against the plan in your routine. Rings at 10, 25 and 50%.' : 'Where the time went. Rings at 10, 25 and 50%. Write a routine to see your plan here.') : '',
    P.minutes ? `<div class="card">${charts.mixChart(P.pct, planPct, P.ticks, P.minutes, KINDS)}</div><div class="key"><span><i class="thick"></i>Your 28 days</span>${planPct ? '<span><i class="d"></i>Routine plan</span>' : ''}</div>`
      : empty('No sessions yet', 'Tap + to start one, or import from Garmin in the menu.'))}
  ${sec(8, 'Last sessions', 'Sessions.', '', last.length ? `<table class="tb"><thead><tr><th>Date</th><th>Session</th><th class="n">Min</th><th class="n">Score</th></tr></thead><tbody>${last.map((w) => {
    const s = sc.get(w.id) || {};
    return `<tr data-act="open" data-id="${esc(w.id)}"><td>${fmtDayNum(w.startMs)}</td><td>${esc(titleOf(w))}<span>${esc(intentName(w) || kindById(kindOfWorkout(w)).name)}</span></td><td class="n">${Math.round((w.durationSec || 0) / 60)}</td><td class="n"><b>${s.status === 'unscored' && s.why ? '<span class="hi">Fix</span>' : scoreHtml(s)}</b></td></tr>`;
  }).join('')}</tbody></table><div class="more"><span>Showing ${last.length} of ${P.sessions}</span><a href="#/history">All in History →</a></div>` : empty('Nothing in 28 days', 'Rest. Part of the work.'))}`;
  return { html, ctx: `Rolling <b>28 days</b>` };
}

function needsFix() {
  const since = Date.now() - 120 * DAY;
  return state.workouts.filter((w) => w.startMs >= since && scores().get(w.id)?.status === 'unscored' && scores().get(w.id)?.why).sort((a, b) => b.startMs - a.startMs);
}
function fixSheet() {
  const list = needsFix();
  openSheet(`<div class="sheet-top"><span class="lb ink">Sessions that need details</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <p class="why">Each one is missing something the score needs. Tap to add it.</p>
    <div class="list">${list.map((w) => `<button type="button" class="li" data-act="edit" data-id="${esc(w.id)}"><span class="av">${ic(sportIcon(w.sport, sportById(w.sport).kind), 19)}</span><div><b>${esc(titleOf(w))}</b><span>${esc(fmtDayNum(w.startMs))} · ${esc(scores().get(w.id).why)}</span></div><em><span class="hi">Fix</span></em>${ic('chev', 16)}</button>`).join('')}</div>`, 'Sessions that need details');
}

// ------------------------------------------------------------ history
function historyView() {
  const sc = scores(), today = stats.dayStart(Date.now());
  const scored = state.workouts.filter((w) => sc.get(w.id)?.fs != null);
  const first = state.workouts.length ? Math.min(...state.workouts.map((w) => w.startMs)) : today;
  const startMs = Math.max(stats.dayStart(first), today - 364 * DAY);
  const days = Math.max(42, stats.dayIndex(today, startMs) + 1);
  const start = today - (days - 1) * DAY;
  const pts = scored.filter((w) => w.startMs >= start).map((w) => [stats.dayIndex(w.startMs, start), sc.get(w.id).fs]).sort((a, b) => a[0] - b[0]);
  const trail = [];
  for (let d = 27; d < days; d += 3) { const win = pts.filter((p) => p[0] > d - 28 && p[0] <= d).map((p) => p[1]); if (win.length >= 3) trail.push([d, win.reduce((a, b) => a + b, 0) / win.length]); }
  const months = Math.max(1, Math.round(days / 30.4));

  const sports = [...new Set(state.workouts.map((w) => w.sport))];
  const list = state.workouts.filter((w) => state.filter === 'all' || w.sport === state.filter).sort((a, b) => b.startMs - a.startMs);
  const byMonth = new Map();
  for (const w of list) { const d = new Date(w.startMs), k = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(w); }
  const keys = [...byMonth.keys()], shown = keys.slice(0, state.showMonths), thisYear = new Date().getFullYear();
  const monthName = (k) => { const d = new Date(k); return d.toLocaleDateString(undefined, d.getFullYear() === thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' }); };

  const html = `<h1 class="sr-only">History</h1>
  <section class="sec" style="margin-top:12px">${lab(`Field terrain · ${months} month${months === 1 ? '' : 's'}`, 1)}<h2 class="hd">Terrain.</h2>
    ${pts.length >= 5 ? `<p class="sub">Day across, Field score up. Contours gather where your sessions cluster; the dashed line is your 28-day index.</p>
      <div class="card">${charts.terrainMap(pts, { startMs: start, days, ink: inkColor(), trail })}</div>
      <div class="key"><span><i></i>Contour</span><span><i class="d"></i>28-day index</span><span>▲ Highest ground</span></div>`
      : empty('The ground is still flat', 'The terrain appears after a few scored sessions.')}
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
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayStart = stats.dayStart;
const sortedTemplates = () => [...state.templates].sort((a, b) => (Math.min(7, ...(a.days || [])) - Math.min(7, ...(b.days || []))) || (a.createdMs || 0) - (b.createdMs || 0));
const daysText = (days) => (days?.length ? (days.length === 7 ? 'Every day' : days.map((d) => DAYS[d]).join(' · ')) : 'Not on the week');
const intentText = (t) => intentionOf(t.sport, t.intention)?.name || sportById(t.sport).name;
function lastOf(t) {
  return [...state.workouts].filter((w) => w.templateId === t.id || (!w.templateId && w.sport === t.sport && titleOf(w) === t.name)).sort((a, b) => b.startMs - a.startMs)[0] || null;
}
function tplLi(t) {
  const lw = lastOf(t), s = lw ? scores().get(lw.id) || {} : null, k = kindById(kindOfTemplate(t));
  return `<button type="button" class="li" data-act="live-tpl" data-tpl="${esc(t.id)}"><span class="av">${ic(sportIcon(t.sport, sportById(t.sport).kind), 19)}</span><div><b>${esc(t.name)}</b><span>${esc([intentText(t), t.durationMin ? `${t.durationMin} min` : null, k.name].filter(Boolean).join(' · '))}</span></div><em>${lw ? `${scoreHtml(s)}<small>${esc(fmtDayNum(lw.startMs))}</small>` : '<small>new</small>'}</em>${ic('chev', 16)}</button>`;
}

function startView() {
  const now = Date.now(), dow = (new Date().getDay() + 6) % 7;
  const week = matchWeek(state.templates, state.workouts, weekStart(now));
  const todays = week[dow].planned;
  const head = `<div class="btns" style="margin:6px 0 0;justify-content:space-between"><a class="btn t" href="#/home" style="padding-left:0">${ic('close', 18)}Close</a></div>`;
  let cards;
  if (!state.templates.length) {
    cards = `<div class="today">${lab('Your routine', 1)}<div class="tn">No routine yet.</div><div class="tm">Write your regular workouts once, with their targets. They’ll wait here on their days.</div><div class="tf"><span></span><a class="btn p" href="#/routine">Write a routine</a></div></div>`;
  } else if (!todays.length) {
    cards = `<div class="today">${lab(`Today in your routine · ${fmtDayNum(now)}`, 1)}<div class="tn">Rest day.</div><div class="tm">Nothing planned today. Rest. Part of the work.</div></div>`;
  } else {
    cards = todays.map(({ t, w }, i) => {
      const k = kindById(kindOfTemplate(t)), lw = lastOf(t), ls = lw ? scores().get(lw.id) : null;
      return `<div class="today${w ? ' done' : ''}">${lab(`Today in your routine · ${fmtDayNum(now)}`, i + 1)}
        <div class="tn">${esc(t.name)}</div><div class="tm">${esc([intentText(t), t.durationMin ? `${t.durationMin} min` : null, k.name].filter(Boolean).join(' · '))}</div>
        ${t.target ? `<div class="goal">${esc(t.target)}</div>` : ''}
        <div class="tf"><span>${w ? `Done · ${scoreHtml(scores().get(w.id) || {})}` : ls?.fs != null ? `Last time ${ls.fs}` : ''}</span>
        ${w ? `<button type="button" class="start" data-act="open" data-id="${esc(w.id)}">${ic('check', 15)}Open</button>` : `<button type="button" class="start" data-act="live-tpl" data-tpl="${esc(t.id)}">${ic('play', 15)}Start</button>`}</div></div>`;
    }).join('');
  }
  const tpls = sortedTemplates().filter((t) => !todays.some((p) => p.t.id === t.id && !p.w));
  const groups = KINDS.map((k) => [k, tpls.filter((t) => kindOfTemplate(t) === k.id)]).filter(([, a]) => a.length);
  const html = `<h1 class="sr-only">Start a session</h1>${head}${cards}
  ${tpls.length ? `<section class="sec">${lab('Or pick from your routine', 2)}<h2 class="hd sm">Your sessions.</h2>${groups.map(([k, a]) => `<div class="group"><b>${k.name}</b><span>${a.length}</span></div><div class="list">${a.map(tplLi).join('')}</div>`).join('')}</section>` : ''}
  <section class="sec">${lab('Or start one fresh', 3)}<h2 class="hd sm">Fresh.</h2>
    <div class="chips">${SPORTS.filter((s) => s.id !== 'other').map((s) => `<button type="button" class="chip" data-act="live-sport" data-sport="${s.id}">${ic(sportIcon(s.id, s.kind), 15)}${esc(s.name)}</button>`).join('')}</div>
    <div class="list" style="margin-top:16px">
      <button type="button" class="li" data-act="log-past"><span class="av">${ic('edit', 19)}</span><div><b>Log a past session</b><span>Type in one you’ve already done</span></div><em></em>${ic('chev', 16)}</button>
      <button type="button" class="li" data-act="import"><span class="av">${ic('import', 19)}</span><div><b>Import from Garmin</b><span>From an Activities CSV</span></div><em></em>${ic('chev', 16)}</button>
    </div>
  </section>`;
  return { html, ctx: `<b>${esc(fmtDate(now))}</b>` };
}

// ------------------------------------------------------------ goals
const CAMPS = [[0, 'Base camp'], [0.25, 'Camp I'], [0.5, 'Camp II'], [0.75, 'Camp III'], [1, 'Summit']];
const CAMP_SHORT = ['Base', 'Camp I', 'Camp II', 'Camp III', 'Summit'];
const e1rm = (kg, reps, rir = 0) => kg * (1 + (reps + (rir || 0)) / 30);
const normName = (s) => String(s || '').trim().toLowerCase();

function liftBest(name, sinceMs) {
  let best = null;
  for (const w of state.workouts) {
    if (w.startMs < sinceMs) continue;
    for (const ex of w.exercises || []) {
      if (normName(ex.name) !== normName(name)) continue;
      for (const s of ex.sets || []) if (s.kg > 0 && s.reps > 0 && s.reps <= 10) { const v = e1rm(s.kg, s.reps, s.rir); if (!best || v > best.kg) best = { kg: v, w }; }
    }
  }
  return best;
}
function goalInfo(g) {
  if (g.kind === 'lift') {
    const best = liftBest(g.exercise, Date.now() - 60 * DAY);
    const cur = Math.max(g.startKg, best?.kg || 0);
    const span = g.targetKg - g.startKg;
    const progress = span <= 0 ? 1 : Math.max(0, Math.min(1, (cur - g.startKg) / span));
    return { progress, at: (f) => fmtW(g.startKg + f * span), now: fmtW(cur), nowLabel: 'est. 1RM, last 60 days', start: fmtW(g.startKg), target: fmtW(g.targetKg) };
  }
  const st = goalStatus(g, state.workouts);
  return {
    progress: st.progress, st,
    at: (f) => fmtRace(raceTime(g.distanceM, st.startV + f * (st.goalV - st.startV))),
    now: fmtRace(st.predictedSec), nowLabel: 'predicted, from your best recent run', start: fmtRace(g.startSec), target: fmtRace(g.targetSec),
  };
}
const nextCamp = (p) => CAMPS.find(([f]) => p < f);
const campName = (p) => CAMPS.filter(([f]) => p >= f).pop()[1];

// Sessions that moved a goal: each new best, newest first.
function movers(g) {
  const out = [];
  const list = [...state.workouts].sort((a, b) => a.startMs - b.startMs);
  if (g.kind === 'lift') {
    let best = g.startKg;
    for (const w of list) {
      const ex = (w.exercises || []).find((e) => normName(e.name) === normName(g.exercise));
      if (!ex) continue;
      const top = Math.max(0, ...ex.sets.filter((s) => s.kg > 0 && s.reps > 0 && s.reps <= 10).map((s) => e1rm(s.kg, s.reps, s.rir)));
      const topSet = ex.sets.filter((s) => s.reps > 0).sort((a, b) => (b.kg || 0) - (a.kg || 0))[0];
      out.push({ w, txt: topSet ? `${topSet.kg ? fmtW(topSet.kg, 1) : 'bw'} × ${topSet.reps}${topSet.rir != null ? `, RIR ${topSet.rir}` : ''}` : '', d: top > best ? kgTo(top - best) : 0, v: top ? fmtW(top) : '–' });
      if (top > best) best = top;
    }
  } else {
    let best = vdot(g.distanceM, g.startSec);
    for (const w of list) {
      if (!(w.sport === 'run' && w.distanceM >= 1000 && w.durationSec >= 240)) continue;
      const v = vdot(w.distanceM, w.durationSec);
      out.push({ w, txt: `${fmtDist(w.distanceM, 'run')} in ${fmtClock(w.durationSec)}`, d: v > best ? v - best : 0, v: v.toFixed(1) });
      if (v > best) best = v;
    }
  }
  return out.filter((m) => m.d > 0).reverse().slice(0, 5).concat(out.filter((m) => !m.d).reverse()).slice(0, 5);
}

function goalsView() {
  const gs = state.goals;
  if (!gs.length) {
    return { ctx: '<b>No climbs</b>', html: `<h1 class="sr-only">Goals</h1><section class="sec" style="margin-top:12px">${lab('Goals', 1)}<h2 class="hd">Set a summit.</h2>
      <p class="sub">A race time or a lift. Every session is then placed on the way up, camp by camp.</p>
      <div class="card" style="padding:0;overflow:hidden">${charts.mountain(0.12, ['', '', '', '', ''], '', ['', '', '', '', ''])}</div>
      <div class="btns"><button class="btn p" type="button" data-act="goal-new">${ic('plus', 16)}New goal</button></div></section>` };
  }
  const i = Math.min(state.goalIdx, gs.length - 1), g = gs[i];
  const gi = goalInfo(g), p = gi.progress, nc = nextCamp(p);
  const daysLeft = g.targetDateMs ? Math.ceil((g.targetDateMs - Date.now()) / DAY) : null;
  const camps = CAMPS.map(([f]) => (f === 0 ? gi.start : f === 1 ? gi.target : gi.at(f)));
  const kindLine = g.kind === 'lift' ? `Lift · ${esc(g.exercise)}` : `Run · ${esc(DISTANCES.find((d) => Math.abs(d.m - g.distanceM) < 1)?.name || `${Math.round(g.distanceM)} m`)}`;
  const when = g.targetDateMs ? fmtShort(g.targetDateMs) : 'no date';
  const since = g.createdMs ? Math.max(1, Math.round((Date.now() - g.createdMs) / (7 * DAY))) : null;
  const mv = movers(g);
  let rest = '';
  if (g.kind !== 'lift') {
    rest += sec(6, 'Run goal · zones', 'Training paces.', '', `<table class="tb"><thead><tr><th>Zone</th><th class="n">Now</th><th class="n">At the summit</th></tr></thead><tbody>${gi.st.paces.map((z) => `<tr><td>${esc(z.zone.name)}</td><td class="n">${fmtClock((z.now * perUnit()) / 1000)}</td><td class="n"><b>${fmtClock((z.goal * perUnit()) / 1000)}</b></td></tr>`).join('')}</tbody></table><div class="hint">Per ${distUnit()}. From Jack Daniels’ VDOT and your best run in the last 60 days.</div>`);
  }
  rest += sec(7, 'Newest first', 'What moved you.', '', mv.length ? `<table class="tb"><tbody>${mv.map((m) => `<tr data-act="open" data-id="${esc(m.w.id)}"><td>${fmtDayNum(m.w.startMs)}</td><td>${esc(titleOf(m.w))}<span>${esc(m.txt)}</span></td><td class="n"><b>${m.d ? `+${m.d.toFixed(1)}` : m.v}</b></td></tr>`).join('')}</tbody></table><div class="hint">${g.kind === 'lift' ? `Change in estimated 1RM, ${wUnit()}.` : 'Change in running fitness (VDOT).'}</div>`
    : empty('Nothing yet', g.kind === 'lift' ? `Log ${esc(g.exercise)} and it shows here.` : 'Log a run of a mile or more and it shows here.'));
  const html = `<h1 class="sr-only">Goals</h1>
  <div class="tabs" role="group" aria-label="Goals">${gs.map((x, k) => `<button type="button" data-act="goal-pick" data-idx="${k}" aria-pressed="${k === i}">${esc(x.name)}</button>`).join('')}<button type="button" data-act="goal-new">+ New</button></div>
  <div style="margin-top:16px">${lab(`${kindLine} · ${esc(when)}`, 1)}</div>
  <h2 class="hd">${esc(g.name)}.</h2>
  ${charts.mountain(p, camps.map(esc), esc(gi.now), CAMP_SHORT)}
  <div class="tiles">
    ${tile(2, 'Now', esc(gi.now), esc(gi.nowLabel))}
    ${tile(3, 'Progress', `${Math.round(p * 100)}%`, `${campName(p)} reached`)}
    ${tile(4, daysLeft != null ? 'Time left' : 'Since start', daysLeft != null ? (daysLeft > 0 ? `${Math.ceil(daysLeft / 7)} wk` : 'Due') : since != null ? `${since} wk` : '–', daysLeft != null ? `target ${esc(fmtShort(g.targetDateMs))}` : 'no target date')}
    ${tile(5, nc ? 'Next camp' : 'Summit', nc ? esc(gi.at(nc[0])) : esc(gi.target), nc ? nc[1] : 'reached. Well done.', 'inv')}
  </div>
  ${rest}
  <div class="btns"><button class="btn" type="button" data-act="goal-edit" data-id="${esc(g.id)}">${ic('edit', 16)}Edit goal</button><button class="btn t" type="button" data-act="goal-new">${ic('plus', 16)}New goal</button></div>`;
  return { html, ctx: `<b>${gs.length}</b> climb${gs.length === 1 ? '' : 's'}` };
}

function goalSheet(existing) {
  const g = existing || { kind: 'run', distanceM: 1609.344 };
  const lift = g.kind === 'lift';
  const exNames = exerciseNames();
  openSheet(`
  <div class="sheet-top"><span class="lb ink">${existing ? 'Edit goal' : 'New goal'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <form class="form" id="goalForm" novalidate>
    <div class="field"><label class="lb" for="gKind">Kind</label><select id="gKind" name="kind"><option value="run" ${!lift ? 'selected' : ''}>Race time</option><option value="lift" ${lift ? 'selected' : ''}>Lift</option></select></div>
    <div class="field"><label class="lb" for="gName">Name (optional)</label><input id="gName" name="name" value="${esc(existing?.name || '')}" placeholder="${lift ? 'Bench 225' : 'The 4:40 mile'}"></div>
    <div data-kind="run" ${lift ? 'hidden' : ''} class="form" style="margin:0">
      <div class="field"><label class="lb" for="gDist">Distance</label><select id="gDist" name="distanceM">${DISTANCES.map((d) => `<option value="${d.m}" ${Math.abs(d.m - (g.distanceM || 0)) < 1 ? 'selected' : ''}>${d.name}</option>`).join('')}</select></div>
      <div class="grid2"><div class="field"><label class="lb" for="gTarget">Summit time</label><input id="gTarget" name="targetSec" inputmode="numeric" placeholder="4:40" value="${g.targetSec ? fmtRace(g.targetSec) : ''}"></div>
      <div class="field"><label class="lb" for="gStart">Base camp (best now)</label><input id="gStart" name="startSec" inputmode="numeric" placeholder="5:15" value="${g.startSec ? fmtRace(g.startSec) : ''}"></div></div>
    </div>
    <div data-kind="lift" ${!lift ? 'hidden' : ''} class="form" style="margin:0">
      <div class="field"><label class="lb" for="gEx">Exercise</label><input id="gEx" name="exercise" list="exNames" value="${esc(g.exercise || '')}" placeholder="Bench press"></div>
      <div class="grid2"><div class="field"><label class="lb" for="gStartKg">Base camp 1RM (${wUnit()})</label><input id="gStartKg" name="startKg" inputmode="decimal" value="${g.startKg ? Math.round(kgTo(g.startKg)) : ''}"><span class="hint" id="gSuggest"></span></div>
      <div class="field"><label class="lb" for="gTargetKg">Summit (${wUnit()})</label><input id="gTargetKg" name="targetKg" inputmode="decimal" value="${g.targetKg ? Math.round(kgTo(g.targetKg)) : ''}"></div></div>
    </div>
    <div class="field"><label class="lb" for="gDate">Target date (optional)</label><input id="gDate" type="date" name="targetDate" value="${g.targetDateMs ? new Date(g.targetDateMs - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : ''}"></div>
    <datalist id="exNames">${exNames.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <p class="err" id="goalErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save goal</button>${existing ? `<button class="btn t" type="button" data-act="goal-delete" data-id="${esc(existing.id)}">Delete</button>` : ''}</div>
  </form>`, existing ? 'Edit goal' : 'New goal');
  const f = $('#goalForm');
  const suggest = () => {
    const b = liftBest(f.exercise.value, Date.now() - 60 * DAY);
    $('#gSuggest').textContent = b ? `Your best lately: ${Math.round(kgTo(b.kg))} ${wUnit()}` : '';
    if (b && !f.startKg.value) f.startKg.value = Math.round(kgTo(b.kg));
  };
  f.kind.addEventListener('change', () => { $$('[data-kind]', f).forEach((el) => (el.hidden = el.dataset.kind !== f.kind.value)); });
  f.exercise.addEventListener('change', suggest);
  if (lift) suggest();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kind = f.kind.value;
    const out = { id: existing?.id, kind, targetDateMs: f.targetDate.value ? new Date(f.targetDate.value + 'T12:00').getTime() : null };
    if (kind === 'run') {
      out.distanceM = Number(f.distanceM.value);
      out.targetSec = parseRace(f.targetSec.value); out.startSec = parseRace(f.startSec.value);
      if (!out.targetSec || !out.startSec) return ($('#goalErr').textContent = 'Enter both times, like 4:40 and 5:15.');
      if (out.targetSec >= out.startSec) return ($('#goalErr').textContent = 'The summit time should be faster than base camp.');
    } else {
      out.exercise = f.exercise.value.trim();
      out.startKg = toKg(numOr(f.startKg.value)); out.targetKg = toKg(numOr(f.targetKg.value));
      if (!out.exercise || !(out.startKg > 0) || !(out.targetKg > 0)) return ($('#goalErr').textContent = 'Enter the exercise, your 1RM now and the summit weight.');
      if (out.targetKg <= out.startKg) return ($('#goalErr').textContent = 'The summit should be heavier than base camp.');
    }
    out.name = f.name.value.trim() || (kind === 'run' ? defaultGoalName(out) : `${out.exercise} ${Math.round(kgTo(out.targetKg))}`);
    try { await store.saveGoal(out); closeSheet(); toast('Goal saved'); if (!existing) state.goalIdx = state.goals.length; render(); }
    catch (err) { console.error(err); $('#goalErr').textContent = "Couldn't save. Try again."; }
  });
}

// ------------------------------------------------------------ insights
function insightsView() {
  const sc = scores(), now = Date.now(), today = dayStart(now);
  const ws = [...state.workouts].sort((a, b) => a.startMs - b.startMs);
  if (ws.length < 5) return { ctx: 'Insights', html: `<h1 class="sr-only">Insights</h1><section class="sec" style="margin-top:12px">${lab('Insights', 1)}<h2 class="hd">Questions, answered.</h2>${empty('Not enough yet', 'Insights appear after a couple of weeks of sessions.')}</section>` };
  const first = Math.max(dayStart(ws[0].startMs), today - 364 * DAY), days = stats.dayIndex(today, first) + 1;
  const Q = (n, q, a, body) => `<section class="sec">${lab('Question', n)}<div class="qq">${q}</div><div class="ans">${a}</div>${body}</section>`;
  const mini = (label, chart, note) => `<div class="card">${lab(label)}<div style="margin-top:8px">${chart}</div>${note ? `<p class="why" style="margin-top:8px">${note}</p>` : ''}</div>`;
  const out = [];

  // 1. tired?
  const load = stats.dailyLoad(ws, sc, first, today), T3 = stats.tide(load), last = T3[T3.length - 1];
  const rel = last[2] / Math.max(1, last[0]);
  const a1 = rel < -0.25 ? '<b>Yes.</b> Fatigue is well above fitness.' : rel < -0.08 ? '<b>Yes</b>, a little.' : rel > 0.08 ? '<b>No.</b> You’re fresh.' : 'About even.';
  const ratio = stats.acwr(load);
  const hist = []; for (let w = 8; w >= 1; w--) hist.push(stats.acwr(load, load.length - 1 - w * 7));
  const ratioNote = ratio == null ? '' : ratio < 0.8 ? 'Below the safe band: room to build.' : ratio <= 1.3 ? 'Inside the safe band.' : ratio <= 1.5 ? 'Above the safe band. Hold.' : 'Well above it. Rest is due.';
  const tn = Math.min(120, T3.length);
  out.push(Q(1, 'Am I tired?', a1, mini(`The tide · ${Math.round(tn / 30)} months`, charts.tideChart(T3.slice(-tn), today - (tn - 1) * DAY), `Form ${Math.round(last[2])}: fitness ${Math.round(last[0])}, fatigue ${Math.round(last[1])}. Load is effort × minutes.`)
    + (ratio != null ? `<div style="height:12px"></div>${mini('Load check · this week against four', charts.guardChart(ratio, hist), `${ratio.toFixed(2)}. ${ratioNote}`)}` : '')));

  // 2. better?
  const pts = ws.filter((w) => sc.get(w.id)?.fs != null && w.startMs >= first).map((w) => [stats.dayIndex(w.startMs, first), sc.get(w.id).fs]);
  const recentPts = pts.filter((p) => p[0] >= days - 84);
  const o = stats.odds(recentPts);
  if (o) {
    const a2 = o.p >= 75 ? `Yes, probably. <b>${o.p}%</b>` : o.p <= 25 ? `Not lately. <b>${o.p}%</b>` : `Holding steady. <b>${o.p}%</b>`;
    const kal = stats.trueForm(pts, days), k = kal[kal.length - 1];
    out.push(Q(2, 'Am I getting better?', a2, mini('Odds of improving · 12 weeks', charts.oddsChart(o), `About ${signed(+o.b.toFixed(1))} Field points every four weeks, from ${o.n} scores.`)
      + `<div style="height:12px"></div>${mini(`True form · ${Math.max(1, Math.round(days / 30.4))} months`, charts.trueFormChart(kal, pts, first), `${Math.round(k[0])}, give or take ${Math.round(2 * k[1])}. Each score nudges it; gaps make it less sure.`)}`));
  }

  // 3. spread?
  const sp = stats.effectiveSports(ws.filter((w) => w.startMs >= today - 27 * DAY));
  if (sp) out.push(Q(3, 'Am I spread well?', `Like <b>${sp.q1.toFixed(1)}</b> sport${sp.q1 >= 1.05 ? 's' : ''}.`, mini('Effective sports · 28 days', charts.effectiveChart(sp), `You did ${sp.q0}; ${esc(sp.ps[0][0].toLowerCase())} is ${Math.round(sp.ps[0][1] * 100)}% of the time.`)));

  // 4. when?
  const rh = stats.rhythm(ws.filter((w) => w.startMs >= today - 83 * DAY));
  if (rh.length) {
    const word = (h) => (h < 11 ? 'mornings' : h < 14 ? 'midday' : h < 17.5 ? 'afternoons' : 'evenings');
    const byWord = rh.map((r) => `${r.kind.name} in the ${word(r.h)}`.replace('in the midday', 'at midday'));
    const a4 = byWord.length === 1 ? `${byWord[0]}.` : `${byWord.slice(0, 2).join(', ')}.`;
    out.push(Q(4, 'When do I train?', a4.replace(/(mornings|midday|afternoons|evenings)/, '<b>$1</b>'), mini('Rhythm clock · 12 weeks', `<div style="padding:0 6%">${charts.rhythmChart(rh)}</div>`, 'Each line points to the usual start time; longer means more regular.')));
  }

  // 5. chapter?
  if (pts.length >= 16) {
    const ch = stats.chapters(pts);
    const roll = []; for (let d = 27; d < days; d += 3) { const win = pts.filter((p) => p[0] > d - 28 && p[0] <= d).map((p) => p[1]); if (win.length >= 3) roll.push([d, win.reduce((a, b) => a + b, 0) / win.length]); }
    const c = ch[ch.length - 1];
    out.push(Q(5, 'What chapter am I in?', `Chapter <b>${ch.length}</b>, at ${c.fs}.`, mini(`Chapters · ${Math.max(1, Math.round(days / 30.4))} months`, charts.chaptersChart(ch, roll, days, first), ch.length > 1 ? `Since ${esc(fmtShort(first + c.from * DAY))}. Before that, ${ch[ch.length - 2].fs}.` : 'One steady stretch so far: no clear shift in your scores.')));
  }
  return { html: `<h1 class="sr-only">Insights</h1>${out.join('')}`, ctx: `From <b>${ws.length}</b> sessions` };
}

// ------------------------------------------------------------ routine
function routineView() {
  const now = Date.now(), today = dayStart(now);
  const ws = addDays(weekStart(now), 7 * state.routineOffset);
  const current = state.routineOffset === 0;
  if (!state.templates.length) {
    return { ctx: 'Routine', html: `<h1 class="sr-only">Routine</h1><section class="sec" style="margin-top:12px">${lab('Your week, planned', 1)}<h2 class="hd">Routine.</h2>
      ${empty('No workouts yet', 'Write your regular workouts once, with their targets, and place them on the week. They wait on the Start page on their days, and the week ticks itself off as sessions arrive.', '<button class="btn p" type="button" data-act="tpl-new">New workout</button>')}</section>` };
  }
  const days = matchWeek(state.templates, state.workouts, ws);
  const planned = days.reduce((a, d) => a + d.planned.length, 0);
  const done = days.reduce((a, d) => a + d.planned.filter((p) => p.w).length, 0);
  const rows = [];
  for (const [i, d] of days.entries()) {
    const isToday = d.dayMs === today, past = d.dayMs < today, future = d.dayMs > today;
    const dayLb = isToday ? 'Today' : `${DAYS[i]} ${new Date(d.dayMs).getDate()}`;
    for (const { t, w } of d.planned) {
      const s = w ? scores().get(w.id) || {} : null;
      rows.push(`<button type="button" class="li${w ? ' done' : ''}${past && !w ? ' miss' : ''}" data-act="plan-open" data-tpl="${esc(t.id)}" data-day="${d.dayMs}"${w ? ` data-id="${esc(w.id)}"` : ''}><span class="av">${w ? ic('check', 19) : ic(sportIcon(t.sport, sportById(t.sport).kind), 19)}</span><div><b>${esc(t.name)}</b><span>${esc(dayLb)} · ${esc(intentText(t))}${past && !w ? ' · missed' : ''}</span></div><em>${w ? scoreHtml(s) : future ? '' : `<small>${isToday ? 'start' : 'log'}</small>`}</em>${ic('chev', 16)}</button>`);
    }
    for (const w of d.extra) rows.push(sessionLi(w).replace('<span>', `<span>${esc(dayLb)} · not planned · `).replace(/<span>([^<]*)· [A-Z][a-z]{2} \d+ · /, '<span>$1· '));
    if (!d.planned.length && !d.extra.length) rows.push(`<div class="li rest"><span class="av">${ic('leaf', 19)}</span><div><b>Rest.</b><span>${esc(dayLb)} · part of the work</span></div><em></em><span></span></div>`);
  }
  const plan = planMix(state.templates);
  const doneMix = { endurance: 0, strength: 0, technique: 0, accessory: 0 };
  state.workouts.filter((w) => w.startMs >= ws && w.startMs < addDays(ws, 7)).forEach((w) => { const m = mixOf(w); for (const k in doneMix) doneMix[k] += m[k]; });
  const max = Math.max(1, ...KINDS.map((k) => Math.max(plan[k.id], doneMix[k.id])));
  const tpls = sortedTemplates();
  const html = `<h1 class="sr-only">Routine</h1>
  <div class="btns" style="margin-top:6px;justify-content:space-between"><button type="button" class="btn t" data-act="routine-prev" aria-label="Previous week" style="padding-left:0">${ic('back', 18)}Earlier</button>
    <span class="lb">Wk ${isoWeek(ws)} · ${fmtRange(ws)}</span>
    <button type="button" class="btn t" data-act="routine-next" aria-label="Next week" ${current ? 'disabled' : ''} style="padding-right:0">Later${ic('chev', 18)}</button></div>
  <section class="sec" style="margin-top:12px">${lab(`${done} of ${planned} done`, 1)}<h2 class="hd">${current ? 'This week.' : 'That week.'}</h2><div class="list">${rows.join('')}</div></section>
  <section class="sec">${lab('Planned and done · minutes', 2)}<h2 class="hd">Training mix.</h2>
    <div class="mixbar">${KINDS.map((k) => `<div><span>${k.name}</span><span class="bar" role="img" aria-label="${k.name}: ${Math.round(doneMix[k.id])} of ${Math.round(plan[k.id])} minutes">${plan[k.id] ? `<u style="left:${(plan[k.id] / max) * 100}%"></u>` : ''}<i style="width:${(doneMix[k.id] / max) * 100}%"></i></span><span>${Math.round(doneMix[k.id])}<small> / ${Math.round(plan[k.id])}</small></span></div>`).join('')}</div>
    <div class="key"><span><i class="thick"></i>Done</span><span><i class="d"></i>Planned</span></div></section>
  <section class="sec">${lab('Your workouts', 3)}<h2 class="hd">Library.</h2>
    <div class="list">${tpls.map((t) => `<button type="button" class="li" data-act="tpl-open" data-tpl="${esc(t.id)}"><span class="av">${ic(sportIcon(t.sport, sportById(t.sport).kind), 19)}</span><div><b>${esc(t.name)}</b><span>${esc(daysText(t.days))} · ${esc(intentText(t))}</span></div><em><small>${esc(kindById(kindOfTemplate(t)).name)}</small></em>${ic('chev', 16)}</button>`).join('')}</div>
    <div class="btns"><button class="btn p" type="button" data-act="tpl-new">${ic('plus', 16)}New workout</button></div></section>`;
  return { html, ctx: `Wk <b>${isoWeek(ws)}</b>` };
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
    <div class="field"><label class="lb" for="pPeriod">How long your normal remembers</label><select id="pPeriod" name="periodWeeks">${[3, 6, 10, 12, 16].map((n) => `<option value="${n}" ${n === weeks ? 'selected' : ''}>${n} weeks${n === 12 ? ' (default)' : ''}</option>`).join('')}</select>
      <span class="hint">A session this old counts half as much as today’s. Changes apply from today on, so past scores stay as they were.</span></div>
    <div class="grid3"><div class="field"><label class="lb" for="pDist">Distance</label><select id="pDist" name="distUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>km</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>miles</option></select></div>
    <div class="field"><label class="lb" for="pW">Weight</label><select id="pW" name="weightUnit"><option value="lb" ${wUnit() === 'lb' ? 'selected' : ''}>lb</option><option value="kg" ${wUnit() === 'kg' ? 'selected' : ''}>kg</option></select></div>
    <div class="field"><label class="lb" for="pGoal">Sessions/wk</label><input id="pGoal" name="goalSessions" inputmode="numeric" value="${p.goalSessions ?? 6}"></div></div>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save</button></div>
  </form></section>
  <section class="sec">${lab('Look', 2)}<h2 class="hd sm">Theme.</h2>
    <div class="card" style="display:flex;align-items:center;gap:12px">${ic(getTheme() === 'night' ? 'moon' : 'sun', 20)}<span style="flex:1">${getTheme() === 'night' ? 'Night' : 'Soft paper'}<span class="hint" style="display:block;margin:0">Day is soft paper; night is dark slate.</span></span><button type="button" class="tg" role="switch" aria-checked="${getTheme() === 'night'}" aria-label="Night theme" data-act="theme"><i></i></button></div></section>
  <section class="sec">${lab('Data', 3)}<h2 class="hd sm">Your sessions.</h2>
  <div class="btns" style="margin-top:6px"><button class="btn" type="button" data-act="import">${ic('import', 16)}Import from Garmin</button>
  ${store.isDemo && hasSamples ? '<button class="btn t" type="button" data-act="clear-samples">Remove sample data</button>' : ''}
  ${store.isDemo ? '<button class="btn t" type="button" data-act="reset-demo">Reset demo</button>' : ''}
  <button class="btn t" type="button" data-act="sign-out">${ic('out', 16)}Sign out</button></div>
  <p class="why" style="margin-top:14px">${store.isDemo ? 'Demo mode: everything is saved in this browser only.' : 'Signed in: your sessions sync through Firebase.'} Anthology Ascent ${VERSION}.</p></section>`;
  return { html, ctx: 'Settings' };
}
async function saveMe(form) {
  const p = state.profile;
  const patch = {
    name: form.name.value.trim(), restHr: numOr(form.restHr.value), maxHr: numOr(form.maxHr.value),
    distUnit: form.distUnit.value, weightUnit: form.weightUnit.value, goalSessions: numOr(form.goalSessions.value) || 6,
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
  if (kind === 'speed') return b === 'gps' ? `${sp(a)} speed sessions (GPS)` : `${sp(a)} ${b} m reps`;
  if (kind === 'str') return `${a} sessions (strength)`;
  if (kind === 'hyp') return `${a} sessions (hypertrophy)`;
  if (kind === 'sport') return `${sp(a)} sessions`;
  return 'sessions of this kind';
}

function detailSheet(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  const s = scores().get(id) || {};
  const sp = sportById(w.sport);
  let scoreBlock;
  if (s.status === 'recovery') scoreBlock = `<div class="big prov">Recovery</div><p class="why">Counts toward load, not scored, and kept out of your baselines.</p>`;
  else if (s.fs == null) scoreBlock = `<div class="big prov">—</div><p class="why">${esc(s.why || 'Not scored yet.')}</p>${s.why ? `<div class="btns" style="margin-top:12px"><button class="btn dng" type="button" data-act="edit" data-id="${esc(w.id)}">Add the missing details</button></div>` : ''}`;
  else {
    const b = s.base || {};
    const explain = s.mode === 'lift'
      ? (s.provisional ? `Calibrating: ${b.n || 0} of ${MIN_N} earlier lift sessions. Until then this is the hard-set-weighted average of your exercises.` : `Your exercises averaged together, then compared with your ${b.n} earlier lift sessions.`)
      : s.provisional ? `Calibrating: ${b.n} of ${MIN_N} earlier ${groupName(s.group)}. Provisional: compared with all your ${groupName(s.group)} so far.`
        : `Compared with your ${b.n} earlier ${groupName(s.group)}, recent ones counting most.`;
    scoreBlock = `<div class="big">${scoreHtml(s)}</div><div class="lb ink">${esc(MODES[s.mode]?.name || '')} · 100 = your normal</div>
      ${s.label ? `<p class="why" style="color:var(--fg)">${esc(s.label)}</p>` : ''}<p class="why">${explain}</p>
      <div class="well" style="margin-top:12px;--pa:var(--bg)">${charts.normalMini(allFs(), s.fs)}</div>`;
  }
  const exTable = s.exercises?.length ? `<section class="sec" style="margin-top:20px">${lab('Exercises · score')}
    <table class="extable"><tbody>${s.exercises.map((e) => {
      const ex = (w.exercises || []).find((x) => x.name.trim() === e.name) || { sets: [] };
      const top = ex.sets.filter((x) => x.reps > 0).sort((a, b) => (b.kg || 0) - (a.kg || 0))[0];
      const desc = e.mode === 'strength' ? (e.kgRaw ? `est. 1RM ${fmtW(e.raw)}` : `${Math.round(e.raw)} reps`) : e.kgRaw ? `${fmtW(e.raw)} hard volume` : `${Math.round(e.raw)} hard reps`;
      return `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">· accessory</span>' : ''}<span class="lb">${MODES[e.mode].tag} · ${e.sets} sets${top ? ` · top ${top.kg ? fmtW(top.kg) : 'bw'} × ${top.reps}` : ''} · ${esc(desc)}</span></td><td>${e.fs == null ? '—' : `${e.live ? '' : '~'}${e.fs}`}</td></tr>`;
    }).join('')}</tbody></table>
    ${s.top ? `<p class="why">Standout: ${esc(s.top.name)} ${s.top.live ? '' : '~'}${s.top.fs}. Accessories are shown but not counted.</p>` : ''}</section>` : '';
  const intent = intentionOf(w.sport, w.intention);
  const stats2 = [
    ['Kind', kindById(kindOfWorkout(w)).name],
    intent ? ['Intention', intent.name] : null,
    ['Time', fmtDuration(w.durationSec)],
    w.movingSec ? ['Moving', fmtDuration(w.movingSec)] : null,
    w.distanceM ? ['Distance', fmtDist(w.distanceM, w.sport)] : null,
    fmtPace(w) && sp.kind !== 'sport' ? ['Pace', fmtPace(w)] : null,
    w.repM ? ['Best rep', `${w.repM} m · ${w.repSec}s`] : null,
    w.laps?.length ? ['Reps', w.laps.map((l) => fmtClock(l.sec)).join(' · ')] : null,
    w.avgHr ? ['Avg HR', w.avgHr] : null,
    w.maxHr ? ['Max HR', w.maxHr] : null,
    w.ascentM ? ['Ascent', `${Math.round(upTo(w.ascentM))} ${upUnit()}`] : null,
    w.games ? ['Games', `${w.games.won}–${w.games.lost}`] : null,
    w.golf ? ['Golf', `${w.golf.score}${w.golf.rating ? ` · ${w.golf.rating}/${w.golf.slope}` : ''}`] : null,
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
  ${exTable}
  <div class="kv">${stats2.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${w.notes ? `<p class="note">${esc(w.notes)}</p>` : ''}
  ${w.source === 'garmin' ? '<p class="lb" style="margin-top:14px">Imported from Garmin</p>' : w.source === 'live' ? '<p class="lb" style="margin-top:14px">Logged live</p>' : ''}
  <div class="btns"><button class="btn" type="button" data-act="edit" data-id="${esc(w.id)}">${ic('edit', 16)}Edit</button><button class="btn t" type="button" data-act="delete" data-id="${esc(w.id)}">Delete</button></div>`, titleOf(w));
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
function lastSetsFor(name) {
  const n = normName(name);
  for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) if (normName(e.name) === n && e.sets?.length) return e.sets;
  return null;
}

function draftFrom(w) {
  const d = w ? JSON.parse(JSON.stringify(w)) : { sport: state.workouts[0]?.sport || 'run', startMs: Date.now() - 3600000, recovery: false };
  d.exercises = (d.exercises || []).map((e) => ({ ...e, accTouched: true, sets: e.sets.map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: s.reps ?? '', rir: s.rir ?? '' })) }));
  return d;
}

function formSheet(existing, preset) {
  state.form = preset || draftFrom(existing);
  state.form.existingId = existing?.id || null;
  openSheet(`<div class="sheet-top"><span class="lb ink">${existing ? 'Edit session' : 'Log a past session'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <form class="form" id="wForm" novalidate><div id="wBody"></div><p class="err" id="wErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save</button><button class="btn t" type="button" data-act="close">Cancel</button></div></form>`, existing ? 'Edit session' : 'Log a past session');
  renderForm();
  const f = $('#wForm');
  f.addEventListener('input', onFormInput);
  f.addEventListener('change', onFormChange);
  f.addEventListener('click', onFormClick);
  f.addEventListener('submit', onFormSubmit);
}

function renderForm() {
  const d = state.form, sp = sportById(d.sport);
  const cm = cardioModeOf(d);
  const speed = sp.kind === 'cardio' && (sp.speedOnly || d.cardioMode === 'speed');
  const dUnit = sp.dist === 'm' ? 'm' : distUnit();
  const distVal = d.distanceM ? (sp.dist === 'm' ? Math.round(d.distanceM) : +(d.distanceM / perUnit()).toFixed(2)) : '';
  const tpl = d.templateId ? state.templates.find((t) => t.id === d.templateId) : null;
  let body = '';
  if (!d.existingId && state.templates.length) {
    const dow = (new Date().getDay() + 6) % 7;
    const list = [...state.templates].sort((a, b) => ((b.days || []).includes(dow) - (a.days || []).includes(dow)) || (a.createdMs || 0) - (b.createdMs || 0));
    body += `<fieldset><legend class="lb">From your routine</legend><div class="chips" style="margin-top:2px">${list.map((t) => `<button type="button" class="chip" data-act="tpl-fill" data-tpl="${esc(t.id)}" aria-pressed="${t.id === d.templateId}">${esc(t.name)}${(t.days || []).includes(dow) ? ' · today' : ''}</button>`).join('')}</div></fieldset>`;
  }
  if (tpl) body += `<p class="note" style="margin:0">${esc(tpl.name)}: targets filled in. Change what was different.${tpl.repSec ? ` Aim ${tpl.repSec} s per ${tpl.repM} m rep.` : ''}${tpl.target ? `\n${esc(tpl.target)}` : ''}</p>`;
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
    if (speed) body += `<fieldset><legend class="lb">Best rep (this is what speed is scored on)</legend><div class="grid2"><div class="field"><label class="lb" for="fRepM">Distance (m)</label><input id="fRepM" data-k="repM" inputmode="numeric" placeholder="200" value="${d.repM ?? ''}"></div>
      <div class="field"><label class="lb" for="fRepS">Time (seconds)</label><input id="fRepS" data-k="repSec" inputmode="decimal" placeholder="26.4" value="${d.repSec ?? ''}"></div></div><span class="hint">Always enter the same rep distance to compare like with like.</span></fieldset>`;
  }

  if (sp.kind === 'lift') {
    const exs = d.exercises.length ? d.exercises : (d.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    body += `<fieldset><legend class="lb">Exercises · weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top"><input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">${ic('close', 16)}</button></div>
      <div class="sethead"><span>#</span><span>${wUnit()}</span><span>reps</span><span>RIR</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow"><span class="k">${j + 1}</span>
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="numeric" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">
        <input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">${ic('close', 14)}</button></div>`).join('')}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button></div></fieldset>
      <fieldset id="accBox"></fieldset>
      <datalist id="exNames">${exerciseNames().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }

  if (sp.outcome === 'games') body += `<div class="grid2"><div class="field"><label class="lb" for="fWon">Games won</label><input id="fWon" data-k="won" inputmode="numeric" value="${d.games?.won ?? ''}"></div><div class="field"><label class="lb" for="fLost">Games lost</label><input id="fLost" data-k="lost" inputmode="numeric" value="${d.games?.lost ?? ''}"></div></div>`;
  if (sp.outcome === 'golf') body += `<div class="grid3"><div class="field"><label class="lb" for="fScore">Score</label><input id="fScore" data-k="gScore" inputmode="numeric" value="${d.golf?.score ?? ''}"></div><div class="field"><label class="lb" for="fRating">Course rating</label><input id="fRating" data-k="gRating" inputmode="decimal" value="${d.golf?.rating ?? ''}"></div><div class="field"><label class="lb" for="fSlope">Slope</label><input id="fSlope" data-k="gSlope" inputmode="numeric" value="${d.golf?.slope ?? ''}"></div></div><span class="hint">Rating and slope are on the scorecard; they make different courses comparable.</span>`;
  if (sp.outcome === 'rating' || (sp.kind === 'sport' && sp.outcome !== 'golf')) body += `<fieldset><legend class="lb">How well did you play? ${sp.outcome === 'games' ? '(optional if you have games)' : ''}</legend><div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-act="perf" data-n="${n}" aria-pressed="${d.perf === n}">${n}</button>`).join('')}</div></fieldset>`;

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
  if (k === 'gScore' || k === 'gRating' || k === 'gSlope') { d.golf = { ...(d.golf || {}) }; d.golf[{ gScore: 'score', gRating: 'rating', gSlope: 'slope' }[k]] = numOr(v); return; }
  if (['avgHr', 'maxHr', 'repM', 'repSec'].includes(k)) { d[k] = numOr(v); return; }
  d[k] = v;
}
function onFormInput(e) { if (e.target.dataset.k) setIn(state.form, e.target); }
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
    renderAcc();
  }
}
function onFormClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const d = state.form, act = b.dataset.act;
  if (act === 'close') { closeSheet(); return; }
  if (act === 'tpl-fill') {
    const t = state.templates.find((x) => x.id === b.dataset.tpl);
    if (t) { state.form = { ...draftFromTemplate(t), existingId: null }; renderForm(); }
    return;
  }
  if (act === 'rpe' || act === 'perf') { const n = +b.dataset.n; d[act] = d[act] === n ? null : n; $$(`[data-act="${act}"]`, $('#wForm')).forEach((x) => x.setAttribute('aria-pressed', +x.dataset.n === d[act])); return; }
  if (act === 'set-add') { const ex = d.exercises[+b.dataset.ex]; const last = ex.sets[ex.sets.length - 1] || {}; ex.sets.push({ kg: last.kg ?? '', reps: last.reps ?? '', rir: last.rir ?? '' }); renderForm(); focusLast(`[data-ex="${b.dataset.ex}"][data-k="reps"]`); return; }
  if (act === 'set-del') { const ex = d.exercises[+b.dataset.ex]; ex.sets.splice(+b.dataset.set, 1); if (!ex.sets.length) ex.sets.push({ kg: '', reps: '', rir: '' }); renderForm(); return; }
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
      name: ex.name.trim(), acc: !!ex.acc,
      sets: ex.sets.filter((s) => numOr(s.reps) > 0).map((s) => ({ kg: numOr(s.kg) ? Math.round(toKg(numOr(s.kg)) * 100) / 100 : 0, reps: numOr(s.reps), rir: numOr(s.rir) })),
    })).filter((ex) => ex.sets.length);
  } else w.exercises = null;
  if (sp.kind !== 'cardio') { w.cardioMode = null; w.repM = w.repSec = null; }
  if (!intentionOf(w.sport, w.intention)) w.intention = null;
  if (w.templateId && !state.templates.some((t) => t.id === w.templateId)) w.templateId = null;
  if (sp.outcome !== 'games') w.games = null;
  if (sp.outcome !== 'golf') w.golf = null;
  if (sp.kind !== 'sport') w.perf = null;
  if (w.games && !(w.games.won > 0 || w.games.lost > 0)) w.games = null;
  if (w.golf && !(w.golf.score > 0)) w.golf = null;
  if (w.avgHr && (w.avgHr < 30 || w.avgHr > 230)) return (err.textContent = 'Average heart rate looks off.');
  try {
    const id = await store.saveWorkout(w);
    closeSheet(); toast(d.existingId ? 'Session updated' : 'Logged');
    invalidate(); setTimeout(() => detailSheet(id), 60);
  } catch (ex) { console.error(ex); err.textContent = "Couldn't save. Try again."; }
}

// ------------------------------------------------------------ import
function importSheet() {
  state.imp = null;
  const hasSamples = state.workouts.some((w) => w.source === 'sample');
  openSheet(`<div class="sheet-top"><span class="lb ink">Import from Garmin</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <ol class="stub"><li>On connect.garmin.com open Activities → All Activities.</li><li>Click <b>Export CSV</b> (top right).</li><li>Choose that file here.</li></ol>
  <form class="form" id="impForm">
    <div class="field"><label class="lb" for="impFile">Activities CSV</label><input id="impFile" type="file" accept=".csv,text/csv"></div>
    <div class="field"><label class="lb" for="impUnit">Distances in the file are in</label><select id="impUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>Kilometres</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>Miles</option></select><span class="hint">Match your Garmin Connect unit setting.</span></div>
    ${store.isDemo && hasSamples ? '<label class="toggle"><input type="checkbox" id="impClear" checked><span>Remove the sample sessions and goals<br><span class="hint">So your scores compare you with you, not with demo data.</span></span></label>' : ''}
    <div id="impPreview" class="why"></div>
    <p class="err" id="impErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit" id="impGo" disabled>Import</button></div>
  </form>`, 'Import from Garmin');
  const f = $('#impForm');
  const parse = async () => {
    $('#impErr').textContent = ''; $('#impPreview').textContent = ''; $('#impGo').disabled = true; state.imp = null;
    const file = $('#impFile').files[0];
    if (!file) return;
    try {
      const { workouts, skipped } = garminToWorkouts(await file.text(), $('#impUnit').value);
      const have = new Set(state.workouts.map((w) => w.garminKey).filter(Boolean));
      const fresh = workouts.filter((w) => !have.has(w.garminKey));
      const by = {};
      fresh.forEach((w) => (by[w.sport] = (by[w.sport] || 0) + 1));
      state.imp = fresh;
      $('#impPreview').innerHTML = `${fresh.length} new activit${fresh.length === 1 ? 'y' : 'ies'}: ${Object.entries(by).map(([s, n]) => `${n} ${esc(sportById(s).name.toLowerCase())}`).join(', ') || 'none'}.${workouts.length - fresh.length ? ` ${workouts.length - fresh.length} already imported.` : ''}${skipped.length ? ` ${skipped.length} rows skipped.` : ''}<br>Walks come in as recovery. Lifts and tennis need sets or games added to be scored.`;
      $('#impGo').disabled = !fresh.length;
    } catch (ex) { console.error(ex); $('#impErr').textContent = ex.message || "Couldn't read that file."; }
  };
  $('#impFile').addEventListener('change', parse);
  $('#impUnit').addEventListener('change', parse);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.imp?.length) return;
    $('#impGo').disabled = true;
    try {
      if ($('#impClear')?.checked) await store.deleteSamples();
      await store.saveMany(state.imp);
      closeSheet(); toast(`Imported ${state.imp.length} activities`);
      location.hash = '#/history';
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
    <tr><td>Strength<span class="lb">estimated 1-rep max: kg × (1 + (reps + RIR) ÷ 30)</span></td><td></td></tr>
    <tr><td>Hypertrophy<span class="lb">weight × reps over sets within 3 reps of failure</span></td><td></td></tr>
    <tr><td>Sport<span class="lb">share of games won, golf differential, or your 1–10 rating</span></td><td></td></tr>
  </tbody></table>
  <p class="why" style="margin-top:14px">The Field index is the average of the scores in a stretch of days. Recovery sessions and accessories are kept out, so nobody pushes a rest day. Until a kind has ${MIN_N} earlier sessions its score is provisional, marked ~.</p>`, 'How the score works');
}

// ------------------------------------------------------------ routine sheets
const setText = (s) => `${s.kg ? fmtW(s.kg) : 'bw'} × ${s.reps}${s.rir != null && s.rir !== '' ? ` · RIR ${s.rir}` : ''}`;

function draftFromTemplate(t, dayMs) {
  const sp = sportById(t.sport), it = intentionOf(t.sport, t.intention);
  const durationSec = t.durationMin ? t.durationMin * 60 : null;
  const today = dayStart(Date.now());
  const startMs = dayMs != null && dayMs < today ? dayMs + 12 * 3600000 : Date.now() - (durationSec || 3600) * 1000;
  const d = draftFrom({ sport: t.sport, title: t.name, exercises: sp.kind === 'lift' ? t.exercises || [] : null, startMs, recovery: false });
  Object.assign(d, { intention: it ? it.id : null, templateId: t.id, durationSec, notes: '' });
  if (sp.kind === 'cardio') {
    if (it?.cardioMode && !sp.speedOnly && sp.id !== 'walk') d.cardioMode = it.cardioMode;
    d.distanceM = t.distanceM || (t.repM && t.repCount ? t.repM * t.repCount : null);
    if (t.repM) d.repM = t.repM;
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
    <table class="extable"><tbody>${t.exercises.map((e) => `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">· accessory</span>' : ''}${e.sets.map((s) => `<span class="lb">${esc(setText(s))}</span>`).join('')}</td><td>${e.sets.length}</td></tr>`).join('')}</tbody></table></section>` : '';
  const kv = [
    ['Sport', sp.name], ['Intention', intentText(t)], ['Kind', kindById(kindOfTemplate(t)).name],
    ['Days', daysText(t.days)], t.durationMin ? ['Time', `${t.durationMin} min`] : null,
    t.distanceM ? ['Distance', fmtDist(t.distanceM, t.sport)] : null,
    t.repM ? ['Reps', `${t.repCount ? `${t.repCount} × ` : ''}${t.repM} m`] : null,
    t.repSec ? ['Aim per rep', `${t.repSec} s`] : null,
  ].filter(Boolean);
  openSheet(`
  <div class="sheet-top"><span class="lb ink">Routine · ${esc(sp.name)}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>${esc(t.name)}</h2>
  <div class="kv">${kv.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${t.target ? `<p class="note">${esc(t.target)}</p>` : ''}
  ${ex}
  <div class="btns"><button class="btn dng" type="button" data-act="live-tpl" data-tpl="${esc(t.id)}">${ic('play', 16)}Start now</button><button class="btn" type="button" data-act="tpl-log" data-tpl="${esc(t.id)}">Log it</button><button class="btn t" type="button" data-act="tpl-edit" data-tpl="${esc(t.id)}">Edit</button><button class="btn t" type="button" data-act="tpl-delete" data-tpl="${esc(t.id)}">Delete</button></div>`, t.name);
}

// Template editor. Weights in the draft are in display units, like the log form.
function tplEditSheet(existing) {
  const t = existing ? JSON.parse(JSON.stringify(existing)) : { sport: 'lift', intention: 'max', days: [], exercises: [] };
  t.exercises = (t.exercises || []).map((e) => ({ ...e, accSet: true, sets: e.sets.map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: s.reps ?? '', rir: s.rir ?? '' })) }));
  state.tpl = t;
  openSheet(`<div class="sheet-top"><span class="lb ink">${existing ? 'Edit workout' : 'New workout'}</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
    <form class="form" id="tForm" novalidate><div id="tBody"></div><p class="err" id="tErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save workout</button><button class="btn t" type="button" data-act="close">Cancel</button></div></form>`, existing ? 'Edit workout' : 'New workout');
  renderTplForm();
  const f = $('#tForm');
  f.addEventListener('input', (e) => { if (e.target.dataset.k) setTpl(e.target); });
  f.addEventListener('change', onTplChange);
  f.addEventListener('click', onTplClick);
  f.addEventListener('submit', onTplSubmit);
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
  <fieldset><legend class="lb">Days · leave all off to keep it in the library only</legend><div class="scale days">${DAYS.map((n, i) => `<button type="button" data-act="tday" data-n="${i}" aria-pressed="${(t.days || []).includes(i)}">${n}</button>`).join('')}</div></fieldset>
  <div class="field"><label class="lb" for="tDur">Planned time (minutes)</label><input id="tDur" data-k="durationMin" inputmode="numeric" value="${t.durationMin ?? ''}" placeholder="60"></div>`;
  if (sp.kind === 'cardio' && !speed) body += `<div class="field"><label class="lb" for="tDist">Distance (${dUnit}, optional)</label><input id="tDist" data-k="dist" inputmode="decimal" value="${distVal}"></div>`;
  if (speed) body += `<fieldset><legend class="lb">Reps</legend><div class="grid3"><div class="field"><label class="lb" for="tRepN">How many</label><input id="tRepN" data-k="repCount" inputmode="numeric" placeholder="6" value="${t.repCount ?? ''}"></div>
    <div class="field"><label class="lb" for="tRepM">Distance (m)</label><input id="tRepM" data-k="repM" inputmode="numeric" placeholder="200" value="${t.repM ?? ''}"></div>
    <div class="field"><label class="lb" for="tRepS">Aim (s)</label><input id="tRepS" data-k="repSec" inputmode="decimal" placeholder="27" value="${t.repSec ?? ''}"></div></div></fieldset>`;
  if (sp.kind === 'lift') {
    const exs = t.exercises.length ? t.exercises : (t.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    body += `<fieldset><legend class="lb">Exercises · target weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top"><input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">${ic('close', 16)}</button></div>
      <div class="sethead"><span>#</span><span>${wUnit()}</span><span>reps</span><span>RIR</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow"><span class="k">${j + 1}</span>
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="numeric" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">
        <input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">${ic('close', 14)}</button></div>`).join('')}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button>
      <label class="toggle"><input type="checkbox" data-ex="${i}" data-k="acc" ${ex.acc ? 'checked' : ''}><span>Accessory <span class="hint">(not counted in the session score)</span></span></label></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button></div></fieldset>
      <datalist id="exNames">${exerciseNames().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }
  body += `<div class="field"><label class="lb" for="tTarget">Targets and notes</label><textarea id="tTarget" data-k="target" maxlength="500" placeholder="${speed ? 'Full recovery between reps.' : sp.kind === 'lift' ? 'Top sets at RIR 1.' : 'Easy. Heart rate under 150.'}">${esc(t.target || '')}</textarea><span class="hint">Shown when you start it.</span></div>`;
  $('#tBody').innerHTML = body;
}

function setTpl(el) {
  const t = state.tpl, k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.ex != null) {
    const ex = t.exercises[+el.dataset.ex];
    if (el.dataset.set != null) ex.sets[+el.dataset.set][k] = v;
    else ex[k] = v;
    return;
  }
  if (k === 'dist') { const n = numOr(v); t.distanceM = n == null ? null : sportById(t.sport).dist === 'm' ? n : n * perUnit(); return; }
  if (['durationMin', 'repCount', 'repM', 'repSec'].includes(k)) { t[k] = numOr(v); return; }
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
    if (!ex.accTouched && !ex.accSet) { ex.acc = accDefault(ex.name); renderTplForm(); }
  } else if (el.dataset.k === 'acc') t.exercises[+el.dataset.ex].accSet = true;
}
function onTplClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const t = state.tpl, act = b.dataset.act;
  if (act === 'close') { closeSheet(); return; }
  if (act === 'tday') {
    const n = +b.dataset.n, days = new Set(t.days || []);
    days.has(n) ? days.delete(n) : days.add(n);
    t.days = [...days].sort();
    b.setAttribute('aria-pressed', days.has(n));
    return;
  }
  if (act === 'set-add') { const ex = t.exercises[+b.dataset.ex]; const last = ex.sets[ex.sets.length - 1] || {}; ex.sets.push({ kg: last.kg ?? '', reps: last.reps ?? '', rir: last.rir ?? '' }); renderTplForm(); return; }
  if (act === 'set-del') { const ex = t.exercises[+b.dataset.ex]; ex.sets.splice(+b.dataset.set, 1); if (!ex.sets.length) ex.sets.push({ kg: '', reps: '', rir: '' }); renderTplForm(); return; }
  if (act === 'ex-add') { t.exercises.push({ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }); renderTplForm(); $$('#tForm .exname').pop()?.focus(); return; }
  if (act === 'ex-del') { t.exercises.splice(+b.dataset.ex, 1); renderTplForm(); }
}
async function onTplSubmit(e) {
  e.preventDefault();
  const t = state.tpl, sp = sportById(t.sport), err = $('#tErr');
  err.textContent = '';
  const it = intentionOf(t.sport, t.intention);
  const speed = sp.kind === 'cardio' && (sp.speedOnly || it?.cardioMode === 'speed');
  const out = {
    id: t.id, name: String(t.name || '').trim(), sport: t.sport, intention: it?.id || null, days: t.days || [],
    durationMin: t.durationMin > 0 ? Math.round(t.durationMin) : null, target: String(t.target || '').trim().slice(0, 500),
    distanceM: sp.kind === 'cardio' && !speed && t.distanceM > 0 ? t.distanceM : null,
    repM: speed && t.repM > 0 ? t.repM : null, repCount: speed && t.repCount > 0 ? Math.round(t.repCount) : null, repSec: speed && t.repSec > 0 ? t.repSec : null,
    exercises: null,
  };
  if (!out.name) return (err.textContent = 'Give the workout a name, like Upper or Long run.');
  if (sp.kind === 'lift') {
    out.exercises = t.exercises.filter((ex) => ex.name.trim()).map((ex) => ({
      name: ex.name.trim(), acc: !!ex.acc,
      sets: ex.sets.filter((s) => numOr(s.reps) > 0).map((s) => ({ kg: numOr(s.kg) ? Math.round(toKg(numOr(s.kg)) * 100) / 100 : 0, reps: numOr(s.reps), rir: numOr(s.rir) })),
    })).filter((ex) => ex.sets.length);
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
  $('#sheetPanel').innerHTML = ''; state.form = null; state.tpl = null;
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
    <button type="button" class="item" data-act="import">${ic('import', 20)}Import from Garmin</button>
    <button type="button" class="item" data-act="score-info">${ic('info', 20)}How the score works</button>
    <hr>
    <div class="item" style="cursor:default">${ic(night ? 'moon' : 'sun', 20)}<span>${night ? 'Night' : 'Soft paper'}</span><button type="button" class="tg" role="switch" aria-checked="${night}" aria-label="Night theme" data-act="theme"><i></i></button></div>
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
  state, scores, store, toast, exerciseNames, lastSetsFor, accDefault, allScores: allFs,
  done(id, openIt) { invalidate(); if (openIt) { location.hash = '#/history'; render(); setTimeout(() => detailSheet(id), 60); } else { location.hash = '#/home'; render(); } },
});

// ------------------------------------------------------------ events
$('#menuBtn').addEventListener('click', (e) => { e.stopPropagation(); setMenu($('#drawer').hidden); });
$('#scrim').addEventListener('click', () => setMenu(false));
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (el?.closest('#drawer') && el.dataset.act !== 'theme') setMenu(false);
  if (e.target.closest('#drawer a')) setMenu(false);
  if (!el || el.closest('#wForm') || el.closest('#tForm') || el.closest('#live')) return;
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
  else if (act === 'theme') setTheme(getTheme() === 'night' ? 'day' : 'night');
  else if (act === 'fix-list') fixSheet();
  else if (act === 'score-info') scoreInfoSheet();
  else if (act === 'routine-prev') { state.routineOffset--; render(); }
  else if (act === 'routine-next') { if (state.routineOffset < 0) { state.routineOffset++; render(); } }
  else if (act === 'plan-open') {
    if (id) detailSheet(id);
    else if (Number(el.dataset.day) > dayStart(Date.now())) tplSheet(el.dataset.tpl);
    else if (Number(el.dataset.day) === dayStart(Date.now())) tplSheet(el.dataset.tpl);
    else logFromTemplate(el.dataset.tpl, Number(el.dataset.day));
  }
  else if (act === 'live-tpl') { const t = state.templates.find((x) => x.id === el.dataset.tpl); if (t) { closeSheet(); live.startTemplate(t); } }
  else if (act === 'live-sport') live.startSport(el.dataset.sport);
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
  else if (act === 'goal-pick') { state.goalIdx = Number(el.dataset.idx); render(); }
  else if (act === 'import') importSheet();
  else if (act === 'clear-samples') { await store.deleteSamples(); toast('Sample data removed'); }
  else if (act === 'reset-demo') { await store.resetDemo(); toast('Demo reset'); }
  else if (act === 'sign-out') store.signOut();
});
document.addEventListener('submit', (e) => { if (e.target.id === 'meForm') { e.preventDefault(); saveMe(e.target); } });
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#drawer').hidden) { setMenu(false); $('#menuBtn').focus(); }
  else if (!$('#sheet').hidden) closeSheet();
});
window.addEventListener('hashchange', () => { setMenu(false); if (!$('#sheet').hidden) closeSheet(); render(); $('#view').focus({ preventScroll: true }); window.scrollTo(0, 0); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
  let saved = null; try { saved = localStorage.getItem('ascent.theme'); } catch (err) { /* private mode */ }
  if (!saved) { document.documentElement.dataset.theme = e.matches ? 'night' : 'day'; if (!$('#app').hidden) refresh(); }
});

// ------------------------------------------------------------ boot
function showWelcome() {
  $('#app').hidden = true;
  $('#welcome').hidden = false;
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
let resumed = false;

store.init(async (user) => {
  state.unsub?.(); state.goalUnsub?.(); state.tplUnsub?.();
  state.unsub = state.goalUnsub = state.tplUnsub = null;
  state.user = user;
  invalidate();
  if (!user) { state.workouts = []; state.goals = []; state.templates = []; state.profile = {}; await fontsReady; return showWelcome(); }
  try { state.profile = await store.getProfile(); } catch (e) { console.error(e); state.profile = {}; }
  if (!state.profile.name && user.name) state.profile.name = user.name;
  setUnits(state.profile);
  $('#welcome').hidden = true; $('#app').hidden = false;
  if (!location.hash) history.replaceState(null, '', '#/home');
  render();
  let first = true;
  state.unsub = store.watchWorkouts(
    (list) => { state.workouts = list; invalidate(); refresh(); if (first) { first = false; if (!resumed) { resumed = true; live.resume(); } } },
    (err) => { console.error(err); toast("Couldn't load sessions. Retrying…"); },
  );
  state.goalUnsub = store.watchGoals(
    (list) => { state.goals = list; refresh(); },
    (err) => { console.error(err); toast("Couldn't load goals."); },
  );
  state.tplUnsub = store.watchTemplates(
    (list) => { state.templates = list; refresh(); },
    (err) => { console.error(err); toast("Couldn't load your routine."); },
  );
}).catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', '<p style="padding:24px">Anthology Ascent couldn\'t start. Check your connection and reload.</p>');
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW registration failed', e));
}
