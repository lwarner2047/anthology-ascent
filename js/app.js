// Anthology Ascent: pages, sheets and events.
import * as store from './store.js';
import { SPORTS, sportById, MODES } from './sports.js';
import { scoreAll, MIN_N, ALIKE_N, DEFAULT_PERIOD_WEEKS, cardioModeOf } from './fieldscore.js';
import { fmtRace, parseRace } from './climb.js';
import * as G from './goals.js';
import { estimate } from './estimate.js';
import { garminToWorkouts } from './garmin.js';
import { KINDS, kindById, intentionsFor, intentionOf, kindOfWorkout, kindOfTemplate } from './routine.js';
import * as stats from './stats.js';
import * as charts from './charts.js';
import { ic, sportIcon } from './icons.js';
import { createLive } from './live.js';
import { pickerHtml, allNames, defaultGroup } from './exercises.js';
import { typeBtn, typeMenu, typeField, setLabels, fillSets, isMain, typeName, grip, sortable, moveItem, workSplit } from './sets.js';
import * as R from './reps.js';
import { testOf } from './scale.js';
import { workings, splitHtml } from './workings.js';
import * as M from './muscles.js';
import { toFinish, guessIntention, withIntention, detailNeed, NEED_LABEL } from './inbox.js';
import {
  setUnits, esc, distUnit, wUnit, kgTo, toKg, fmtW, upUnit, upTo, fromUp, perUnit, signed, fmtDuration, fmtClock, fmtDist, fmtPace,
  fmtDate, fmtShort, fmtDayNum, fmtTime, toLocalInput, parseDuration, numOr, titleOf, DAY,
} from './fmt.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const VERSION = 'v3.0';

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
// Two looks (the Alps, the Frontier), each in day and night. index.html applies the saved pair before anything draws.
const getTheme = () => document.documentElement.dataset.theme || 'day';
const getLook = () => document.documentElement.dataset.look || 'alps';
const LOOKS = [['alps', 'Alps'], ['frontier', 'Frontier']];
const THEME_NAMES = { alps: { day: 'Soft paper', night: 'Night' }, frontier: { day: 'Frontier', night: 'Frontier dusk' } };
const THEME_COLORS = { alps: { day: '#EAE1C8', night: '#1C1D27' }, frontier: { day: '#ECD6B2', night: '#25284A' } };
const themeName = () => THEME_NAMES[getLook()][getTheme()];
function applyLook() {
  $('meta[name="theme-color"]').content = THEME_COLORS[getLook()][getTheme()];
  const img = $('#welcome .art-wrap img'); if (img) img.src = getLook() === 'frontier' ? 'frontier-butte.webp' : 'matterhorn.webp';
  if (!$('#app').hidden) refresh();
  if (!$('#drawer').hidden) drawMenu();
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('ascent.theme', t); } catch (e) { /* private mode */ }
  applyLook();
}
function setLook(l) {
  if (!THEME_NAMES[l]) return;
  document.documentElement.dataset.look = l;
  try { localStorage.setItem('ascent.look', l); } catch (e) { /* private mode */ }
  applyLook();
}
const lookChips = () => `<div class="chips look" role="group" aria-label="Look">${LOOKS.map(([k, n]) => `<button type="button" class="chip" data-act="look" data-k="${k}" aria-pressed="${getLook() === k}">${n}</button>`).join('')}</div>`;

