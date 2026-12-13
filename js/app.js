// Anthology Ascent: pages, sheets and events.
import * as store from './store.js';
import { SPORTS, sportById, MODES } from './sports.js';
import { scoreAll, summarize, weekStart, addDays, MIN_N, DEFAULT_PERIOD_WEEKS, cardioModeOf } from './fieldscore.js';
import { DISTANCES, ZONES, goalStatus, defaultGoalName, fmtRace, parseRace, raceTime } from './climb.js';
import { drawMountain } from './terrain.js';
import { garminToWorkouts } from './garmin.js';
import { PILLARS, pillarById, intentionsFor, intentionOf, pillarOfTemplate, matchWeek, balanceOf } from './routine.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const DAY = 86400000;
const LB = 0.45359237;

const state = {
  user: null, workouts: [], goals: [], templates: [], profile: {}, scores: null,
  weekOffset: 0, routineOffset: 0, tpl: null, goalIdx: 0, filter: 'all', showMonths: 3, form: null, imp: null,
};
const scores = () => (state.scores ||= scoreAll(state.workouts, state.profile));
const invalidate = () => { state.scores = null; };

// ------------------------------------------------------------ formatting
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const distUnit = () => (state.profile.distUnit === 'mi' ? 'mi' : 'km');
const wUnit = () => (state.profile.weightUnit === 'kg' ? 'kg' : 'lb');
const kgTo = (kg) => (wUnit() === 'lb' ? kg / LB : kg);
const toKg = (v) => (wUnit() === 'lb' ? v * LB : v);
const fmtW = (kg, d = 0) => `${(Math.round(kgTo(kg) * 10 ** d) / 10 ** d).toLocaleString()} ${wUnit()}`;
const upUnit = () => (distUnit() === 'mi' ? 'ft' : 'm');
const upTo = (m) => (distUnit() === 'mi' ? m / 0.3048 : m);
const fromUp = (v) => (distUnit() === 'mi' ? v * 0.3048 : v);
const perUnit = () => (distUnit() === 'mi' ? 1609.344 : 1000);

