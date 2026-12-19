// Strava → Anthology Ascent. Run every 30 minutes by .github/workflows/strava-sync.yml.
//
// For each person who pressed "Connect Strava" in the app:
//   1. users/{uid}/private/strava holds the one-time code the app saved after Strava's
//      sign-in page. It's swapped for tokens straight away (the code is short-lived).
//   2. The tokens live in stravaTokens/{uid}, which the Firestore rules let no app read.
//   3. New activities since the last sync become workouts in users/{uid}/workouts,
//      skipping ones already there (same Strava id, or the same session imported from Garmin).
//
// Needs three GitHub secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET and
// FIREBASE_SERVICE_ACCOUNT (the JSON key from Firebase → Project settings → Service accounts).
// The repository is public, so its logs are too: this script prints counts only, never
// names, activities or ids.
import admin from 'firebase-admin';

const { STRAVA_CLIENT_ID: CID, STRAVA_CLIENT_SECRET: SECRET, FIREBASE_SERVICE_ACCOUNT: SA } = process.env;
if (!CID || !SECRET || !SA) {
  console.log('Strava sync is not set up yet: the GitHub secrets are missing. Nothing to do.');
  process.exit(0);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(SA)) });
const db = admin.firestore();
const DAY = 86400000;
const API = 'https://www.strava.com/api/v3';

class StravaError extends Error {
  constructor(status, what) { super(`${what}: HTTP ${status}`); this.status = status; }
}

async function tokenCall(body) {
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: CID, client_secret: SECRET, ...body }),
  });
  if (!r.ok) throw new StravaError(r.status, 'token');
  return r.json();
}

async function get(path, token) {
  const r = await fetch(API + path, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new StravaError(r.status, 'api');
  return r.json();
}

// Strava sport types → the app's sports. Anything else comes in as Other.
const SPORT = {
  Run: 'run', TrailRun: 'run', VirtualRun: 'run',
  Walk: 'walk', Hike: 'hike',
  Ride: 'bike', MountainBikeRide: 'bike', GravelRide: 'bike', EBikeRide: 'bike', EMountainBikeRide: 'bike', VirtualRide: 'bike',
  Swim: 'swim',
  WeightTraining: 'lift', Crossfit: 'lift',
  Tennis: 'tennis', Golf: 'golf', Soccer: 'soccer',
};
const RECOVERY = new Set(['Walk', 'Yoga', 'Pilates']);
const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);

function toWorkout(a, now) {
  const type = a.sport_type || a.type || 'Workout';
  const sport = SPORT[type] || 'other';
  return {
    sport,
    startMs: Date.parse(a.start_date),
    durationSec: Math.max(1, Math.min(86400, Math.round(a.elapsed_time || a.moving_time || 1))),
    movingSec: num(a.moving_time) ? Math.round(a.moving_time) : null,
    distanceM: num(a.distance) ? Math.round(a.distance) : null,
    ascentM: num(a.total_elevation_gain) ? Math.round(a.total_elevation_gain) : null,
    avgHr: num(a.average_heartrate) ? Math.round(a.average_heartrate) : null,
    maxHr: num(a.max_heartrate) ? Math.round(a.max_heartrate) : null,
    kcal: num(a.calories) ? Math.round(a.calories) : null,
    title: String(a.name || type).slice(0, 120),
    notes: '',
    recovery: RECOVERY.has(type),
    source: 'strava',
    stravaId: String(a.id),
    createdMs: now, updatedMs: now,
  };
}

// Run, sprint and so on count as the same activity when matching a Garmin import.
const family = (s) => ({ sprint: 'run', hike: 'walk' }[s] || s);

