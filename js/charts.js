// CHARTS: every picture in the app, drawn as SVG strings from plain numbers.
// Ink is currentColor, labels use --mu, the one thing that needs you uses --ac, and --pa is the
// surface the chart sits on (for halos behind labels). Thin lines, small squares, no hatching.

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86400000;
const f1 = (n) => (Math.round(n * 10) / 10).toString();
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const halo = 'paint-order="stroke" stroke="var(--pa)" stroke-width="3" stroke-linejoin="round"';
const T = (x, y, txt, o = {}) => `<text x="${f1(x)}" y="${f1(y)}"${o.a ? ` text-anchor="${o.a}"` : ''} class="${o.c || 'tm'}"${o.fill ? ` fill="${o.fill}"` : ''}${o.halo ? ` ${halo}` : ''}>${txt}</text>`;
const svg = (W, H, body, label) => `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${label}">${body}</svg>`;
const L = (x1, y1, x2, y2, o = '') => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" ${o}/>`;

// ---------------------------------------------------------------- Your normal
// All-time scores above the axis (thin lines, in bins of 2.5), the last 28 days mirrored below it
// in heavy ink, so the recent sessions can't be missed against the shape they're judged by.
export function normalChart(all, recent) {
  const W = 300, H = 212, x0 = 6, x1 = 294, lo = 55, hi = 145, X = (v) => x0 + ((v - lo) * (x1 - x0)) / (hi - lo);
  const base = 104, bin = (v) => Math.round((clamp(v, lo, hi) - lo) / 2.5);
  const nb = Math.round((hi - lo) / 2.5) + 1, A = new Array(nb).fill(0), R = new Array(nb).fill(0);
  all.forEach((v) => A[bin(v)]++); recent.forEach((v) => R[bin(v)]++);
  const ma = Math.max(1, ...A), mr = Math.max(1, ...R);
  const YA = (c) => base - (c / ma) * 74, YR = (c) => base + 6 + (c / mr) * 52;
  let s = '';
  [[70, '70'], [85, '85'], [100, '100'], [115, '115'], [130, '130']].forEach(([v, t]) => {
    s += L(X(v), 20, X(v), base + 60, `stroke="currentColor" stroke-width="${v === 100 ? .8 : .4}" opacity="${v === 100 ? .6 : .3}" ${v === 100 ? '' : 'stroke-dasharray="2 2"'}`);
    s += T(X(v), H - 6, t, { a: 'middle', c: v === 100 ? 'tn' : 'tm' });
  });
  s += T(X(100), 14, 'NORMAL', { a: 'middle' });
  // all time
  A.forEach((c, i) => { if (!c) return; const x = X(lo + i * 2.5); s += L(x, base, x, YA(c), 'stroke="currentColor" stroke-width=".8" opacity=".5"') + `<rect x="${f1(x - 1.8)}" y="${f1(YA(c) - 1)}" width="3.6" height="2" fill="currentColor" opacity=".5"/>`; });
  // the bell your scores fade toward
  if (all.length >= 8) {
    const m = mean(all), sd = Math.sqrt(mean(all.map((v) => (v - m) ** 2))) || 15, peak = (all.length * 2.5) / (sd * Math.sqrt(2 * Math.PI));
    const pts = []; for (let v = lo; v <= hi; v += 1) { const z = (v - m) / sd; pts.push(`${f1(X(v))},${f1(base - (Math.min(peak * Math.exp(-z * z / 2), ma * 1.08) / ma) * 74)}`); }
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width=".7" opacity=".55" stroke-dasharray="1 1.8"/>`;
  }
  s += L(0, base, W, base, 'stroke="currentColor" stroke-width=".9"');
  // last 28 days, below
  R.forEach((c, i) => { if (!c) return; const x = X(lo + i * 2.5); s += L(x, base + 6, x, YR(c), 'stroke="currentColor" stroke-width="2"') + `<rect x="${f1(x - 2.6)}" y="${f1(YR(c) - 1.2)}" width="5.2" height="2.6" fill="currentColor"/>`; });
  if (recent.length) {
    const mx = X(mean(recent));
    s += `<path d="M${f1(mx)} ${base - 1}l-4 -6.5h8z" fill="var(--ac)"/>` + T(mx + 6, base - 8, `${Math.round(mean(recent))} now`, { c: 'tb', halo: 1 });
  }
  s += T(W, 14, `ALL TIME · ${all.length}`, { a: 'end' }) + T(W, base + 18, `LAST 28 DAYS · ${recent.length}`, { a: 'end', c: 'tmb' });
  return svg(W, H, s, `Your normal: ${all.length} scored sessions all time above the line, the last 28 days' ${recent.length} below it`);
}

// ---------------------------------------------------------------- Field index loop
// The rolling 28 days around a circle, starting at the top and running clockwise. The loop is the
// 7-day Field index; thin spokes are single sessions; the ring at 100 is your normal.
export function loopChart(loop, index, labelDay) {
  const S = 300, c = S / 2, r0 = 34, r1 = 120, R = (v) => r0 + ((clamp(v, 80, 120) - 80) / 40) * (r1 - r0);
  const ang = (d) => ((-90 + (d / 28) * 360) * Math.PI) / 180, P = (d, v) => [c + Math.cos(ang(d)) * R(v), c + Math.sin(ang(d)) * R(v)];
  let s = '';
  [90, 100, 110].forEach((v) => { s += `<circle cx="${c}" cy="${c}" r="${f1(R(v))}" fill="none" stroke="currentColor" stroke-width="${v === 100 ? .9 : .4}" opacity="${v === 100 ? .7 : .35}" ${v === 100 ? '' : 'stroke-dasharray="2 2.4"'}/>`; });
  const lab = (v, t) => { const [x, y] = P(3.6, v); s += T(x + 2, y - 2, t, { halo: 1 }); };
  lab(110, '110'); lab(100, '100'); lab(90, '90');
  for (let d = 0; d < 28; d++) { const a = ang(d), big = d % 7 === 0; s += L(c + Math.cos(a) * (r1 + 3), c + Math.sin(a) * (r1 + 3), c + Math.cos(a) * (r1 + (big ? 10 : 6)), c + Math.sin(a) * (r1 + (big ? 10 : 6)), `stroke="currentColor" stroke-width="${big ? .9 : .5}" opacity="${big ? .8 : .5}"`); }
  [0, 7, 14, 21].forEach((d) => { const a = ang(d), x = c + Math.cos(a) * (r1 + 20), y = c + Math.sin(a) * (r1 + 20) + 3; s += T(x, y, labelDay(d), { a: Math.abs(Math.cos(a)) < .3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end' }); });
  loop.forEach((day, d) => {
    if (day.rest) { const [x, y] = P(d, 80); s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="1.3" fill="none" stroke="currentColor" stroke-width=".6" opacity=".55"/>`; return; }
    day.scores.forEach((v, k) => { const dd = d + (k - (day.scores.length - 1) / 2) * .22, [xa, ya] = P(dd, 100), [xb, yb] = P(dd, v); s += L(xa, ya, xb, yb, 'stroke="currentColor" stroke-width=".7" opacity=".7"') + `<rect x="${f1(xb - 1.5)}" y="${f1(yb - 1.5)}" width="3" height="3" fill="currentColor" opacity=".8"/>`; });
  });
  const pts = loop.map((day, d) => (day.roll == null ? null : P(d, day.roll)));
  let path = '', pen = false;
  pts.forEach((p) => { if (!p) { pen = false; return; } path += `${pen ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`; pen = true; });
  if (path) s += `<path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const last = [...pts].reverse().find(Boolean);
  if (last) s += `<circle cx="${f1(last[0])}" cy="${f1(last[1])}" r="3.4" fill="var(--ac)" stroke="var(--pa)" stroke-width="1.3"/>`;
  s += T(c, c - 4, index ?? '–', { a: 'middle', c: 'tbig' }) + T(c, c + 12, 'FIELD INDEX', { a: 'middle' });
  return svg(S, S, s, `Field index over the rolling 28 days, drawn around a circle: now ${index ?? 'not scored'}`);
}

// ---------------------------------------------------------------- Training mix
// Four spokes. The thick line is each kind's share of the time; the ticks along it are the sessions
// that make it up; the dashed shape is the plan from your routine.
export function mixChart(pct, plan, ticks, minutes, kinds) {
  const S = 300, c = S / 2, R = (p) => Math.sqrt(Math.max(0, p) / 70) * (c - 44), ang = (k) => ((-90 + k * 90) * Math.PI) / 180;
  const pt = (k, v) => [c + Math.cos(ang(k)) * R(v), c + Math.sin(ang(k)) * R(v)];
  let s = '';
  [10, 25, 50].forEach((v) => { const d = R(v) * 0.7071; s += `<circle cx="${c}" cy="${c}" r="${f1(R(v))}" fill="none" stroke="currentColor" stroke-width=".4" opacity=".35"/>` + T(c + d + 2, c - d - 2, `${v}%`, { halo: 1 }); });
  if (plan) s += `<polygon points="${kinds.map((k, i) => pt(i, plan[k.id]).map(f1).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width=".9" stroke-dasharray="3 2.4" opacity=".75"/>`;
  s += `<polygon points="${kinds.map((k, i) => pt(i, pct[k.id]).map(f1).join(',')).join(' ')}" fill="currentColor" fill-opacity=".06" stroke="currentColor" stroke-width=".7"/>`;
  kinds.forEach((k, i) => {
    const a = ang(i), [ox, oy] = pt(i, 70);
    s += L(c, c, ox, oy, 'stroke="currentColor" stroke-width=".4" opacity=".35"');
    let acc = 0;
    (ticks[k.id] || []).forEach((m) => { acc += (m / minutes) * 100; const [px, py] = pt(i, acc), nx = -Math.sin(a) * 2.8, ny = Math.cos(a) * 2.8; s += L(px - nx, py - ny, px + nx, py + ny, 'stroke="currentColor" stroke-width=".6" opacity=".7"'); });
    const [ex, ey] = pt(i, pct[k.id]);
    s += L(c, c, ex, ey, 'stroke="currentColor" stroke-width="2"') + `<rect x="${f1(ex - 2.4)}" y="${f1(ey - 2.4)}" width="4.8" height="4.8" fill="currentColor"/>`;
    const Lr = c - 20, lx = c + Math.cos(a) * Lr + (i === 1 ? 12 : i === 3 ? -12 : 0), ly = c + Math.sin(a) * Lr + (i === 0 ? -6 : i === 2 ? 6 : 0);
    const an = i === 1 ? 'end' : i === 3 ? 'start' : 'middle';
    s += T(lx, ly - 2, k.name, { a: an, c: 'tb' }) + T(lx, ly + 9, `${Math.round(pct[k.id])}%${plan ? ` · plan ${Math.round(plan[k.id])}` : ''}`, { a: an });
  });
  s += `<circle cx="${c}" cy="${c}" r="2.2" fill="currentColor"/>`;
  return svg(S, S, s, `Training mix over 28 days: ${kinds.map((k) => `${k.name} ${Math.round(pct[k.id])}%`).join(', ')}`);
}

// ---------------------------------------------------------------- contours (marching squares)
function contourPath(Z, NX, NY, t, sx, sy, ox, oy) {
  let d = '';
  const P = (x, y) => `${f1(ox + x * sx)} ${f1(oy + y * sy)}`;
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = Z[j * NX + i], b = Z[j * NX + i + 1], cc = Z[(j + 1) * NX + i + 1], e = Z[(j + 1) * NX + i];
    const idx = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (cc > t ? 2 : 0) | (e > t ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const top = () => P(i + (t - a) / (b - a), j), right = () => P(i + 1, j + (t - b) / (cc - b));
    const bot = () => P(i + (t - e) / (cc - e), j + 1), left = () => P(i, j + (t - a) / (e - a));
    const seg = (p, q) => { d += `M${p()}L${q()}`; };
    switch (idx) {
      case 1: case 14: seg(left, bot); break;
      case 2: case 13: seg(bot, right); break;
      case 3: case 12: seg(left, right); break;
      case 4: case 11: seg(top, right); break;
      case 6: case 9: seg(top, bot); break;
      case 7: case 8: seg(top, left); break;
      case 5: seg(top, left); seg(bot, right); break;
      case 10: seg(top, right); seg(left, bot); break;
      default:
    }
  }
  return d;
}

// ---------------------------------------------------------------- History: the terrain
// Day across, Field score up, height = how many sessions landed near that score at that time.
// opts: { startMs, days, ink (CSS colour for the engraved shading), trail: [[day, value]] }
export function terrainMap(points, opts) {
  const { startMs, days } = opts;
  const W = 300, H = 214, ml = 18, mr = 4, mt = 16, mb = 20, NX = 120, NY = 48;
  const vals = points.map((p) => p[1]).sort((a, b) => a - b);
  const q = (f) => vals[Math.min(vals.length - 1, Math.floor(f * vals.length))];
  let V0 = Math.min(86, q(0.04) - 4), V1 = Math.max(116, q(0.96) + 4);
  V0 = Math.max(55, Math.floor(V0 / 2) * 2); V1 = Math.min(145, Math.ceil(V1 / 2) * 2);
  const bt = Math.max(4, days / 32), bv = Math.max(2.2, (V1 - V0) / 13);
  const X = (d) => ml + (d / Math.max(1, days - 1)) * (W - ml - mr), Y = (v) => mt + ((V1 - v) / (V1 - V0)) * (H - mt - mb);
  const sx = (W - ml - mr) / (NX - 1), sy = (H - mt - mb) / (NY - 1);
  const dens = (t, v) => { let z = 0; for (const [d, s] of points) { const a = (t - d) / bt, b = (v - s) / bv; if (a * a < 16 && b * b < 16) z += Math.exp(-0.5 * (a * a + b * b)); } return z; };
  const Z = new Float64Array(NX * NY);
  let mx = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const z = dens((i / (NX - 1)) * (days - 1), V1 - (j / (NY - 1)) * (V1 - V0)); Z[j * NX + i] = z; if (z > mx) mx = z; }
  let s = `<clipPath id="tclip"><rect x="${ml}" y="${mt}" width="${W - ml - mr}" height="${H - mt - mb}"/></clipPath><g clip-path="url(#tclip)">`;
  // engraved hill shading: short horizontal strokes, darker on slopes facing away from the light
  if (mx > 0 && typeof document !== 'undefined') {
    const at = (i, j) => Z[clamp(j, 0, NY - 1) * NX + clamp(i, 0, NX - 1)];
    const cv = document.createElement('canvas'), K = 2; cv.width = W * K; cv.height = H * K;
    const g = cv.getContext('2d'); g.fillStyle = opts.ink || '#22243A';
    for (let y = mt; y < H - mb; y += 2.4) for (let x = ml; x < W - mr; x += 1.5) {
      const i = Math.round((x - ml) / sx), j = Math.round((y - mt) / sy), dx = (at(i + 1, j) - at(i - 1, j)) / mx, dy = (at(i, j + 1) - at(i, j - 1)) / mx;
      const dark = clamp((dx + dy) * 2.2 + 0.05, 0, 1);
      if (dark < 0.07) continue;
      const th = 0.25 + dark * 1.05; g.globalAlpha = 0.2 + dark * 0.5; g.fillRect(x * K, (y - th / 2) * K, 1.6 * K, th * K);
    }
    s += `<image href="${cv.toDataURL()}" x="0" y="0" width="${W}" height="${H}"/>`;
  }
  if (mx > 0) for (let k = 1; k <= 10; k++) {
    const d = contourPath(Z, NX, NY, (k / 11) * mx, sx, sy, ml, mt), major = k % 3 === 0;
    if (d) s += `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${major ? 1 : .5}" opacity="${major ? .95 : .7}" stroke-linecap="round"/>`;
  }
  s += '</g>';
  for (let v = Math.ceil(V0 / 10) * 10; v <= V1; v += 10) s += T(0, Y(v) + 2.5, v) + L(ml - 3, Y(v), ml, Y(v), 'stroke="currentColor" stroke-width=".6"');
  // months along the bottom
  const d0 = new Date(startMs);
  for (let m = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); m.getTime() < startMs + days * DAY; m.setMonth(m.getMonth() + 1)) {
    const d = Math.round((m.getTime() - startMs) / DAY); if (d < 2 || d > days - 3) continue;
    s += L(X(d), H - mb, X(d), H - mb + 3, 'stroke="currentColor" stroke-width=".6"') + T(X(d) + 1.5, H - 7, days > 200 ? MON[m.getMonth()][0] : MON[m.getMonth()].toUpperCase());
  }
  s += `<rect x="${ml}" y="${mt}" width="${W - ml - mr}" height="${H - mt - mb}" fill="none" stroke="currentColor" stroke-width=".8"/>`;
  if (opts.trail?.length > 1) s += `<polyline points="${opts.trail.map(([d, v]) => `${f1(X(d))},${f1(Y(clamp(v, V0, V1)))}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 2" ${halo.replace('3"', '2.2"')}/>`;
  // the last 28 days
  if (days > 40) { const x = X(days - 28); s += L(x, mt, x, H - mb, 'stroke="var(--ac)" stroke-width=".9" stroke-dasharray="2 2"') + L(x, mt - 1.5, W - mr, mt - 1.5, 'stroke="var(--ac)" stroke-width="1.4"') + T(W - mr - 2, mt - 5, 'LAST 28 D', { a: 'end', fill: 'var(--act)' }); }
  // trig points: the highest ground, well apart
  if (mx > 0) {
    const cand = [];
    for (let i = 2; i < NX - 2; i++) for (let j = 2; j < NY - 2; j++) { const z = Z[j * NX + i]; if (z > mx * 0.5 && z >= Z[j * NX + i - 1] && z >= Z[j * NX + i + 1] && z >= Z[(j - 1) * NX + i] && z >= Z[(j + 1) * NX + i]) cand.push([i, j, z]); }
    cand.sort((a, b) => b[2] - a[2]);
    const out = [];
    for (const p of cand) { if (out.every((o) => Math.abs(o[0] - p[0]) > NX / 6)) out.push(p); if (out.length === 3) break; }
    out.forEach(([i, j]) => {
      const x = ml + i * sx, y = mt + j * sy, v = Math.round(V1 - (j / (NY - 1)) * (V1 - V0)), md = new Date(startMs + Math.round((i / (NX - 1)) * (days - 1)) * DAY);
      s += `<path d="M${f1(x)} ${f1(y - 3.4)}l3.4 5.8h-6.8z" fill="currentColor" stroke="var(--pa)" stroke-width=".7"/>` + T(x + (x > W - 60 ? -5 : 5), y - 2, `${v} <tspan class="tm">${MON[md.getMonth()].toUpperCase()}</tspan>`, { c: 'tb', halo: 1, a: x > W - 60 ? 'end' : null });
    });
  }
  s += T(ml + 2, mt - 5, 'FIELD SCORE ↑ · DAY →');
  return svg(W, H, s, `Terrain of ${points.length} scored sessions: day across, Field score up, contour lines where sessions cluster`);
}

// ---------------------------------------------------------------- Goals: the mountain
// The Matterhorn engraving with the route from base camp to the summit and where you are.
// Camps sit on the 816-px-wide image at these points: Zermatt, Schwarzsee, Hörnli Hut, Solvay Hut, summit.
// Each look has its own painting: where the camps sit on it (in image pixels), how it's placed
// (width and offsets in cqi of the card), where the card ends, and which camp labels go on the left.
export const MTN_ART = {
  alps: { src: 'matterhorn.webp', iw: 816, w: 104, ax: 372, ay: 200, top: 8, left: 50, bottom: 1010, left_labels: [1],
    camps: [[330, 975], [140, 826], [248, 650], [402, 420], [372, 222]] },
  frontier: { src: 'frontier-butte.webp', iw: 816, w: 100, ax: 0, ay: 160, top: 0, left: 0, bottom: 1215, left_labels: [],
    camps: [[315, 1125], [205, 965], [178, 822], [172, 640], [292, 470]] },
};
export function mountain(p, camps, now, names, look = 'alps') {
  const A = MTN_ART[look] || MTN_ART.alps, w = A.w, s = w / A.iw, ox = A.left - A.ax * s, oy = A.top - A.ay * s, P = A.camps.map(([x, y]) => [ox + x * s, oy + y * s]);
  const seg = Math.min(3, Math.floor(p * 4)), f = p * 4 - seg, you = [P[seg][0] + (P[seg + 1][0] - P[seg][0]) * f, P[seg][1] + (P[seg + 1][1] - P[seg][1]) * f];
  const H = oy + A.bottom * s, hl = 'paint-order="stroke" stroke="var(--pa)" stroke-width=".9"';
  let g = `<polyline points="${P.map((q) => q.map(f1).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width=".45" stroke-dasharray="1.4 1"/>`;
  g += `<polyline points="${P.slice(0, seg + 1).concat([you]).map((q) => q.map(f1).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width=".8"/>`;
  P.forEach(([x, y], i) => {
    const reached = i / 4 <= p + 1e-9, right = !A.left_labels.includes(i);
    if (i < 4) g += `<path d="M${f1(x)} ${f1(y - 1.6)}l1.5 2.6h-3z" fill="${reached ? 'currentColor' : 'var(--pa)'}" stroke="currentColor" stroke-width=".3"/>`;
    g += `<text x="${f1(x + (right ? 3 : -3))}" y="${f1(y + 0.4)}" text-anchor="${right ? 'start' : 'end'}" style="font:2.3px var(--mono);letter-spacing:.02em" fill="var(--mu)" ${hl}>${names[i].toUpperCase()}</text><text x="${f1(x + (right ? 3 : -3))}" y="${f1(y + 3.3)}" text-anchor="${right ? 'start' : 'end'}" style="font:600 2.7px var(--sans)" fill="currentColor" ${hl}>${camps[i]}</text>`;
  });
  // "You" goes on the side away from a camp label it would hit.
  // If there's no room on the left, it slides above or below that label instead.
  const near = P.findIndex(([, y]) => Math.abs(y - you[1]) < 6), clash = near >= 0 && !A.left_labels.includes(near);
  const room = you[0] - 2.6 - (String(now).replace(/<[^>]*>|&[a-z#0-9]+;/g, 'x').length + 6) * 1.75 > 1, yl = clash && room;
  const ty = clash && !room ? (you[1] < P[near][1] ? Math.min(you[1] + 1, P[near][1] - 3.2) : Math.max(you[1] + 1, P[near][1] + 7)) : you[1] + 1;
  g += `<circle cx="${f1(you[0])}" cy="${f1(you[1])}" r="1.4" fill="var(--ac)" stroke="var(--pa)" stroke-width=".5"/><text x="${f1(you[0] + (yl ? -2.6 : 2.6))}" y="${f1(ty)}" text-anchor="${yl ? 'end' : 'start'}" style="font:700 3px var(--sans)" fill="var(--act)" ${hl}>You · ${now}</text>`;
  return `<div class="mtn mtn-${look in MTN_ART ? look : 'alps'}" style="height:${f1(H)}cqi"><img class="art" src="${A.src}" alt="" style="left:${f1(ox)}cqi;top:${f1(oy)}cqi;width:${w}cqi"><svg viewBox="0 0 100 ${f1(H)}" role="img" aria-label="The route up the mountain: ${Math.round(p * 100)} percent of the way to the summit">${g}</svg></div>`;
}

// ---------------------------------------------------------------- Saved: this session against your normal
export function normalMini(all, v) {
  const W = 300, H = 62, lo = 60, hi = 140, X = (s) => 6 + ((clamp(s, lo, hi) - lo) * 288) / (hi - lo);
  const A = new Array(33).fill(0); all.forEach((x) => { A[Math.round((clamp(x, lo, hi) - lo) / 2.5)]++; });
  const ma = Math.max(1, ...A);
  let s = '';
  A.forEach((c, i) => { if (c) s += L(X(lo + i * 2.5), 44, X(lo + i * 2.5), 44 - (c / ma) * 34, 'stroke="currentColor" stroke-width=".7" opacity=".45"'); });
  s += L(0, 44, W, 44, 'stroke="currentColor" stroke-width=".7"');
  [80, 100, 120].forEach((x) => { s += T(X(x), 57, x, { a: 'middle' }); });
  if (v != null) s += L(X(v), 44, X(v), 6, 'stroke="var(--ac)" stroke-width="1.6"') + `<rect x="${f1(X(v) - 3)}" y="3" width="6" height="4" fill="var(--ac)"/>` + T(X(v) + (X(v) > 220 ? -6 : 6), 10, 'This session', { a: X(v) > 220 ? 'end' : null, c: 'tb' });
  return svg(W, H, s, v == null ? 'Your normal' : `This session, ${v}, against your normal`);
}

// ---------------------------------------------------------------- Insights
// The tide: fitness (thick), fatigue (thin) and form underneath (fresh up, tired down).
export function tideChart(T3, startMs) {
  const W = 300, H = 170, n = T3.length, X = (i) => 4 + (i * 292) / Math.max(1, n - 1);
  const mx = Math.max(1, ...T3.map((t) => Math.max(t[0], t[1]))), mid = 100, Y = (v) => mid - (v / mx) * 76;
  const fm = Math.max(1, ...T3.map((t) => Math.abs(t[2]))), YF = (v) => 136 - (v / fm) * 20;
  let s = L(0, mid, W, mid, 'stroke="currentColor" stroke-width=".6" opacity=".5"') + L(0, 136, W, 136, 'stroke="currentColor" stroke-width=".6" opacity=".5"');
  const d0 = new Date(startMs);
  for (let m = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); m.getTime() < startMs + n * DAY; m.setMonth(m.getMonth() + 1)) { const i = Math.round((m.getTime() - startMs) / DAY); s += L(X(i), 22, X(i), H - 12, 'stroke="currentColor" stroke-width=".35" opacity=".35"') + T(X(i) + 2, H - 3, MON[m.getMonth()].toUpperCase()); }
  T3.forEach((t, i) => { s += L(X(i), 136, X(i), YF(t[2]), `stroke="currentColor" stroke-width=".55" opacity="${t[2] >= 0 ? .9 : .45}"`); });
  s += `<polyline points="${T3.map((t, i) => `${f1(X(i))},${f1(Y(t[1]))}`).join(' ')}" fill="none" stroke="currentColor" stroke-width=".7" opacity=".7"/>`;
  s += `<polyline points="${T3.map((t, i) => `${f1(X(i))},${f1(Y(t[0]))}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  s += `<circle cx="${f1(X(n - 1))}" cy="${f1(Y(T3[n - 1][0]))}" r="3" fill="var(--ac)" stroke="var(--pa)" stroke-width="1.2"/>`;
  s += T(4, 9, 'FITNESS · 42 D ━   FATIGUE · 7 D ─') + T(4, 150, 'FORM: FRESH ↑ TIRED ↓');
  return svg(W, H, s, 'The tide: fitness, fatigue and form over recent months');
}

// Load check: this week's load against the last four weeks', with the safe band.
export function guardChart(ratio, history) {
  const W = 300, H = 72, lo = 0.5, hi = 1.8, X = (v) => 8 + ((clamp(v, lo, hi) - lo) * 284) / (hi - lo), y = 30;
  let s = L(X(lo), y, X(hi), y, 'stroke="currentColor" stroke-width=".7" opacity=".5"') + L(X(0.8), y, X(1.3), y, 'stroke="currentColor" stroke-width="4"');
  [0.5, 0.8, 1, 1.3, 1.5, 1.8].forEach((v) => { s += L(X(v), y + 4, X(v), y + 7, 'stroke="currentColor" stroke-width=".6"') + T(X(v), y + 16, v.toFixed(1), { a: 'middle' }); });
  history.forEach((v, i) => { if (v != null) s += L(X(v), y - 13, X(v), y - 7, `stroke="currentColor" stroke-width=".7" opacity="${f1(0.25 + (i / Math.max(1, history.length)) * 0.6)}"`); });
  s += `<path d="M${f1(X(ratio))} ${y - 4}l-3.6 -6h7.2z" fill="var(--ac)"/>` + T(X(ratio), y - 15, ratio.toFixed(2), { a: 'middle', c: 'tb' });
  s += T(X(1.05), y + 30, 'THE SAFE BAND', { a: 'middle' }) + T(X(1.62), y + 30, 'INJURY RISK ↑', { a: 'middle' });
  return svg(W, H, s, `Load check: ${ratio.toFixed(2)}; the safe band is 0.8 to 1.3`);
}

// Odds of improving: the spread of the likely slope, with the share above zero filled.
export function oddsChart(o) {
  const W = 300, H = 96, lo = Math.min(-4, o.b - 3 * o.se), hi = Math.max(6, o.b + 3 * o.se), X = (v) => 8 + ((v - lo) * 284) / (hi - lo), base = H - 22, Y = (p) => base - p * (base - 18);
  const pdf = (v) => Math.exp(-0.5 * ((v - o.b) / o.se) ** 2);
  const pts = [], pos = [];
  for (let v = lo; v <= hi + 1e-9; v += (hi - lo) / 120) { pts.push(`${f1(X(v))},${f1(Y(pdf(v)))}`); if (v >= 0) pos.push(`${f1(X(v))},${f1(Y(pdf(v)))}`); }
  let s = (pos.length ? `<polygon points="${f1(X(Math.max(0, lo)))},${base} ${pos.join(' ')} ${f1(X(hi))},${base}" fill="currentColor" opacity=".12"/>` : '') + `<polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.3"/>`;
  s += L(0, base, W, base, 'stroke="currentColor" stroke-width=".7"') + L(X(0), 6, X(0), base + 3, 'stroke="currentColor" stroke-width=".8"');
  const step = (hi - lo) > 14 ? 4 : 2;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) s += T(X(v), base + 12, v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0', { a: 'middle' });
  s += T(X(0) - 4, 12, 'GETTING WORSE', { a: 'end' }) + T(X(0) + 4, 12, 'GETTING BETTER') + T(W, H - 1, 'FIELD POINTS PER 4 WEEKS', { a: 'end' });
  return svg(W, H, s, `Odds of improving: ${o.p} percent`);
}

// True form: the filtered estimate with its band, over every score.
export function trueFormChart(kal, points, startMs) {
  const W = 300, H = 130, n = kal.length, X = (d) => 4 + (d * 292) / Math.max(1, n - 1);
  const vs = kal.map((k) => k[0]), lo = Math.min(92, Math.floor(Math.min(...vs) - 4)), hi = Math.max(110, Math.ceil(Math.max(...vs) + 4)), Y = (v) => 10 + ((hi - clamp(v, lo, hi)) * (H - 30)) / (hi - lo);
  let s = '';
  for (let v = Math.ceil(lo / 5) * 5; v <= hi; v += 5) s += L(0, Y(v), W, Y(v), `stroke="currentColor" stroke-width="${v === 100 ? .7 : .35}" opacity="${v === 100 ? .5 : .3}"`) + T(W, Y(v) - 2, v, { a: 'end' });
  points.forEach(([d, v]) => { s += L(X(d), Y(v) - 1.6, X(d), Y(v) + 1.6, 'stroke="currentColor" stroke-width=".5" opacity=".45"'); });
  const up = [], dn = [], ln = [];
  kal.forEach(([m, sd], d) => { if (d % 2 && d !== n - 1) return; up.push(`${f1(X(d))},${f1(Y(m + 2 * sd))}`); dn.unshift(`${f1(X(d))},${f1(Y(m - 2 * sd))}`); ln.push(`${f1(X(d))},${f1(Y(m))}`); });
  s += `<polygon points="${up.concat(dn).join(' ')}" fill="currentColor" opacity=".1"/><polyline points="${ln.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
  const d0 = new Date(startMs);
  for (let m = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); m.getTime() < startMs + n * DAY; m.setMonth(m.getMonth() + 1)) { const d = Math.round((m.getTime() - startMs) / DAY); s += T(X(d) + 1, H - 4, MON[m.getMonth()][0]); }
  s += `<circle cx="${f1(X(n - 1))}" cy="${f1(Y(kal[n - 1][0]))}" r="3" fill="var(--ac)" stroke="var(--pa)" stroke-width="1.2"/>`;
  return svg(W, H, s, `True form: ${Math.round(kal[n - 1][0])}, give or take ${Math.round(2 * kal[n - 1][1])}`);
}

// Effective sports: all, typical and main counts on one scale, and the split of time underneath.
export function effectiveChart(sp) {
  const W = 300, H = 84, top = Math.max(6, Math.ceil(sp.q0)), X = (v) => 8 + ((v - 1) / (top - 1)) * 284, y = 32;
  let s = L(X(1), y, X(top), y, 'stroke="currentColor" stroke-width=".7" opacity=".5"');
  for (let v = 1; v <= top; v++) s += L(X(v), y - 3, X(v), y + 3, 'stroke="currentColor" stroke-width=".6"') + T(X(v), y + 13, v, { a: 'middle' });
  // labels step up a row whenever they would touch the one before
  const marks = [['ALL', sp.q0], ['TYPICAL', sp.q1], ['MAIN', sp.q2]].sort((a, b) => a[1] - b[1]);
  let lastX = -99, row = 0;
  marks.forEach(([n, v]) => {
    const x = X(v); row = x - lastX < 62 ? row + 1 : 0; lastX = x;
    const a = x > 262 ? 'end' : x < 38 ? null : 'middle';
    s += `<circle cx="${f1(x)}" cy="${y}" r="${n === 'TYPICAL' ? 3.4 : 2.2}" fill="${n === 'TYPICAL' ? 'var(--ac)' : 'currentColor'}"/>` + L(x, y - 4, x, y - 6 - row * 9, 'stroke="currentColor" stroke-width=".4" opacity=".5"') + T(x, y - 8 - row * 9, `${n} ${v.toFixed(1)}`, { a, halo: 1 });
  });
  let x0 = 8;
  sp.ps.forEach(([k, p], i) => { const w = p * 284; s += L(x0, H - 14, x0 + Math.max(0.5, w - 2), H - 14, `stroke="currentColor" stroke-width="${f1(Math.max(1, 3 - i * 0.4))}"`) + (p > 0.12 ? T(x0, H - 3, `${k} ${Math.round(p * 100)}%`) : ''); x0 += w; });
  return svg(W, H, s, `Effective sports: you trained like ${sp.q1.toFixed(1)} sports`);
}

// Rhythm clock: when each kind of session starts, around 24 hours.
export function rhythmChart(rh) {
  const S = 300, c = S / 2, R0 = 26, R1 = c - 32, A = (h) => (h / 24) * 2 * Math.PI - Math.PI / 2;
  let s = '';
  [0, 6, 12, 18].forEach((h) => { const a = A(h); s += L(c + Math.cos(a) * R0, c + Math.sin(a) * R0, c + Math.cos(a) * (R1 + 6), c + Math.sin(a) * (R1 + 6), 'stroke="currentColor" stroke-width=".4" opacity=".4"') + T(c + Math.cos(a) * (R1 + 17), c + Math.sin(a) * (R1 + 17) + 3, `${String(h).padStart(2, '0')}:00`, { a: 'middle' }); });
  for (let h = 0; h < 24; h++) { const a = A(h); s += L(c + Math.cos(a) * R1, c + Math.sin(a) * R1, c + Math.cos(a) * (R1 + 3), c + Math.sin(a) * (R1 + 3), 'stroke="currentColor" stroke-width=".6"'); }
  s += `<circle cx="${c}" cy="${c}" r="${R1}" fill="none" stroke="currentColor" stroke-width=".6" opacity=".6"/><circle cx="${c}" cy="${c}" r="${R0}" fill="none" stroke="currentColor" stroke-width=".4" opacity=".4"/>`;
  rh.forEach(({ hours }, k) => hours.forEach((h, i) => { const a = A(h), r = R0 + 6 + ((k * 7 + i * 3) % 29) / 29 * (R1 - R0 - 12); s += `<circle cx="${f1(c + Math.cos(a) * r)}" cy="${f1(c + Math.sin(a) * r)}" r="1.3" fill="currentColor" opacity=".45"/>`; }));
  rh.forEach(({ kind, h, R }) => {
    const a = A(h), Lr = R0 + R * (R1 - R0), x = c + Math.cos(a) * Lr, y = c + Math.sin(a) * Lr;
    const hh = `${Math.floor(h)}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
    s += L(c, c, x, y, 'stroke="currentColor" stroke-width="1.8"') + `<circle cx="${f1(x)}" cy="${f1(y)}" r="2" fill="currentColor"/>`;
    s += `<text x="${f1(x + Math.cos(a) * 9)}" y="${f1(y + Math.sin(a) * 9 + 3)}" text-anchor="${Math.cos(a) > 0.3 ? 'start' : Math.cos(a) < -0.3 ? 'end' : 'middle'}" class="tb" ${halo}>${kind.name} <tspan class="tm">${hh}</tspan></text>`;
  });
  s += T(c, c + 3, '12 WK', { a: 'middle' });
  return svg(S, S, s, `Rhythm clock: ${rh.map((r) => `${r.kind.name} around ${Math.round(r.h)}:00`).join(', ')}`);
}

// Chapters: steady stretches, with the rolling index behind them.
export function chaptersChart(ch, roll, days, startMs) {
  const W = 300, H = 104, X = (d) => 4 + (d * 292) / Math.max(1, days - 1);
  const vs = ch.map((c) => c.fs).concat(roll.map((r) => r[1])), lo = Math.min(94, Math.min(...vs) - 2), hi = Math.max(106, Math.max(...vs) + 2), Y = (v) => 16 + ((hi - clamp(v, lo, hi)) * (H - 36)) / (hi - lo);
  let s = L(0, Y(100), W, Y(100), 'stroke="currentColor" stroke-width=".5" opacity=".45"');
  if (roll.length > 1) s += `<polyline points="${roll.map(([d, v]) => `${f1(X(d))},${f1(Y(v))}`).join(' ')}" fill="none" stroke="currentColor" stroke-width=".7" opacity=".55"/>`;
  ch.forEach((c, i) => {
    s += L(X(c.from), Y(c.fs), X(c.to), Y(c.fs), 'stroke="currentColor" stroke-width="2.4"');
    if (i) s += L(X(c.from), 10, X(c.from), H - 18, 'stroke="currentColor" stroke-width=".6" stroke-dasharray="2 2"');
    s += T(X(c.from) + 3, 9, `CH ${i + 1}`) + T((X(c.from) + X(c.to)) / 2, Y(c.fs) - 5, c.fs, { a: 'middle', c: 'tb', halo: 1 });
  });
  const d0 = new Date(startMs);
  for (let m = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); m.getTime() < startMs + days * DAY; m.setMonth(m.getMonth() + 1)) { const d = Math.round((m.getTime() - startMs) / DAY); s += T(X(d) + 1, H - 4, MON[m.getMonth()][0]); }
  return svg(W, H, s, `Chapters: ${ch.map((c, i) => `chapter ${i + 1} at ${c.fs}`).join(', ')}`);
}

// Easy, middle and hard: the 28 days as one heavy bar, each week as a thin one under it, darker
// ink for harder minutes, and a mark at 80% easy.
export function intensityChart(total, weeks, labels) {
  const W = 300, x0 = 58, w = 236, X = (p) => x0 + p * w, tone = { easy: 0.28, mid: 0.6, hard: 1 };
  const rows = [['28 DAYS', total, 7], ...weeks.map((b, i) => [labels[i], b, 3.5])];
  const yOf = (i) => (i ? 46 + (i - 1) * 16 : 24), H = yOf(rows.length - 1) + 30;
  let s = L(X(0.8), 12, X(0.8), yOf(rows.length - 1) + 6, 'stroke="currentColor" stroke-width=".6" stroke-dasharray="2 2" opacity=".7"') + T(X(0.8), 9, '80% EASY', { a: 'middle' });
  rows.forEach(([lab, b, sw], i) => {
    const y = yOf(i), t = b.easy + b.mid + b.hard;
    s += T(0, y + 2.5, lab, i ? {} : { c: 'tb' });
    if (!t) { s += L(x0, y, x0 + w, y, 'stroke="currentColor" stroke-width=".5" opacity=".3"') + T(x0 + 2, y - 3, 'no cardio'); return; }
    let x = x0;
    for (const k of ['easy', 'mid', 'hard']) {
      const ww = (b[k] / t) * w;
      if (ww >= 1) s += L(x, y, x + ww - 1.2, y, `stroke="currentColor" stroke-width="${sw}" opacity="${tone[k]}"`);
      if (!i && b[k] / t >= 0.06) s += T(x, y + 14, `${Math.round((b[k] / t) * 100)}%`);
      x += ww;
    }
  });
  const ly = H - 4;
  [['EASY', 'easy', 0], ['MIDDLE', 'mid', 84], ['HARD', 'hard', 172]].forEach(([n, k, dx]) => { s += L(x0 + dx, ly - 3, x0 + dx + 12, ly - 3, `stroke="currentColor" stroke-width="3.5" opacity="${tone[k]}"`) + T(x0 + dx + 16, ly, n); });
  const pct = Math.round((total.easy / Math.max(1, total.easy + total.mid + total.hard)) * 100);
  return svg(W, H, s, `Easy, middle and hard over 28 days: ${pct} percent easy`);
}

// Trends by kind: one strip per kind over 12 weeks, sessions as short ticks, the fitted line on
// top, 100 (your normal) as the faint rule, and points per 4 weeks at the right.
export function trendsChart(rows, days) {
  const W = 300, x0 = 74, x1 = 252, X = (d) => x0 + (d * (x1 - x0)) / Math.max(1, days - 1), rh = 38;
  const all = rows.flatMap((r) => r.pts.map((p) => p[1])), lo = Math.min(85, Math.floor(Math.min(...all) - 2)), hi = Math.max(115, Math.ceil(Math.max(...all) + 2));
  const H = rows.length * rh + 14;
  let s = '';
  rows.forEach((r, i) => {
    const top = i * rh + 4, Y = (v) => top + 4 + ((hi - clamp(v, lo, hi)) * (rh - 12)) / (hi - lo);
    s += L(x0, Y(100), x1, Y(100), 'stroke="currentColor" stroke-width=".45" opacity=".35"');
    if (i) s += L(0, top - 2, W, top - 2, 'stroke="currentColor" stroke-width=".35" opacity=".25"');
    s += T(0, top + 14, r.kind.name.toUpperCase(), { c: 'tb' }) + T(0, top + 25, `${r.pts.length} · avg ${Math.round(r.avg)}`);
    r.pts.forEach(([d, v]) => { s += L(X(d), Y(v) - 2, X(d), Y(v) + 2, 'stroke="currentColor" stroke-width=".7" opacity=".5"'); });
    if (r.fit) {
      const [a, b] = r.fit, d0 = r.pts[0][0], d1 = r.pts[r.pts.length - 1][0];
      s += L(X(d0), Y(a + b * d0), X(d1), Y(a + b * d1), `stroke="${r.trend === 'down' ? 'var(--ac)' : 'currentColor'}" stroke-width="1.6"`);
      const v = r.o.b, txt = `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
      s += T(W, top + 14, txt, { a: 'end', c: 'tb', fill: r.trend === 'down' ? 'var(--ac)' : null }) + T(W, top + 25, `${r.o.p}% up`, { a: 'end' });
    } else s += T(W, top + 14, 'too few', { a: 'end' });
  });
  s += T(x0, H - 2, '12 WEEKS AGO') + T(x1, H - 2, 'NOW', { a: 'end' }) + T(W, H - 2, '/4 WK', { a: 'end' });
  return svg(W, H, s, `Trends by kind: ${rows.map((r) => `${r.kind.name} ${r.trend}`).join(', ')}`);
}
