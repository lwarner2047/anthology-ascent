// CLIMB: goals and how each workout moves you toward them.
//
// Running goals use Jack Daniels' VDOT model, which turns any race result into one
// fitness number and gives training paces for that fitness:
//   VO2(v)  = −4.60 + 0.182258·v + 0.000104·v²        (v in meters per minute)
//   %max(t) = 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t)   (t in minutes)
//   VDOT    = VO2(v) / %max(t)
//
// Goal VDOT comes from the goal time, current VDOT from your best recent run (or the
// "current best" you entered). Progress = (current − start) / (goal − start).
// Training paces are the speeds that cost a given share of VDOT (Easy 67%, Steady 81%,
// Threshold 86%, Interval 97.5%, Repetition 105%; mid-range of Daniels' published zones).

const DAY = 86400000;

export const DISTANCES = [
  { id: 'mile', name: 'Mile', m: 1609.344 },
  { id: '5k', name: '5K', m: 5000 },
  { id: '10k', name: '10K', m: 10000 },
  { id: 'half', name: 'Half marathon', m: 21097.5 },
  { id: 'marathon', name: 'Marathon', m: 42195 },
];

export const ZONES = [
  // hi = where the next zone starts (halfway between zone targets)
  { id: 'E', name: 'Easy / long', pct: 0.67, hi: 0.75, how: 'Long runs and easy days. Most of your week.' },
  { id: 'M', name: 'Steady', pct: 0.81, hi: 0.835, how: 'Steady runs of 40–90 min.' },
  { id: 'T', name: 'Threshold', pct: 0.86, hi: 0.92, how: '20–30 min tempo, or 5–8 min cruise reps with 1 min rest.' },
  { id: 'I', name: 'Interval', pct: 0.975, hi: 1.01, how: '3–5 min reps with equal jog rest.' },
  { id: 'R', name: 'Repetition', pct: 1.05, hi: Infinity, how: '200–400 m fast reps with full rest.' },
];

export const vo2 = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v;
const pctMax = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
export const vdot = (m, sec) => { const t = sec / 60; return vo2(m / t) / pctMax(t); };
const speedFor = (o2) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (o2 + 4.6))) / (2 * 0.000104);

// Predicted race time (seconds) at a distance for a given VDOT.
export function raceTime(m, v) {
  let lo = (60 * m) / 600, hi = (60 * m) / 40;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdot(m, mid) > v) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

// Seconds per km for a zone at a given VDOT.
export const zonePace = (v, zone) => 60000 / speedFor(v * zone.pct);

const isContinuousRun = (w) => w.sport === 'run' && w.distanceM >= 1000 && w.durationSec >= 240;

export function goalStatus(goal, workouts, now = Date.now()) {
  const goalV = vdot(goal.distanceM, goal.targetSec);
  const startV = vdot(goal.distanceM, goal.startSec);
  let current = startV, bestRun = null;
  for (const w of workouts) {
    if (!isContinuousRun(w) || w.startMs < now - 60 * DAY || w.startMs < (goal.createdMs || 0) - 60 * DAY) continue;
    const v = vdot(w.distanceM, w.durationSec);
    if (v > current) { current = v; bestRun = w; }
  }
  const span = goalV - startV;
  const progress = span <= 0 ? 1 : Math.max(0, Math.min(1, (current - startV) / span));
  return {
    goalV, startV, current, bestRun, progress,
    predictedSec: raceTime(goal.distanceM, current),
    paces: ZONES.map((z) => ({ zone: z, now: zonePace(current, z), goal: zonePace(goalV, z) })),
  };
}

export const BENCHMARK = { id: 'B', name: 'Benchmark' };

// Which zone a run landed in (judged against your current fitness), and how its pace
// compares with the goal pace for that zone. A run that was as good as your best effort
// is a benchmark: it's compared with what the goal fitness would run over the same distance.
export function analyzeRun(w, goal, status) {
  if (!isContinuousRun(w)) return null;
  const v = w.distanceM / (w.durationSec / 60);
  const pace = 60000 / v;
  const runV = vdot(w.distanceM, w.durationSec);
  if (runV >= status.current - 0.3) {
    const goalPace = raceTime(w.distanceM, status.goalV) / (w.distanceM / 1000);
    return {
      zone: BENCHMARK, benchmark: true, pace, goalPace, runV,
      equivSec: raceTime(goal.distanceM, runV),
      pct: Math.round((goalPace / pace) * 100), diff: Math.round(pace - goalPace),
    };
  }
  const frac = vo2(v) / status.current;
  const zone = ZONES.find((z) => frac < z.hi);
  const goalPace = zonePace(status.goalV, zone);
  return { zone, pace, goalPace, runV, pct: Math.round((goalPace / pace) * 100), diff: Math.round(pace - goalPace) };
}

export function defaultGoalName(goal) {
  const d = DISTANCES.find((x) => Math.abs(x.m - goal.distanceM) < 1);
  return `The ${fmtRace(goal.targetSec)} ${d ? d.name.toLowerCase() : `${Math.round(goal.distanceM)} m`}`;
}

