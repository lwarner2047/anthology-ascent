// A chalk-on-green mountain for each goal: procedural terrain (ridged noise on a few massifs),
// lit faces hatched in Ash Light, shadow faces sunk toward Below, a switchback route from
// base camp to the summit, camps, and a small Dry Grass dot where you are.
// Each goal gets its own mountain from its seed.

const LT = [216, 221, 210], DK = [47, 58, 46], BG = [83, 98, 69];
const AMBER = '#FFB94A', ASH = '#D8DDD2';
const cache = new Map();

const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

function field(seed) {
  if (cache.has(seed)) return cache.get(seed);
  const NG = 256, G = new Float32Array(NG * NG);
  const q = rng(seed * 7919 + 11);
  for (let i = 0; i < G.length; i++) G[i] = q();
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) * NG, y1 = ((yi + 1) & 255) * NG;
    const a = G[y0 + x0], b = G[y0 + x1], c = G[y1 + x0], d = G[y1 + x1];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const ridged = (x, y, o) => { let s = 0, amp = 0.5, f = 1, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(vn(x * f, y * f) * 2 - 1); n *= n; n *= w; w = Math.min(1, n * 1.8); s += n * amp; amp *= 0.5; f *= 2.07; } return s; };
  const fbm = (x, y, o) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += vn(x * f, y * f) * a; a *= 0.5; f *= 2.1; } return s; };
  const g2 = (u, v, cu, cv, su, sv) => Math.exp(-(((u - cu) / su) ** 2) - (((v - cv) / sv) ** 2));
  const r = rng(seed + 3);
  const side = [0.14 + r() * 0.1, 0.78 + r() * 0.1], sideAmp = [0.35 + r() * 0.25, 0.4 + r() * 0.25];
  const M = 161, HM = new Float32Array(M * M);
  let hmax = 0;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const u = i / (M - 1), v = j / (M - 1);
    const wu = u + 0.09 * (fbm(u * 3, v * 3, 3) - 0.5), wv = v + 0.09 * (fbm(u * 3 + 9, v * 3 + 4, 3) - 0.5);
    const mass = g2(wu, wv, 0.5, 0.4, 0.27, 0.25) + sideAmp[0] * g2(wu, wv, side[0], 0.5, 0.15, 0.2) + sideAmp[1] * g2(wu, wv, side[1], 0.36, 0.16, 0.2) + 0.28 * g2(wu, wv, 0.66, 0.72, 0.2, 0.14);
    const rr = ridged(wu * 3.3 + 2.3 + (seed % 7), wv * 3.3 + 1.7, 6);
    const h = mass * (0.3 + rr * 0.85) + 0.42 * g2(wu, wv, 0.5, 0.4, 0.08, 0.09) * (0.6 + rr * 0.6);
    HM[j * M + i] = h; if (h > hmax) hmax = h;
  }
  for (let i = 0; i < HM.length; i++) HM[i] /= hmax;
  const H = (u, v) => {
    u = Math.min(1, Math.max(0, u)) * (M - 1); v = Math.min(1, Math.max(0, v)) * (M - 1);
    const i = Math.min(M - 2, Math.floor(u)), j = Math.min(M - 2, Math.floor(v)), fu = u - i, fv = v - j, k = j * M + i;
    return HM[k] * (1 - fu) * (1 - fv) + HM[k + 1] * fu * (1 - fv) + HM[k + M] * (1 - fu) * fv + HM[k + M + 1] * fu * fv;
  };
  const L = [-0.62, -0.3, 0.72], Ln = Math.hypot(...L);
  const shade = (u, v) => {
    const e = 1 / (M - 1);
    const gx = ((H(u + e, v) - H(u - e, v)) / (2 * e)) * 1.5, gy = ((H(u, v + e) - H(u, v - e)) / (2 * e)) * 1.5;
    const l = Math.hypot(gx, gy, 1);
    return Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / (l * Ln));
  };
  let pk = [0.5, 0.4], b = 0;
  for (let i = 0; i < HM.length; i++) if (HM[i] > b) { b = HM[i]; pk = [(i % M) / (M - 1), Math.floor(i / M) / (M - 1)]; }
  const out = { H, shade, vn, pk };
  cache.set(seed, out);
  return out;
}

