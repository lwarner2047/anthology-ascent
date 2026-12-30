// Garmin Connect → Anthology Ascent. Run every 30 minutes by .github/workflows/garmin-sync.yml.
//
// Uses Garmin's Personal API (free, for your own data): https://developer.garmin.com/gc-developer-program/personal/
//   1. The Personal API key (GitHub secret GARMIN_API_KEY) is swapped for a 24-hour access token.
//   2. The account to fill is the one that pressed "Link this account" in the app, which saves
//      users/{uid}/private/garmin. A key reads one person's Garmin data, so one account is linked.
//   3. New activities since the last sync become workouts in users/{uid}/workouts, skipping ones
//      already there (same Garmin id, or the same session imported from a Garmin CSV).
//   The job's own state (the cached token, the ids already imported) lives in garminSync/{uid},
//   which the Firestore rules let no app read.
//
// Needs two GitHub secrets: GARMIN_API_KEY and FIREBASE_SERVICE_ACCOUNT (the JSON key from
// Firebase → Project settings → Service accounts). The repository is public, so its logs are
// too: this script prints counts only, never names, activities or ids.
import admin from 'firebase-admin';

const { GARMIN_API_KEY: KEY, FIREBASE_SERVICE_ACCOUNT: SA } = process.env;
if (!KEY || !SA) {
  console.log('Garmin sync is not set up yet: the GitHub secrets are missing. Nothing to do.');
  process.exit(0);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(SA)) });
const db = admin.firestore();
const DAY = 86400000;
// GARMIN_PERSONAL_API_BASE_URL is for tests only, as in Garmin's own client.
const BASE = (process.env.GARMIN_PERSONAL_API_BASE_URL || 'https://personal.connectapi.garmin.com').replace(/\/$/, '');

class GarminError extends Error {
  constructor(status, what) { super(`${what}: HTTP ${status}`); this.status = status; }
}

// The key is exchanged for a bearer token (a JWT) that lasts 24 hours; it's reused until an hour before it ends.
async function token(cache) {
  if (cache?.token && cache.tokenExp * 1000 > Date.now() + 3600000) return cache.token;
  const r = await fetch(BASE + '/personalapitoken-service/personal-api/personal-api-key/token', {
    method: 'POST', headers: { accept: '*/*', authorization: `ApiKey ${KEY.trim()}` },
  });
  if (!r.ok) throw new GarminError(r.status, 'token');
  const body = await r.text();
  let t = body.trim();
  try { const j = JSON.parse(body); t = j.access_token || j.accessToken || j.token || t; } catch (e) { /* plain token */ }
  let exp = Date.now() / 1000 + 23 * 3600;
  try { exp = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).exp || exp; } catch (e) { /* not a JWT: assume 23 h */ }
  return { fresh: true, token: t, tokenExp: exp };
}

async function get(path, bearer, params) {
  const r = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, { headers: { accept: 'application/json', authorization: `Bearer ${bearer}` } });
  if (!r.ok) throw new GarminError(r.status, 'api');
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