// ------------------------------------------------------------ routing
const ROUTES = ['home', 'history', 'start', 'goals', 'insights', 'routine', 'me'];
const ALIAS = { sessions: 'history', friends: 'home' };
const route = () => { let r = (location.hash.replace(/^#\//, '') || 'home').split('/')[0]; r = ALIAS[r] || r; return ROUTES.includes(r) ? r : 'home'; };

function render() {
  const r = route();
  $$('#rud a[data-route]').forEach((a) => (a.dataset.route === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const view = $('#view');
  const views = { home: homeView, history: historyView, start: startView, goals: goalsView, insights: insightsView, routine: routineView, me: meView };
  let out;
  try { out = views[r](); }
  catch (e) {
    console.error(e);
    out = { html: `<section class="sec" style="margin-top:12px">${empty('This page hit a snag', 'Something in your data tripped it up. Your sessions are safe; try again after the next update.')}</section>` };
  }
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
  const fix = todo();
  const z = P.fsList.length ? ((P.fsList.reduce((a, b) => a + b, 0) / P.fsList.length - 100) / 15).toFixed(1) : null;
  const all = allFs();
  const last = [...P.list].reverse().slice(0, 8);
  const html = `
  ${hero(dates)}
  <div class="tiles">
    ${tile(1, 'Field index', P.index ?? '–', P.index == null ? 'nothing scored yet' : P.prev != null ? `${signed(P.index - P.prev)} on the 28 days before` : `${P.scored} scored · 100 = normal`)}
    ${tile(2, 'Sessions', P.sessions, `${P.restDays} rest day${P.restDays === 1 ? '' : 's'} · ${P.scored} scored`)}
    ${tile(3, 'Hours', (P.minutes / 60).toFixed(1), `about ${(P.minutes / 240).toFixed(1)} a week`)}
    ${t4}
  </div>
  ${fix.length ? `<button type="button" class="alert todo" data-act="fin-list">${ic('info', 20)}<span><b>${fix.length} session${fix.length === 1 ? '' : 's'} to finish</b><span>Each opens only what’s missing.</span></span><u>Finish</u></button>` : ''}
  ${sec(5, 'All-time distribution', 'Your normal.', all.length >= 3 ? `Every session you’ve scored, with the last 28 days underneath.${z != null ? ` They sit at ${signed(+z)}σ.` : ''}` : '',
    all.length >= 3 ? `<div class="card">${charts.normalChart(all, P.fsList)}</div><div class="key"><span><i class="faint"></i>All time</span><span><i class="thick"></i>Last 28 days</span><span><i class="tri"></i>Their average</span></div>`
      : empty('Not enough yet', 'Your normal takes shape after a few scored sessions.'))}
  ${sec(6, `Field index · ${dates}`, 'Field index.', 'The 7-day index, day by day around the circle from the top. Thin spokes are single sessions; the red dot is today.',
    `<div class="card">${charts.loopChart(P.loop, P.index, (d) => fmtShort(P.start + d * DAY))}</div><div class="key"><span><i class="thick"></i>7-day index</span><span><i></i>A session</span><span><i class="o"></i>Rest day</span></div>`)}
  ${sec(7, 'Three kinds · 28 days', 'Training mix.', P.minutes ? 'Where the time went. Rings at 10, 25 and 50%.' : '',
    P.minutes ? `<div class="card">${charts.mixChart(P.pct, null, P.ticks, P.minutes, KINDS)}</div><p class="why">Lifts and reps are split by the effort scale: the anaerobic share is Strength, the aerobic share Endurance.</p>`
      : empty('No sessions yet', 'Tap + to start one, or import from Garmin in the menu.'))}
  ${muscleSec()}
  ${sec(9, 'Last sessions', 'Sessions.', '', last.length ? `<table class="tb"><thead><tr><th>Date</th><th>Session</th><th class="n">Min</th><th class="n">Score</th></tr></thead><tbody>${last.map((w) => {
    const s = sc.get(w.id) || {};
    return `<tr data-act="open" data-id="${esc(w.id)}"><td>${fmtDayNum(w.startMs)}</td><td>${esc(titleOf(w))}<span>${esc(intentName(w) || kindById(kindOfWorkout(w)).name)}</span></td><td class="n">${Math.round((w.durationSec || 0) / 60)}</td><td class="n"><b>${needsOf(w.id) && s.fs == null ? needTag(needsOf(w.id)) : scoreHtml(s)}</b></td></tr>`;
  }).join('')}</tbody></table><div class="more"><span>Showing ${last.length} of ${P.sessions}</span><a href="#/history">All in History →</a></div>` : empty('Nothing in 28 days', 'Rest. Part of the work.'))}`;
  return { html, ctx: `Rolling <b>28 days</b>` };
}

// What the last 7 days worked, muscle by muscle, and the supporting work that never moves a score.
const muscleWeek = () => M.muscleWeek(state.workouts, state.profile.muscles);
function muscleSec() {
  const W = muscleWeek(), any = W.rows.some((r) => r.total > 0.05);
  const from = stats.dayStart(Date.now()) - 6 * DAY;
  const sup = Math.round(state.workouts.filter((w) => w.startMs >= from).reduce((a, w) => a + ((w.durationSec || 0) / 60) * workSplit(w).share, 0));
  const used = M.FAMILIES.map((f, i) => [f, i]).filter(([, i]) => W.rows.some((r) => r.fam[i] > 0));
  return sec(8, 'Muscles · last 7 days', 'What it worked.', any ? `Every sport added up, in hard-set credits.${W.weeks >= 3 ? ' The upright line is your usual week.' : ' Your usual week appears after three weeks.'} Tap one to see where it came from.` : '',
    any ? `<div class="card"><div class="mkey">${used.map(([f, i]) => `<span><i style="background:var(--f${i})"></i>${f}</span>`).join('')}</div>
      ${W.rows.map((r) => `<button type="button" class="mrow" data-act="muscle" data-id="${r.id}"><span>${r.name}</span><span class="mbar">${r.fam.map((v, i) => (v ? `<i style="width:${(v / W.max) * 100}%;background:var(--f${i})"></i>` : '')).join('')}${r.usual ? `<u style="left:${(r.usual / W.max) * 100}%"></u>` : ''}</span><span class="mw${r.up ? ' up' : ''}">${r.word || r.total.toFixed(1)}</span></button>`).join('')}
      ${W.unknown.length ? `<div class="btns" style="margin-top:10px">${W.unknown.slice(0, 4).map((n) => `<button type="button" class="btn" data-act="mus-set" data-name="${esc(n)}">What does ${esc(n)} work?</button>`).join('')}</div>` : ''}</div>
      ${sup ? `<p class="why"><b>Supporting work: ${sup} min.</b> Warm-ups, drills, finishers, accessories and recovery. It helps, and never changes a score.</p>` : ''}` : empty('Nothing in 7 days', 'Log a session and its muscles show up here.'));
}
function muscleSheet(id) {
  const r = muscleWeek().rows.find((x) => x.id === id); if (!r) return;
  const st = M.strengthOf(id, state.workouts, scores(), state.profile.muscles), top = r.from[0]?.v || 1;
  openSheet(`<div class="sheet-top"><span class="lb ink">Muscles · last 7 days</span><button type="button" class="x" data-act="close" aria-label="Close">${ic('close', 20)}</button></div>
  <h2>${r.name}</h2><p class="why"><b>${r.total.toFixed(1)}</b> hard-set credits${r.usual != null ? `. Your usual week is ${r.usual.toFixed(1)}` : ''}${r.sup > 0.05 ? `. ${r.sup.toFixed(1)} of it was supporting work` : ''}.</p>
  ${r.from.map((x) => `<div class="msrc"><span>${esc(x.label)}${x.sup ? ' <span class="mu">supporting</span>' : ''}</span><b>${x.v.toFixed(1)}</b><i style="width:${Math.max(2, (x.v / top) * 100)}%;background:var(--f${x.fam})"></i></div>`).join('')}
  <section class="sec" style="margin-top:20px">${lab('Strength · 6 weeks against the 6 before')}${st.length ? `<div class="kv">${st.slice(0, 6).map((x) => `<div><span class="lb">${esc(x.name)}</span>${Math.abs(x.pct) < 0.75 ? 'Level' : `${x.pct > 0 ? 'Up' : 'Down'} ${Math.abs(x.pct).toFixed(1)}%`}</div>`).join('')}</div>` : '<p class="why">Not enough to say yet. It needs a lift or timed rep that leans on this muscle, done at least twice in each six weeks.</p>'}</section>
  <p class="why">A hard set gives its main muscles 1 and helpers ½. Credits outside lifting are estimates. More than usual isn’t an injury warning.</p>`, r.name);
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
  return `<header class="hero"><div class="hero-art" aria-hidden="true"><img class="art" src="${getLook() === 'frontier' ? 'frontier-header.webp' : 'matterhorn.webp'}" alt=""></div>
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
  if (w.golf && !(w.golf.score > 0)) w.golf = null;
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
  const now = Date.now();
  const head = `<div class="btns" style="margin:6px 0 0;justify-content:space-between"><a class="btn t" href="#/home" style="padding-left:0">${ic('close', 18)}Close</a></div>`;
  const routine = state.templates.length
    ? `<section class="sec" style="margin-top:12px">${lab('From your routine', 1)}<h2 class="hd sm">Your workouts.</h2><p class="sub">Tap one to do it live, or to log it after.</p>${tplGroups('start-tpl')}</section>`
    : `<div class="today">${lab('Your routine', 1)}<div class="tn">No workouts yet.</div><div class="tm">Write the workouts you do, with their targets, and start them from here.</div><div class="tf"><span></span><a class="btn p" href="#/routine">Write a workout</a></div></div>`;
  const html = `<h1 class="sr-only">Start a session</h1>${head}${routine}
  <section class="sec">${lab('Or start one fresh', 2)}<h2 class="hd sm">Fresh.</h2>
    <div class="chips">${SPORTS.filter((s) => s.id !== 'other').map((s) => `<button type="button" class="chip" data-act="start-sport" data-sport="${s.id}">${ic(sportIcon(s.id, s.kind), 15)}${esc(s.name)}</button>`).join('')}</div>
    <div class="list" style="margin-top:16px">
      <button type="button" class="li" data-act="log-past"><span class="av">${ic('edit', 19)}</span><div><b>Log a past session</b><span>Type in one you’ve already done</span></div><em></em>${ic('chev', 16)}</button>
      <button type="button" class="li" data-act="import"><span class="av">${ic('import', 19)}</span><div><b>Import from Garmin</b><span>From an Activities CSV</span></div><em></em>${ic('chev', 16)}</button>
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
  return sec(8, 'An estimate · last 8 weeks', 'What training suggests.', '', `<div class="tile" style="margin-top:12px"><div class="big">${span(best.r)}${kind === 'time' ? '' : `<small>${unit}</small>`}</div><div class="cap">${kind === 'lift' ? 'for one rep. ' : kind === 'reps' ? 'in one set. ' : `over ${esc(G.distName(g))}. `}${esc(say)}</div></div>
    <table class="tb"><tbody>${e.rows.map((r) => `<tr data-act="open" data-id="${esc(r.w.id)}"><td>${fmtShort(r.w.startMs)}</td><td>${esc(r.txt || r.name)}<span>${r.s ? `${esc(setText(r.s))}${name[r.how] ? ` · ${name[r.how]}` : ''}` : esc(titleOf(r.w))}</span></td><td class="n"><b>${span(r.r)}</b></td></tr>`).join('')}</tbody></table>
    <div class="hint">${kind === 'time' ? 'Other distances converted to this one. Hard efforts come first; single reps can read fast.' : kind === 'lift' ? 'From weight, reps and RIR. Lower reps give a closer guess, and heavy singles take practice.' : 'Your reps, up to your reps plus RIR.'} It doesn’t move you up the mountain; logging it does.</div>`);
}

function goalsView() {
  const gs = state.goals;
  if (!gs.length) {
    return { ctx: '<b>No climbs</b>', html: `<h1 class="sr-only">Goals</h1><section class="sec" style="margin-top:12px">${lab('Goals', 1)}<h2 class="hd">Set a summit.</h2>
      <p class="sub">A time over a distance, a heavier lift or more reps. Every session is then placed on the way up, camp by camp.</p>
      <div class="card" style="padding:0;overflow:hidden">${charts.mountain(0.12, ['', '', '', '', ''], '', ['', '', '', '', ''], getLook())}</div>
      <div class="btns"><button class="btn p" type="button" data-act="goal-new">${ic('plus', 16)}New goal</button></div></section>` };
  }
  const i = Math.min(state.goalIdx, gs.length - 1), g = gs[i], kind = G.goalKind(g);
  const gi = goalInfo(g), p = gi.progress, nc = nextCamp(p);
  const daysLeft = g.targetDateMs ? Math.ceil((g.targetDateMs - Date.now()) / DAY) : null;
  const camps = CAMPS.map(([f]) => (f === 0 ? gi.start : f === 1 ? gi.target : gi.at(f)));
  const kindLine = kind === 'lift' ? `Lift · ${esc(g.exercise)}` : kind === 'reps' ? `Reps · ${esc(g.exercise)}` : `${esc(sportById(G.goalSport(g)).name)} · ${esc(G.distName(g))}`;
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
  const unitHint = kind === 'lift' ? `Heavier than your best before, in ${wUnit()}. Only what you lifted counts.` : kind === 'reps' ? 'More reps than your best before.' : `Seconds off your best ${esc(G.distName(g))}. Only times logged over ${esc(G.distName(g))} count.`;
  const fmtD = (d) => (kind === 'time' ? `−${fmtSecs(d)}` : kind === 'reps' ? `+${Math.round(d)}` : `+${d.toFixed(1)}`);
  const emptyText = kind === 'time' ? `Log a ${esc(G.distName(g))} ${esc(sportById(G.goalSport(g)).name.toLowerCase())} (a whole session or a rep of that distance) and it shows here.` : `Log ${esc(g.exercise)} and it shows here.`;
  rest += sec(7, 'Newest first', 'What moved you.', '', mv.length ? `<table class="tb"><tbody>${mv.map((m) => `<tr data-act="open" data-id="${esc(m.w.id)}"><td>${fmtDayNum(m.w.startMs)}</td><td>${esc(titleOf(m.w))}<span>${esc(m.txt)}</span></td><td class="n"><b>${m.d ? fmtD(m.d) : esc(m.v)}</b></td></tr>`).join('')}</tbody></table><div class="hint">${unitHint}</div>`
    : empty('Nothing yet', emptyText));
  rest += estimateSec(g, kind);
  const html = `<h1 class="sr-only">Goals</h1>
  <div class="tabs" role="group" aria-label="Goals">${gs.map((x, k) => `<button type="button" data-act="goal-pick" data-idx="${k}" aria-pressed="${k === i}">${esc(x.name)}</button>`).join('')}<button type="button" data-act="goal-new">+ New</button></div>
  <div style="margin-top:16px">${lab(`${kindLine} · ${esc(when)}`, 1)}</div>
  <h2 class="hd">${esc(g.name)}.</h2>
  ${charts.mountain(p, camps.map(esc), esc(gi.now), CAMP_SHORT, getLook())}
  <div class="tiles">
    ${tile(2, 'Now', esc(gi.now), esc(gi.nowLabel))}
    ${tile(3, 'Progress', `${Math.round(p * 100)}%`, `${campName(p)} reached`)}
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
    <fieldset><legend class="lb">What kind of summit?</legend><div class="chips" style="margin-top:2px">${[['time', 'Time over a distance'], ['lift', 'Heavier lift'], ['reps', 'More reps']].map(([k, n]) => `<button type="button" class="chip" data-gk="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div></fieldset>
    <div data-kind="time" ${kind !== 'time' ? 'hidden' : ''} class="form" style="margin:0">
      <div class="grid2"><div class="field"><label class="lb" for="gSport">Sport</label><select id="gSport" name="sport">${G.TIME_SPORTS.map((s) => `<option value="${s}" ${s === sport ? 'selected' : ''}>${esc(sportById(s).name)}</option>`).join('')}</select></div>
      <div class="field"><label class="lb" for="gDist">Distance</label><select id="gDist" name="preset"></select></div></div>
      <div class="grid2" id="gCustom" hidden><div class="field"><label class="lb" for="gDistN">Custom distance</label><input id="gDistN" name="distN" inputmode="decimal" placeholder="300"></div>
      <div class="field"><label class="lb" for="gUnit">Unit</label><select id="gUnit" name="unit">${Object.keys(G.UNITS).map((u) => `<option value="${u}">${{ m: 'metres', yd: 'yards', km: 'kilometres', mi: 'miles' }[u]}</option>`).join('')}</select></div></div>
      <div class="grid2"><div class="field"><label class="lb" for="gTarget">Summit time</label><input id="gTarget" name="targetSec" inputmode="decimal" value="${g.targetSec ? G.fmtT(g.targetSec) : ''}"></div>
      <div class="field"><label class="lb" for="gStart">Base camp (best now)</label><input id="gStart" name="startSec" inputmode="decimal" value="${g.startSec ? G.fmtT(g.startSec) : ''}"></div></div>
      <span class="hint" id="gTimeHint">Minutes and seconds like 1:15, or just seconds like 75.</span>
    </div>
    <div data-kind="lift reps" ${kind === 'time' ? 'hidden' : ''} class="form" style="margin:0">
      <div class="field"><label class="lb" for="gEx">Exercise</label><input id="gEx" name="exercise" list="exNames" value="${esc(g.exercise || '')}" placeholder="${kind === 'reps' ? 'Pull-up' : 'Bench press'}"></div>
    </div>
    <div data-kind="lift" ${kind !== 'lift' ? 'hidden' : ''} class="grid2">
      <div class="field"><label class="lb" for="gStartKg">Base camp: heaviest now (${wUnit()})</label><input id="gStartKg" name="startKg" inputmode="decimal" value="${kgVal(g.startKg)}"></div>
      <div class="field"><label class="lb" for="gTargetKg">Summit weight (${wUnit()})</label><input id="gTargetKg" name="targetKg" inputmode="decimal" value="${kgVal(g.targetKg)}"></div>
    </div>
    <div data-kind="reps" ${kind !== 'reps' ? 'hidden' : ''} class="grid2">
      <div class="field"><label class="lb" for="gStartR">Base camp (reps now)</label><input id="gStartR" name="startReps" inputmode="numeric" value="${g.startReps ?? ''}"></div>
      <div class="field"><label class="lb" for="gTargetR">Summit (reps in one set)</label><input id="gTargetR" name="targetReps" inputmode="numeric" value="${g.targetReps ?? ''}"></div>
    </div>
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
    } else {
      const b = G.repsBest(state.workouts, f.exercise.value, Date.now() - 60 * DAY);
      if (b) use('startReps', b.reps, 'Most in one set, last 60 days:');
    }
  };
  const showKind = () => {
    $$('[data-gk]', f).forEach((b) => b.setAttribute('aria-pressed', b.dataset.gk === k));
    $$('[data-kind]', f).forEach((el) => (el.hidden = !el.dataset.kind.split(' ').includes(k)));
    f.exercise.placeholder = k === 'reps' ? 'Pull-up' : 'Bench press';
    suggest();
  };
  fillPresets(true);
  showKind();
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gk]'); if (b) { k = b.dataset.gk; showKind(); }
    const u = e.target.closest('[data-fill]'); if (u) f[u.dataset.fill].value = u.dataset.v;
  });
  f.sport.addEventListener('change', () => { fillPresets(false); suggest(); });
  f.preset.addEventListener('change', () => { $('#gCustom').hidden = f.preset.value !== 'custom'; suggest(); });
  f.distN.addEventListener('change', suggest);
  f.unit.addEventListener('change', suggest);
  f.exercise.addEventListener('change', suggest);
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
      err(k === 'reps' && ex?.code === 'permission-denied' ? 'Reps goals need the updated Firestore rules. See the README.' : "Couldn't save. Try again.");
    }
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
    <div class="field"><label class="lb" for="pPeriod">How long your normal remembers</label><select id="pPeriod" name="periodWeeks">${[3, 6, 10, 12, 16].map((n) => `<option value="${n}" ${n === weeks ? 'selected' : ''}>${n} weeks${n === 12 ? ' (default)' : ''}</option>`).join('')}</select>
      <span class="hint">A session this old counts half as much as today’s. Changes apply from today on, so past scores stay as they were.</span></div>
    <div class="grid3"><div class="field"><label class="lb" for="pDist">Distance</label><select id="pDist" name="distUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>km</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>miles</option></select></div>
    <div class="field"><label class="lb" for="pW">Weight</label><select id="pW" name="weightUnit"><option value="lb" ${wUnit() === 'lb' ? 'selected' : ''}>lb</option><option value="kg" ${wUnit() === 'kg' ? 'selected' : ''}>kg</option></select></div>
    <div class="field"><label class="lb" for="pGoal">Sessions/wk</label><input id="pGoal" name="goalSessions" inputmode="numeric" value="${p.goalSessions ?? 6}"></div></div>
    <div class="btns" style="margin-top:0"><button class="btn p" type="submit">Save</button></div>
  </form></section>
  <section class="sec">${lab('Look', 2)}<h2 class="hd sm">Theme.</h2>
    <div class="card"><span class="lb">Look</span>${lookChips()}<span class="hint" style="display:block;margin:10px 0 0">${getLook() === 'frontier' ? 'Sand, copper and Martinique blue, with painted buttes and mesas.' : 'Cream paper, ink and one red, with the Matterhorn engraving.'}</span></div>
    <div class="card" style="display:flex;align-items:center;gap:12px;margin-top:12px">${ic(getTheme() === 'night' ? 'moon' : 'sun', 20)}<span style="flex:1">${themeName()}<span class="hint" style="display:block;margin:0">${getLook() === 'frontier' ? 'Day is sand and copper; dusk is deep blue.' : 'Day is soft paper; night is dark slate.'}</span></span><button type="button" class="tg" role="switch" aria-checked="${getTheme() === 'night'}" aria-label="Night theme" data-act="theme"><i></i></button></div></section>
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
  if (kind === 'speed') return b === 'gps' ? `${sp(a)} speed sessions (GPS)` : `${sp(a)} ${R.repDist(+b)} reps`;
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
      const desc = `${e.kgRaw ? `est. 1RM ${fmtW(e.raw)}` : `${Math.round(e.raw)} reps max`}${e.volPts ? ` · volume ${signed(e.volPts)}` : ''}`;
      return `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">· accessory</span>' : ''}<span class="lb">${MODES[e.mode].tag} · ${e.sets} set${e.sets === 1 ? '' : 's'}${e.other ? ` + ${e.other} not scored` : ''}${top ? ` · top ${top.kg ? fmtW(top.kg) : 'bw'} × ${top.reps}` : ''} · ${esc(desc)}</span></td><td>${e.fs == null ? '—' : `${e.live ? '' : '~'}${e.fs}`}</td></tr>`;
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
  ${exTable}${repList}
  ${splitHtml(w)}
  <div class="field" style="margin-top:18px"><label class="lb" for="dInt">Intention: what was it for?</label><select id="dInt" data-id="${esc(w.id)}"><option value="">Not set</option>${intentionsFor(w.sport).map((i) => `<option value="${i.id}" ${i.id === intent?.id ? 'selected' : ''}>${esc(i.name)} · ${kindById(i.kind).name}</option>`).join('')}</select></div>
  <div class="kv">${stats2.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${w.notes ? `<p class="note">${esc(w.notes)}</p>` : ''}
  ${w.source === 'garmin' ? '<p class="lb" style="margin-top:14px">Imported from Garmin</p>' : w.source === 'strava' ? '<p class="lb" style="margin-top:14px">Imported from Strava</p>' : w.source === 'live' ? '<p class="lb" style="margin-top:14px">Logged live</p>' : ''}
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
function lastSetsFor(name) {
  const n = normName(name);
  for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) if (normName(e.name) === n && e.sets?.length) return e.sets;
  return null;
}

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
  const ex = { name, acc: accDefault(name), sets: [{ kg: '', reps: '', rir: '' }] };
  if (blank >= 0) list[blank] = ex; else list.push(ex);
}
function pickAct(o, act, b, redraw) {
  if (act === 'pick-open') o.pick = o.pick ? null : defaultGroup(exerciseNames());
  else if (act === 'pick-group') o.pick = b.dataset.k;
  else if (act === 'pick-ex') pickExercise(o.exercises, b.dataset.name);
  else if (R.repAct(o, act, b)) { /* rows changed */ }
  else if (act === 'set-type') { const at = `${b.dataset.ex}:${b.dataset.set}`; o.typeAt = o.typeAt === at ? null : at; }
  else if (act === 'set-kind') { (b.dataset.ex === 'r' ? o.reps : o.exercises[+b.dataset.ex].sets)[+b.dataset.set].t = b.dataset.t; o.typeAt = null; }
  else return false;
  redraw(); return true;
}

