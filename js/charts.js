// CHARTS: every picture in the app, drawn as SVG strings from plain numbers.
// Ink is currentColor, labels use --mu, the one thing that needs you uses --ac, and --pa is the
// surface the chart sits on (for halos behind labels). Thin lines, small squares, no hatching.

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

// ---------------------------------------------------------------- Training mix
// Three spokes. The thick line is each kind's share of the time; the ticks along it are the sessions
// that make it up; the dashed shape is the plan from your routine.
export function mixChart(pct, plan, ticks, minutes, kinds) {
  const S = 300, c = S / 2, R = (p) => Math.sqrt(Math.max(0, p) / 70) * (c - 44), ang = (k) => ((-90 + k * 120) * Math.PI) / 180;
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
    const Lr = c - 20, lx = c + Math.cos(a) * Lr + (i === 1 ? 14 : i === 2 ? -14 : 0), ly = c + Math.sin(a) * Lr + (i === 0 ? -6 : 16);
    const an = i === 1 ? 'end' : i === 2 ? 'start' : 'middle';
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

// ---------------------------------------------------------------- History: the sweet spot
// Session length across, Field score up, height = how many sessions landed near there.
// points: [[minutes, score]]. ink: the CSS colour for the engraved shading.
// Returns { html, long: sessions too long to fit, top: [min, score] of the highest ground,
// at(px, py): the minutes and score at a spot (0 to 1 across and down), spot(min, score): the reverse }.
export function sweetMap(points, ink = '#22243A') {
  const W = 300, H = 232, ml = 20, mr = 3, mt = 6, mb = 20, NX = 120, NY = 64;
  const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
  const L1 = clamp(Math.ceil((q(points.map((p) => p[0]), 0.93) + 8) / 15) * 15, 60, 150), pts = points.filter((p) => p[0] <= L1);
  const L0 = Math.max(0, Math.floor((Math.min(...pts.map((p) => p[0])) - 6) / 15) * 15), vals = pts.map((p) => p[1]);
  const V0 = clamp(Math.floor((q(vals, 0.03) - 5) / 5) * 5, 50, 85), V1 = clamp(Math.ceil((q(vals, 0.97) + 5) / 5) * 5, 115, 150);
  const iw = W - ml - mr, ih = H - mt - mb, sx = iw / (NX - 1), sy = ih / (NY - 1);
  const X = (m) => ml + ((m - L0) / (L1 - L0)) * iw, Y = (v) => mt + ((V1 - v) / (V1 - V0)) * ih;
  const bm = Math.max(4, (L1 - L0) * 0.05), bv = (V1 - V0) * 0.055, Z = new Float64Array(NX * NY);
  let mx = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const m = L0 + (i / (NX - 1)) * (L1 - L0), v = V1 - (j / (NY - 1)) * (V1 - V0);
    let z = 0;
    for (const [a, b] of pts) { const c = (a - m) / bm, d = (b - v) / bv; if (c * c < 16 && d * d < 16) z += Math.exp(-0.5 * (c * c + d * d)); }
    Z[j * NX + i] = z; if (z > mx) mx = z;
  }
  const at = (i, j) => Z[clamp(j, 0, NY - 1) * NX + clamp(i, 0, NX - 1)];
  let s = '';
  // engraved hill shading: short horizontal strokes, darker on slopes facing away from the light
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'), K = 2; cv.width = W * K; cv.height = H * K;
    const g = cv.getContext('2d'); g.fillStyle = ink;
    for (let y = mt; y < H - mb; y += 2.4) for (let x = ml; x < W - mr; x += 1.5) {
      const i = Math.round((x - ml) / sx), j = Math.round((y - mt) / sy), dark = clamp(((at(i + 1, j) - at(i - 1, j) + at(i, j + 1) - at(i, j - 1)) / mx) * 2.2 + 0.05, 0, 1);
      if (dark < 0.07) continue;
      const th = 0.25 + dark * 1.05; g.globalAlpha = 0.2 + dark * 0.5; g.fillRect(x * K, (y - th / 2) * K, 1.6 * K, th * K);
    }
    s += `<image href="${cv.toDataURL()}" x="0" y="0" width="${W}" height="${H}"/>`;
  }
  for (let k = 1; k <= 10; k++) {
    const d = contourPath(Z, NX, NY, (k / 11) ** 1.35 * mx, sx, sy, ml, mt), major = k % 3 === 0;
    if (d) s += `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${major ? 1 : .5}" opacity="${major ? .95 : .7}" stroke-linecap="round"/>`;
  }
  s += `<rect x="${ml}" y="${mt}" width="${iw}" height="${ih}" fill="none" stroke="currentColor" stroke-width=".8"/>`;
  for (let v = Math.ceil(V0 / 10) * 10; v <= V1; v += 10) s += T(ml - 4, Y(v) + 2.5, v, { a: 'end' }) + L(ml - 3, Y(v), ml, Y(v), 'stroke="currentColor" stroke-width=".6"');
  for (let m = L0 + 15; m < L1; m += L1 - L0 > 105 ? 30 : 15) s += L(X(m), H - mb, X(m), H - mb + 3, 'stroke="currentColor" stroke-width=".6"') + T(X(m), H - 7, `${m}`, { a: 'middle' });
  s += T(W - mr, H - 7, 'MIN', { a: 'end' });
  // trig points: the highest ground, well apart
  const cand = [], top = [];
  for (let i = 2; i < NX - 2; i++) for (let j = 2; j < NY - 2; j++) { const z = at(i, j); if (z > mx * 0.45 && z >= at(i - 1, j) && z >= at(i + 1, j) && z >= at(i, j - 1) && z >= at(i, j + 1)) cand.push([i, j, z]); }
  cand.sort((a, b) => b[2] - a[2]);
  for (const p of cand) { if (top.every((o) => Math.abs(o[0] - p[0]) / NX > 0.42 || Math.abs(o[1] - p[1]) / NY > 0.12)) top.push(p); if (top.length === 3) break; }
  const spots = top.map(([i, j]) => [L0 + (i / (NX - 1)) * (L1 - L0), V1 - (j / (NY - 1)) * (V1 - V0)]);
  spots.forEach(([m, v]) => { const x = X(m), y = Y(v), r = x > W - 84; s += `<path d="M${f1(x)} ${f1(y - 3.4)}l3.4 5.8h-6.8z" fill="currentColor" stroke="var(--pa)" stroke-width=".7"/>` + T(x + (r ? -10 : 10), y + 2.5, `${Math.round(m)} min, ${Math.round(v)}`, { c: 'tb', halo: 1, a: r ? 'end' : null }); });
  s += '<g class="cur"><circle r="8" fill="none" stroke="var(--ac)" stroke-width="1.3"/><circle r="2.2" fill="var(--ac)"/></g>';
  return {
    html: svg(W, H, s, `Contour map of ${pts.length} scored sessions, length across and Field score up. Most sessions land near ${spots.map(([m, v]) => `${Math.round(m)} minutes scoring ${Math.round(v)}`).join(', and ')}`),
    long: points.length - pts.length, max: L1, top: spots[0] || [L0, V0],
    at: (px, py) => [L0 + clamp((px * W - ml) / iw, 0, 1) * (L1 - L0), V1 - clamp((py * H - mt) / ih, 0, 1) * (V1 - V0)],
    spot: (m, v) => [X(m), Y(v)],
  };
}

