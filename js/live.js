// LIVE: a session as it happens. A run with reps (tap at the end of each step), a lift (log each
// set, rest timer between), or a match (clock and games). The session is kept in this browser as you
// go, so closing the app doesn't lose it. Finishing asks a few questions, saves it, and shows the score.

import { sportById } from './sports.js';
import { scoreAll } from './fieldscore.js';
import { intentionsFor, intentionOf, KINDS, kindById, kindOfWorkout } from './routine.js';
import { typeBtn, typeMenu, typeField, typeOf, typeName, isMain, setLabels, fillSets, grip, sortable, moveItem } from './sets.js';
import { period } from './stats.js';
import { normalMini } from './charts.js';
import { ic } from './icons.js';
import { pickerHtml, allNames, defaultGroup } from './exercises.js';
import { esc, fmtClock, fmtDuration, fmtDayNum, fmtW, kgTo, toKg, wUnit, distUnit, perUnit, numOr, parseDuration, signed } from './fmt.js';

const KEY = 'ascent.live';
const $ = (s, el = document) => el.querySelector(s);
const r1 = (n) => Math.round(n * 10) / 10;

export function createLive(ctx) {
  let L = null, tick = null, lock = null, restBuzzed = false;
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
  function cardioSteps(t, sp) {
    if (t?.repM && t?.repCount) {
      const jog = t.repM <= 400 ? 180 : 120, steps = [{ name: 'Warm-up', kind: 'warm', aimSec: 600 }];
      for (let i = 1; i <= t.repCount; i++) {
        steps.push({ name: `Rep ${i}`, kind: 'rep', aimSec: t.repSec || null, repM: t.repM });
        if (i < t.repCount) steps.push({ name: 'Recovery', kind: 'jog', aimSec: jog });
      }
      steps.push({ name: 'Cool-down', kind: 'cool', aimSec: 600 });
      return steps;
    }
    return [{ name: intentionOf(t?.sport, t?.intention)?.name || sp.name, kind: 'main', aimSec: t?.durationMin ? t.durationMin * 60 : null }];
  }
  function liftFrom(exercises) {
    return (exercises || []).map((e) => {
      const last = ctx.lastSetsFor(e.name);
      const sets = (e.sets?.length ? fillSets(e.sets, last) : last || [{ kg: 0, reps: 5, rir: 2 }]).map((s) => ({ kg: s.kg ? r1(kgTo(s.kg)) : 0, reps: s.reps ?? 5, rir: s.rir ?? 2, ...typeField(s), done: false }));
      const mains = sets.filter(isMain), { kg, reps, rir } = mains[0] || sets[0]; // the plan, kept as it was while sets change
      return { name: e.name, acc: !!e.acc, sets, plan: { n: mains.length || sets.length, kg, reps, rir }, last: last ? last.map((s) => ({ kg: s.kg ? r1(kgTo(s.kg)) : 0, reps: s.reps, rir: s.rir })) : null };
    });
  }
  function startTemplate(t) {
    if (L && !confirmReplace()) return;
    const sp = sportById(t.sport);
    L = base(t.sport, { title: t.name, templateId: t.id, intention: t.intention || null, target: t.target || '', plan: { distanceM: t.distanceM || null, durationMin: t.durationMin || null } });
    if (sp.kind === 'cardio') L.steps = cardioSteps(t, sp);
    if (sp.kind === 'lift') L.ex = liftFrom(t.exercises);
    begin();
  }
  function startSport(sport) {
    if (L && !confirmReplace()) return;
    const sp = sportById(sport);
    L = base(sport, { plan: {} });
    if (sp.kind === 'cardio') L.steps = cardioSteps(null, sp);
    begin();
  }
  const confirmReplace = () => window.confirm('A session is already running. Discard it and start this one?');
  function begin() { save(); open(); wake(true); }

  function resume() {
    try { L = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { L = null; }
    if (!L || L.v !== 1) { L = null; return false; }
    if (L.phase === 'saved') { L = null; save(); return false; }
    open();
    if (L.phase === 'live' && L.pauseAt == null) wake(true);
    return true;
  }

  // ------------------------------------------------------------ drawing
  function open() {
    root().hidden = false; document.body.style.overflow = 'hidden';
    draw();
    clearInterval(tick); tick = setInterval(update, 500);
  }
  function close() {
    clearInterval(tick); tick = null; wake(false);
    root().hidden = true; root().innerHTML = ''; document.body.style.overflow = '';
  }
  const strip = (left, mid, right) => `<div class="strip"><span>${left}</span><span>${mid}</span><span>${right}</span></div>`;
  const tile = (n, lab, big, cap, cls = '') => `<div class="tile ${cls}"><div class="lab"><span>${lab}</span><span class="n">${String(n).padStart(2, '0')}</span></div><div class="big"${big.attr ? ` ${big.attr}` : ''}>${big.html ?? big}</div><div class="cap"${cap?.attr ? ` ${cap.attr}` : ''}>${cap?.html ?? cap ?? ''}</div></div>`;

  function draw() {
    const el = root();
    if (!L) return;
    const html = L.phase === 'finish' ? finishView() : L.phase === 'saved' ? savedView() : L.kind === 'lift' ? liftView() : L.kind === 'cardio' ? cardioView() : sportView();
    el.innerHTML = `<div class="live-in">${html}</div>`;
    update();
  }
  const liveStrip = () => strip(`<span class="dot"></span><b>${L.pauseAt != null ? 'Paused' : 'Live'}</b>`, `<b>${esc(L.title)}</b>`, `<b data-clock="total">0:00</b>`);
  const pauseBtn = () => `<button type="button" class="btn" data-live="pause">${ic(L.pauseAt != null ? 'play' : 'pause', 18)}${L.pauseAt != null ? 'Resume' : 'Pause'}</button>`;
  const finishLink = () => `<div class="btns" style="justify-content:center;margin-top:16px"><button type="button" class="btn t" data-live="to-finish">Finish session</button></div>`;

  function cardioView() {
    const st = L.steps[L.stepIdx], multi = L.steps.length > 1, reps = L.steps.filter((s) => s.kind === 'rep' && s.sec);
    const best = reps.length ? Math.min(...reps.map((s) => s.sec)) : null;
    return `${liveStrip()}
      ${L.target ? `<p class="sub" style="margin:12px 0 0">${esc(L.target)}</p>` : ''}
      <div class="tiles">
        <div class="tile inv wide"><div class="lab"><span>Now · ${esc(st.name)}</span><span class="n">${multi ? `${L.stepIdx + 1} of ${L.steps.length}` : '01'}</span></div>
          <div class="clock" data-clock="step">0:00</div><div class="cap" data-clock="aim"></div></div>
        ${tile(2, 'Total', { html: '0:00', attr: 'data-clock="total2"' }, L.plan?.durationMin ? `plan ${L.plan.durationMin} min` : 'moving and resting')}
        ${tile(3, reps.length ? 'Best rep' : 'Steps', best ? fmtClock(best) : `${L.stepIdx}<small>/${L.steps.length}</small>`, best ? `${reps.length} reps · ${st.repM || reps[0].repM} m` : multi ? 'done' : 'one steady piece')}
      </div>
      ${multi ? `<div class="sec"><div class="lab"><span>The plan</span><span class="n">04</span></div>
        <table class="steps"><tbody>${L.steps.map((s, i) => `<tr class="${i < L.stepIdx ? 'done' : i === L.stepIdx ? 'now' : ''}"><td>${i < L.stepIdx ? ic('check', 15) : i === L.stepIdx ? '<span class="dot"></span>' : ''}</td><td>${esc(s.name)}${s.repM ? ` <span class="mu">· ${s.repM} m</span>` : ''}</td><td class="n mu">${s.aimSec ? fmtClock(s.aimSec) : ''}</td><td class="n">${s.sec ? fmtClock(s.sec) : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="btns two">${pauseBtn()}${multi && L.stepIdx < L.steps.length - 1 ? `<button type="button" class="btn p" data-live="next-step">${L.steps[L.stepIdx].kind === 'rep' ? 'End rep' : 'Next step'}</button>` : `<button type="button" class="btn p" data-live="to-finish">Finish</button>`}</div>
      ${multi && L.stepIdx < L.steps.length - 1 ? finishLink() : ''}`;
  }

  // The set being worked on: one you tapped, or the first not logged yet.
  const openSet = (e) => (e.sets[L.sel] ? L.sel : e.sets.findIndex((s) => !s.done));
  const setName = (s, label) => (isMain(s) ? `set ${label}` : typeName(s).toLowerCase());
  const setKey = (i, label, s) => typeBtn('data-live', L.exIdx, i, label, s, L.typeAt === i);
  function closedRow(s, i, label) {
    const cell = (v, k) => `<button type="button" class="v" data-live="pick-set" data-i="${i}" aria-label="${k} ${v}. Edit ${setName(s, label)}">${v}</button>`;
    return `<div class="lrow${s.done ? ' done' : ''}">${setKey(i, label, s)}${cell(s.kg || 'bw', wUnit())}${cell(s.reps, 'Reps')}${cell(s.rir === '' || s.rir == null ? '–' : s.rir, 'RIR')}<span>${s.done ? ic('check', 18) : ''}</span></div>${L.typeAt === i ? typeMenu('data-live', L.exIdx, i, s) : ''}`;
  }
  function openRow(e, i, label) {
    const s = e.sets[i], name = setName(s, label), kg = wUnit() === 'lb' ? 5 : 2.5;
    const step = (k, lab, d, less, more, aria, mode) => `<div class="stp"><span class="llab">${lab}</span><div class="sg big"><input inputmode="${mode}" data-live-in="${k}" value="${s[k] ?? ''}" aria-label="${aria}"><button type="button" data-live="adj" data-k="${k}" data-d="${-d}" aria-label="${less}">${ic('minus', 20)}</button><button type="button" data-live="adj" data-k="${k}" data-d="${d}" aria-label="${more}">${ic('plus', 20)}</button></div></div>`;
    return `<div class="lopen" aria-current="step"><div class="ltop">${setKey(i, label, s)}<b>${s.done ? `Fixing ${name}` : name[0].toUpperCase() + name.slice(1)}</b></div>
      ${L.typeAt === i ? typeMenu('data-live', L.exIdx, i, s) : ''}
      <div class="three">${step('kg', wUnit().toUpperCase(), kg, 'Less weight', 'More weight', 'Weight', 'decimal')}${step('reps', 'REPS', 1, 'One rep fewer', 'One rep more', 'Reps', 'numeric')}${step('rir', 'RIR', 1, 'Less in reserve', 'More in reserve', 'Reps in reserve', 'numeric')}</div>
      ${s.done ? `<div class="btns two"><button type="button" class="btn" data-live="unlog-set">Not done yet</button><button type="button" class="btn p" data-live="fixed-set">Done</button></div>`
        : `<button type="button" class="btn dng wide" data-live="log-set">${ic('check', 18)}Log ${name}</button>`}</div>`;
  }

  function liftView() {
    if (!L.ex.length) return `${liveStrip()}<h3 class="hd" style="margin-top:18px">First exercise.</h3><p class="sub">Pick it or type it, then log your sets as you go.</p>${addExForm()}
      <div class="btns two">${pauseBtn()}<button type="button" class="btn p" data-live="to-finish">Finish</button></div>`;
    const e = L.ex[L.exIdx], si = openSet(e);
    const tgt = e.plan || { n: e.sets.length, ...e.sets[0] }, labels = setLabels(e.sets), left = e.sets.some((s) => !s.done);
    const lastTxt = e.last ? e.last.map((s) => `${s.kg || 'bw'} × ${s.reps}`).slice(0, 4).join(', ') : null;
    const next = L.ex.findIndex((x, i) => i !== L.exIdx && x.sets.some((s) => !s.done));
    return `${liveStrip()}
      <div class="exlist">${L.ex.map((x, i) => `<div class="chip xc${x.sets.every((s) => s.done) ? ' done' : ''}${i === L.exIdx ? ' on' : ''}">${L.ex.length > 1 ? grip(x.name) : ''}<button type="button" data-live="ex" data-i="${i}" aria-pressed="${i === L.exIdx}">${x.sets.every((s) => s.done) ? ic('check', 14) : ''}${esc(x.name)}${x.acc ? ' · acc' : ''}</button></div>`).join('')}<button type="button" class="chip" data-live="add-ex-open" aria-expanded="${!!L.addOpen}">${ic(L.addOpen ? 'close' : 'plus', 14)}${L.addOpen ? 'Done adding' : 'Exercise'}</button></div>
      ${L.addOpen ? `<div id="addEx">${addExForm()}</div>` : ''}
      <div class="lab" style="margin-top:8px"><span>Exercise ${L.exIdx + 1} of ${L.ex.length}${e.acc ? ' · accessory, not in the score' : ''}</span><span class="n">01</span></div>
      <h3 class="hd">${esc(e.name)}.</h3>
      <p class="sub">Target ${tgt.n} × ${tgt.reps} at ${tgt.kg ? `${tgt.kg} ${wUnit()}` : 'bodyweight'}${tgt.rir !== '' && tgt.rir != null ? `, RIR ${tgt.rir}` : ''}.${lastTxt ? ` Last time: ${lastTxt}.` : ''}</p>
      <button type="button" class="restbar" data-live="skip-rest"><i data-clock="restfill"></i><span data-clock="restlab"></span><b data-clock="rest"></b></button>
      <div class="lsets"><div class="lrow lhead"><span>Set</span><span>${wUnit().toUpperCase()}</span><span>REPS</span><span>RIR</span><span></span></div>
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

  function finishView() {
    const sp = sportById(L.sport), f = L.fin, dur = f.durationSec ?? Math.round(elapsed() / 1000);
    const reps = L.steps.filter((s) => s.kind === 'rep' && s.sec), its = intentionsFor(L.sport);
    const dist = f.dist ?? (L.plan?.distanceM ? +(L.plan.distanceM / (sp.dist === 'm' ? 1 : perUnit())).toFixed(sp.dist === 'm' ? 0 : 2) : reps.length ? reps.length * reps[0].repM : '');
    const dUnit = sp.dist === 'm' ? 'm' : distUnit();
    const doneSets = L.ex.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
    return `${strip(`${ic('check', 16)}`, `<b>${esc(L.title)}</b>`, `<b>${fmtClock(dur)}</b>`)}
      <h3 class="hd" style="margin-top:18px">Finish.</h3>
      <p class="sub">${sp.kind === 'lift' ? `${doneSets} set${doneSets === 1 ? '' : 's'} logged.` : reps.length ? `${reps.length} reps, best ${fmtClock(Math.min(...reps.map((s) => s.sec)))}.` : 'A few details, then it’s saved.'}</p>
      <form class="form" id="finForm" novalidate>
        <div class="grid2"><div class="field"><label class="lb" for="finDur">Duration</label><input id="finDur" data-fin="dur" inputmode="numeric" value="${fmtClock(dur)}"></div>
        <div class="field"><label class="lb" for="finInt">Intention</label><select id="finInt" data-fin="intention"><option value="">Not set</option>${its.map((i) => `<option value="${i.id}" ${i.id === L.intention ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div></div>
        ${sp.kind === 'cardio' ? `<div class="grid2"><div class="field"><label class="lb" for="finDist">Distance (${dUnit})</label><input id="finDist" data-fin="dist" inputmode="decimal" value="${dist}"></div>
          <div class="field"><label class="lb" for="finHr">Avg heart rate</label><input id="finHr" data-fin="avgHr" inputmode="numeric" value="${f.avgHr ?? ''}" placeholder="optional"></div></div>` : ''}
        ${sp.outcome === 'golf' ? `<div class="field"><label class="lb" for="finGolf">Score</label><input id="finGolf" data-fin="golf" inputmode="numeric" value="${f.golf ?? ''}"></div>` : ''}
        ${sp.kind === 'sport' && sp.outcome !== 'golf' ? `<fieldset><legend class="lb">How well did you play?</legend><div class="seg">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-live="perf" data-n="${n}" aria-pressed="${f.perf === n}">${n}</button>`).join('')}</div></fieldset>` : ''}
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
    if (!t || L.kind !== 'lift') return null;
    const nm = (s) => s.trim().toLowerCase(), old = new Map((t.exercises || []).map((e) => [nm(e.name), e]));
    let changed = false;
    const names = new Set(L.ex.map((e) => nm(e.name)));
    const exercises = L.ex.filter((e) => old.has(nm(e.name)) || e.sets.some((s) => s.done)).map((e) => {
      const p = old.get(nm(e.name)), done = L.saved.exercises?.find((x) => nm(x.name) === nm(e.name))?.sets || [];
      if (!p) { changed = true; return { name: e.name, acc: !!e.acc, sets: done }; }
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
      ${s.fs != null ? `<div class="sec"><div class="lab"><span>Against your normal</span><span class="n">03</span></div><div class="card">${normalMini(all, s.fs)}</div></div>` : ''}
      ${mixRows ? `<div class="sec"><div class="lab"><span>Training mix · 28 days</span><span class="n">04</span></div><div class="mixbar">${mixRows}</div></div>` : ''}
      ${templateChange() ? `<div class="btns"><button type="button" class="btn wide" data-live="tpl-update">Keep these sets in ${esc(L.title)}</button></div>` : ''}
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
    const re = el.querySelector('[data-clock="rest"]');
    if (re) {
      const left = L.restUntil ? (L.restUntil - (L.pauseAt ?? now())) / 1000 : 0;
      re.textContent = left > 0 ? fmtClock(left) : L.restUntil ? 'Go' : '';
      el.querySelector('[data-clock="restfill"]').style.width = `${left > 0 ? Math.min(100, (left / L.restFor) * 100) : 0}%`;
      el.querySelector('[data-clock="restlab"]').textContent = left > 0 ? 'Rest · tap to skip' : L.restUntil ? 'Rested' : 'Rest starts when you log a set';
      if (L.restUntil && left <= 0 && !restBuzzed) { restBuzzed = true; navigator.vibrate?.([200, 100, 200]); }
    }
  }

  // ------------------------------------------------------------ actions
  function act(b) {
    const a = b.dataset.live;
    if (a === 'pause') {
      if (L.pauseAt != null) { const gap = now() - L.pauseAt; L.paused += gap; if (L.restUntil) L.restUntil += gap; L.pauseAt = null; wake(true); }
      else { L.pauseAt = now(); wake(false); }
    } else if (a === 'next-step') {
      const st = L.steps[L.stepIdx]; st.sec = Math.round(stepElapsed() / 1000);
      L.stepAt = elapsed(); L.stepIdx = Math.min(L.steps.length - 1, L.stepIdx + 1);
      navigator.vibrate?.(60);
    } else if (a === 'ex') { L.exIdx = +b.dataset.i; L.sel = null; L.typeAt = null; }
    else if (a === 'set-type') { const j = +b.dataset.set; L.typeAt = L.typeAt === j ? null : j; }
    else if (a === 'set-kind') { const s = L.ex[+b.dataset.ex].sets[+b.dataset.set]; if (b.dataset.t === 'main') delete s.t; else s.t = b.dataset.t; L.typeAt = null; }
    else if (a === 'tpl-update') { updateTemplate(b); return; }
    else if (a === 'adj') {
      const e = L.ex[L.exIdx], cur = e.sets[openSet(e)]; if (!cur) return;
      const k = b.dataset.k, d = +b.dataset.d;
      cur[k] = Math.max(0, r1((Number(cur[k]) || 0) + d));
      // later sets follow the weight you settle on
      if (k === 'kg' && !cur.done) e.sets.forEach((s) => { if (!s.done && typeOf(s) === typeOf(cur)) s.kg = cur.kg; });
    } else if (a === 'log-set') {
      const e = L.ex[L.exIdx], cur = e.sets[openSet(e)]; if (!cur) return;
      cur.done = true; L.sel = null; L.typeAt = null;
      L.restFor = e.acc ? 90 : 180; L.restUntil = (L.pauseAt ?? now()) + L.restFor * 1000; restBuzzed = false;
      navigator.vibrate?.(40);
    } else if (a === 'pick-set') { L.sel = +b.dataset.i; L.typeAt = null; }
    else if (a === 'fixed-set') { L.sel = null; L.typeAt = null; }
    else if (a === 'unlog-set') { const e = L.ex[L.exIdx], s = e.sets[openSet(e)]; if (s) s.done = false; L.typeAt = null; }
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
    else if (a === 'to-finish') { readFin(); L.phase = 'finish'; if (L.pauseAt == null) L.pauseAt = now(); L.fin.durationSec = null; wake(false); }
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
      const reps = L.steps.filter((s) => s.kind === 'rep' && s.sec);
      if (reps.length) {
        const best = reps.reduce((a, s) => (s.sec < a.sec ? s : a));
        w.repM = best.repM; w.repSec = best.sec; w.cardioMode = 'speed';
        w.laps = reps.map((s) => ({ m: s.repM, sec: s.sec }));
      } else if (it?.cardioMode && !sp.speedOnly && sp.id !== 'walk') w.cardioMode = it.cardioMode;
    }
    if (sp.kind === 'lift') {
      w.exercises = L.ex.map((e) => ({ name: e.name, acc: !!e.acc, sets: e.sets.filter((s) => s.done && s.reps > 0).map((s) => ({ kg: s.kg ? Math.round(toKg(Number(s.kg)) * 100) / 100 : 0, reps: Number(s.reps), rir: s.rir === '' || s.rir == null ? null : Number(s.rir), ...typeField(s) })) })).filter((e) => e.sets.length);
    }
    if (sp.outcome === 'games' && (L.games.won || L.games.lost)) w.games = { ...L.games };
    if (sp.outcome === 'golf' && f.golf > 0) w.golf = { score: f.golf };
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
  root().addEventListener('change', (e) => {
    const k = e.target.dataset.liveIn; if (!k || !L) return;
    const e2 = L.ex[L.exIdx], cur = e2?.sets[openSet(e2)]; if (!cur) return;
    const n = numOr(e.target.value);
    cur[k] = k === 'rir' && e.target.value.trim() === '' ? '' : Math.max(0, n ?? 0);
    if (k === 'kg' && !cur.done) L.ex[L.exIdx].sets.forEach((s) => { if (!s.done && typeOf(s) === typeOf(cur)) s.kg = cur.kg; });
    save();
  });

  return { startTemplate, startSport, resume, active: () => !!L && L.phase !== 'saved' };
}