// Garmin activity types (typeKey, e.g. trail_running, lap_swimming) → the app's sports.
const TYPE_TO_SPORT = [
  [/disc.?golf/, 'discgolf'],
  [/row/, 'row'],
  [/elliptical/, 'elliptical'],
  [/pickleball/, 'pickleball'],
  [/basketball/, 'basketball'],
  [/volleyball/, 'volleyball'],
  [/climb|boulder/, 'climbing'],
  [/yoga|pilates/, 'yoga'],
  [/swim/, 'swim'],
  [/run/, 'run'],
  [/(cycl|bik|ride)/, 'bike'],
  [/hik/, 'hike'],
  [/walk/, 'walk'],
  [/(strength|weight|lift)/, 'lift'],
  [/(hiit|cardio|calisthen|bodyweight)/, 'calisthenics'],
  [/(tennis|pickleball|padel|racquet)/, 'tennis'],
  [/golf/, 'golf'],
  [/soccer|football/, 'soccer'],
];
const RECOVERY = /(walk|yoga|pilates|breath|stretch|meditat)/;
const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
const round = (v, d = 0) => (num(v) == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const words = (s) => String(s || '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

function toWorkout(a, now) {
  const type = String(a.activityType?.typeKey || 'other').toLowerCase();
  const sport = (TYPE_TO_SPORT.find(([re]) => re.test(type)) || [null, 'other'])[1];
  const startMs = Number.isFinite(a.beginTimestamp) ? a.beginTimestamp : Date.parse(String(a.startTimeGMT || '').replace(' ', 'T') + 'Z');
  const zones = [1, 2, 3, 4, 5].map((z) => Math.round(a[`hrTimeInZone_${z}`] || 0));
  // Lifts: Garmin keeps only totals per exercise (sets, reps, heaviest weight), not each set,
  // so they go in the notes and the sets stay yours to add. Nothing is guessed.
  const sets = (a.summarizedExerciseSets || []).filter((x) => x.sets > 0 && x.category && x.category !== 'UNKNOWN');
  const setNote = sets.length ? 'From Garmin: ' + sets.map((x) => `${words(x.subCategory && x.subCategory !== x.category ? x.subCategory : x.category)} ${x.sets} × ${x.reps} reps${x.maxWeight > 0 ? `, top ${round(x.maxWeight / 1000, 1)} kg` : ''}`).join('; ') + '.' : '';
  return {
    sport,
    startMs,
    durationSec: Math.max(1, Math.min(86400, Math.round(a.elapsedDuration || a.duration || 1))),
    movingSec: round(a.movingDuration),
    distanceM: round(a.distance),
    ascentM: round(a.elevationGain),
    avgHr: round(a.averageHR),
    maxHr: round(a.maxHR),
    kcal: round(a.calories),
    // Top speed as seconds per km, like a Garmin CSV's best pace (not for swims).
    bestPaceSec: sport !== 'swim' && num(a.maxSpeed) ? Math.round(1000 / a.maxSpeed) : null,
    laps: num(a.lapCount),
    swolf: round(a.averageSwolf, 1),
    poolM: num(a.poolLength) ? round(a.poolLength / 100, 2) : null,
    strokesPerLen: round(a.avgStrokes, 1),
    hrZones: zones.some((z) => z > 0) ? zones : null,
    title: String(a.activityName || words(type)).slice(0, 120),
    notes: setNote.slice(0, 2000),
    recovery: RECOVERY.test(type),
    source: 'garmin',
    garminId: String(a.activityId),
    createdMs: now, updatedMs: now,
  };
}

// Run and sprint, hike and walk count as the same activity when matching a CSV import.
const family = (s) => ({ sprint: 'run', hike: 'walk' }[s] || s);
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

async function syncOne(statusRef, uid) {
  const now = Date.now();
  const stateRef = db.doc(`garminSync/${uid}`);
  const st = (await stateRef.get()).data() || {};
  const setStatus = (patch) => statusRef.set({ ...patch, updatedMs: Date.now() }, { merge: true });

  let tk;
  try { tk = await token(st); } catch (e) {
    if (e.status === 400 || e.status === 401 || e.status === 403) {
      await setStatus({ state: 'error', error: 'Garmin didn’t accept the API key. It may have expired or been deleted: make a new one in Garmin Connect and update the GARMIN_API_KEY secret on GitHub.' });
    }
    throw e;
  }
  const bearer = typeof tk === 'string' ? tk : tk.token;
  if (tk.fresh) await stateRef.set({ token: tk.token, tokenExp: tk.tokenExp }, { merge: true });

  // From two days before the last sync (late uploads), or the last 60 days the first time.
  const fromMs = st.lastSyncMs ? st.lastSyncMs - 2 * DAY : now - 60 * DAY;
  const search = async (bearer) => {
    const acts = [];
    for (let start = 0; start < 1000; start += 100) {
      const batch = await get('/activitylist-service/activities/search/activities', bearer, {
        start, limit: 100, startDate: ymd(fromMs - DAY), endDate: ymd(now + DAY), sortOrder: 'asc',
      }) || [];
      acts.push(...batch);
      if (batch.length < 100) break;
    }
    return acts;
  };
  let acts;
  try { acts = await search(bearer); } catch (e) {
    if (e.status !== 401 || tk.fresh) throw e;
    // A cached token was refused (revoked early): get a new one and try once more.
    const t2 = await token(null);
    await stateRef.set({ token: t2.token, tokenExp: t2.tokenExp }, { merge: true });
    acts = await search(t2.token);
  }

  const seen = new Set(st.seen || []);
  const have = (await db.collection(`users/${uid}/workouts`).where('startMs', '>=', fromMs - 2 * DAY).get()).docs.map((d) => d.data());
  const fresh = [];
  for (const a of acts) {
    if (a.activityId == null) continue;
    const id = String(a.activityId);
    if (seen.has(id)) continue; // already imported once (and maybe deleted since: don't bring it back)
    const w = toWorkout(a, now);
    if (!Number.isFinite(w.startMs)) continue;
    seen.add(id);
    const dup = have.some((x) => x.garminId === id || (family(x.sport) === family(w.sport) && Math.abs(x.startMs - w.startMs) < 3 * 60000));
    if (!dup) fresh.push(w);
  }
  for (let k = 0; k < fresh.length; k += 400) {
    const b = db.batch();
    for (const w of fresh.slice(k, k + 400)) b.set(db.collection(`users/${uid}/workouts`).doc(), w);
    await b.commit();
  }
  await stateRef.set({ lastSyncMs: now, seen: [...seen].slice(-3000) }, { merge: true });
  await setStatus({ state: 'linked', want: null, lastSyncMs: now, lastAdded: fresh.length, total: admin.firestore.FieldValue.increment(fresh.length), error: null });
  console.log(`${acts.length} activities checked, ${fresh.length} added`);
}

// One key reads one person's Garmin data, so only the first account linked is filled.
const docs = (await db.collectionGroup('private').get()).docs.filter((d) => d.id === 'garmin');
const linked = docs.map((d) => ({ d, at: d.data().linkedMs || d.data().updatedMs || 0 })).sort((a, b) => a.at - b.at);
console.log(`${linked.length} account(s) linked`);
for (const { d } of linked.slice(1)) {
  await d.ref.set({ state: 'error', error: 'This Garmin key is already linked to another account in the app.', updatedMs: Date.now() }, { merge: true });
}
if (!linked.length) process.exit(0);
try {
  await syncOne(linked[0].d.ref, linked[0].d.ref.parent.parent.id);
} catch (e) {
  console.log(`sync failed (${e.message})`);
  if (e.status === 429) console.log('Garmin rate limit reached; the next run continues.');
  process.exit(1);
}