// ---------------------------------------------------------------- Goals: the mountain
// The Matterhorn engraving with the route from base camp to the summit and where you are.
// Camps sit on the 816-px-wide image at these points: Zermatt, Schwarzsee, Hörnli Hut, Solvay Hut, summit.
// Each look has its own painting: where the camps sit on it (in image pixels), how it's placed
// (width and offsets in cqi of the card), where the card ends, and which camp labels go on the left.
export const MTN_ART = {
  alps: { src: 'matterhorn.webp', iw: 816, w: 104, ax: 372, ay: 200, top: 8, left: 50, bottom: 1010, left_labels: [1],
    camps: [[330, 975], [140, 826], [248, 650], [402, 420], [372, 222]] },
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

// ---------------------------------------------------------------- Body: the two maps
// Front and back seen from above, height = how strong. Where each muscle's hills sit: [x, y, size].
const HILLS = {
  ch: [[62, 62, 19], [106, 62, 19]], sh: [[34, 40, 14], [134, 40, 14]], tr: [[20, 92, 13], [148, 92, 13]], co: [[84, 108, 20]], hf: [[64, 146, 13], [104, 146, 13]], qu: [[60, 196, 21], [108, 196, 21]],
  ub: [[64, 40, 18], [104, 40, 18]], la: [[56, 78, 16], [112, 78, 16]], bi: [[20, 66, 11], [148, 66, 11]], fo: [[18, 112, 12], [150, 112, 12]], lb: [[84, 108, 13]], gl: [[66, 142, 19], [102, 142, 19]], ha: [[60, 184, 17], [108, 184, 17]], ca: [[60, 226, 14], [108, 226, 14]],
};
const LABEL_X = { tr: 30, bi: 24, fo: 30 };
// ids: the muscles on this side. val: { id: height, 0 to 1 }, on one scale for both maps. names: { id: label }.
export function bodyMap(ids, names, val, side) {
  const W = 168, H = 250, st = 2, NX = W / st + 1, NY = H / st + 1, Z = new Float64Array(NX * NY), top = ids.reduce((a, k) => (val[k] > val[a] ? k : a), ids[0]);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    let z = 0.018 * Math.sin(i * 0.35 + j * 0.17) + 0.014 * Math.cos(j * 0.28 - i * 0.2); // a little unevenness, so flat ground isn't blank
    for (const k of ids) for (const [x, y, r] of HILLS[k]) z += val[k] * Math.exp(-(((i * st - x) / r) ** 2) - ((j * st - y) / (r * 1.15)) ** 2);
    Z[j * NX + i] = z;
  }
  let s = '';
  for (let q = 1; q <= 15; q++) { const d = contourPath(Z, NX, NY, q * 0.075, st, st, 0, 0); if (d) s += `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${q % 5 ? 0.6 : 1.3}" opacity="${q < 2 ? 0.45 : 0.9}"/>`; }
  s += `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" fill="none" stroke="currentColor" stroke-width=".8"/>`;
  s += ids.map((k) => T(LABEL_X[k] || 84, HILLS[k][0][1] + (k === top && val[k] > 0 && Math.abs((LABEL_X[k] || 84) - HILLS[k][0][0]) < 30 ? 15 : 3), names[k], { a: 'middle', c: 'tb', halo: 1 })).join('');
  if (val[top] > 0) { const [x, y] = HILLS[top][0]; s += `<path d="M${x - 4} ${y + 3}l4 -7l4 7z" fill="currentColor" stroke="var(--pa)" stroke-width=".7"/>`; }
  return svg(W, H, s, `${side} of the body from above. ${val[top] > 0 ? `Strongest: ${names[top]}` : 'Nothing yet'}`);
}

