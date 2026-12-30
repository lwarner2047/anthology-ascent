// Garmin Connect "Export CSV" (Activities → All Activities) → workouts.
// The CSV has no units, so the caller says whether distances are km or miles.
// Pool swim distances are in metres (or yards when the file is in miles).
// Each activity gets a garminKey (type + start time) so importing the same file twice
// doesn't create duplicates.

const TYPE_TO_SPORT = [
  [/disc golf/i, 'discgolf'],
  [/row/i, 'row'],
  [/elliptical/i, 'elliptical'],
  [/pickleball/i, 'pickleball'],
  [/basketball/i, 'basketball'],
  [/volleyball/i, 'volleyball'],
  [/climb|boulder/i, 'climbing'],
  [/yoga|pilates/i, 'yoga'],
  [/swim/i, 'swim'],
  [/run/i, 'run'],
  [/(cycl|bik|ride)/i, 'bike'],
  [/hik/i, 'hike'],
  [/walk/i, 'walk'],
  [/(strength|weight|lift)/i, 'lift'],
  [/(hiit|cardio|calisthen|bodyweight)/i, 'calisthenics'],
  [/(tennis|pickleball|padel|racquet)/i, 'tennis'],
  [/golf/i, 'golf'],
  [/soccer|football/i, 'soccer'],
];

export function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; f = ''; }
    else f += c;
  }
  row.push(f); if (row.some((x) => x.trim() !== '')) rows.push(row);
  const [head = [], ...body] = rows;
  return { head: head.map((h) => h.trim()), rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()]))) };
}

const num = (s) => {
  if (s == null) return null;
  const t = String(s).replace(/[,'\s]/g, '');
  if (!t || t === '--') return null;
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
};
const secs = (s) => {
  if (!s || s === '--') return null;
  const p = String(s).split(':').map(Number);
  if (p.some((x) => !Number.isFinite(x))) return null;
  return p.reduce((a, b) => a * 60 + b, 0);
};
const localMs = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime() : NaN;
};

export function looksLikeGarmin(head) {
  return head.includes('Activity Type') && head.includes('Date') && head.includes('Time');
}

// unit: 'km' | 'mi'
export function garminToWorkouts(text, unit = 'km') {
  const { head, rows } = parseCSV(text);
  if (!looksLikeGarmin(head)) throw new Error('This doesn’t look like a Garmin Connect activities export (no “Activity Type”, “Date” and “Time” columns).');
  const perKm = unit === 'mi' ? 1609.344 : 1000;
  const perUp = unit === 'mi' ? 0.3048 : 1; // ascent in feet when the file is in miles
  const out = [], skipped = [];
  for (const r of rows) {
    const type = r['Activity Type'] || '';
    const startMs = localMs(r['Date']);
    const durationSec = secs(r['Time']) || secs(r['Elapsed Time']);
    if (!Number.isFinite(startMs) || !durationSec) { skipped.push(type || '(blank row)'); continue; }
    const sport = (TYPE_TO_SPORT.find(([re]) => re.test(type)) || [null, 'other'])[1];
    const dist = num(r['Distance']);
    const isPool = /pool/i.test(type) || (sport === 'swim' && dist > 100);
    const distanceM = dist == null ? null : sport === 'swim' && isPool ? dist * (unit === 'mi' ? 0.9144 : 1) : dist * perKm;
    const best = secs(r['Best Pace']);
    const bb = num(r['Body Battery Drain']);
    const w = {
      sport, startMs, durationSec,
      movingSec: secs(r['Moving Time']) || null,
      distanceM: distanceM > 0 ? Math.round(distanceM) : null,
      ascentM: num(r['Total Ascent']) != null ? Math.round(num(r['Total Ascent']) * perUp) : null,
      avgHr: num(r['Avg HR']), maxHr: num(r['Max HR']),
      kcal: num(r['Calories']),
      bbDrain: bb != null ? Math.abs(bb) : null,
      // Best pace is per km or per mile; swim best pace is per 100 m and not a sprint measure.
      bestPaceSec: sport !== 'swim' && best ? Math.round((best / perKm) * 1000) : null,
      laps: num(r['Number of Laps']),
      title: r['Title'] || type,
      recovery: sport === 'walk' || sport === 'yoga',
      source: 'garmin',
      garminKey: `${type}|${r['Date']}`,
    };
    out.push(w);
  }
  return { workouts: out, skipped };
}