function fmtDuration(sec) {
  if (!sec) return '–';
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
const fmtClock = (sec) => { const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`; };
function fmtDist(m, sport) {
  if (!m) return '–';
  if (sportById(sport).dist === 'm') return `${Math.round(m).toLocaleString()} m`;
  return `${(m / perUnit()).toFixed(2)} ${distUnit()}`;
}
function fmtPace(w) {
  if (!(w.distanceM > 0 && w.durationSec > 0)) return null;
  const sec = w.movingSec || w.durationSec;
  if (w.sport === 'swim') return `${fmtClock(sec / (w.distanceM / 100))} /100 m`;
  if (w.sport === 'bike') return `${((w.distanceM / sec) * 3.6 * (distUnit() === 'mi' ? 0.621371 : 1)).toFixed(1)} ${distUnit() === 'mi' ? 'mph' : 'km/h'}`;
  return `${fmtClock(sec / (w.distanceM / perUnit()))} /${distUnit()}`;
}
const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short' });
const fmtDate = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const fmtShort = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
function isoWeek(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - w1) / DAY - 3 + ((w1.getDay() + 6) % 7)) / 7);
}
function fmtRange(ws) {
  const a = new Date(ws), b = new Date(addDays(ws, 6));
  const ma = a.toLocaleDateString(undefined, { month: 'short' }), mb = b.toLocaleDateString(undefined, { month: 'short' });
  return ma === mb ? `${ma} ${a.getDate()}–${b.getDate()}` : `${ma} ${a.getDate()}–${mb} ${b.getDate()}`;
}
const toLocalInput = (ms) => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
function parseDuration(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (!t.includes(':')) { const m = parseFloat(t); return m > 0 ? Math.round(m * 60) : null; }
  return parseRace(t);
}
const numOr = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
const tagOf = (s) => (s.status === 'recovery' ? 'REC' : MODES[s.mode]?.tag || '···');
function scoreHtml(s, { big = false } = {}) {
  if (s.status === 'recovery') return big ? '<span class="prov">Recovery</span>' : '<small>rec</small>';
  if (s.fs == null) return big ? '<span class="prov">Not scored</span>' : '<small>—</small>';
  const v = `${s.provisional ? '~' : ''}${s.fs}`;
  return s.fs >= 115 ? `<span class="hi">${v}</span>` : s.provisional ? `<span class="prov">${v}</span>` : v;
}
const titleOf = (w) => w.title || sportById(w.sport).name;

// ------------------------------------------------------------ routing
const ROUTES = { home: '01', sessions: '02', goals: '03', routine: '04', friends: '05', me: '··' };
const route = () => { const r = (location.hash.replace(/^#\//, '') || 'home').split('/')[0]; return ROUTES[r] ? r : 'home'; };

function render() {
  const r = route();
  $('#sheetNo').textContent = `Sheet ${ROUTES[r]} / 05`;
  $$('#menuPanel a[data-route]').forEach((a) => (a.dataset.route === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const view = $('#view');
  view.innerHTML = ({ home: homeView, sessions: sessionsView, goals: goalsView, routine: routineView, friends: friendsView, me: meView })[r]();
  $('#fab').hidden = r === 'me';
  afterRender(view);
}
function afterRender(root) {
  for (const c of $$('canvas[data-mtn]', root)) drawMountain(c, JSON.parse(c.dataset.mtn));
}

// ------------------------------------------------------------ home
function homeView() {
  const sc = scores(), all = state.workouts;
  const thisWeek = weekStart(Date.now());
  const ws = addDays(thisWeek, 7 * state.weekOffset), we = addDays(ws, 7);
  const sum = summarize(all, sc, ws, we);
  const prev = summarize(all, sc, addDays(ws, -28), ws);
  const trend = summarize(all, sc, addDays(we, -28), we);
  const goalN = Number(state.profile.goalSessions) || 6;
  const avg4 = prev.load / 4;
  const anyProv = sum.list.some((w) => sc.get(w.id)?.provisional && sc.get(w.id)?.fs != null);
  const tDiff = trend.fs == null ? null : trend.fs - 100;
  const tiles = [
    ['Field score', sum.fs == null ? '–' : `${anyProv ? '~' : ''}${sum.fs}`, sum.scored ? `${sum.scored} scored · 100 = normal` : 'nothing scored yet', true],
    ['Trend · 4 wk', trend.fs == null ? '–' : String(trend.fs), tDiff == null ? 'no scores yet' : Math.abs(tDiff) <= 2 ? 'at your normal' : tDiff > 0 ? `${tDiff} above normal` : `${-tDiff} below normal`],
    ['Sessions', `${sum.sessions}<small> / ${goalN}</small>`, `${sum.hours.toFixed(1)} h`],
    ['Load', sum.load.toLocaleString(), avg4 ? `${Math.round((sum.load / avg4) * 100)}% of 4-wk avg` : 'effort × minutes'],
  ];
  const current = state.weekOffset === 0;
  const list = [...sum.list].sort((a, b) => b.startMs - a.startMs);
  return `
  <span class="az" style="left:20px;top:10px">A</span>
  <h1 class="hl">${current ? 'This week' : `Week ${isoWeek(ws)}`}</h1>
  <div class="nav"><span class="lb ink">Wk ${isoWeek(ws)} · ${fmtRange(ws)} · ${sum.sessions} session${sum.sessions === 1 ? '' : 's'}</span>
    <span><button type="button" data-act="week-prev" aria-label="Previous week">[←]</button><button type="button" data-act="week-next" aria-label="Next week" ${current ? 'disabled' : ''}>[→]</button></span></div>
  <div class="tiles">${tiles.map(([l, v, n, on]) => `<div class="tile${on ? ' on' : ''}"><span class="lb">${l}</span><span class="v">${v}</span><span class="lb n">${n}</span></div>`).join('')}</div>
  ${mountainCard()}
  <div class="sec"><span class="lb ink">Field score · every session</span><span class="dl"></span><span class="lb">${scoredUntil(we).length}</span></div>
  ${distChart(we, sum.list)}
  <div class="lb legend">— all sessions · <span style="color:var(--amber)">|</span> this week · 100 = your normal</div>
  <div class="duo">
    <div class="cell"><div class="lb ink">12 wk burst</div>${burst(we)}</div>
    <div>
      <div class="cell"><div class="lb">Best</div>${sum.best ? `<div style="display:flex;align-items:baseline;gap:8px;margin-top:8px"><span style="font-size:28px;line-height:1"><span class="hi">${sum.best.provisional ? '~' : ''}${sum.best.fs}</span></span><span class="lb ink">${fmtDay(sum.best.w.startMs)}<br>${esc(sportById(sum.best.w.sport).name)}</span></div>` : '<div class="lb" style="margin-top:8px">—</div>'}</div>
      <div class="cell"><div class="lb" style="margin-bottom:6px">Mix · time</div>${mix(sum.bySport)}</div>
    </div>
  </div>
  <div class="sec"><span class="lb ink">${current ? 'Recent sessions' : 'Sessions'}</span><span class="dl"></span><span class="lb">Score</span></div>
  ${list.length ? `<div class="rows">${list.map(rowHtml).join('')}</div>` : `<div class="empty">No sessions ${current ? 'yet this week' : 'this week'}. Tap + LOG, or import from Garmin.</div>`}
  <div class="lb" style="margin-top:8px">[STR] strength · [HYP] hypertrophy · [END] endurance · [SPD] speed · [SPT] sport · [LFT] lift · ~ calibrating</div>
  <div class="foot"><span class="lb">Field notes · sheet 01</span><span style="font-size:15px">Z</span></div>`;
}

const scoredUntil = (endMs) => state.workouts.filter((w) => w.startMs < endMs && scores().get(w.id)?.fs != null);

function distChart(endMs, weekList) {
  const all = scoredUntil(endMs).map((w) => scores().get(w.id).fs);
  if (all.length < 3) return '<div class="empty">The curve appears after a few scored sessions.</div>';
  const X = (v) => 16 + ((v - 55) / 90) * 321;
  const kd = []; let mx = 0;
  for (let v = 55; v <= 145; v++) { const d = all.reduce((a, x) => a + Math.exp(-0.5 * ((v - x) / 5) ** 2), 0); kd.push([v, d]); mx = Math.max(mx, d); }
  const Y = (d) => 128 - (d / mx) * 100;
  const path = kd.map(([v, d], i) => `${i ? 'L' : 'M'}${X(v).toFixed(1)} ${Y(d).toFixed(1)}`).join(' ');
  let svg = `<svg viewBox="0 0 353 160" width="100%" role="img" aria-label="Field scores of ${all.length} sessions, with this week's sessions marked">
  <path d="${path}" fill="none" stroke="var(--ink)" stroke-width="1.3" stroke-linejoin="round"/>
  <line x1="8" y1="128" x2="345" y2="128" stroke="var(--ink)" stroke-width="1"/>
  <line x1="${X(100)}" y1="18" x2="${X(100)}" y2="128" stroke="var(--ink)" stroke-dasharray="2 4" stroke-opacity=".7"/>`;
  [55, 70, 85, 100, 115, 130, 145].forEach((v) => { svg += `<line x1="${X(v)}" y1="128" x2="${X(v)}" y2="132" stroke="var(--ink)"/><text x="${X(v)}" y="150" text-anchor="middle" font-size="11" fill="var(--muted)">${v}</text>`; });
  for (const w of weekList) {
    const s = scores().get(w.id);
    if (s?.fs == null) continue;
    const x = X(s.fs), d = kd[Math.round(s.fs - 55)][1];
    svg += `<line x1="${x.toFixed(1)}" y1="${Y(d).toFixed(1)}" x2="${x.toFixed(1)}" y2="128" stroke="var(--amber)" stroke-width="1.5"/>`;
  }
  return svg + '</svg>';
}

function burst(endMs) {
  const C = 87, R = 64, start = endMs - 84 * DAY;
  const spokes = state.workouts.filter((w) => w.startMs >= start && w.startMs < endMs && scores().get(w.id)?.fs != null);
  const thisWk = endMs - 7 * DAY;
  const len = (fs) => (Math.max(0, fs - 55) / 90) * R;
  let svg = `<svg viewBox="0 0 174 174" width="174" height="174" role="img" aria-label="${spokes.length} scored sessions over 12 weeks as spokes; the dashed ring is your normal, 100">`;
  svg += `<circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="var(--ink)" stroke-opacity=".55"/><circle cx="${C}" cy="${C}" r="${len(100)}" fill="none" stroke="var(--ink)" stroke-opacity=".6" stroke-dasharray="2 3"/>`;
  for (const w of spokes) {
    const fs = scores().get(w.id).fs, cur = w.startMs >= thisWk;
    const a = -Math.PI / 2 + ((w.startMs - start) / (84 * DAY)) * 2 * Math.PI, l = len(fs);
    const x = C + Math.cos(a) * l, y = C + Math.sin(a) * l;
    svg += cur
      ? `<line x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--amber)" stroke-width="1.4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.9" fill="var(--amber)"/>`
      : `<line x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--ink)" stroke-width=".8" stroke-opacity=".6"/>`;
  }
  [0, 3, 6, 9].forEach((k) => {
    const a = -Math.PI / 2 + (k / 12) * 2 * Math.PI, x = C + Math.cos(a) * (R + 13), y = C + Math.sin(a) * (R + 13) + 4;
    svg += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="10.5" fill="var(--muted)">W${isoWeek(start + k * 7 * DAY)}</text>`;
  });
  return svg + `<text x="${C + 3}" y="${C - len(100) - 3}" font-size="9" fill="var(--muted)">100</text><circle cx="${C}" cy="${C}" r="2" fill="var(--ink)"/></svg>`;
}

function mix(bySport) {
  const e = Object.entries(bySport).sort((a, b) => b[1] - a[1]);
  if (!e.length) return '<div class="lb">—</div>';
  const top = e[0][1];
  return e.slice(0, 5).map(([sp, m]) => `<div class="mx"><span>${esc(sportById(sp).name.toLowerCase())}</span><span>${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}</span><i style="width:${Math.max(4, Math.round((m / top) * 100))}%"></i></div>`).join('');
}

function rowHtml(w, withDate = false) {
  const s = scores().get(w.id) || {};
  const day = fmtDay(w.startMs) + (withDate ? ` ${new Date(w.startMs).getDate()}` : '');
  return `<button type="button" class="row" data-act="open" data-id="${esc(w.id)}"><span class="tag">[${tagOf(s)}]</span><span class="ttl"><span class="lb">${day} ·${esc(sportById(w.sport).name.toLowerCase())}</span>${esc(titleOf(w))}</span><span class="ld"></span><span class="sc">${scoreHtml(s)}</span></button>`;
}

// ------------------------------------------------------------ goals
const goalSeed = (g) => [...String(g.id || g.name)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 9973 + 1;
const CAMPS = [[0, 'Base camp'], [0.25, 'Camp I'], [0.5, 'Camp II'], [0.75, 'Camp III'], [1, 'Summit']];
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
    return { progress, at: (f) => fmtW(g.startKg + f * span), now: fmtW(cur), nowLabel: 'Best est. 1RM · 60 days', start: fmtW(g.startKg), target: fmtW(g.targetKg) };
  }
  const st = goalStatus(g, state.workouts);
  return {
    progress: st.progress, st,
    at: (f) => fmtRace(raceTime(g.distanceM, st.startV + f * (st.goalV - st.startV))),
    now: fmtRace(st.predictedSec), nowLabel: 'Predicted now', start: fmtRace(g.startSec), target: fmtRace(g.targetSec),
  };
}
const campOpts = (p) => CAMPS.slice(1, 4).map(([f, name]) => ({ f, name, reached: p >= f }));
const checklist = (p) => CAMPS.map(([f], i) => (p >= f ? '[x]' : CAMPS.findIndex(([ff]) => p < ff) === i ? '[&gt;]' : '[ ]')).join('');
const nextCamp = (p) => CAMPS.find(([f]) => p < f);

function mountainCard() {
  const g = state.goals[Math.min(state.goalIdx, state.goals.length - 1)];
  if (!g) return `<a class="climb" href="#/goals"><canvas data-mtn='${JSON.stringify({ width: 132, height: 100, progress: 0, seed: 5, camps: [] })}' aria-hidden="true"></canvas><span class="climb-txt"><span class="lb">On the mountain</span><span class="t">No goal yet</span><span>Set a summit: a race time or a lift.</span><span class="lb" style="margin-top:auto">Set a goal →</span></span></a>`;
  const gi = goalInfo(g), p = gi.progress, nc = nextCamp(p);
  const opts = { width: 132, height: 100, progress: p, seed: goalSeed(g), camps: campOpts(p) };
  return `<a class="climb" href="#/goals" aria-label="Open goals: ${esc(g.name)}, ${Math.round(p * 100)} percent"><canvas data-mtn='${JSON.stringify(opts)}' aria-hidden="true"></canvas><span class="climb-txt">
    <span class="lb">On the mountain</span><span class="t">${esc(g.name)}</span><span>${checklist(p)}</span>
    <span>${nc ? `<span class="hi">${nc[1]}</span> · ${esc(gi.at(nc[0]))}` : '<span class="hi">Summit reached</span>'}</span>
    <span>Now ${esc(gi.now)} · ${Math.round(p * 100)}%</span><span class="lb" style="margin-top:auto">Open goals →</span></span></a>`;
}

function goalsView() {
  const gs = state.goals;
  const head = `<span class="az" style="left:20px;top:10px">A</span><h1 class="hl">Goals</h1>`;
  if (!gs.length) return `${head}<div class="nav"><span class="lb ink">Base camp → summit</span></div>
    <div class="empty" style="margin-top:20px">Set a summit, a race time or a lift, and every session is placed on the way up.</div>
    <div class="btns"><button class="btn btn-solid" type="button" data-act="goal-new">+ New goal</button></div>`;
  const i = Math.min(state.goalIdx, gs.length - 1), g = gs[i];
  const gi = goalInfo(g), p = gi.progress, nc = nextCamp(p);
  const w = Math.min(480, Math.max(280, ($('#view')?.clientWidth || 393) - 40));
  const opts = { width: w, height: Math.round(w * 0.78), progress: p, seed: goalSeed(g), camps: campOpts(p), labels: true };
  const daysLeft = g.targetDateMs ? Math.ceil((g.targetDateMs - Date.now()) / DAY) : null;
  let extra = '';
  if (g.kind !== 'lift') {
    extra = `<div class="sec"><span class="lb ink">Training paces</span><span class="dl"></span><span class="lb">now → summit</span></div>
    <table class="paces"><tr><th class="lb">Zone</th><th class="lb">Now</th><th class="lb">Summit</th></tr>${gi.st.paces.map((z) => `<tr><td>${esc(z.zone.name)}</td><td>${fmtClock(z.now * perUnit() / 1000)}</td><td>${fmtClock(z.goal * perUnit() / 1000)}</td></tr>`).join('')}</table>
    <div class="lb" style="margin-top:6px">Per ${distUnit()} · from your best run in the last 60 days</div>`;
  } else {
    const hist = state.workouts.filter((x) => (x.exercises || []).some((e) => normName(e.name) === normName(g.exercise))).sort((a, b) => b.startMs - a.startMs).slice(0, 6);
    extra = `<div class="sec"><span class="lb ink">Recent ${esc(g.exercise)}</span><span class="dl"></span><span class="lb">est. 1RM</span></div>
    ${hist.length ? `<div class="rows">${hist.map((x) => { const ex = x.exercises.find((e) => normName(e.name) === normName(g.exercise)); const b = Math.max(0, ...ex.sets.filter((s) => s.kg > 0 && s.reps > 0).map((s) => e1rm(s.kg, s.reps, s.rir))); return `<button type="button" class="row" data-act="open" data-id="${esc(x.id)}"><span class="tag">[STR]</span><span class="ttl"><span class="lb">${fmtShort(x.startMs)}</span>${esc(titleOf(x))}</span><span class="ld"></span><span class="sc">${b ? fmtW(b) : '—'}</span></button>`; }).join('')}</div>` : '<div class="empty">No sessions with this exercise yet.</div>'}`;
  }
  return `${head}
  <div class="nav"><span class="lb ink">${g.kind === 'lift' ? 'Lift' : 'Race'} · ${daysLeft != null ? `${daysLeft > 0 ? `${daysLeft} days left` : 'target date passed'}` : 'no date'}</span><span><button type="button" data-act="goal-edit" data-id="${esc(g.id)}">[edit]</button></span></div>
  ${gs.length > 1 ? `<div class="goal-tabs">${gs.map((x, k) => `<button type="button" class="chip" data-act="goal-pick" data-idx="${k}" aria-pressed="${k === i}">${esc(x.name)}</button>`).join('')}</div>` : ''}
  <div class="mtn-wrap"><canvas data-mtn='${JSON.stringify(opts)}' role="img" aria-label="${esc(g.name)}: ${Math.round(p * 100)} percent of the way up"></canvas></div>
  <h2 style="font-weight:400;font-size:28px;margin:16px 0 4px">${esc(g.name)}</h2>
  <div style="font-size:15px">${checklist(p)} · ${Math.round(p * 100)}%</div>
  <div class="camps" style="margin-top:12px">${CAMPS.map(([f, name]) => { const done = p >= f && f > 0, next = nc && nc[0] === f; return `<div class="camp${done ? ' done' : ''}${next ? ' next' : ''}"><span>${f === 0 ? '[x]' : done ? '[x]' : next ? '[&gt;]' : '[ ]'}</span><span class="nm">${name}</span><span>${esc(f === 0 ? gi.start : f === 1 ? gi.target : gi.at(f))}</span></div>`; }).join('')}</div>
  <div class="kv"><div><span class="lb">Base camp</span>${esc(gi.start)}</div><div><span class="lb">${esc(gi.nowLabel)}</span>${esc(gi.now)}</div><div><span class="lb">Summit</span>${esc(gi.target)}</div></div>
  ${extra}
  <div class="btns"><button class="btn" type="button" data-act="goal-new">+ New goal</button></div>
  <div class="foot"><span class="lb">Field notes · sheet 03</span><span style="font-size:15px">Z</span></div>`;
}

function goalSheet(existing) {
  const g = existing || { kind: 'run', distanceM: 1609.344 };
  const lift = g.kind === 'lift';
  const exNames = exerciseNames();
  openSheet(`
  <div class="sheet-top"><span class="lb ink">${existing ? 'Edit goal' : 'New goal'}</span><button type="button" class="x" data-act="close" aria-label="Close">[x]</button></div>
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
    <div class="btns" style="margin-top:0"><button class="btn btn-solid" type="submit">Save goal</button>${existing ? `<button class="btn btn-quiet" type="button" data-act="goal-delete" data-id="${esc(existing.id)}">Delete</button>` : ''}</div>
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

// ------------------------------------------------------------ sessions
function sessionsView() {
  const sc = scores();
  const sports = [...new Set(state.workouts.map((w) => w.sport))];
  const list = state.workouts.filter((w) => state.filter === 'all' || w.sport === state.filter).sort((a, b) => b.startMs - a.startMs);
  const months = new Map();
  for (const w of list) { const d = new Date(w.startMs), k = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); if (!months.has(k)) months.set(k, []); months.get(k).push(w); }
  const keys = [...months.keys()];
  const shown = keys.slice(0, state.showMonths);
  const thisYear = new Date().getFullYear();
  const monthName = (k) => { const d = new Date(k); return d.toLocaleDateString(undefined, d.getFullYear() === thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' }); };
  return `<span class="az" style="left:20px;top:10px">A</span><h1 class="hl">Sessions</h1>
  <div class="nav"><span class="lb ink">${list.length} logged · every one scored against its own kind</span></div>
  <div class="chips">${[['all', 'All'], ...sports.map((s) => [s, sportById(s).name])].map(([k, n]) => `<button type="button" class="chip" data-act="filter" data-k="${k}" aria-pressed="${state.filter === k}">${esc(n)}</button>`).join('')}</div>
  ${list.length ? shown.map((k) => {
    const ms = months.get(k), fs = ms.map((w) => sc.get(w.id)?.fs).filter((v) => v != null);
    return `<div class="wkhead"><span class="lb ink">${esc(monthName(k))} · ${ms.length} session${ms.length === 1 ? '' : 's'}</span><span class="lb">${fs.length ? `avg ${Math.round(fs.reduce((a, b) => a + b, 0) / fs.length)}` : ''}</span></div><div class="rows">${ms.map((w) => rowHtml(w, true)).join('')}</div>`;
  }).join('') : '<div class="empty" style="margin-top:20px">Nothing logged yet. Tap + LOG, or import from Garmin in the menu.</div>'}
  ${keys.length > shown.length ? `<div class="btns"><button class="btn" type="button" data-act="more">Show older months</button></div>` : ''}
  <div class="foot"><span class="lb">Field notes · sheet 02</span><span style="font-size:15px">Z</span></div>`;
}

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
  else if (s.fs == null) scoreBlock = `<div class="big prov">—</div><p class="why">${esc(s.why || 'Not scored yet.')}</p>`;
  else {
    const b = s.base || {};
    const explain = s.mode === 'lift'
      ? (s.provisional ? `Calibrating: ${b.n || 0} of ${MIN_N} earlier lift sessions. Until then this is the hard-set-weighted average of your exercises.` : `Your exercises averaged together, then compared with your ${b.n} earlier lift sessions.`)
      : s.provisional ? `Calibrating: ${b.n} of ${MIN_N} earlier ${groupName(s.group)}. Provisional: compared with all your ${groupName(s.group)} so far.`
        : `Compared with your ${b.n} earlier ${groupName(s.group)}, recent ones counting most.`;
    scoreBlock = `<div class="big">${scoreHtml(s)}</div><div class="lb ink">${esc(MODES[s.mode]?.name || '')} · 100 = your normal</div>
      ${s.label ? `<p class="why" style="color:var(--ink)">${esc(s.label)}</p>` : ''}<p class="why">${explain}</p>`;
  }
  const exTable = s.exercises?.length ? `<div class="sec"><span class="lb ink">Exercises</span><span class="dl"></span><span class="lb">Score</span></div>
    <table class="extable"><tbody>${s.exercises.map((e) => {
      const ex = (w.exercises || []).find((x) => x.name.trim() === e.name) || { sets: [] };
      const top = ex.sets.filter((x) => x.reps > 0).sort((a, b) => (b.kg || 0) - (a.kg || 0))[0];
      const desc = e.mode === 'strength' ? (e.kgRaw ? `est. 1RM ${fmtW(e.raw)}` : `${Math.round(e.raw)} reps`) : e.kgRaw ? `${fmtW(e.raw)} hard volume` : `${Math.round(e.raw)} hard reps`;
      return `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">acc</span>' : ''}<div class="lb">${MODES[e.mode].tag} · ${e.sets} sets${top ? ` · top ${top.kg ? fmtW(top.kg) : 'bw'} × ${top.reps}` : ''}</div><div class="lb">${esc(desc)}</div></td><td>${e.fs == null ? '—' : `${e.live ? '' : '~'}${e.fs}`}</td></tr>`;
    }).join('')}</tbody></table>
    ${s.top ? `<p class="why">Standout: ${esc(s.top.name)} ${s.top.live ? '' : '~'}${s.top.fs}. Accessories are shown but not counted.</p>` : ''}` : '';
  const intent = intentionOf(w.sport, w.intention);
  const stats = [
    intent ? ['Intention', `${intent.name} · ${pillarById(intent.pillar).name}`] : null,
    ['Time', fmtDuration(w.durationSec)],
    w.movingSec ? ['Moving', fmtDuration(w.movingSec)] : null,
    w.distanceM ? ['Distance', fmtDist(w.distanceM, w.sport)] : null,
    fmtPace(w) && sp.kind !== 'sport' ? ['Pace', fmtPace(w)] : null,
    w.repM ? ['Best rep', `${w.repM} m · ${w.repSec}s`] : null,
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
  <div class="sheet-top"><span class="lb ink">${esc(sp.name)} · ${fmtDate(w.startMs)} · ${fmtTime(w.startMs)}</span><button type="button" class="x" data-act="close" aria-label="Close">[x]</button></div>
  <h2 style="font-weight:400;font-size:24px;margin:12px 0 0">${esc(titleOf(w))}</h2>
  ${scoreBlock}
  ${exTable}
  <div class="kv">${stats.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${w.notes ? `<p class="note">${esc(w.notes)}</p>` : ''}
  ${w.source === 'garmin' ? '<p class="lb" style="margin-top:14px">Imported from Garmin</p>' : ''}
  <div class="btns"><button class="btn" type="button" data-act="edit" data-id="${esc(w.id)}">Edit</button><button class="btn btn-quiet" type="button" data-act="delete" data-id="${esc(w.id)}">Delete</button></div>`, titleOf(w));
}

