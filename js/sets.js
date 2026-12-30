// SETS: what each set was for, and dragging exercises into order.
//
// A set is a main set unless marked otherwise (`t` on the set: warm, drill, finish or cool). Only main sets
// are scored and numbered, so a warm-up can't pull the Field score down or a burnout push it up.

import { esc } from './fmt.js';
import { ic } from './icons.js';

export const SET_TYPES = [
  { id: 'warm', name: 'Warm-up', tag: 'W' },
  { id: 'main', name: 'Main', tag: '' },
  { id: 'drill', name: 'Drill', tag: 'D' },
  { id: 'finish', name: 'Finisher', tag: 'F' },
  { id: 'cool', name: 'Cool-down', tag: 'C' },
];
export const typeOf = (s) => (SET_TYPES.some((t) => t.id === s?.t) ? s.t : 'main');
export const isMain = (s) => typeOf(s) === 'main';
export const typeName = (s) => SET_TYPES.find((t) => t.id === typeOf(s)).name;
// The stored part: main sets carry no mark, so older sessions read as they always did.
export const typeField = (s) => (isMain(s) ? {} : { t: s.t });

// "W 1 2 3 F": main sets are counted, the others show their letter.
export function setLabels(sets) {
  let n = 0;
  return sets.map((s) => (isMain(s) ? String(++n) : SET_TYPES.find((t) => t.id === s.t).tag));
}

// What moved the needle and what helped. Main sets of counted exercises (or main reps) are scored;
// everything else is supporting work: kept and added up, never scored. `share` is its part of the session.
export function workSplit(w) {
  const main = [], sup = [];
  let all = 0, part = 0;
  const add = (label, n, size, scored) => { (scored ? main : sup).push([label, n]); all += size; if (!scored) part += size; };
  for (const e of w.exercises || []) for (const s of e.sets || []) if (s.reps > 0) add(isMain(s) ? e.name : `${e.name}, ${typeName(s).toLowerCase()}`, 1, 1, isMain(s) && !e.acc);
  const laps = Array.isArray(w.laps) ? w.laps : [], timed = laps.length > 0 && laps.every((r) => r.sec > 0);
  for (const r of laps) add(r, 1, (timed ? r.sec : r.m) || 0, isMain(r));
  if (w.recovery) return { main: [], sup: [...main, ...sup], share: 1 };
  return { main, sup, share: all ? part / all : 0 };
}

// The number at the start of a set. Tap it to say what the set was for.
export const typeBtn = (attr, i, j, label, s, open) => `<button type="button" class="k st-${typeOf(s)}" ${attr}="set-type" data-ex="${i}" data-set="${j}" aria-expanded="${open}" aria-label="Set ${j + 1}, ${typeName(s)}. Change type">${label}</button>`;
export const typeMenu = (attr, i, j, s) => `<div class="stypes" role="group" aria-label="What was set ${j + 1} for?">${SET_TYPES.map((t) => `<button type="button" ${attr}="set-kind" data-ex="${i}" data-set="${j}" data-t="${t.id}" aria-pressed="${typeOf(s) === t.id}">${t.name}</button>`).join('')}</div>`;

// Sets planned without reps take them from last time: the same type of set, in the same place.
export function fillSets(sets, last) {
  const seen = {};
  return sets.map((s) => {
    const t = typeOf(s), i = seen[t] = (seen[t] ?? -1) + 1;
    if (s.reps > 0 || !last?.length) return s;
    const same = last.filter((x) => typeOf(x) === t), from = same.length ? same : last;
    const p = from[Math.min(i, from.length - 1)];
    return { ...s, kg: s.kg || p.kg, reps: p.reps, rir: s.rir ?? p.rir, ...(p.sec ? { sec: p.sec } : {}), ...(p.m ? { m: p.m } : {}) };
  });
}

// ------------------------------------------------------------ drag to reorder
export const grip = (name) => `<button type="button" class="grip" aria-label="Move ${esc(name || 'exercise')}. Drag, or use the arrow keys">${ic('grip', 18)}</button>`;

// Drag an item by its .grip. The dragged element stays in the page and the others move around it,
// because a phone drops the touch if the element under the finger is taken out.
export function sortable(root, itemSel, onMove) {
  const listOf = (item) => [...item.parentElement.children].filter((x) => x.matches(itemSel));
  root.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.grip'), item = g?.closest(itemSel);
    if (!item || e.button > 0) return;
    e.preventDefault();
    const box = item.parentElement, from = listOf(item).indexOf(item);
    let sc = box;
    while (sc && !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    const y0 = item.getBoundingClientRect().top;
    box.classList.add('sorting'); item.classList.add('dragging'); // cards fold to their names while sorting
    if (sc) sc.scrollTop += item.getBoundingClientRect().top - y0;
    navigator.vibrate?.(20);
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const x = ev.clientX, y = ev.clientY;
      if (sc) { if (y < 90) sc.scrollTop -= 10; else if (y > innerHeight - 90) sc.scrollTop += 10; }
      const list = listOf(item), at = list.indexOf(item);
      // Is the finger past the middle of this one? Chips read left to right, then down; cards only down.
      const past = (r, dir) => {
        const mid = r.width > box.clientWidth * 0.6 ? y - (r.top + r.height / 2) : x - (r.left + r.width / 2);
        return dir > 0 ? y > r.bottom + 6 || (y > r.top && mid > 0) : y < r.top - 6 || (y < r.bottom && mid < 0);
      };
      const rects = list.map((el) => el.getBoundingClientRect());
      let to = at;
      while (to < list.length - 1 && past(rects[to + 1], 1)) to++;
      if (to === at) while (to > 0 && past(rects[to - 1], -1)) to--;
      if (to > at) for (let i = at + 1; i <= to; i++) box.insertBefore(list[i], item);
      if (to < at) { const ref = item.nextSibling; for (let i = to; i < at; i++) box.insertBefore(list[i], ref); }
    };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
      const to = listOf(item).indexOf(item);
      box.classList.remove('sorting'); item.classList.remove('dragging');
      if (to !== from) onMove(from, to);
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  });
  root.addEventListener('keydown', (e) => {
    const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key], item = d && e.target.closest('.grip')?.closest(itemSel);
    if (!item) return;
    e.preventDefault();
    const list = listOf(item), from = list.indexOf(item), to = from + d;
    if (to < 0 || to >= list.length) return;
    onMove(from, to);
    root.querySelectorAll(`${itemSel} .grip`)[to]?.focus();
  });
}
export const moveItem = (list, from, to) => list.splice(to, 0, ...list.splice(from, 1));