function draftFrom(w) {
  const d = w ? JSON.parse(JSON.stringify(w)) : { sport: state.workouts[0]?.sport || 'run', startMs: Date.now() - 3600000, recovery: false };
  d.exercises = (d.exercises || []).map((e) => ({ ...e, accTouched: true, sets: e.sets.map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: s.reps ?? '', rir: s.rir ?? '', t: s.t })) }));
  const reps = R.logged(w);
  d.repU = R.repUnit(reps); d.reps = R.toRows(reps, d.repU);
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
  sortable(f, '.ex', (a, b) => { state.form.typeAt = null; moveItem(state.form.exercises, a, b); renderForm(); });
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
    if (R.hasReps(sp)) body += R.repsHtml(d, { need: speed, hint: speed ? (testOf(d) === 'held' ? 'Scored on your average main rep and how many you held it for.' : 'Scored on your fastest main rep first, then your average, over the distance you did most.') : 'This session is scored as endurance; reps are kept with it.' });
  }

  if (sp.kind === 'lift') {
    const exs = d.exercises.length ? d.exercises : (d.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    if (d.pick === undefined) d.pick = exs.some((e) => e.name.trim()) ? null : defaultGroup(exerciseNames());
    body += `<fieldset><legend class="lb">Exercises · weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top">${grip(ex.name)}<input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">${ic('close', 16)}</button></div>
      <div class="sethead"><span>#</span><span>${wUnit()}</span><span>reps</span><span>RIR</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow">${typeBtn('data-act', i, j, setLabels(ex.sets)[j], s, d.typeAt === `${i}:${j}`)}
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="numeric" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">
        <input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">${ic('close', 14)}</button></div>${d.typeAt === `${i}:${j}` ? typeMenu('data-act', i, j, s) : ''}`).join('')}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button><button type="button" class="addline" data-act="pick-open">${d.pick ? '− hide the list' : '+ from the list'}</button>${d.pick ? pickerHtml({ group: d.pick, yours: exerciseNames(), chosen: d.exercises.map((e) => e.name) }) : ''}</div></fieldset>
      <fieldset id="accBox"></fieldset>
      <datalist id="exNames">${allNames(exerciseNames()).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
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
      name: ex.name.trim(), acc: !!ex.acc,
      sets: ex.sets.filter((s) => numOr(s.reps) > 0).map((s) => ({ kg: numOr(s.kg) ? Math.round(toKg(numOr(s.kg)) * 100) / 100 : 0, reps: numOr(s.reps), rir: numOr(s.rir), ...typeField(s) })),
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
      const n = state.imp.length;
      closeSheet(); location.hash = '#/home';
      // straight to what the import left to finish
      setTimeout(() => { const left = todo().length; toast(`Imported ${n} activit${n === 1 ? 'y' : 'ies'}${left ? `. ${left} to finish` : ''}`); if (left) finishSheet(); }, 400);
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
const setText = (s) => `${isMain(s) ? '' : `${typeName(s)}: `}${!(s.reps > 0) ? 'as last time' : `${s.kg ? fmtW(s.kg) : 'bw'} × ${s.reps}${s.rir != null && s.rir !== '' ? ` · RIR ${s.rir}` : ''}`}`;

function draftFromTemplate(t, dayMs) {
  const sp = sportById(t.sport), it = intentionOf(t.sport, t.intention);
  const durationSec = t.durationMin ? t.durationMin * 60 : null;
  const today = dayStart(Date.now());
  const startMs = dayMs != null && dayMs < today ? dayMs + 12 * 3600000 : Date.now() - (durationSec || 3600) * 1000;
  const exercises = sp.kind === 'lift' ? (t.exercises || []).map((e) => ({ ...e, sets: e.sets?.length ? fillSets(e.sets, lastSetsFor(e.name)) : lastSetsFor(e.name) || [{ kg: '', reps: '', rir: '' }] })) : null;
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
    <table class="extable"><tbody>${t.exercises.map((e) => `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">· accessory</span>' : ''}${e.sets.length ? e.sets.map((s) => `<span class="lb">${esc(setText(s))}</span>`).join('') : '<span class="lb">sets from last time</span>'}</td><td>${e.sets.length || '–'}</td></tr>`).join('')}</tbody></table></section>` : '';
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
  t.exercises = (t.exercises || []).map((e) => ({ ...e, accSet: true, sets: (e.sets?.length ? e.sets : [{}]).map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: s.reps ?? '', rir: s.rir ?? '', t: s.t })) }));
  const plan = R.planOf(existing);
  t.repU = R.repUnit(plan); t.reps = R.toRows(plan, t.repU, true);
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
  if (R.hasReps(sp)) body += R.repsHtml(t, { plan: true, need: speed });
  if (sp.kind === 'lift') {
    const exs = t.exercises.length ? t.exercises : (t.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    if (t.pick === undefined) t.pick = exs.some((e) => e.name.trim()) ? null : defaultGroup(exerciseNames());
    body += `<fieldset><legend class="lb">Exercises · target weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top">${grip(ex.name)}<input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">${ic('close', 16)}</button></div>
      <div class="sethead"><span>#</span><span>${wUnit()}</span><span>reps</span><span>RIR</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow">${typeBtn('data-act', i, j, setLabels(ex.sets)[j], s, t.typeAt === `${i}:${j}`)}
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="numeric" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">
        <input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">${ic('close', 14)}</button></div>${t.typeAt === `${i}:${j}` ? typeMenu('data-act', i, j, s) : ''}`).join('')}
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
    if (!ex.accTouched && !ex.accSet) { ex.acc = accDefault(ex.name); renderTplForm(); }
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
function plannedSets(rows) {
  const blank = (s) => !(numOr(s.reps) > 0);
  if (rows.length === 1 && blank(rows[0]) && !numOr(rows[0].kg) && isMain(rows[0])) return [];
  return rows.map((s) => ({ kg: numOr(s.kg) ? Math.round(toKg(numOr(s.kg)) * 100) / 100 : 0, reps: blank(s) ? null : numOr(s.reps), rir: numOr(s.rir), ...typeField(s) }));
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
      name: ex.name.trim(), acc: !!ex.acc,
      sets: plannedSets(ex.sets),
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
    <div class="item look-row" style="cursor:default">${ic('mtn', 20)}<span>Look</span>${lookChips()}</div>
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
  state, scores, store, toast, exerciseNames, lastSetsFor, accDefault, allScores: allFs,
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
  if (el?.closest('#drawer') && el.dataset.act !== 'theme' && el.dataset.act !== 'look') setMenu(false);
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
  else if (act === 'look') setLook(el.dataset.k);
  else if (act === 'fin-list') finishSheet();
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
        Object.assign(d, { sport: 'lift', recovery: false, intention: null, title: g.exercise, exercises: [{ name: g.exercise, acc: false, accTouched: true, sets: [{ kg: '', reps: '', rir: '' }] }] });
      }
      formSheet(null, d);
    }
  }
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
  if (!saved) { document.documentElement.dataset.theme = e.matches ? 'night' : 'day'; applyLook(); }
});

// ------------------------------------------------------------ boot
function showWelcome() {
  $('#app').hidden = true;
  $('#welcome').hidden = false;
  applyLook();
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
  state.unsub?.(); state.goalUnsub?.(); state.tplUnsub?.(); state.garminUnsub?.();
  state.unsub = state.goalUnsub = state.tplUnsub = state.garminUnsub = null; state.garmin = null;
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
  document.body.insertAdjacentHTML('beforeend', '<p style="padding:24px">Anthology Ascent couldn\'t start. Check your connection and reload.</p>');
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW registration failed', e));
}