// ------------------------------------------------------------ log form
const ISOLATION = /(curl|raise|extension|fly|flye|calf|shrug|pushdown|push-down|kickback|crunch|face pull|pec deck|abductor|adductor|wrist)/i;
function exerciseNames() {
  const seen = new Map();
  for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) { const n = e.name.trim(); if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n); }
  return [...seen.values()];
}
function accDefault(name) {
  const n = normName(name);
  if (!n) return false;
  for (const w of [...state.workouts].sort((a, b) => b.startMs - a.startMs)) for (const e of w.exercises || []) if (normName(e.name) === n) return !!e.acc;
  return ISOLATION.test(n);
}

function draftFrom(w) {
  const d = w ? JSON.parse(JSON.stringify(w)) : { sport: state.workouts[0]?.sport || 'run', startMs: Date.now() - 3600000, recovery: false };
  d.exercises = (d.exercises || []).map((e) => ({ ...e, accTouched: true, sets: e.sets.map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: s.reps ?? '', rir: s.rir ?? '' })) }));
  return d;
}

function formSheet(existing, preset) {
  state.form = preset || draftFrom(existing);
  state.form.existingId = existing?.id || null;
  openSheet(`<div class="sheet-top"><span class="lb ink">${existing ? 'Edit session' : 'Log a session'}</span><button type="button" class="x" data-act="close" aria-label="Close">[x]</button></div>
    <form class="form" id="wForm" novalidate><div id="wBody"></div><p class="err" id="wErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn btn-solid" type="submit">Save</button><button class="btn btn-quiet" type="button" data-act="close">Cancel</button></div></form>`, existing ? 'Edit session' : 'Log a session');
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
    body += `<fieldset><legend class="lb ink">From your routine</legend><div class="chips" style="margin-top:2px">${list.map((t) => `<button type="button" class="chip" data-act="tpl-fill" data-tpl="${esc(t.id)}" aria-pressed="${t.id === d.templateId}">${esc(t.name)}${(t.days || []).includes(dow) ? ' · today' : ''}</button>`).join('')}</div></fieldset>`;
  }
  if (tpl) body += `<p class="note" style="margin:0">${esc(tpl.name)}: targets filled in. Change what was different.${tpl.repSec ? ` Aim ${tpl.repSec} s per ${tpl.repM} m rep.` : ''}${tpl.target ? `\n${esc(tpl.target)}` : ''}</p>`;
  body += `
  <div class="grid2"><div class="field"><label class="lb" for="fSport">Sport</label><select id="fSport" data-k="sport">${SPORTS.map((s) => `<option value="${s.id}" ${s.id === d.sport ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
  <div class="field"><label class="lb" for="fTitle">Title</label><input id="fTitle" data-k="title" value="${esc(d.title || '')}" placeholder="${esc(sp.name)}"></div></div>
  <div class="field"><label class="lb" for="fInt">Intention: what was it for?</label><select id="fInt" data-k="intention"><option value="" ${!d.intention ? 'selected' : ''}>Not set</option>${intentionsFor(d.sport).map((i) => `<option value="${i.id}" ${i.id === d.intention ? 'selected' : ''}>${i.name} · ${pillarById(i.pillar).name}</option>`).join('')}</select></div>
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
    if (speed) body += `<fieldset><legend class="lb ink">Best rep (this is what speed is scored on)</legend><div class="grid2"><div class="field"><label class="lb" for="fRepM">Distance (m)</label><input id="fRepM" data-k="repM" inputmode="numeric" placeholder="200" value="${d.repM ?? ''}"></div>
      <div class="field"><label class="lb" for="fRepS">Time (seconds)</label><input id="fRepS" data-k="repSec" inputmode="decimal" placeholder="26.4" value="${d.repSec ?? ''}"></div></div><span class="hint">Always enter the same rep distance to compare like with like.</span></fieldset>`;
  }

  if (sp.kind === 'lift') {
    const exs = d.exercises.length ? d.exercises : (d.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    body += `<fieldset><legend class="lb ink">Exercises · weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top"><input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">✕</button></div>
      <div class="sethead"><span>#</span><span>${wUnit()}</span><span>reps</span><span>RIR</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow"><span class="k">${j + 1}</span>
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="numeric" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">
        <input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">✕</button></div>`).join('')}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button></div></fieldset>
      <fieldset id="accBox"></fieldset>
      <datalist id="exNames">${exerciseNames().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }

  if (sp.outcome === 'games') body += `<div class="grid2"><div class="field"><label class="lb" for="fWon">Games won</label><input id="fWon" data-k="won" inputmode="numeric" value="${d.games?.won ?? ''}"></div><div class="field"><label class="lb" for="fLost">Games lost</label><input id="fLost" data-k="lost" inputmode="numeric" value="${d.games?.lost ?? ''}"></div></div>`;
  if (sp.outcome === 'golf') body += `<div class="grid3"><div class="field"><label class="lb" for="fScore">Score</label><input id="fScore" data-k="gScore" inputmode="numeric" value="${d.golf?.score ?? ''}"></div><div class="field"><label class="lb" for="fRating">Course rating</label><input id="fRating" data-k="gRating" inputmode="decimal" value="${d.golf?.rating ?? ''}"></div><div class="field"><label class="lb" for="fSlope">Slope</label><input id="fSlope" data-k="gSlope" inputmode="numeric" value="${d.golf?.slope ?? ''}"></div></div><span class="hint">Rating and slope are on the scorecard; they make different courses comparable.</span>`;
  if (sp.outcome === 'rating' || (sp.kind === 'sport' && sp.outcome !== 'golf')) body += `<fieldset><legend class="lb ink">How well did you play? ${sp.outcome === 'games' ? '(optional if you have games)' : ''}</legend><div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-act="perf" data-n="${n}" aria-pressed="${d.perf === n}">${n}</button>`).join('')}</div></fieldset>`;

  body += `<fieldset><legend class="lb ink">Effort: how hard was it? (for load, optional)</legend><div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-act="rpe" data-n="${n}" aria-pressed="${d.rpe === n}">${n}</button>`).join('')}</div></fieldset>
  <label class="toggle"><input type="checkbox" data-k="recovery" ${d.recovery ? 'checked' : ''}><span>Recovery session<br><span class="hint">Counts toward load, but isn’t scored and stays out of your baselines.</span></span></label>
  <div class="field"><label class="lb" for="fNotes">Notes</label><textarea id="fNotes" data-k="notes">${esc(d.notes || '')}</textarea></div>`;
  $('#wBody').innerHTML = body;
  renderAcc();
}