// The index over the last 12 months. lines: [{ name, color, v: [12 numbers or null] }], months: their first letters.
export function indexLines(lines, months) {
  const W = 320, H = 178, x0 = 20, x1 = 262, y0 = 10, y1 = 152, X = (i) => x0 + (i / (months.length - 1)) * (x1 - x0), Y = (v) => y1 - (v / 167) * (y1 - y0);
  let s = [50, 100, 150].map((v) => L(x0, Y(v), x1, Y(v), v === 100 ? 'stroke="var(--mu)" stroke-width=".9"' : 'stroke="var(--line2)" stroke-width=".8"') + T(x0 - 5, Y(v) + 3, v, { a: 'end' })).join('') + L(x0, y1, x1, y1, 'stroke="currentColor" stroke-width=".7"');
  s += months.map((m, i) => T(X(i), H - 12, m, { a: 'middle' })).join('');
  const ends = lines.map((l) => ({ l, y: Y(l.v[l.v.length - 1] ?? 0) })).filter((e) => e.l.v[e.l.v.length - 1] != null).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13); // names never sit on each other
  for (const l of lines) {
    const p = l.v.map((v, i) => (v == null ? null : [X(i), Y(v)])).filter(Boolean); if (!p.length) continue;
    s += `<path d="M${p.map((q) => q.map(f1).join(' ')).join('L')}" fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` + `<circle cx="${f1(p[p.length - 1][0])}" cy="${f1(p[p.length - 1][1])}" r="3.5" fill="${l.color}"/>`;
  }
  s += ends.map(({ l, y }) => T(x1 + 9, y + 3, `${l.name} ${Math.round(l.v[l.v.length - 1])}`, { c: 'tb' })).join('');
  s += months.map((_, i) => `<rect data-i="${i}" x="${f1(X(i) - 11)}" y="0" width="22" height="${H}" fill="transparent"/>`).join('');
  return svg(W, H, s, `Index by month: ${lines.map((l) => `${l.name} ${l.v.map((v) => (v == null ? 'none' : Math.round(v))).join(', ')}`).join('. ')}`);
}