async function syncOne(i, statusRef, uid) {
  const now = Date.now();
  const status = (await statusRef.get()).data() || {};
  const tokRef = db.doc(`stravaTokens/${uid}`);
  let tok = (await tokRef.get()).data() || null;
  const setStatus = (patch) => statusRef.set({ ...patch, updatedMs: Date.now() }, { merge: true });

  if (status.want === 'disconnect') {
    if (tok?.access_token) await fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { authorization: `Bearer ${tok.access_token}` } }).catch(() => {});
    await tokRef.delete();
    await setStatus({ state: 'off', want: null, code: null, athlete: null, error: null });
    console.log(`account ${i}: disconnected`);
    return;
  }

  if (status.code) {
    try {
      const t = await tokenCall({ code: status.code, grant_type: 'authorization_code' });
      tok = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, seen: [], lastSyncMs: null };
      await tokRef.set(tok);
      await setStatus({ state: 'connected', code: null, error: null, athlete: t.athlete?.firstname || null, connectedMs: now });
      console.log(`account ${i}: connected`);
    } catch (e) {
      await setStatus({ state: 'error', code: null, error: 'Strava didn’t accept the connection (it may have taken too long). Connect again, then start the sync straight away.' });
      console.log(`account ${i}: code exchange failed (${e.message})`);
      return;
    }
  }
  if (!tok) return;

  if (!tok.expires_at || tok.expires_at * 1000 < now + 5 * 60000) {
    try {
      const t = await tokenCall({ grant_type: 'refresh_token', refresh_token: tok.refresh_token });
      Object.assign(tok, { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at });
      await tokRef.set(tok, { merge: true });
    } catch (e) {
      if (e.status === 400 || e.status === 401) {
        await tokRef.delete();
        await setStatus({ state: 'error', error: 'Strava access was removed. Connect again to keep syncing.' });
      }
      console.log(`account ${i}: refresh failed (${e.message})`);
      return;
    }
  }

  // From two days before the last sync (late uploads), or the last 60 days the first time.
  const fromMs = tok.lastSyncMs ? tok.lastSyncMs - 2 * DAY : now - 60 * DAY;
  const acts = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await get(`/athlete/activities?after=${Math.floor(fromMs / 1000)}&per_page=100&page=${page}`, tok.access_token);
    acts.push(...batch);
    if (batch.length < 100) break;
  }

  const seen = new Set(tok.seen || []);
  const have = (await db.collection(`users/${uid}/workouts`).where('startMs', '>=', fromMs - DAY).get()).docs.map((d) => d.data());
  const fresh = [];
  for (const a of acts) {
    const id = String(a.id);
    if (seen.has(id)) continue; // already imported once (and maybe deleted since: don't bring it back)
    seen.add(id);
    const w = toWorkout(a, now);
    if (!Number.isFinite(w.startMs)) continue;
    const dup = have.some((x) => x.stravaId === id || (family(x.sport) === family(w.sport) && Math.abs(x.startMs - w.startMs) < 3 * 60000));
    if (!dup) fresh.push(w);
  }
  for (let k = 0; k < fresh.length; k += 400) {
    const b = db.batch();
    for (const w of fresh.slice(k, k + 400)) b.set(db.collection(`users/${uid}/workouts`).doc(), w);
    await b.commit();
  }
  await tokRef.set({ lastSyncMs: now, seen: [...seen].slice(-1500) }, { merge: true });
  await setStatus({ state: 'connected', lastSyncMs: now, lastAdded: fresh.length, total: admin.firestore.FieldValue.increment(fresh.length), error: null });
  console.log(`account ${i}: ${acts.length} activities checked, ${fresh.length} added`);
}

const docs = (await db.collectionGroup('private').get()).docs.filter((d) => d.id === 'strava');
console.log(`${docs.length} account(s) with Strava`);
let i = 0, failed = 0;
for (const d of docs) {
  i++;
  try { await syncOne(i, d.ref, d.ref.parent.parent.id); }
  catch (e) {
    failed++;
    console.log(`account ${i}: failed (${e.message})`);
    if (e.status === 429) { console.log('Strava rate limit reached; the next run continues.'); break; }
  }
}
process.exit(failed && failed === docs.length ? 1 : 0);