function renderAcc() {
  const box = $('#accBox');
  if (!box) return;
  const named = state.form.exercises.map((e, i) => [e, i]).filter(([e]) => e.name.trim());
  box.innerHTML = named.length ? `<legend class="lb ink">Which were accessories? (not counted in the session score)</legend>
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
    if (it) d.recovery = it.pillar === 'recovery' || !!sp.recovery;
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
    closeSheet(); toast(d.existingId ? 'Session updated' : 'Session logged');
    invalidate(); setTimeout(() => detailSheet(id), 60);
  } catch (ex) { console.error(ex); err.textContent = "Couldn't save. Try again."; }
}

// ------------------------------------------------------------ import
function importSheet() {
  state.imp = null;
  const hasSamples = state.workouts.some((w) => w.source === 'sample');
  openSheet(`<div class="sheet-top"><span class="lb ink">Import from Garmin</span><button type="button" class="x" data-act="close" aria-label="Close">[x]</button></div>
  <ol class="stub" style="padding-left:20px"><li>On connect.garmin.com open Activities → All Activities.</li><li>Click <b>Export CSV</b> (top right).</li><li>Choose that file here.</li></ol>
  <form class="form" id="impForm">
    <div class="field"><label class="lb" for="impFile">Activities CSV</label><input id="impFile" type="file" accept=".csv,text/csv"></div>
    <div class="field"><label class="lb" for="impUnit">Distances in the file are in</label><select id="impUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>Kilometres</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>Miles</option></select><span class="hint">Match your Garmin Connect unit setting.</span></div>
    ${store.isDemo && hasSamples ? '<label class="toggle"><input type="checkbox" id="impClear" checked><span>Remove the sample sessions and goals<br><span class="hint">So your scores compare you with you, not with demo data.</span></span></label>' : ''}
    <div id="impPreview" class="why"></div>
    <p class="err" id="impErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn btn-solid" type="submit" id="impGo" disabled>Import</button></div>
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
      location.hash = '#/sessions';
    } catch (ex) { console.error(ex); $('#impErr').textContent = "Couldn't import. Try again."; $('#impGo').disabled = false; }
  });
}