export function fmtRace(sec) {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

// "4:40", "1:32:10", "75" (seconds) → seconds; null if unreadable.
export function parseRace(text) {
  const parts = String(text || '').trim().split(':').map((p) => p.trim());
  if (!parts[0] || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const n = parts.map(Number);
  const sec = n.reduce((a, b) => a * 60 + b, 0);
  return sec > 0 ? sec : null;
}

// ---------------------------------------------------------------- the mountain
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Jagged ridge between two points by midpoint displacement.
function ridge(a, b, depth, amp, r) {
  if (depth === 0) return [a, b];
  const m = [(a[0] + b[0]) / 2 + (r() - 0.5) * amp * 0.4, (a[1] + b[1]) / 2 + (r() - 0.5) * amp];
  return [...ridge(a, m, depth - 1, amp * 0.55, r).slice(0, -1), ...ridge(m, b, depth - 1, amp * 0.55, r)];
}

// A pencil-and-typewriter sheet: + grid, hatched peak, switchback route, camps, you.
export function mountainSvg(progress, seed) {
  const r = rng(seed);
  const W = 400, H = 450, peak = [212, 70], baseY = 360;
  const left = ridge([30, baseY], peak, 5, 60, r);
  const right = ridge(peak, [372, baseY], 5, 60, r);
  const outline = [...left, ...right.slice(1)];
  const pts = outline.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
  const shadow = [...right, [peak[0] + 20, baseY]].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');

  // rock strokes for texture
  let rocks = '';
  for (let i = 0; i < 70; i++) {
    const y = peak[1] + 20 + r() * (baseY - peak[1] - 30);
    const hw = ((y - peak[1]) / (baseY - peak[1])) * 160;
    const x = peak[0] - hw + r() * hw * 2;
    const len = 4 + r() * 12;
    rocks += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + len * 0.5).toFixed(1)}" y2="${(y + len).toFixed(1)}"/>`;
  }

  // switchback route from base to summit
  const route = [];
  const turns = 7;
  for (let i = 0; i <= turns; i++) {
    const t = i / turns;
    const y = baseY - 6 - t * (baseY - 6 - peak[1]);
    const hw = ((y - peak[1]) / (baseY - peak[1])) * 150;
    const side = i === turns ? 0 : (i % 2 ? 1 : -1) * (0.35 + r() * 0.25);
    route.push([peak[0] + side * hw, y]);
  }
  route[turns] = [peak[0], peak[1] + 4];
  const segLen = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
  const total = segLen.reduce((a, b) => a + b, 0);
  const at = (f) => {
    let d = f * total;
    for (let i = 0; i < segLen.length; i++) {
      if (d <= segLen[i]) { const k = d / segLen[i]; return [route[i][0] + (route[i + 1][0] - route[i][0]) * k, route[i][1] + (route[i + 1][1] - route[i][1]) * k, i]; }
      d -= segLen[i];
    }
    return [...route[route.length - 1], segLen.length - 1];
  };
  const me = at(progress);
  const done = [...route.slice(0, me[2] + 1), [me[0], me[1]]].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
  const routeAll = route.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');

  // Labels go on the outer side of the mountain; a camp's label is dropped when you're standing on it.
  const camps = [[0.25, 'Camp I'], [0.5, 'Camp II'], [0.75, 'Camp III']].map(([f, name]) => {
    const [x, y] = at(f);
    const reached = progress >= f;
    const anchor = x > peak[0] ? 'start' : 'end';
    const dx = anchor === 'start' ? 9 : -9;
    const near = Math.hypot(x - me[0], y - me[1]) < 60;
    return `<g class="camp${reached ? ' reached' : ''}"><path d="M${x.toFixed(1)} ${(y - 9).toFixed(1)} l5 9 h-10 z"/>${near ? '' : `<text x="${(x + dx).toFixed(1)}" y="${(y + 1).toFixed(1)}" text-anchor="${anchor}">${name}</text>`}</g>`;
  }).join('');

  let grid = '';
  for (let y = 40; y <= 440; y += 40) for (let x = 40; x <= 360; x += 40) {
    if ((x === 40 && y === 40) || (x === 360 && y === 440)) continue;
    grid += `<path d="M${x - 3} ${y}h6M${x} ${y - 3}v6"/>`;
  }

  return `<svg class="mountain" viewBox="0 0 ${W} ${H}" role="img" aria-label="${Math.round(progress * 100)}% of the way to the summit">
    <defs>
      <pattern id="hatchA" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="5" class="hatch"/></pattern>
      <pattern id="hatchB" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-55)"><line x1="0" y1="0" x2="0" y2="3" class="hatch"/></pattern>
      <clipPath id="mtn"><polygon points="${pts}"/></clipPath>
    </defs>
    <g class="grid">${grid}</g>
    <text class="corner" x="36" y="45">A</text><text class="corner" x="356" y="445">Z</text>
    <polygon points="${pts}" fill="url(#hatchA)" class="face"/>
    <polygon points="${shadow}" fill="url(#hatchB)" clip-path="url(#mtn)" class="face"/>
    <g class="rocks" clip-path="url(#mtn)">${rocks}</g>
    <polyline points="${pts}" class="ridge"/>
    <line class="ground" x1="14" y1="${baseY}" x2="386" y2="${baseY}"/>
    <polyline points="${routeAll}" class="route"/>
    <polyline points="${done}" class="route done"/>
    ${camps}
    <g class="summit"><path d="M${peak[0]} ${peak[1] - 2} v-16 l10 4 l-10 4"/></g>
    <rect class="me" x="${(me[0] - 5).toFixed(1)}" y="${(me[1] - 5).toFixed(1)}" width="10" height="10"/>
    <text class="me-label" x="${(me[0] + (me[0] > peak[0] ? 10 : -10)).toFixed(1)}" y="${(me[1] + 4).toFixed(1)}" text-anchor="${me[0] > peak[0] ? 'start' : 'end'}">You · ${Math.round(progress * 100)}%</text>
  </svg>`;
}