// opts: { width, height (CSS px), progress 0–1, seed, camps: [{ f, name, reached }], labels: bool }
export function drawMountain(canvas, opts) {
  const { width, height, progress = 0, seed = 1, camps = [], labels = false } = opts;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(width * dpr), Hh = Math.round(height * dpr);
  canvas.width = W; canvas.height = Hh;
  canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  const { H, shade, vn, pk } = field(seed);
  const img = ctx.createImageData(W, Hh), d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = BG[0]; d[i + 1] = BG[1]; d[i + 2] = BG[2]; d[i + 3] = 255; }
  const put = (x, y, a, c) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= Hh) return; const i = (y * W + x) * 4; d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a; };
  const o = { u0: 0.2, u1: 0.8, v0: 0.12, v1: 0.8, base: 1.02, depth: 0.2, hp: 0.82 };
  const scale = W / 264; // keep hatch spacing similar at any size
  const steps = Math.round(260 + Hh * 0.4);
  const proj = (u, v) => { const t = (o.v1 - v) / (o.v1 - o.v0); return [((u - o.u0) / (o.u1 - o.u0)) * (W - 1), o.base * Hh - t * o.depth * Hh - H(u, v) * o.hp * Hh]; };
  for (let px = 0; px < W; px++) {
    const u = o.u0 + ((o.u1 - o.u0) * px) / (W - 1);
    let ym = Hh, pv = false;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, v = o.v1 + (o.v0 - o.v1) * t, h = H(u, v), y = o.base * Hh - t * o.depth * Hh - h * o.hp * Hh;
      if (y < ym) {
        const s = shade(u, v);
        let lt = Math.min(1, Math.max(0, (s - 0.6) / 0.38));
        if (h > 0.5 && s > 0.5) lt = Math.max(lt, 0.85);
        const sh = Math.pow(Math.max(0, 0.75 - s) / 0.75, 1.2);
        for (let py = Math.max(0, Math.ceil(y)); py < Math.min(Hh, ym); py++) {
          const qx = px / scale, qy = py / scale;
          const tt = qx * 0.62 + qy, j = vn(qx * 0.07, qy * 0.07) * 3;
          if (sh > 0) put(px, py, sh * 0.6, DK);
          if (((((tt + j) % 4.2) + 4.2) % 4.2) < lt * 2.6 && vn(tt * 0.22, qy * 0.07) > 0.25) put(px, py, 0.45 + 0.45 * lt, LT);
        }
        ym = y; pv = true;
      } else { if (pv) put(px, ym, 0.8, LT); pv = false; }
    }
  }
  ctx.putImageData(img, 0, 0);

  // route: switchbacks from the front foothills to the summit
  const rp = [];
  for (let i = 0; i <= 240; i++) {
    const t = i / 240;
    rp.push(proj(0.55 + (pk[0] - 0.55) * t + 0.1 * Math.sin(t * Math.PI * 4.5) * Math.pow(1 - t, 0.7), 0.78 + (pk[1] - 0.78) * Math.pow(t, 0.8)));
  }
  const at = (f) => rp[Math.max(0, Math.min(rp.length - 1, Math.round(f * (rp.length - 1))))];
  const cut = Math.round(Math.max(0, Math.min(1, progress)) * (rp.length - 1));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = ASH; ctx.lineWidth = 1.8 * dpr;
  ctx.beginPath(); rp.slice(0, cut + 1).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke();
  ctx.setLineDash([3 * dpr, 4 * dpr]); ctx.lineWidth = 1.2 * dpr;
  ctx.beginPath(); rp.slice(cut).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke();
  ctx.setLineDash([]);

  // camps: small open triangles, filled when reached
  ctx.font = `${11 * dpr}px "Courier Prime", monospace`;
  for (const c of camps) {
    const [x, y] = at(c.f), s = 4 * dpr;
    ctx.beginPath(); ctx.moveTo(x, y - s * 1.6); ctx.lineTo(x + s, y); ctx.lineTo(x - s, y); ctx.closePath();
    ctx.fillStyle = c.reached ? ASH : 'rgba(83,98,69,.9)'; ctx.fill(); ctx.lineWidth = 1 * dpr; ctx.strokeStyle = ASH; ctx.stroke();
    if (labels && c.name) {
      const right = x < W * 0.62;
      ctx.fillStyle = ASH; ctx.textAlign = right ? 'left' : 'right';
      const tx = x + (right ? 8 : -8) * dpr, ty = y + 1 * dpr;
      const tw = ctx.measureText(c.name).width;
      ctx.fillStyle = 'rgba(83,98,69,.85)'; ctx.fillRect(right ? tx - 2 * dpr : tx - tw - 2 * dpr, ty - 10 * dpr, tw + 4 * dpr, 13 * dpr);
      ctx.fillStyle = ASH; ctx.fillText(c.name, tx, ty);
    }
  }
  // summit flag
  const sm = proj(pk[0], pk[1]);
  ctx.strokeStyle = ASH; ctx.lineWidth = 1.3 * dpr;
  ctx.beginPath(); ctx.moveTo(sm[0], sm[1]); ctx.lineTo(sm[0], sm[1] - 13 * dpr); ctx.lineTo(sm[0] + 7 * dpr, sm[1] - 10 * dpr); ctx.lineTo(sm[0], sm[1] - 7 * dpr); ctx.stroke();
  // you
  const me = rp[cut];
  ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(me[0], me[1], 2.6 * dpr, 0, Math.PI * 2); ctx.fill();
  if (labels) {
    ctx.beginPath(); ctx.arc(me[0], me[1], 6 * dpr, 0, Math.PI * 2); ctx.strokeStyle = AMBER; ctx.lineWidth = 1 * dpr; ctx.stroke();
  }
  ctx.strokeStyle = ASH; ctx.lineWidth = 1.2 * dpr; ctx.strokeRect(0.5 * dpr, 0.5 * dpr, W - dpr, Hh - dpr);
}