// ------------------------------------------------------------ routine
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayStart = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const sortedTemplates = () => [...state.templates].sort((a, b) => (Math.min(7, ...(a.days || [])) - Math.min(7, ...(b.days || []))) || (a.createdMs || 0) - (b.createdMs || 0));
const daysText = (days) => (days?.length ? (days.length === 7 ? 'Every day' : days.map((d) => DAYS[d]).join(' · ')) : 'Not on the week');
const intentText = (t) => intentionOf(t.sport, t.intention)?.name || sportById(t.sport).name;

// One line of what a template asks for: "6 × 200 m · aim 27 s", "4 exercises · 13 sets", "10.00 km · 60 min".
function specText(t) {
  const sp = sportById(t.sport), bits = [];
  if (sp.kind === 'lift' && t.exercises?.length) {
    const counted = t.exercises.filter((e) => !e.acc);
    bits.push(`${t.exercises.length} exercise${t.exercises.length === 1 ? '' : 's'}`, `${counted.reduce((a, e) => a + e.sets.length, 0)} sets`);
  }
  if (t.repM && t.repCount) bits.push(`${t.repCount} × ${t.repM} m${t.repSec ? ` · aim ${t.repSec} s` : ''}`);
  else if (t.repM) bits.push(`${t.repM} m reps${t.repSec ? ` · aim ${t.repSec} s` : ''}`);
  else if (t.distanceM) bits.push(fmtDist(t.distanceM, t.sport));
  if (t.durationMin) bits.push(`${t.durationMin} min`);
  return bits.join(' · ');
}
const setText = (s) => `${s.kg ? fmtW(s.kg) : 'bw'} × ${s.reps}${s.rir != null && s.rir !== '' ? ` · RIR ${s.rir}` : ''}`;

