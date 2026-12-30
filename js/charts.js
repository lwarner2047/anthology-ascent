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

// A small line of one lift's or distance's sessions: [[ms, value]]. The dot is the latest.
export function spark(pts) {
  const W = 84, H = 28, x0 = pts[0][0], xs = pts[pts.length - 1][0] - x0 || 1, v = pts.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v);
  const at = pts.map(([x, y]) => [3 + ((x - x0) / xs) * (W - 8), H - 4 - ((y - lo) / (hi - lo || 1)) * (H - 8)]), [ex, ey] = at[at.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${at.map((p) => p.map(f1).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="2.4" fill="var(--ac)"/></svg>`;
}
