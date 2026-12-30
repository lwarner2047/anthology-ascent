// LIVE: a session as it happens. A run with reps (tap at the end of each step), a lift (log each
// set, rest timer between), or a match (clock and games). The session is kept in this browser as you
// go, so closing the app doesn't lose it. Finishing asks a few questions, saves it, and shows the score.

import { sportById } from './sports.js';
import { scoreAll } from './fieldscore.js';
import { intentionsFor, intentionOf, KINDS, kindById, kindOfWorkout } from './routine.js';
import { typeBtn, typeMenu, typeField, typeOf, typeName, isMain, setLabels, fillSets, grip, sortable, moveItem } from './sets.js';
import { hasReps, planOf, toRows, fromRows, repUnit, setRepUnit, convertRows, repFields, planFields, repSummary, bestRep, totalM, fmtRep, parseRep, repDist, bulkHtml, bulkRows } from './reps.js';
import { byOf, byField, byLabel, nextBy, toBox, fromBox, fmtVal, step as stepBy } from './measure.js';
import { forecast } from './fieldscore.js';
import { scaleHtml, setSec } from './scale.js';
import { workings, splitHtml } from './workings.js';
import { period } from './stats.js';
import { normalMini } from './charts.js';
import { ic } from './icons.js';
import { pickerHtml, allNames, defaultGroup } from './exercises.js';
import { esc, fmtClock, fmtDuration, fmtDayNum, fmtW, kgTo, toKg, wUnit, distUnit, perUnit, numOr, parseDuration, signed } from './fmt.js';

const KEY = 'ascent.live';
const $ = (s, el = document) => el.querySelector(s);
const r1 = (n) => Math.round(n * 10) / 10;