function routineView() {
  const now = Date.now(), today = dayStart(now);
  const ws = addDays(weekStart(now), 7 * state.routineOffset);
  const current = state.routineOffset === 0;
  const head = `<span class="az" style="left:20px;top:10px">A</span><h1 class="hl">Routine</h1>`;
  if (!state.templates.length) return `${head}<div class="nav"><span class="lb ink">Your week, planned</span></div>
    <div class="empty" style="margin-top:20px">Write your regular workouts once, with their targets, and place them on the week. Logging one fills in the form for you, and the week ticks itself off as sessions arrive.</div>
    <div class="btns"><button class="btn btn-solid" type="button" data-act="tpl-new">+ New workout</button></div>
    <div class="foot"><span class="lb">Field notes · sheet 04</span><span style="font-size:15px">Z</span></div>`;

  const days = matchWeek(state.templates, state.workouts, ws);
  const planned = days.reduce((a, d) => a + d.planned.length, 0);
  const done = days.reduce((a, d) => a + d.planned.filter((p) => p.w).length, 0);
  const rows = [];
  for (const [i, d] of days.entries()) {
    const isToday = d.dayMs === today, past = d.dayMs < today, future = d.dayMs > today;
    const label = `${DAYS[i]} ${new Date(d.dayMs).getDate()}`;
    const dayLb = isToday ? `<span class="hi">Today</span>` : label;
    for (const { t, w } of d.planned) {
      const s = w ? scores().get(w.id) || {} : null;
      const tag = w ? '[x]' : isToday ? '[&gt;]' : '[ ]';
      const right = w ? scoreHtml(s) : future ? '' : '<small>log</small>';
      rows.push(`<button type="button" class="row plan${w ? ' done' : ''}${past && !w ? ' missed' : ''}" data-act="plan-open" data-tpl="${esc(t.id)}" data-day="${d.dayMs}"${w ? ` data-id="${esc(w.id)}"` : ''}>
        <span class="tag">${tag}</span><span class="ttl"><span class="lb">${dayLb} · ${esc(intentText(t))}</span>${esc(t.name)}</span><span class="ld"></span><span class="sc">${right}</span></button>`);
    }
    for (const w of d.extra) {
      rows.push(`<button type="button" class="row extra" data-act="open" data-id="${esc(w.id)}"><span class="tag">[+]</span><span class="ttl"><span class="lb">${dayLb} · not planned · ${esc(sportById(w.sport).name.toLowerCase())}</span>${esc(titleOf(w))}</span><span class="ld"></span><span class="sc">${scoreHtml(scores().get(w.id) || {})}</span></button>`);
    }
    if (!d.planned.length && !d.extra.length) rows.push(`<div class="row rest"><span class="tag">[–]</span><span class="ttl"><span class="lb">${dayLb} · Recovery</span>Rest. Part of the work.</span><span class="ld"></span><span class="sc"></span></div>`);
  }
  const bal = balanceOf(days, scores(), now);
  const max = Math.max(1, ...PILLARS.map((p) => Math.max(bal.plan[p.id], bal.done[p.id])));
  const over = PILLARS.filter((p) => bal.done[p.id] >= bal.plan[p.id] + 2 && p.id !== 'recovery');
  const weekOver = addDays(ws, 7) <= now;
  const short = PILLARS.filter((p) => bal.done[p.id] < bal.plan[p.id]);
  const verdict = over.length ? `More ${over.map((p) => p.name).join(' and ')} than planned. Hold.`
    : !short.length ? 'In proportion.'
    : weekOver ? `${short.map((p) => p.name).join(' and ')} came up short. The mountain will be there.`
    : 'On course.';
  const tpls = sortedTemplates();
  return `${head}
  <div class="nav"><span class="lb ink">Wk ${isoWeek(ws)} · ${fmtRange(ws)} · ${done} of ${planned} done</span>
    <span><button type="button" data-act="routine-prev" aria-label="Previous week">[←]</button><button type="button" data-act="routine-next" aria-label="Next week" ${current ? 'disabled' : ''}>[→]</button></span></div>
  <div class="sec"><span class="lb ink">${current ? 'This week' : 'That week'}</span><span class="dl"></span><span class="lb">Score</span></div>
  <div class="rows">${rows.join('')}</div>
  <div class="sec"><span class="lb ink">Pillars · planned and done</span><span class="dl"></span><span class="lb">Sessions</span></div>
  <div class="bal">${PILLARS.map((p) => `<div class="bal-row"><span>${p.name}</span><span class="bal-track" role="img" aria-label="${p.name}: ${bal.done[p.id]} done of ${bal.plan[p.id]} planned"><i class="bal-plan" style="width:${(bal.plan[p.id] / max) * 100}%"></i>${bal.done[p.id] ? `<i class="bal-done" style="width:${(bal.done[p.id] / max) * 100}%"></i>` : ''}</span><span class="bal-n">${bal.done[p.id]}<small> / ${bal.plan[p.id]}</small></span></div>`).join('')}</div>
  <p class="why" style="color:var(--ink)">${verdict}</p>
  <div class="lb legend">— planned · <span style="color:var(--amber)">—•</span> done · a day of rest counts as one Recovery</div>
  <div class="sec"><span class="lb ink">Workouts</span><span class="dl"></span><span class="lb">${tpls.length}</span></div>
  <div class="rows">${tpls.map((t) => `<button type="button" class="row" data-act="tpl-open" data-tpl="${esc(t.id)}"><span class="tag">[${pillarById(pillarOfTemplate(t))?.tag || '···'}]</span><span class="ttl"><span class="lb">${esc(daysText(t.days))} · ${esc(intentText(t))}</span>${esc(t.name)}</span><span class="ld"></span><span class="sc"><small>open</small></span></button>`).join('')}</div>
  <div class="lb" style="margin-top:8px">[STR] strength · [END] endurance · [SPD] speed · [SKL] skill · [REC] recovery</div>
  <div class="btns"><button class="btn" type="button" data-act="tpl-new">+ New workout</button></div>
  <div class="foot"><span class="lb">Field notes · sheet 04</span><span style="font-size:15px">Z</span></div>`;
}

