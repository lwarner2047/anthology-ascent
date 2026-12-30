// A handwritten journal, typed up as a JSON file: { journal: 1, sessions: [...] }. Each session has the
// app's own fields plus
//   key     its own name, so loading the file twice adds nothing twice
//   date    'YYYY-MM-DD'. With `within`, the day is a guess: it was somewhere in that many days after `from`
//   guess   true when the length wasn't written down
// A session Garmin already brought in is filled in rather than added again: the watch keeps its date,
// time and heart rate, and the journal adds what the watch didn't know (sets, reps, what it was for).

const DAY = 864e5;
const near = (a, b, rel) => a > 0 && b > 0 && Math.abs(a - b) <= rel * Math.max(a, b);
const KIN = { sprint: 'run', calisthenics: 'lift', discgolf: 'golf', other: 'golf' }; // what a watch may have called it
const kin = (s) => KIN[s] || s;
const FILL = ['exercises', 'laps', 'repM', 'repSec', 'intention', 'cardioMode', 'avgHr', 'swolf', 'games', 'golf', 'distanceM', 'movingSec', 'kcal'];
const blank = (k, v) => v == null || (k === 'laps' ? !Array.isArray(v) || !v.length : k === 'exercises' && !v.length);

// A journal can also travel as a link, #/journal/<code>: the same JSON, deflated and base64url. What follows
// the # is never sent to a server. Takes a link, a bare code or the JSON itself, and gives back the JSON.
export async function unpackJournal(text) {
  const s = String(text).trim(); if (s.startsWith('{')) return s;
  const code = s.replace(/^[^]*#\/journal\//, '').replace(/\s+/g, '');
  try {
    if (!/^[\w-]{20,}$/.test(code)) throw new Error('not a code');
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
  } catch (e) { throw new Error("Part of that journal link is missing. Copy the whole thing and try again."); }
}

export function readJournal(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error("That file isn't a journal or a Garmin export."); }
  if (!j?.journal || !Array.isArray(j.sessions)) throw new Error("That file isn't a journal or a Garmin export.");
  const at = (t, h) => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d, h).getTime(); }, seen = {};
  return j.sessions.map(({ key, date, from, within, guess, ...w }) => {
    const n = seen[date] = (seen[date] ?? -1) + 1; // a second session that day goes an hour later
    return { w: { ...w, startMs: at(date, 12 + n), source: 'journal', garminKey: `journal|${key}` }, day: at(from || date, 0), within: within || 0, guess: !!guess };
  });
}

// { fresh: sessions to add, fill: existing sessions with their gaps filled, had: already there }
export function matchJournal(entries, workouts) {
  const have = new Set(workouts.map((w) => w.garminKey).filter(Boolean)), used = new Set(), fresh = [], fill = [];
  let had = 0;
  for (const { w, day, within, guess } of entries) {
    if (have.has(w.garminKey)) { had++; continue; }
    const from = within ? day - DAY : day, to = day + (within ? within + 1 : 1) * DAY;
    const same = workouts.filter((o) => {
      if (used.has(o.id) || o.source === 'sample' || String(o.garminKey || '').startsWith('journal|') || kin(o.sport) !== kin(w.sport) || o.startMs < from || o.startMs >= to) return false;
      if (!within) return true; // the same sport on the same day is the same session
      // only the week is known: the distance and time have to agree
      const dist = near(o.distanceM, w.distanceM, 0.02), time = near(o.durationSec, w.durationSec, 0.03) || near(o.movingSec, w.durationSec, 0.03);
      if (!(o.distanceM > 0)) return !guess && time; // an indoor ride may have no distance on the watch
      return (dist && (guess || time)) || (near(o.distanceM, w.distanceM, 0.006) && near(o.durationSec, w.durationSec, 0.25));
    }).sort((a, b) => Math.abs(a.durationSec - w.durationSec) - Math.abs(b.durationSec - w.durationSec))[0];
    if (!same) { fresh.push(w); continue; }
    used.add(same.id);
    const add = {};
    for (const k of FILL) if (blank(k, same[k]) && !blank(k, w[k])) add[k] = w[k];
    // speed work the watch saw as a plain run
    if (add.laps && w.sport !== same.sport) add.sport = w.sport;
    if (w.notes && !String(same.notes || '').includes(w.notes)) add.notes = [same.notes, w.notes].filter(Boolean).join('\n').slice(0, 2000);
    if (Object.keys(add).length) fill.push({ ...same, ...add }); else had++;
  }
  return { fresh, fill, had };
}
