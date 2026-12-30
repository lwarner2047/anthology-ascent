// THE WORKING: the two halves of a score and how much each one counted, and what moved it.

import { esc } from './fmt.js';
import { repSummary } from './reps.js';
import { workSplit } from './sets.js';
import { scaleHtml } from './scale.js';

const pts = (v) => (v > 0 ? `+${v}` : v < 0 ? `\u2212${-v}` : '0');
export function workings(s) {
  const h = s.mode === 'lift' ? s.halves : s.base, pc = (v) => `${Math.round(v * 100)}%`;
  const box = (name, big, cap) => `<div><span class="lb">${name}</span><b>${big}</b><span>${cap}</span></div>`;
  let two = '';
  if (s.test === 'held' && h?.two != null) two = box('Average rep', h.two, 'on its own') + box('Amount', pts(h.amount), 'points for how many you held');
  else if (h?.w1 != null) two = box('Best effort', h.one, `counts ${pc(h.w1)}`) + box('Sustained', h.two, `counts ${pc(h.w2)}${h.limit ? ', at its limit' : ''}`);
  if (s.parts) two = '';
  const parts = s.parts ? `<table class="extable" style="margin-top:10px"><tbody>${s.parts.map((p) => `<tr><td>${esc(p.label)}<span class="lb">${p.n} rep${p.n === 1 ? '' : 's'}</span></td><td>${p.fs == null ? '–' : `${p.live ? '' : '~'}${p.fs}`}</td></tr>`).join('')}</tbody></table><p class="why">Each distance is compared with your own at that distance, then averaged by how many you did.</p>` : '';
  return `${scaleHtml(s.a)}${parts}${two ? `<div class="halves">${two}</div>` : ''}${two && s.mode === 'lift' && !s.provisional ? '<p class="why">Blended, then compared with your past lift days.</p>' : ''}`;
}

// What moved the needle, and what supported it.
export function splitHtml(w) {
  const { main, sup } = workSplit(w);
  if (!sup.length) return '';
  const say = (l) => {
    if (typeof l[0]?.[0] === 'object') return esc(repSummary(l.map((x) => x[0]), false));
    const by = new Map(); for (const [n, k] of l) by.set(n, (by.get(n) || 0) + k);
    return [...by].map(([n, k]) => `${esc(n)} × ${k}`).join(' · ');
  };
  return `<section class="split">${main.length ? `<div><span class="lb ink">Moved the needle</span>${say(main)}</div>` : ''}<div><span class="lb">Supported it</span>${say(sup)}</div></section>`;
}