// A log-form draft filled from a template. dayMs: the planned day it's being logged for.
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
  d.recovery = it?.pillar === 'recovery' || !!sp.recovery;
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
  const sp = sportById(t.sport), p = pillarById(pillarOfTemplate(t));
  const ex = sp.kind === 'lift' && t.exercises?.length ? `<div class="sec"><span class="lb ink">Exercises</span><span class="dl"></span><span class="lb">Sets</span></div>
    <table class="extable"><tbody>${t.exercises.map((e) => `<tr class="${e.acc ? 'acc' : ''}"><td>${esc(e.name)}${e.acc ? ' <span class="lb">acc</span>' : ''}${e.sets.map((s) => `<div class="lb">${esc(setText(s))}</div>`).join('')}</td><td>${e.sets.length}</td></tr>`).join('')}</tbody></table>` : '';
  const stats = [
    ['Sport', sp.name], ['Intention', intentText(t)], ['Pillar', p?.name || '–'],
    ['Days', daysText(t.days)], t.durationMin ? ['Time', `${t.durationMin} min`] : null,
    t.distanceM ? ['Distance', fmtDist(t.distanceM, t.sport)] : null,
    t.repM ? ['Reps', `${t.repCount ? `${t.repCount} × ` : ''}${t.repM} m`] : null,
    t.repSec ? ['Aim per rep', `${t.repSec} s`] : null,
  ].filter(Boolean);
  openSheet(`
  <div class="sheet-top"><span class="lb ink">Routine · ${esc(sp.name)}</span><button type="button" class="x" data-act="close" aria-label="Close">[x]</button></div>
  <h2 style="font-weight:400;font-size:24px;margin:12px 0 0">${esc(t.name)}</h2>
  <div class="kv">${stats.map(([k, v]) => `<div><span class="lb">${k}</span>${esc(v)}</div>`).join('')}</div>
  ${t.target ? `<p class="note">${esc(t.target)}</p>` : ''}
  ${ex}
  <div class="btns"><button class="btn btn-solid" type="button" data-act="tpl-log" data-tpl="${esc(t.id)}">Log this</button><button class="btn" type="button" data-act="tpl-edit" data-tpl="${esc(t.id)}">Edit</button><button class="btn btn-quiet" type="button" data-act="tpl-delete" data-tpl="${esc(t.id)}">Delete</button></div>`, t.name);
}

