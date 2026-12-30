// COMMON EXERCISES: a starting list so lifts can be picked rather than typed.
//
// The picker shows your own exercises first ("Yours"), then these by group. Where one of yours
// matches a common name (case aside), your spelling is used, so scores stay in one group.

import { esc } from './fmt.js';
import { ic } from './icons.js';

export const COMMON = [
  ['push', 'Push', ['Bench press', 'Incline bench press', 'Dumbbell bench press', 'Incline dumbbell press', 'Overhead press', 'Dumbbell shoulder press', 'Push press', 'Push-up', 'Dip', 'Chest fly', 'Lateral raise', 'Triceps pushdown', 'Skull crusher', 'Overhead triceps extension']],
  ['pull', 'Pull', ['Deadlift', 'Pull-up', 'Chin-up', 'Barbell row', 'Dumbbell row', 'Lat pulldown', 'Seated cable row', 'Face pull', 'Rear delt fly', 'Shrug', 'Biceps curl', 'Hammer curl']],
  ['legs', 'Legs', ['Back squat', 'Front squat', 'Goblet squat', 'Romanian deadlift', 'Leg press', 'Bulgarian split squat', 'Lunge', 'Step-up', 'Hip thrust', 'Leg curl', 'Leg extension', 'Calf raise']],
  ['core', 'Core', ['Plank', 'Side plank', 'Hanging leg raise', 'Ab wheel rollout', 'Cable crunch', 'Pallof press', 'Dead bug', 'Russian twist', 'Hollow hold', 'Superman hold', 'Reverse plank']],
  ['power', 'Power', ['Power clean', 'Hang clean', 'Clean and jerk', 'Snatch', 'Box jump', 'Kettlebell swing', 'Medicine ball slam', 'Broad jump', 'Triple broad jump', 'Vertical jump', 'Depth jump', 'Pogo jumps', 'Medicine ball throw']],
  ['holds', 'Holds', ['Horse stance', 'Wall sit', 'Push-up hold', 'L-sit', 'Dead hang', 'Farmer’s carry', 'Suitcase carry', 'Handstand hold']],
];

const norm = (s) => String(s || '').trim().toLowerCase();

// Every name for typing suggestions: yours first, then the common ones you haven't used.
export function allNames(yours) {
  const seen = new Set(yours.map(norm));
  return [...yours, ...COMMON.flatMap(([, , list]) => list).filter((n) => !seen.has(norm(n)))];
}

export const defaultGroup = (yours) => (yours.length ? 'yours' : 'push');

// The picker: group tabs, then the group's exercises as chips. Chosen ones show pressed.
// attr is the data attribute the page's click handler reads (data-act in sheets, data-live live).
export function pickerHtml({ group, yours, chosen, attr = 'data-act', hint = 'Tap to add. Tap again to remove.' }) {
  const mine = new Map(yours.map((n) => [norm(n), n]));
  const tabs = [...(yours.length ? [['yours', 'Yours']] : []), ...COMMON.map(([id, name]) => [id, name])];
  const g = tabs.some(([id]) => id === group) ? group : tabs[0][0];
  const names = g === 'yours' ? yours.slice(0, 30) : COMMON.find(([id]) => id === g)[2].map((n) => mine.get(norm(n)) || n);
  const on = new Set(chosen.map(norm));
  return `<div class="picker">
    <div class="ptabs" role="group" aria-label="Exercise groups">${tabs.map(([id, name]) => `<button type="button" ${attr}="pick-group" data-k="${id}" aria-pressed="${id === g}">${name}</button>`).join('')}</div>
    <div class="chips">${names.map((n) => `<button type="button" class="chip" ${attr}="pick-ex" data-name="${esc(n)}" aria-pressed="${on.has(norm(n))}">${on.has(norm(n)) ? ic('check', 14) : ''}${esc(n)}</button>`).join('')}</div>
    ${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
}