export function createLive(ctx) {
  let L = null, tick = null, fast = null, lock = null, restBuzzed = false;
  const root = () => $('#live');
  const save = () => { try { L ? localStorage.setItem(KEY, JSON.stringify(L)) : localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };
  const now = () => Date.now();
  const elapsed = () => ((L.pauseAt ?? now()) - L.startMs - L.paused);
  const stepElapsed = () => elapsed() - L.stepAt;

  async function wake(on) {
    try {
      if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener?.('release', () => { lock = null; }); }
      if (!on && lock) { await lock.release(); lock = null; }
    } catch (e) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && L?.phase === 'live') wake(true); });

  // ------------------------------------------------------------ starting
  function base(sport, extra = {}) {
    const sp = sportById(sport);
    return {
      v: 1, sport, kind: sp.kind, title: sp.name, templateId: null, intention: null, target: '', startMs: now(), paused: 0, pauseAt: null,
      steps: [], stepIdx: 0, stepAt: 0, ex: [], exIdx: 0, restUntil: null, restFor: 0, games: { won: 0, lost: 0 },
      phase: 'live', fin: { rpe: null, perf: null, notes: '' }, ...extra,
    };
  }
  // One steady piece, with a clock. Workouts with reps use L.reps instead (repsView).
  function cardioSteps(t, sp) {
    return [{ name: intentionOf(t?.sport, t?.intention)?.name || sp.name, kind: 'main', aimSec: t?.durationMin ? t.durationMin * 60 : null }];
  }
  function startReps(plan) {
    L.repU = repUnit(plan);
    L.reps = toRows(plan.length ? plan : [{ m: null, sec: null }], L.repU, true).map((x) => ({ ...x, done: false }));
    L.repPlan = plan; L.repAt = null; L.sel = null; L.typeAt = null;
  }
  function liftFrom(exercises) {
    return (exercises || []).map((e) => {
      const by = byOf(e.sets ? e : { by: ctx.byDefault(e.name) }), last = ctx.lastSetsFor(e.name, by);
      const sets = (e.sets?.length ? fillSets(e.sets, last) : last || [{ kg: 0, reps: by ? null : 5, rir: 2 }]).map((s) => ({ kg: s.kg ? r1(kgTo(s.kg)) : 0, reps: by ? toBox(s, by) : s.reps ?? 5, rir: by ? '' : s.rir ?? 2, ...typeField(s), done: false }));
      const mains = sets.filter(isMain), { kg, reps, rir } = mains[0] || sets[0]; // the plan, kept as it was while sets change
      return { name: e.name, acc: !!e.acc, ...byField({ by }), sets, plan: { n: mains.length || sets.length, kg, reps, rir }, last: last ? last.map((s) => ({ kg: s.kg ? r1(kgTo(s.kg)) : 0, reps: by ? toBox(s, by) : s.reps, rir: s.rir })) : null };
    });
  }
  function startTemplate(t) {
    if (L && !confirmReplace()) return;
    const sp = sportById(t.sport);
    L = base(t.sport, { title: t.name, templateId: t.id, intention: t.intention || null, target: t.target || '', plan: { distanceM: t.distanceM || null, durationMin: t.durationMin || null } });
    if (sp.kind === 'cardio') { L.steps = cardioSteps(t, sp); const plan = planOf(t); if (hasReps(sp) && (plan.length || sp.speedOnly || intentionOf(t.sport, t.intention)?.cardioMode === 'speed')) startReps(plan); }
    if (sp.kind === 'lift') L.ex = liftFrom(t.exercises);
    begin();
  }
  function startSport(sport) {
    if (L && !confirmReplace()) return;
    const sp = sportById(sport);
    L = base(sport, { plan: {} });
    if (sp.kind === 'cardio') { L.steps = cardioSteps(null, sp); if (sp.speedOnly) startReps([]); }
    begin();
  }
  // A row as it's stored; null when it's empty.
  function packSet(e, s) {
    const by = byOf(e), v = fromBox(s.reps, by); if (!v) return null;
    return { kg: s.kg ? Math.round(toKg(Number(s.kg)) * 100) / 100 : 0, rir: by || s.rir === '' || s.rir == null ? null : Number(s.rir), ...v, ...typeField(s) };
  }
  const packEx = (doneOnly) => L.ex.map((e) => ({ name: e.name, acc: !!e.acc, ...byField(e), sets: e.sets.filter((s) => s.done || !doneOnly).map((s) => packSet(e, s)).filter(Boolean) }));
  const boxTxt = (e, s) => { const by = byOf(e), v = by && fromBox(s.reps, by); return v ? `${s.kg ? `${s.kg} ${wUnit()} · ` : ''}${fmtVal(v.sec || v.m, by)}` : `${s.kg || 'bw'} × ${s.reps || '–'}`; };
  const confirmReplace = () => window.confirm('A session is already running. Discard it and start this one?');
  function begin() { save(); open(); wake(true); }

  function resume() {
    try { L = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { L = null; }
    if (!L || L.v !== 1) { L = null; return false; }
    // a session of timed steps started before the app had rep rows
    if (!L.reps && L.steps?.some((x) => x.kind === 'rep')) {
      const old = L.steps.filter((x) => x.kind !== 'jog');
      startReps(old.map((x) => ({ m: x.repM || null, sec: x.aimSec, ...typeField({ t: x.kind }) })));
      old.forEach((x, i) => { if (x.sec) Object.assign(L.reps[i], { sec: fmtRep(x.sec), done: true }); });
    }
    if (L.phase === 'saved') { L = null; save(); return false; }
    open();
    if (L.phase === 'live' && L.pauseAt == null) wake(true);
    return true;
  }

  // ------------------------------------------------------------ drawing
  function open() {
    root().hidden = false; document.body.style.overflow = 'hidden';
    draw();
    clearInterval(tick); tick = setInterval(update, 500); clearInterval(fast); fast = setInterval(() => { if (L?.repAt != null && L.phase === 'live') update(); }, 100);
  }
  function close() {
    clearInterval(tick); clearInterval(fast); tick = null; wake(false);
    root().hidden = true; root().innerHTML = ''; document.body.style.overflow = '';
  }
  const strip = (left, mid, right) => `<div class="strip"><span>${left}</span><span>${mid}</span><span>${right}</span></div>`;
  const tile = (n, lab, big, cap, cls = '') => `<div class="tile ${cls}"><div class="lab"><span>${lab}</span><span class="n">${String(n).padStart(2, '0')}</span></div><div class="big"${big.attr ? ` ${big.attr}` : ''}>${big.html ?? big}</div><div class="cap"${cap?.attr ? ` ${cap.attr}` : ''}>${cap?.html ?? cap ?? ''}</div></div>`;

  function draw() {
    const el = root();
    if (!L) return;
    const html = L.phase === 'finish' ? finishView() : L.phase === 'saved' ? savedView() : L.kind === 'lift' ? liftView() : L.reps ? repsView() : L.kind === 'cardio' ? cardioView() : sportView();
    el.innerHTML = `<div class="live-in">${html}</div>`;
    update();
  }
  const liveStrip = () => strip(`<span class="dot"></span><b>${L.pauseAt != null ? 'Paused' : 'Live'}</b>`, `<b>${esc(L.title)}</b>`, `<b data-clock="total">0:00</b>`);
  // Where this is heading: what's logged, with the rest as planned.
  function forecastHtml() {
    const it = intentionOf(L.sport, L.intention), sp = sportById(L.sport);
    const w = { sport: L.sport, startMs: L.startMs, durationSec: 3600, intention: it?.id || null, recovery: !!(it?.recovery || sp.recovery) };
    if (L.reps) {
      const laps = fromRows(L.reps.map((x) => (x.done || parseRep(x.sec) ? x : { ...x, sec: x.aim })), L.repU).filter((x) => x.m && x.sec);
      Object.assign(w, repFields(laps)); w.cardioMode = it?.cardioMode || 'speed';
    } else w.exercises = packEx(false);
    const s = forecast(w, ctx.state.workouts, ctx.state.profile);
    if (s.a == null) return '';
    return `<div class="fcast"><div><span>On pace for<br>Field score</span><b>${s.fs == null ? '–' : `~${s.fs}`}</b></div>${scaleHtml(s.a)}</div>`;
  }
  const pauseBtn = () => `<button type="button" class="btn" data-live="pause">${ic(L.pauseAt != null ? 'play' : 'pause', 18)}${L.pauseAt != null ? 'Resume' : 'Pause'}</button>`;

  function cardioView() {
    const st = L.steps[0];
    return `${liveStrip()}
      ${L.target ? `<p class="sub" style="margin:12px 0 0">${esc(L.target)}</p>` : ''}
      <div class="tiles">
        <div class="tile inv wide"><div class="lab"><span>Now · ${esc(st.name)}</span><span class="n">01</span></div>
          <div class="clock" data-clock="step">0:00</div><div class="cap" data-clock="aim"></div></div>
      </div>
      <div class="btns two">${pauseBtn()}<button type="button" class="btn p" data-live="to-finish">Finish</button></div>
      ${hasReps(sportById(L.sport)) ? `<div class="btns" style="justify-content:center;margin-top:16px"><button type="button" class="btn t" data-live="use-reps">Log reps instead</button></div>` : ''}`;
  }

  // Reps, set by set like a lift: start the clock and stop it, or type a time you already have.
  const openRep = () => (L.reps[L.sel] ? L.sel : L.reps.findIndex((x) => !x.done));
  const repName = (x, label) => (isMain(x) ? `rep ${label}` : typeName(x).toLowerCase());
  const repRest = (x) => { const n = L.reps.find((y) => !y.done); return n?.rest > 0 ? n.rest : autoRest(x); }; // the planned rest, if there is one
  const autoRest = (x) => (!isMain(x) ? 60 : L.sport === 'swim' ? 90 : (fromRows([{ ...x, sec: '1' }], L.repU)[0]?.m || 0) > 400 ? 120 : 180);
  // Rest before a rep, from the clock. Too short to be real means it was typed in afterwards.
  const rested = (x, ms) => { const s = Math.round(ms / 1000); if (x && s >= 5 && s <= 3600) x.rest = s; };
  function repsView() {
    const labels = setLabels(L.reps), at = openRep(), left = L.reps.some((x) => !x.done), U = L.repU === 'yd' ? 'YARDS' : 'METRES';
    const done = fromRows(L.reps.filter((x) => x.done), L.repU), best = bestRep(done);
    const key = (x, i) => typeBtn('data-live', 'r', i, labels[i], x, L.typeAt === i), menu = (x, i) => (L.typeAt === i ? typeMenu('data-live', 'r', i, x) : '');
    const closed = (x, i) => `<div class="lrow rep${x.done ? ' done' : ''}">${key(x, i)}<button type="button" class="v" data-live="pick-set" data-i="${i}" aria-label="Edit ${repName(x, labels[i])}">${esc(x.m) || '–'}</button><button type="button" class="v" data-live="pick-set" data-i="${i}" aria-label="Edit ${repName(x, labels[i])}">${esc(x.sec) || (!x.done && x.aim ? `<small>aim ${esc(x.aim)}</small>` : '–')}</button><span>${x.done ? ic('check', 18) : ''}</span></div>${menu(x, i)}`;
    const step = (k, lab, d, mode, ph) => `<div class="stp"><span class="llab">${lab}</span><div class="sg big"><input inputmode="${mode}" data-live-in="${k}" value="${esc(L.reps[at][k])}" placeholder="${ph}" aria-label="${lab.toLowerCase()}"><button type="button" data-live="rep-adj" data-k="${k}" data-d="${-d}" aria-label="Less">${ic('minus', 20)}</button><button type="button" data-live="rep-adj" data-k="${k}" data-d="${d}" aria-label="More">${ic('plus', 20)}</button></div></div>`;
    const opened = (x, i) => {
      const name = repName(x, labels[i]), run = L.repAt != null && !x.done;
      return `<div class="lopen" aria-current="step"><div class="ltop">${key(x, i)}<b>${x.done ? `Fixing ${name}` : name[0].toUpperCase() + name.slice(1)}${x.aim ? ` <span class="mu" style="font-weight:400">aim ${esc(x.aim)}</span>` : ''}</b></div>${menu(x, i)}
        ${run ? `<div class="clock" data-clock="rep" style="text-align:center;margin:14px 0 2px">0.0</div>
          <button type="button" class="btn dng wide" data-live="rep-stop">Stop ${name}</button><div class="btns" style="justify-content:center"><button type="button" class="btn t" data-live="rep-cancel">Cancel the clock</button></div>`
        : `<div class="three rep">${step('m', U, L.repU === 'yd' || L.sport !== 'swim' ? (L.sport === 'swim' ? 25 : 50) : 25, 'decimal', '–')}${step('sec', 'TIME', 0.1, 'decimal', x.aim ? esc(x.aim) : '–')}</div>
          ${x.done ? `<div class="btns two"><button type="button" class="btn" data-live="unlog-set">Not done yet</button><button type="button" class="btn p" data-live="fixed-set">Done</button></div>`
          : `<button type="button" class="btn dng wide" data-live="rep-start">${ic('timer', 18)}Start ${name}</button><button type="button" class="btn wide" data-live="rep-log">${ic('check', 18)}Log it without the clock</button>`}`}</div>`;
    };
    const plan = L.repPlan?.length ? repSummary(L.repPlan) : '';
    return `${liveStrip()}
      <h3 class="hd" style="margin-top:16px">${best ? `Best ${fmtRep(best.sec)}.` : 'Reps.'}</h3>
      <p class="sub">${best ? `${repDist(best.m)}, your fastest main rep.` : 'Warm-ups are kept but not scored. Tap a number to change what a rep is for.'}${plan ? ` Plan: ${esc(plan)}.` : ''}${L.target ? ` ${esc(L.target)}` : ''}</p>
      ${forecastHtml()}
      <button type="button" class="restbar" data-live="skip-rest"><i data-clock="restfill"></i><span data-clock="restlab"></span><b data-clock="rest"></b></button>
      <div class="lsets"><div class="lrow rep lhead"><span>Rep</span><button type="button" class="unit" data-live="rep-unit" aria-label="Switch between metres and yards">${U} ⇄</button><span>TIME</span><span></span></div>
        ${L.reps.map((x, i) => (i === at ? opened(x, i) : closed(x, i))).join('')}</div>
      <div class="btns two"><button type="button" class="btn" data-live="rep-add">${ic('plus', 16)}Rep</button>${left ? pauseBtn() : `<button type="button" class="btn p" data-live="to-finish">Finish</button>`}</div>
      ${L.bulk ? bulkHtml(L.bulk, L.repU, 'data-live', true) : ''}
      <div class="btns" style="justify-content:center;margin-top:14px"><button type="button" class="btn t" data-live="bulk" aria-expanded="${!!L.bulk}">${L.bulk ? 'Never mind' : 'Add a set of reps'}</button>${left ? '<button type="button" class="btn t" data-live="to-finish">Finish session</button>' : pauseBtn()}</div>`;
  }

  // The set being worked on: one you tapped, or the first not logged yet.
  const openSet = (e) => (e.sets[L.sel] ? L.sel : e.sets.findIndex((s) => !s.done));
  const setName = (s, label) => (isMain(s) ? `set ${label}` : typeName(s).toLowerCase());
  const setKey = (i, label, s) => typeBtn('data-live', L.exIdx, i, label, s, L.typeAt === i);
  function closedRow(s, i, label) {
    const cell = (v, k) => `<button type="button" class="v" data-live="pick-set" data-i="${i}" aria-label="${k} ${v}. Edit ${setName(s, label)}">${v}</button>`;
    const by = byOf(L.ex[L.exIdx]);
    return `<div class="lrow${by ? ' rep' : ''}${s.done ? ' done' : ''}">${setKey(i, label, s)}${cell(s.kg || (by ? '–' : 'bw'), wUnit())}${cell(esc(s.reps) || '–', by ? byLabel(by) : 'Reps')}${by ? '' : cell(s.rir === '' || s.rir == null ? '–' : s.rir, 'RIR')}<span>${s.done ? ic('check', 18) : ''}</span></div>${L.typeAt === i ? typeMenu('data-live', L.exIdx, i, s) : ''}`;
  }
  function openRow(e, i, label) {
    const by = byOf(e), s = e.sets[i], sec = setSec(packSet(e, s) || {}), name = setName(s, label), kg = wUnit() === 'lb' ? 5 : 2.5;
    const step = (k, lab, d, less, more, aria, mode) => `<div class="stp"><span class="llab">${lab}</span><div class="sg big"><input inputmode="${mode}" data-live-in="${k}" value="${esc(s[k] ?? '')}" aria-label="${aria}"><button type="button" data-live="adj" data-k="${k}" data-d="${-d}" aria-label="${less}">${ic('minus', 20)}</button><button type="button" data-live="adj" data-k="${k}" data-d="${d}" aria-label="${more}">${ic('plus', 20)}</button></div></div>`;
    return `<div class="lopen" aria-current="step"><div class="ltop">${setKey(i, label, s)}<b>${s.done ? `Fixing ${name}` : name[0].toUpperCase() + name.slice(1)}</b>${sec > 0 && by !== 'dist' ? `<small class="mu">${sec} s of work</small>` : ''}</div>
      ${L.typeAt === i ? typeMenu('data-live', L.exIdx, i, s) : ''}
      <div class="three${by ? ' rep' : ''}">${step('kg', wUnit().toUpperCase(), kg, 'Less weight', 'More weight', 'Weight', 'decimal')}${by ? step('reps', byLabel(by).toUpperCase(), 1, 'Less', 'More', by === 'time' ? 'Time' : 'Distance', by === 'dist' ? 'text' : 'decimal') : `${step('reps', 'REPS', 1, 'One rep fewer', 'One rep more', 'Reps', 'numeric')}${step('rir', 'RIR', 1, 'Less in reserve', 'More in reserve', 'Reps in reserve', 'numeric')}`}</div>
      ${s.done ? `<div class="btns two"><button type="button" class="btn" data-live="unlog-set">Not done yet</button><button type="button" class="btn p" data-live="fixed-set">Done</button></div>`
        : `<button type="button" class="btn dng wide" data-live="log-set">${ic('check', 18)}Log ${name}</button>`}</div>`;
  }

  function liftView() {
    if (!L.ex.length) return `${liveStrip()}<h3 class="hd" style="margin-top:18px">First exercise.</h3><p class="sub">Pick it or type it, then log your sets as you go.</p>${addExForm()}
      <div class="btns two">${pauseBtn()}<button type="button" class="btn p" data-live="to-finish">Finish</button></div>`;
    const e = L.ex[L.exIdx], si = openSet(e);
    const tgt = e.plan || { n: e.sets.length, ...e.sets[0] }, labels = setLabels(e.sets), left = e.sets.some((s) => !s.done);
    const lastTxt = e.last ? e.last.map((s) => boxTxt(e, s)).slice(0, 4).join(', ') : null;
    const next = L.ex.findIndex((x, i) => i !== L.exIdx && x.sets.some((s) => !s.done));
    return `${liveStrip()}
      <div class="exlist">${L.ex.map((x, i) => `<div class="chip xc${x.sets.every((s) => s.done) ? ' done' : ''}${i === L.exIdx ? ' on' : ''}">${L.ex.length > 1 ? grip(x.name) : ''}<button type="button" data-live="ex" data-i="${i}" aria-pressed="${i === L.exIdx}">${x.sets.every((s) => s.done) ? ic('check', 14) : ''}${esc(x.name)}${x.acc ? ' · acc' : ''}</button></div>`).join('')}<button type="button" class="chip" data-live="add-ex-open" aria-expanded="${!!L.addOpen}">${ic(L.addOpen ? 'close' : 'plus', 14)}${L.addOpen ? 'Done adding' : 'Exercise'}</button></div>
      ${L.addOpen ? `<div id="addEx">${addExForm()}</div>` : ''}
      <div class="lab" style="margin-top:8px"><span>Exercise ${L.exIdx + 1} of ${L.ex.length}${e.acc ? ' · accessory, not in the score' : ''}</span><span class="n">01</span></div>
      <h3 class="hd">${esc(e.name)}.</h3>
      <p class="sub">${byOf(e) ? (tgt.reps ? `Target ${tgt.n} × ${esc(boxTxt(e, tgt))}.` : `${tgt.n} set${tgt.n === 1 ? '' : 's'}.`) : `Target ${tgt.n} × ${tgt.reps} at ${tgt.kg ? `${tgt.kg} ${wUnit()}` : 'bodyweight'}${tgt.rir !== '' && tgt.rir != null ? `, RIR ${tgt.rir}` : ''}.`}${lastTxt ? ` Last time: ${esc(lastTxt)}.` : ''}</p>
      ${forecastHtml()}
      <button type="button" class="restbar" data-live="skip-rest"><i data-clock="restfill"></i><span data-clock="restlab"></span><b data-clock="rest"></b></button>
      <div class="lsets"><div class="lrow${byOf(e) ? ' rep' : ''} lhead"><span>Set</span><span>${wUnit().toUpperCase()}</span><button type="button" class="unit" data-live="ex-by" aria-label="Switch between reps, time and distance">${byLabel(byOf(e)).toUpperCase()} ⇄</button>${byOf(e) ? '' : '<span>RIR</span>'}<span></span></div>
        ${e.sets.map((s, i) => (i === si ? openRow(e, i, labels[i]) : closedRow(s, i, labels[i]))).join('')}</div>
      <div class="btns two">
        <button type="button" class="btn" data-live="add-set">${ic('plus', 16)}Set</button>
        ${left ? pauseBtn() : next >= 0 ? `<button type="button" class="btn p" data-live="ex" data-i="${next}"><span class="clip">${esc(L.ex[next].name)}</span>${ic('chev', 16)}</button>` : `<button type="button" class="btn p" data-live="to-finish">Finish</button>`}
      </div>
      <div class="btns" style="justify-content:${left ? 'center' : 'space-between'};margin-top:14px">${left ? '' : pauseBtn()}<button type="button" class="btn t" data-live="to-finish">Finish session</button></div>`;
  }
  const addExForm = () => `${pickerHtml({ group: L.pick || defaultGroup(ctx.exerciseNames()), yours: ctx.exerciseNames(), chosen: L.ex.map((e) => e.name), attr: 'data-live', hint: 'Tap to add. Tap one you’ve added to go to it.' })}
    <div class="form" style="margin-top:12px"><div class="field"><label class="lb" for="liveExName">Or type one</label><input id="liveExName" list="liveExNames" placeholder="Bench press" autocomplete="off"></div>
    <label class="toggle"><input type="checkbox" id="liveExAcc"><span>Accessory <span class="hint">(not counted in the score)</span></span></label>
    <button type="button" class="btn" data-live="add-ex">${ic('plus', 16)}Add exercise</button>
    <datalist id="liveExNames">${allNames(ctx.exerciseNames()).map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>`;

  function sportView() {
    const sp = sportById(L.sport);
    const games = sp.outcome === 'games';
    return `${liveStrip()}
      ${L.target ? `<p class="sub" style="margin:12px 0 0">${esc(L.target)}</p>` : ''}
      <div class="tiles"><div class="tile inv wide"><div class="lab"><span>Time</span><span class="n">01</span></div><div class="clock" data-clock="total2">0:00</div><div class="cap">${L.plan?.durationMin ? `plan ${L.plan.durationMin} min` : esc(sp.name)}</div></div></div>
      ${games ? `<div class="sec"><div class="lab"><span>Games</span><span class="n">02</span></div>
        <div class="tiles">${['won', 'lost'].map((k, i) => `<div class="tile"><div class="lab"><span>${k === 'won' ? 'Won' : 'Lost'}</span><span class="n">0${i + 3}</span></div><div class="big">${L.games[k]}</div>
          <div class="btns two" style="margin-top:8px"><button type="button" class="btn" data-live="game" data-k="${k}" data-d="-1" aria-label="One fewer ${k}">${ic('minus', 16)}</button><button type="button" class="btn p" data-live="game" data-k="${k}" data-d="1" aria-label="One more ${k}">${ic('plus', 16)}</button></div></div>`).join('')}</div></div>` : ''}
      <div class="btns two">${pauseBtn()}<button type="button" class="btn p" data-live="to-finish">Finish</button></div>`;
  }

  const doneReps = () => (L.reps ? fromRows(L.reps.filter((x) => x.done), L.repU) : []);
  function finishView() {
    const sp = sportById(L.sport), f = L.fin, dur = f.durationSec ?? Math.round(elapsed() / 1000);
    const reps = doneReps(), best = bestRep(reps), its = intentionsFor(L.sport);
    const dist = f.dist ?? (L.plan?.distanceM ? +(L.plan.distanceM / (sp.dist === 'm' ? 1 : perUnit())).toFixed(sp.dist === 'm' ? 0 : 2) : totalM(reps) ? +(totalM(reps) / (sp.dist === 'm' ? 1 : perUnit())).toFixed(sp.dist === 'm' ? 0 : 2) : '');
    const dUnit = sp.dist === 'm' ? 'm' : distUnit();
    const doneSets = L.ex.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
    return `${strip(`${ic('check', 16)}`, `<b>${esc(L.title)}</b>`, `<b>${fmtClock(dur)}</b>`)}
      <h3 class="hd" style="margin-top:18px">Finish.</h3>
      <p class="sub">${sp.kind === 'lift' ? `${doneSets} set${doneSets === 1 ? '' : 's'} logged.` : reps.length ? `${reps.length} rep${reps.length === 1 ? '' : 's'}${best ? `, best ${repDist(best.m)} in ${fmtRep(best.sec)}` : ''}.` : 'A few details, then it’s saved.'}</p>
      <form class="form" id="finForm" novalidate>
        <div class="grid2"><div class="field"><label class="lb" for="finDur">Duration</label><input id="finDur" data-fin="dur" inputmode="numeric" value="${fmtClock(dur)}"></div>
        <div class="field"><label class="lb" for="finInt">Intention</label><select id="finInt" data-fin="intention"><option value="">Not set</option>${its.map((i) => `<option value="${i.id}" ${i.id === L.intention ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div></div>
        ${sp.kind === 'cardio' ? `<div class="grid2"><div class="field"><label class="lb" for="finDist">Distance (${dUnit})</label><input id="finDist" data-fin="dist" inputmode="decimal" value="${dist}"></div>
          <div class="field"><label class="lb" for="finHr">Avg heart rate</label><input id="finHr" data-fin="avgHr" inputmode="numeric" value="${f.avgHr ?? ''}" placeholder="optional"></div></div>` : ''}
        ${sp.outcome === 'golf' ? `<div class="field"><label class="lb" for="finGolf">Score</label><input id="finGolf" data-fin="golf" inputmode="numeric" value="${f.golf ?? ''}"></div>` : ''}
        ${sp.outcome === 'par' ? `<div class="field"><label class="lb" for="finPar">Score against par</label><input id="finPar" data-fin="par" inputmode="text" autocomplete="off" placeholder="+4, -2 or E" value="${esc(f.par ?? '')}"></div>` : ''}
        ${sp.kind === 'sport' && !['golf', 'par'].includes(sp.outcome) ? `<fieldset><legend class="lb">How well did you play?</legend><div class="seg">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-live="perf" data-n="${n}" aria-pressed="${f.perf === n}">${n}</button>`).join('')}</div></fieldset>` : ''}
        <fieldset><legend class="lb">How hard was it? 1 easy · 10 all out</legend><div class="seg">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-live="rpe" data-n="${n}" aria-pressed="${f.rpe === n}">${n}</button>`).join('')}</div></fieldset>
        <div class="field"><label class="lb" for="finNotes">Note</label><textarea id="finNotes" data-fin="notes" maxlength="2000" placeholder="Legs heavy after the long run.">${esc(f.notes || '')}</textarea></div>
        <p class="err" id="finErr" role="alert"></p>
        <div class="btns two" style="margin-top:0"><button type="button" class="btn" data-live="back">Back to it</button><button type="submit" class="btn p">Save session</button></div>
        <div class="btns" style="justify-content:center;margin-top:6px"><button type="button" class="btn t" data-live="discard">Discard</button></div>
      </form>`;
  }

  // Last time you did this workout, or the session's load when it isn't from your routine.
  function prevTile(w) {
    const s = L.result || {};
    if (L.templateId) {
      const sc = ctx.scores();
      const prev = ctx.state.workouts.filter((x) => x.id !== w.id && x.templateId === L.templateId && x.startMs < w.startMs && sc.get(x.id)?.fs != null).sort((a, b) => b.startMs - a.startMs)[0];
      if (prev) {
        const p = sc.get(prev.id).fs;
        return tile(2, 'Last time', p, s.fs != null ? `${fmtDayNum(prev.startMs)} · ${signed(s.fs - p)} today` : fmtDayNum(prev.startMs));
      }
      return tile(2, 'Last time', '–', 'first time logging this workout');
    }
    return tile(2, 'Load', s.load || '–', 'effort × minutes');
  }

  // Sets, set types, exercises or an order you changed during the workout, ready to keep in the
  // routine. Null when it matches. Targets you planned stay; doing fewer sets one day changes nothing.
  function templateChange() {
    const t = L.templateId && !L.tplKept && ctx.state.templates.find((x) => x.id === L.templateId);
    if (t && L.reps) {
      const plan = planOf(t), ran = fromRows(L.reps, L.repU, 'aim'), sig = (l) => l.map((x) => `${typeOf(x)}${Math.round(x.m || 0)}`).join();
      return ran.length >= plan.length && sig(ran) !== sig(plan) ? { ...t, ...planFields(ran) } : null;
    }
    if (!t || L.kind !== 'lift') return null;
    const nm = (s) => s.trim().toLowerCase(), old = new Map((t.exercises || []).map((e) => [nm(e.name), e]));
    let changed = false;
    const names = new Set(L.ex.map((e) => nm(e.name)));
    const exercises = L.ex.filter((e) => old.has(nm(e.name)) || e.sets.some((s) => s.done)).map((e) => {
      const p = old.get(nm(e.name)), done = L.saved.exercises?.find((x) => nm(x.name) === nm(e.name))?.sets || [];
      if (!p) { changed = true; return { name: e.name, acc: !!e.acc, ...byField(e), sets: done }; }
      if (byOf(p) !== byOf(e) && done.length) { changed = true; return { ...p, by: byOf(e), sets: done }; }
      if (!p.sets?.length || !done.length) return p; // no fixed sets: it already follows last time
      const sets = Array.from({ length: Math.max(p.sets.length, done.length) }, (_, i) => {
        if (!p.sets[i]) return done[i];
        const { t: _t, ...rest } = p.sets[i];
        return done[i] ? { ...rest, ...typeField(done[i]) } : p.sets[i];
      });
      if (sets.length !== p.sets.length || sets.some((s, i) => typeOf(s) !== typeOf(p.sets[i]))) { changed = true; return { ...p, sets }; }
      return p;
    });
    exercises.push(...(t.exercises || []).filter((e) => !names.has(nm(e.name))));
    if (exercises.some((e, i) => nm(e.name) !== nm(t.exercises?.[i]?.name || ''))) changed = true;
    return changed ? { ...t, exercises } : null;
  }
  async function updateTemplate(b) {
    const t = templateChange(); if (!t) return;
    b.disabled = true;
    try { await ctx.store.saveTemplate(t); L.tplKept = true; save(); draw(); ctx.toast(`${t.name} updated`); }
    catch (ex) { console.error(ex); b.disabled = false; ctx.toast("Couldn't save. Try again."); }
  }

  function savedView() {
    const s = L.result || {}, w = L.saved, sp = sportById(w.sport);
    const all = ctx.allScores();
    const k = kindById(kindOfWorkout(w));
    const mixRows = L.mixBefore && L.mixAfter ? KINDS.map((kk) => { const a = Math.round(L.mixBefore[kk.id]), b = Math.round(L.mixAfter[kk.id]); return `<div><span>${kk.name}</span><span class="bar"><i style="width:${Math.min(100, b * 1.4)}%"></i></span><span>${a === b ? `${b}%` : `<small>${a} →</small> <b>${b}%</b>`}</span></div>`; }).join('') : '';
    const big = s.status === 'recovery' ? 'Rec' : s.fs == null ? '–' : `${s.provisional ? '~' : ''}${s.fs}`;
    const cap = s.status === 'recovery' ? 'Recovery: counts toward load, not scored' : s.fs == null ? (s.why || 'Not scored yet') : `${signed(s.fs - 100)} on your normal${s.provisional ? ', calibrating' : ''}`;
    return `${strip(ic('check', 16), `<b>Saved</b>`, `<b>${fmtDayNum(w.startMs)}</b>`)}
      <h3 class="hd" style="margin-top:18px">Logged.</h3><p class="sub">${esc(w.title || sp.name)} · ${fmtDuration(w.durationSec)} · ${k.name}</p>
      <div class="tiles">${tile(1, 'Field score', big, cap)}${prevTile(w)}</div>
      ${s.fs != null ? `<div class="card" style="margin-top:14px">${workings(s)}</div>` : ''}${splitHtml(w)}
      ${s.fs != null ? `<div class="sec"><div class="lab"><span>Against your normal</span><span class="n">03</span></div><div class="card">${normalMini(all, s.fs)}</div></div>` : ''}
      ${mixRows ? `<div class="sec"><div class="lab"><span>Training mix · 28 days</span><span class="n">04</span></div><div class="mixbar">${mixRows}</div></div>` : ''}
      ${templateChange() ? `<div class="btns"><button type="button" class="btn wide" data-live="tpl-update">Keep these ${L.reps ? 'reps' : 'sets'} in ${esc(L.title)}</button></div>` : ''}
      <div class="btns two"><button type="button" class="btn" data-live="open-saved">Open session</button><button type="button" class="btn p" data-live="done">Done</button></div>`;
  }

  // ------------------------------------------------------------ the clock
  function update() {
    if (!L) return;
    const el = root(), t = elapsed() / 1000;
    el.querySelectorAll('[data-clock="total"],[data-clock="total2"]').forEach((n) => { n.textContent = fmtClock(t); });
    const st = L.steps[L.stepIdx], se = el.querySelector('[data-clock="step"]');
    if (se && st) {
      const sec = stepElapsed() / 1000;
      se.textContent = fmtClock(sec);
      const aim = el.querySelector('[data-clock="aim"]');
      if (aim) aim.textContent = st.aimSec ? (sec <= st.aimSec ? `aim ${fmtClock(st.aimSec)} · ${fmtClock(st.aimSec - sec)} to go` : `aim ${fmtClock(st.aimSec)} · ${fmtClock(sec - st.aimSec)} over`) : L.pauseAt != null ? 'paused' : 'running';
    }
    const rc = el.querySelector('[data-clock="rep"]');
    if (rc && L.repAt != null) { const sec = Math.max(0, (elapsed() - L.repAt) / 1000); rc.textContent = sec < 60 ? sec.toFixed(1) : `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`; }
    const re = el.querySelector('[data-clock="rest"]');
    if (re) {
      const left = L.restUntil ? (L.restUntil - (L.pauseAt ?? now())) / 1000 : 0;
      re.textContent = left > 0 ? fmtClock(left) : L.restUntil ? 'Go' : '';
      el.querySelector('[data-clock="restfill"]').style.width = `${left > 0 ? Math.min(100, (left / L.restFor) * 100) : 0}%`;
      el.querySelector('[data-clock="restlab"]').textContent = left > 0 ? 'Rest · tap to skip' : L.restUntil ? 'Rested' : `Rest starts when you log a ${L.reps ? 'rep' : 'set'}`;
      if (L.restUntil && left <= 0 && !restBuzzed) { restBuzzed = true; navigator.vibrate?.([200, 100, 200]); }
    }
  }

  // ------------------------------------------------------------ actions
  function act(b) {
    const a = b.dataset.live;
    if (a === 'pause') {
      if (L.pauseAt != null) { const gap = now() - L.pauseAt; L.paused += gap; if (L.restUntil) L.restUntil += gap; L.pauseAt = null; wake(true); }
      else { L.pauseAt = now(); wake(false); }
    } else if (a === 'ex') { L.exIdx = +b.dataset.i; L.sel = null; L.typeAt = null; }
    else if (a === 'set-type') { const j = +b.dataset.set; L.typeAt = L.typeAt === j ? null : j; }
    else if (a === 'set-kind') { const s = (L.reps || L.ex[+b.dataset.ex].sets)[+b.dataset.set]; if (b.dataset.t === 'main') delete s.t; else s.t = b.dataset.t; L.typeAt = null; }
    else if (a === 'tpl-update') { updateTemplate(b); return; }
    else if (a === 'adj') {
      const e = L.ex[L.exIdx], cur = e.sets[openSet(e)]; if (!cur) return;
      const k = b.dataset.k, d = +b.dataset.d;
      cur[k] = k === 'reps' && byOf(e) ? stepBy(cur[k], byOf(e), d) : Math.max(0, r1((Number(cur[k]) || 0) + d));
    } else if (a === 'log-set') {
      const e = L.ex[L.exIdx], cur = e.sets[openSet(e)]; if (!cur) return;
      if (byOf(e) && !fromBox(cur.reps, byOf(e))) { ctx.toast(`Add the ${byOf(e) === 'time' ? 'time' : 'distance'} first`); return; }
      cur.done = true; L.sel = null; L.typeAt = null;
      L.restFor = e.acc ? 90 : 180; L.restUntil = (L.pauseAt ?? now()) + L.restFor * 1000; restBuzzed = false;
      navigator.vibrate?.(40);
    } else if (a === 'pick-set') { if (L.repAt != null) { ctx.toast('Stop the clock first'); return; } L.sel = +b.dataset.i; L.typeAt = null; }
    else if (a === 'fixed-set') { L.sel = null; L.typeAt = null; }
    else if (a === 'unlog-set') { const e = L.ex[L.exIdx], s = L.reps ? L.reps[openRep()] : e.sets[openSet(e)]; if (s) s.done = false; L.typeAt = null; }
    else if (a === 'ex-by') {
      const e = L.ex[L.exIdx]; if (e.sets.some((x) => x.done)) { ctx.toast('Sets are logged already. Undo them to switch'); return; }
      e.by = nextBy(byOf(e)); e.last = null; e.plan = { n: e.sets.length, kg: 0, reps: e.by ? '' : 5, rir: '' };
      e.sets.forEach((x) => { x.reps = e.by ? '' : 5; x.rir = e.by ? '' : 2; });
    }
    else if (a === 'bulk') L.bulk = L.bulk ? null : {};
    else if (a === 'bulk-go') {
      const rows = bulkRows(L.bulk || {}, 'aim'); if (!rows) { ctx.toast('Say how many, and a distance or a time'); return; }
      L.reps = L.reps.filter((x) => x.done || x.m || x.aim || x.sec); L.reps.push(...rows.map((x) => ({ ...x, done: false }))); L.bulk = null; L.sel = null;
    }
    else if (a === 'use-reps') { startReps([]); L.repPlan = null; }
    else if (a === 'rep-unit') { const u = L.repU === 'yd' ? 'm' : 'yd'; convertRows(L.reps, L.repU, u); L.repU = u; setRepUnit(u); }
    else if (a === 'rep-add') { const p = L.reps[L.reps.length - 1]; L.reps.push({ m: p?.m ?? '', sec: '', aim: p?.aim ?? '', t: p?.t || 'main', done: false }); }
    else if (a === 'rep-adj') {
      const x = L.reps[openRep()], d = +b.dataset.d; if (!x) return;
      if (b.dataset.k === 'm') x.m = Math.max(0, r1((numOr(x.m) || 0) + d)) || '';
      else x.sec = fmtRep(Math.max(0, (parseRep(x.sec) ?? parseRep(x.aim) ?? 0) + d));
    }
    else if (a === 'rep-start') { if (L.pauseAt != null) { L.paused += now() - L.pauseAt; L.pauseAt = null; wake(true); } L.sel = openRep(); if (L.repEnd) rested(L.reps[L.sel], now() - L.repEnd); L.repAt = elapsed(); L.restUntil = null; L.typeAt = null; navigator.vibrate?.(40); }
    else if (a === 'rep-cancel') L.repAt = null;
    else if (a === 'rep-stop' || a === 'rep-log') {
      const x = L.reps[openRep()]; if (!x) return;
      if (a === 'rep-stop') x.sec = fmtRep(Math.round((elapsed() - L.repAt) / 100) / 10);
      if (!(numOr(x.m) > 0) && !parseRep(x.sec)) { ctx.toast('Add a distance or a time first'); return; }
      if (a === 'rep-log' && L.repEnd) rested(x, now() - L.repEnd - (parseRep(x.sec) || 0) * 1000);
      L.repEnd = now(); x.done = true; L.repAt = null; L.sel = null; L.typeAt = null;
      L.restFor = repRest(x); L.restUntil = (L.pauseAt ?? now()) + L.restFor * 1000; restBuzzed = false;
      navigator.vibrate?.(60);
    }
    else if (a === 'skip-rest') { if (!L.restUntil) return; L.restUntil = L.pauseAt ?? now(); restBuzzed = true; }
    else if (a === 'add-set') {
      const e = L.ex[L.exIdx]; if (!e) return;
      const last = e.sets[e.sets.length - 1] || { kg: 0, reps: 5, rir: 2 };
      e.sets.push({ kg: last.kg, reps: last.reps, rir: last.rir, ...typeField(last), done: false });
    } else if (a === 'add-ex-open') L.addOpen = !L.addOpen;
    else if (a === 'pick-group') L.pick = b.dataset.k;
    else if (a === 'pick-ex') {
      // added already: go to it (its sets may be logged). Otherwise add it and stay on this one.
      const name = b.dataset.name, i = L.ex.findIndex((e) => e.name.trim().toLowerCase() === name.toLowerCase());
      if (i >= 0) { L.exIdx = i; L.sel = null; L.typeAt = null; L.addOpen = false; }
      else { const [e] = liftFrom([{ name, acc: ctx.accDefault(name), sets: null }]); L.ex.push(e); if (L.ex.length === 1) { L.exIdx = 0; L.addOpen = true; } }
    }
    else if (a === 'add-ex') {
      const name = $('#liveExName')?.value.trim(); if (!name) { $('#liveExName')?.focus(); return; }
      const acc = $('#liveExAcc')?.checked ?? ctx.accDefault(name);
      const [e] = liftFrom([{ name, acc, sets: null }]);
      L.ex.push(e); L.exIdx = L.ex.length - 1; L.sel = null; L.typeAt = null; L.addOpen = false;
    } else if (a === 'game') { const k = b.dataset.k; L.games[k] = Math.max(0, L.games[k] + +b.dataset.d); }
    else if (a === 'to-finish') { L.repAt = null; readFin(); L.phase = 'finish'; if (L.pauseAt == null) L.pauseAt = now(); L.fin.durationSec = null; wake(false); }
    else if (a === 'back') { readFin(); L.phase = 'live'; if (L.pauseAt != null) { L.paused += now() - L.pauseAt; L.pauseAt = null; } wake(true); }
    else if (a === 'rpe' || a === 'perf') { readFin(); const n = +b.dataset.n; L.fin[a] = L.fin[a] === n ? null : n; }
    else if (a === 'discard') {
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to discard'; b.classList.add('dng'); return; }
      L = null; save(); close(); ctx.toast('Session discarded'); return;
    } else if (a === 'done') { const id = L.savedId; L = null; save(); close(); ctx.done(id, false); return; }
    else if (a === 'open-saved') { const id = L.savedId; L = null; save(); close(); ctx.done(id, true); return; }
    save(); draw();
  }

  function readFin() {
    const f = $('#finForm'); if (!f) return;
    const v = (k) => f.querySelector(`[data-fin="${k}"]`)?.value;
    if (v('dur') != null) L.fin.durationSec = parseDuration(v('dur'));
    if (v('intention') != null) L.intention = v('intention') || null;
    if (v('dist') != null) L.fin.dist = v('dist');
    if (v('avgHr') != null) L.fin.avgHr = numOr(v('avgHr'));
    if (v('golf') != null) L.fin.golf = numOr(v('golf'));
    if (v('par') != null) L.fin.par = v('par');
    if (v('notes') != null) L.fin.notes = v('notes');
  }

  async function finish(e) {
    e.preventDefault();
    readFin();
    const sp = sportById(L.sport), f = L.fin, err = $('#finErr');
    const dur = f.durationSec ?? Math.round(elapsed() / 1000);
    if (!(dur > 0)) { err.textContent = 'Enter a duration, like 45 (minutes) or 1:05:00.'; return; }
    const it = intentionOf(L.sport, L.intention);
    const w = {
      sport: L.sport, title: L.title, startMs: L.startMs, durationSec: Math.min(dur, 86400), intention: it?.id || null, templateId: L.templateId,
      rpe: f.rpe, notes: String(f.notes || '').slice(0, 2000), recovery: !!(it?.recovery || sp.recovery), source: 'live',
    };
    if (sp.kind === 'cardio') {
      const n = numOr(f.dist);
      w.distanceM = n ? (sp.dist === 'm' ? n : n * perUnit()) : null;
      w.avgHr = f.avgHr && f.avgHr >= 30 && f.avgHr <= 230 ? f.avgHr : null;
      const reps = doneReps();
      if (reps.length) {
        Object.assign(w, repFields(reps));
        if (!sp.speedOnly) w.cardioMode = it?.cardioMode || (w.repM ? 'speed' : 'endurance');
      } else if (it?.cardioMode && !sp.speedOnly && sp.id !== 'walk') w.cardioMode = it.cardioMode;
    }
    if (sp.kind === 'lift') {
      w.exercises = packEx(true).filter((e) => e.sets.length);
    }
    if (sp.outcome === 'games' && (L.games.won || L.games.lost)) w.games = { ...L.games };
    if (sp.outcome === 'golf' && f.golf > 0) w.golf = { score: f.golf };
    if (sp.outcome === 'par') { const p = ctx.parsePar(f.par ?? ''); if (p != null) w.golf = { toPar: p }; }
    if (sp.kind === 'sport') w.perf = f.perf;
    const btn = e.submitter || $('#finForm button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      const before = period(ctx.state.workouts, ctx.scores(), ctx.state.templates);
      const id = await ctx.store.saveWorkout(w);
      const list = [...ctx.state.workouts.filter((x) => x.id !== id), { ...w, id }];
      const sc = scoreAll(list, ctx.state.profile);
      const after = period(list, sc, ctx.state.templates);
      L.phase = 'saved'; L.savedId = id; L.saved = { ...w, id }; L.result = sc.get(id) || {};
      L.mixBefore = before.minutes ? before.pct : null; L.mixAfter = after.pct;
      wake(false); save(); draw(); root().scrollTop = 0;
    } catch (ex) { console.error(ex); err.textContent = "Couldn't save. Try again."; if (btn) btn.disabled = false; }
  }

  root().addEventListener('click', (e) => { const b = e.target.closest('[data-live]'); if (b && L) act(b); });
  sortable(root(), '.xc', (a, b) => { const on = L.ex[L.exIdx]; moveItem(L.ex, a, b); L.exIdx = L.ex.indexOf(on); save(); draw(); });
  root().addEventListener('submit', (e) => { if (e.target.id === 'finForm' && L) finish(e); });
  root().addEventListener('input', (e) => { const k = e.target.dataset.bulk; if (k && L?.bulk) { L.bulk[k] = e.target.value; save(); } });
  root().addEventListener('change', (e) => {
    const k = e.target.dataset.liveIn; if (!k || !L) return;
    if (L.reps) {
      const x = L.reps[openRep()]; if (!x) return;
      x[k] = k === 'm' ? (numOr(e.target.value) > 0 ? numOr(e.target.value) : '') : fmtRep(parseRep(e.target.value)); // 65.2 reads back as 1:05.2
      e.target.value = x[k]; save(); return;
    }
    const e2 = L.ex[L.exIdx], cur = e2?.sets[openSet(e2)]; if (!cur) return;
    if (k === 'reps' && byOf(e2)) { const v = fromBox(e.target.value, byOf(e2)); cur.reps = v ? toBox(v, byOf(e2)) : ''; e.target.value = cur.reps; save(); return; }
    const n = numOr(e.target.value);
    cur[k] = k === 'rir' && e.target.value.trim() === '' ? '' : Math.max(0, n ?? 0);
    save();
  });

  return { startTemplate, startSport, resume, active: () => !!L && L.phase !== 'saved' };
}