// Template editor. Weights in the draft are in display units, like the log form.
function tplEditSheet(existing) {
  const t = existing ? JSON.parse(JSON.stringify(existing)) : { sport: 'lift', intention: 'max', days: [], exercises: [] };
  t.exercises = (t.exercises || []).map((e) => ({ ...e, accSet: true, sets: e.sets.map((s) => ({ kg: s.kg ? Math.round(kgTo(s.kg) * 10) / 10 : s.kg === 0 ? 0 : '', reps: s.reps ?? '', rir: s.rir ?? '' })) }));
  state.tpl = t;
  openSheet(`<div class="sheet-top"><span class="lb ink">${existing ? 'Edit workout' : 'New workout'}</span><button type="button" class="x" data-act="close" aria-label="Close">[x]</button></div>
    <form class="form" id="tForm" novalidate><div id="tBody"></div><p class="err" id="tErr" role="alert"></p>
    <div class="btns" style="margin-top:0"><button class="btn btn-solid" type="submit">Save workout</button><button class="btn btn-quiet" type="button" data-act="close">Cancel</button></div></form>`, existing ? 'Edit workout' : 'New workout');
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
  <div class="field"><label class="lb" for="tInt">Intention</label><select id="tInt" data-k="intention">${intentionsFor(t.sport).map((i) => `<option value="${i.id}" ${i.id === t.intention ? 'selected' : ''}>${i.name}</option>`).join('')}</select><span class="hint">Feeds ${esc(pillarById(it?.pillar)?.name || '–')}</span></div></div>
  <fieldset><legend class="lb ink">Days · leave all off to keep it in the library only</legend><div class="scale days">${DAYS.map((n, i) => `<button type="button" data-act="tday" data-n="${i}" aria-pressed="${(t.days || []).includes(i)}">${n}</button>`).join('')}</div></fieldset>
  <div class="field"><label class="lb" for="tDur">Planned time (minutes)</label><input id="tDur" data-k="durationMin" inputmode="numeric" value="${t.durationMin ?? ''}" placeholder="60"></div>`;
  if (sp.kind === 'cardio' && !speed) body += `<div class="field"><label class="lb" for="tDist">Distance (${dUnit}, optional)</label><input id="tDist" data-k="dist" inputmode="decimal" value="${distVal}"></div>`;
  if (speed) body += `<fieldset><legend class="lb ink">Reps</legend><div class="grid3"><div class="field"><label class="lb" for="tRepN">How many</label><input id="tRepN" data-k="repCount" inputmode="numeric" placeholder="6" value="${t.repCount ?? ''}"></div>
    <div class="field"><label class="lb" for="tRepM">Distance (m)</label><input id="tRepM" data-k="repM" inputmode="numeric" placeholder="200" value="${t.repM ?? ''}"></div>
    <div class="field"><label class="lb" for="tRepS">Aim (s)</label><input id="tRepS" data-k="repSec" inputmode="decimal" placeholder="27" value="${t.repSec ?? ''}"></div></div></fieldset>`;
  if (sp.kind === 'lift') {
    const exs = t.exercises.length ? t.exercises : (t.exercises = [{ name: '', acc: false, sets: [{ kg: '', reps: '', rir: '' }] }]);
    body += `<fieldset><legend class="lb ink">Exercises · target weight in ${wUnit()} · RIR = reps left in the tank</legend><div class="form" style="margin:4px 0 0">${exs.map((ex, i) => `
      <div class="ex"><div class="ex-top"><input class="exname" data-ex="${i}" data-k="name" list="exNames" placeholder="Exercise" value="${esc(ex.name)}" aria-label="Exercise ${i + 1} name"><button type="button" class="mini" data-act="ex-del" data-ex="${i}" aria-label="Remove exercise">✕</button></div>
      <div class="sethead"><span>#</span><span>${wUnit()}</span><span>reps</span><span>RIR</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow"><span class="k">${j + 1}</span>
        <input data-ex="${i}" data-set="${j}" data-k="kg" inputmode="decimal" value="${s.kg ?? ''}" aria-label="Set ${j + 1} weight">
        <input data-ex="${i}" data-set="${j}" data-k="reps" inputmode="numeric" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">
        <input data-ex="${i}" data-set="${j}" data-k="rir" inputmode="numeric" value="${s.rir ?? ''}" aria-label="Set ${j + 1} reps in reserve">
        <button type="button" class="mini" data-act="set-del" data-ex="${i}" data-set="${j}" aria-label="Remove set">✕</button></div>`).join('')}
      <button type="button" class="addline" data-act="set-add" data-ex="${i}">+ set</button>
      <label class="toggle"><input type="checkbox" data-ex="${i}" data-k="acc" ${ex.acc ? 'checked' : ''}><span>Accessory <span class="hint">(not counted in the session score)</span></span></label></div>`).join('')}
      <button type="button" class="addline" data-act="ex-add">+ exercise</button></div></fieldset>
      <datalist id="exNames">${exerciseNames().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }
  body += `<div class="field"><label class="lb" for="tTarget">Targets and notes</label><textarea id="tTarget" data-k="target" maxlength="500" placeholder="${speed ? 'Full recovery between reps.' : sp.kind === 'lift' ? 'Top sets at RIR 1.' : 'Easy. Heart rate under 150.'}">${esc(t.target || '')}</textarea><span class="hint">Shown when you log it.</span></div>`;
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

// ------------------------------------------------------------ friends, profile
const stub = (no, title, lines) => `<span class="az" style="left:20px;top:10px">A</span><h1 class="hl">${title}</h1>
  <div class="nav"><span class="lb ink">Sheet ${no} · not drawn yet</span></div>
  <div class="empty" style="margin-top:18px;text-align:left">This page is next on the drawing board. Planned:<ul class="stub">${lines.map((l) => `<li>${l}</li>`).join('')}</ul></div>
  <div class="foot"><span class="lb">Field notes · sheet ${no}</span><span style="font-size:15px">Z</span></div>`;
const friendsView = () => stub('05', 'Friends', ['Follow friends and see their Field scores, which compare fairly across sports', 'Shared summits: climb the same goal together', 'Weekly notes on who moved furthest above their normal']);

function meView() {
  const p = state.profile, weeks = Number(p.periodWeeks) || DEFAULT_PERIOD_WEEKS;
  const hasSamples = state.workouts.some((w) => w.source === 'sample');
  return `<span class="az" style="left:20px;top:10px">A</span><h1 class="hl">Profile</h1>
  <div class="nav"><span class="lb ink">${esc(state.user?.name || p.name || '')}${store.isDemo ? ' · demo mode' : ''}</span></div>
  <form class="form" id="meForm" style="margin-top:18px">
    <div class="field"><label class="lb" for="pName">Name</label><input id="pName" name="name" value="${esc(p.name || '')}"></div>
    <div class="grid2"><div class="field"><label class="lb" for="pRest">Resting heart rate</label><input id="pRest" name="restHr" inputmode="numeric" value="${p.restHr ?? ''}" placeholder="60"><span class="hint">Used for endurance scores${p.restHr ? '' : ' (60 assumed)'}.</span></div>
    <div class="field"><label class="lb" for="pMax">Max heart rate</label><input id="pMax" name="maxHr" inputmode="numeric" value="${p.maxHr ?? ''}" placeholder="190"></div></div>
    <div class="field"><label class="lb" for="pPeriod">How long your normal remembers</label><select id="pPeriod" name="periodWeeks">${[3, 6, 10, 12, 16].map((n) => `<option value="${n}" ${n === weeks ? 'selected' : ''}>${n} weeks${n === 12 ? ' (default)' : ''}</option>`).join('')}</select>
      <span class="hint">A session this old counts half as much as today’s. Match it to your training block. Changes apply from today on, so past scores stay as they were.</span></div>
    <div class="grid3"><div class="field"><label class="lb" for="pDist">Distance</label><select id="pDist" name="distUnit"><option value="km" ${distUnit() === 'km' ? 'selected' : ''}>km</option><option value="mi" ${distUnit() === 'mi' ? 'selected' : ''}>miles</option></select></div>
    <div class="field"><label class="lb" for="pW">Weight</label><select id="pW" name="weightUnit"><option value="lb" ${wUnit() === 'lb' ? 'selected' : ''}>lb</option><option value="kg" ${wUnit() === 'kg' ? 'selected' : ''}>kg</option></select></div>
    <div class="field"><label class="lb" for="pGoal">Sessions/wk</label><input id="pGoal" name="goalSessions" inputmode="numeric" value="${p.goalSessions ?? 6}"></div></div>
    <div class="btns" style="margin-top:0"><button class="btn btn-solid" type="submit">Save</button></div>
  </form>
  <div class="sec"><span class="lb ink">Data</span><span class="dl"></span></div>
  <div class="btns" style="margin-top:6px"><button class="btn" type="button" data-act="import">Import from Garmin</button>
  ${store.isDemo && hasSamples ? '<button class="btn btn-quiet" type="button" data-act="clear-samples">Remove sample data</button>' : ''}
  ${store.isDemo ? '<button class="btn btn-quiet" type="button" data-act="reset-demo">Reset demo</button>' : ''}
  <button class="btn btn-quiet" type="button" data-act="sign-out">Sign out</button></div>
  <p class="why" style="margin-top:18px">${store.isDemo ? 'Demo mode: everything is saved in this browser only. Add your Firebase config to sync across devices (see README).' : 'Signed in: your sessions sync through Firebase.'}</p>
  <div class="foot"><span class="lb">Field notes · profile</span><span style="font-size:15px">Z</span></div>`;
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
  try { await store.saveProfile(patch); state.profile = { ...p, ...patch }; invalidate(); toast('Saved'); render(); }
  catch (e) { console.error(e); toast("Couldn't save. Try again."); }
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

// ------------------------------------------------------------ events
function setMenu(open) {
  $('#menuPanel').hidden = !open;
  $('#menuBtn').setAttribute('aria-expanded', String(open));
}
$('#menuBtn').addEventListener('click', (e) => { e.stopPropagation(); setMenu($('#menuPanel').hidden); });
document.addEventListener('click', async (e) => {
  if (!$('#menuPanel').hidden && !e.target.closest('#menuPanel')) setMenu(false);
  const el = e.target.closest('[data-act]');
  if (!el || el.closest('#wForm') || el.closest('#tForm')) return;
  const { act, id } = el.dataset;
  if (el.closest('#menuPanel')) setMenu(false);
  if (act === 'open') detailSheet(id);
  else if (act === 'close') closeSheet();
  else if (act === 'edit') { closeSheet(); formSheet(state.workouts.find((w) => w.id === id)); }
  else if (act === 'delete' || act === 'goal-delete') {
    if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    try {
      if (act === 'delete') { await store.deleteWorkout(id); toast('Session deleted'); }
      else { await store.deleteGoal(id); state.goalIdx = 0; toast('Goal deleted'); }
      closeSheet(); render();
    } catch (err) { console.error(err); toast("Couldn't delete. Try again."); }
  }
  else if (act === 'week-prev') { state.weekOffset--; render(); }
  else if (act === 'routine-prev') { state.routineOffset--; render(); }
  else if (act === 'routine-next') { if (state.routineOffset < 0) { state.routineOffset++; render(); } }
  else if (act === 'plan-open') {
    if (id) detailSheet(id);
    else if (Number(el.dataset.day) > dayStart(Date.now())) tplSheet(el.dataset.tpl);
    else logFromTemplate(el.dataset.tpl, Number(el.dataset.day));
  }
  else if (act === 'tpl-open') tplSheet(el.dataset.tpl);
  else if (act === 'tpl-new') tplEditSheet();
  else if (act === 'tpl-edit') { const t = state.templates.find((x) => x.id === el.dataset.tpl); closeSheet(); tplEditSheet(t); }
  else if (act === 'tpl-log') logFromTemplate(el.dataset.tpl);
  else if (act === 'tpl-delete') {
    if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    try { await store.deleteTemplate(el.dataset.tpl); toast('Workout deleted'); closeSheet(); render(); }
    catch (err) { console.error(err); toast("Couldn't delete. Try again."); }
  }
  else if (act === 'week-next') { if (state.weekOffset < 0) { state.weekOffset++; render(); } }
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
$('#fab').addEventListener('click', () => formSheet());
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#menuPanel').hidden) { setMenu(false); $('#menuBtn').focus(); }
  else if (!$('#sheet').hidden) closeSheet();
});
window.addEventListener('hashchange', () => { setMenu(false); render(); $('#view').focus({ preventScroll: true }); window.scrollTo(0, 0); });
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (route() === 'goals' && !$('#app').hidden) render(); }, 250); });

// ------------------------------------------------------------ boot
function showWelcome() {
  $('#app').hidden = true;
  $('#welcome').hidden = false;
  $('#welcomeMode').textContent = store.isDemo ? 'Demo mode' : 'v1.0';
  $('#signInLabel').textContent = store.isDemo ? 'Try the demo' : 'Sign in with Google';
  const w = Math.min(476, window.innerWidth - 44);
  drawMountain($('#welcomeArt'), { width: w, height: Math.round(w * 0.62), progress: 0.45, seed: 3, camps: campOpts(0.45) });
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

store.init(async (user) => {
  state.unsub?.(); state.goalUnsub?.(); state.tplUnsub?.();
  state.unsub = state.goalUnsub = state.tplUnsub = null;
  state.user = user;
  invalidate();
  if (!user) { state.workouts = []; state.goals = []; state.templates = []; state.profile = {}; await fontsReady; return showWelcome(); }
  try { state.profile = await store.getProfile(); } catch (e) { console.error(e); state.profile = {}; }
  if (!state.profile.name && user.name) state.profile.name = user.name;
  $('#welcome').hidden = true; $('#app').hidden = false;
  if (!location.hash) history.replaceState(null, '', '#/home');
  render();
  fontsReady.then(() => { if (!$('#app').hidden) afterRender($('#view')); });
  state.unsub = store.watchWorkouts(
    (list) => { state.workouts = list; invalidate(); refresh(); },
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
