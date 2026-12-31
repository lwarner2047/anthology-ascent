// Data layer. Two backends with the same interface:
//  - Firebase (Google sign-in + Firestore) once firebase-config.js is filled in
//  - Demo (localStorage, sample data) until then
//
// Firestore layout:
//   users/{uid}                  profile: { name, restHr, maxHr, periodWeeks, periodLog,
//                                  distUnit, weightUnit, goalSessions }
//   users/{uid}/workouts/{id}    see WORKOUT_FIELDS (exercises = [{ name, acc, sets: [{ kg, reps, rir }] }])
//   users/{uid}/goals/{id}       run:  { kind:'run', name, distanceM, targetSec, startSec, targetDateMs }
//                                lift: { kind:'lift', name, exercise, startKg, targetKg, targetDateMs }
//   users/{uid}/templates/{id}   routine workout: see TEMPLATE_FIELDS (days: 0 = Monday … 6 = Sunday)

import { firebaseConfig } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/11.0.1/';

export const isDemo = !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('YOUR_');

let backend = null;

export async function init(onUser) {
  backend = isDemo ? demoBackend() : await firebaseBackend();
  backend.watchUser(onUser);
}
export const signIn = () => backend.signIn();
export const signOut = () => backend.signOut();
export const watchWorkouts = (cb, onErr) => backend.watchWorkouts(cb, onErr);
export const saveWorkout = (w) => backend.saveWorkout(w);
export const saveMany = (list) => backend.saveMany(list);
export const deleteWorkout = (id) => backend.deleteWorkout(id);
export const deleteSamples = () => backend.deleteSamples?.();
// Calls back with the profile, and again when it changes. The first call can take a while on a new phone.
export const watchProfile = (cb, onErr) => (backend.watchProfile ? backend.watchProfile(cb, onErr) : (backend.getProfile().then(cb, onErr), () => {}));
// onSync(true) while something saved here hasn't reached the server; onFail(e) if the server refuses it later.
let syncCb = () => {}, failCb = () => {};
export function watchSync(onSync, onFail) { syncCb = onSync; failCb = onFail; }
export const saveProfile = (p) => backend.saveProfile(p);
export const watchGoals = (cb, onErr) => backend.watchGoals(cb, onErr);
export const saveGoal = (g) => backend.saveGoal(g);
export const deleteGoal = (id) => backend.deleteGoal(id);
export const watchTemplates = (cb, onErr) => backend.watchTemplates(cb, onErr);
export const saveTemplate = (t) => backend.saveTemplate(t);
export const deleteTemplate = (id) => backend.deleteTemplate(id);
export const resetDemo = () => backend.resetDemo?.();
// Garmin sync status (users/{uid}/private/garmin). Demo mode has none.
export const watchGarmin = (cb, onErr) => (backend.watchGarmin ? backend.watchGarmin(cb, onErr) : (cb(null), () => {}));
export const saveGarmin = (p) => backend.saveGarmin?.(p);
export const unlinkGarmin = () => backend.unlinkGarmin?.();

const WORKOUT_FIELDS = [
  'sport', 'startMs', 'durationSec', 'movingSec', 'distanceM', 'ascentM', 'avgHr', 'maxHr', 'rpe',
  'kcal', 'bbDrain', 'bestPaceSec', 'repM', 'repSec', 'laps', 'title', 'notes', 'source', 'garminKey',
  'recovery', 'cardioMode', 'exercises', 'games', 'golf', 'perf', 'intention', 'templateId', 'stravaId',
  'garminId', 'swolf', 'poolM', 'strokesPerLen', 'hrZones', 'finishSkip',
];
const TEMPLATE_FIELDS = ['name', 'sport', 'intention', 'days', 'durationMin', 'target', 'distanceM', 'repM', 'repCount', 'repSec', 'reps', 'exercises'];
function cleanTemplate(t) {
  const out = {};
  for (const k of TEMPLATE_FIELDS) out[k] = t[k] ?? null;
  out.name = String(out.name || '').trim() || 'Workout';
  out.days = [...new Set((out.days || []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
  out.target = out.target || '';
  return out;
}
const GOAL_FIELDS = ['kind', 'name', 'sport', 'distanceM', 'unit', 'targetSec', 'startSec', 'exercise', 'startKg', 'targetKg', 'startReps', 'targetReps', 'by', 'targetDateMs'];
function cleanGoal(g) {
  const out = {};
  for (const k of GOAL_FIELDS) out[k] = g[k] ?? null;
  out.kind = out.kind || 'run';
  return out;
}
function cleanWorkout(w) {
  const out = {};
  for (const k of WORKOUT_FIELDS) out[k] = w[k] ?? null;
  out.source = out.source || 'manual';
  out.notes = out.notes || '';
  out.recovery = !!out.recovery;
  return out;
}

// ---------------------------------------------------------------- Firebase
// Nothing here may wait on the signal. A weak one doesn't fail, it just never answers, so what's already on
// the phone is shown first and saves count once they're stored here; Firestore sends them when it can.
const KNOWN = 'ascent.signedIn'; // someone was signed in here last time
const flag = (on) => { try { if (on) localStorage.setItem(KNOWN, '1'); else localStorage.removeItem(KNOWN); } catch (e) { /* private mode */ } };
const flagged = () => { try { return !!localStorage.getItem(KNOWN); } catch (e) { return false; } };
const START_WAIT = 2500, SAVE_WAIT = 900;

// While starting, sign-in checks the account with Google and waits up to a minute for the answer. Given up on
// sooner, it reads that as "no network" and keeps you signed in; the check happens again on the next request.
function impatientSignIn() {
  const real = window.fetch;
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!/identitytoolkit|securetoken/.test(url)) return real.call(window, input, init);
    return Promise.race([real.call(window, input, init), new Promise((_, no) => setTimeout(() => no(new TypeError('No answer yet')), START_WAIT))]);
  };
  return () => { window.fetch = real; };
}

async function firebaseBackend() {
  const [{ initializeApp }, authMod, fsMod] = await Promise.all([
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-auth.js'),
    import(SDK + 'firebase-firestore.js'),
  ]);
  const { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut: fbSignOut } = authMod;
  const {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, writeBatch,
    doc, setDoc, collection, deleteDoc, query, orderBy, onSnapshot, waitForPendingWrites,
  } = fsMod;

  const app = initializeApp(firebaseConfig);
  // The sign-in window's helper page is only loaded when there's someone to sign in: loading it is slow.
  const known = flagged();
  const auth = known ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] }) : getAuth(app);
  // Offline cache: workouts load instantly and you can log with no signal.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  let uid = null, waiting = 0;
  const tell = () => syncCb(waiting > 0);
  // Resolves when the server has it, or soon after it's safely stored here. A refusal that comes later is reported.
  const sent = (p) => {
    let late = false; waiting++;
    const done = p.then(() => { waiting--; if (late) tell(); }, (e) => { waiting--; tell(); if (!late) throw e; console.error(e); failCb(e); });
    return Promise.race([done, new Promise((ok) => setTimeout(() => { late = true; if (waiting > 0) tell(); ok(); }, SAVE_WAIT))]);
  };
  const put = async (col, id, data) => {
    const ref = id ? doc(db, 'users', uid, col, id) : doc(collection(db, 'users', uid, col));
    await sent(setDoc(ref, data, id ? { merge: true } : {})); return ref.id;
  };

  return {
    watchUser(cb) {
      const patient = known ? impatientSignIn() : () => {};
      onAuthStateChanged(auth, (u) => {
        patient();
        uid = u ? u.uid : null; flag(!!u);
        if (!u && known) { location.reload(); return; } // signed out: start again with the sign-in helper
        if (u) sent(waitForPendingWrites(db)).catch(() => {}); // anything still to send from last time
        cb(u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' } : null);
      });
    },
    async signIn() {
      const provider = new GoogleAuthProvider();
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, provider);
        } else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
          throw e;
        }
      }
    },
    signOut: () => fbSignOut(auth),
    watchWorkouts(cb, onErr) {
      const q = query(collection(db, 'users', uid, 'workouts'), orderBy('startMs', 'desc'));
      return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onErr);
    },
    async saveWorkout(w) {
      const data = { ...cleanWorkout(w), updatedMs: Date.now() };
      if (w.id) {
        return put('workouts', w.id, data);
      }
      data.createdMs = Date.now();
      return put('workouts', null, data);
    },
    async saveMany(list) {
      const now = Date.now();
      for (let i = 0; i < list.length; i += 400) {
        const batch = writeBatch(db);
        for (const w of list.slice(i, i + 400)) {
          batch.set(doc(collection(db, 'users', uid, 'workouts')), { ...cleanWorkout(w), createdMs: now, updatedMs: now });
        }
        await sent(batch.commit());
      }
    },
    deleteWorkout: (id) => sent(deleteDoc(doc(db, 'users', uid, 'workouts', id))),
    watchGoals(cb, onErr) {
      const q = query(collection(db, 'users', uid, 'goals'), orderBy('createdMs', 'asc'));
      return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onErr);
    },
    async saveGoal(g) {
      const data = { ...cleanGoal(g), updatedMs: Date.now() };
      if (g.id) return put('goals', g.id, data);
      data.createdMs = Date.now();
      return put('goals', null, data);
    },
    deleteGoal: (id) => sent(deleteDoc(doc(db, 'users', uid, 'goals', id))),
    watchTemplates(cb, onErr) {
      const q = query(collection(db, 'users', uid, 'templates'), orderBy('createdMs', 'asc'));
      return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onErr);
    },
    async saveTemplate(t) {
      const data = { ...cleanTemplate(t), updatedMs: Date.now() };
      if (t.id) return put('templates', t.id, data);
      data.createdMs = Date.now();
      return put('templates', null, data);
    },
    deleteTemplate: (id) => sent(deleteDoc(doc(db, 'users', uid, 'templates', id))),
    watchProfile(cb, onErr) {
      return onSnapshot(doc(db, 'users', uid), (snap) => cb(snap.exists() ? snap.data() : {}), onErr);
    },
    saveProfile: (p) => sent(setDoc(doc(db, 'users', uid), p, { merge: true })),
    watchGarmin(cb, onErr) {
      return onSnapshot(doc(db, 'users', uid, 'private', 'garmin'), (snap) => cb(snap.exists() ? snap.data() : null), onErr);
    },
    saveGarmin: (p) => sent(setDoc(doc(db, 'users', uid, 'private', 'garmin'), { ...p, updatedMs: Date.now() }, { merge: true })),
    unlinkGarmin: () => sent(deleteDoc(doc(db, 'users', uid, 'private', 'garmin'))),
  };
}

// ---------------------------------------------------------------- Demo
function demoBackend() {
  const K = { on: 'aa_demo_on', w: 'aa_demo_workouts', p: 'aa_demo_profile', v: 'aa_demo_version', g: 'aa_demo_goals', t: 'aa_demo_templates' };
  const SEED_VERSION = '4';
  const goalListeners = new Set();
  const readGoals = () => JSON.parse(localStorage.getItem(K.g) || '[]');
  const writeGoals = (list) => { localStorage.setItem(K.g, JSON.stringify(list)); goalListeners.forEach((cb) => cb([...list])); };
  const tplListeners = new Set();
  const readTpls = () => {
    if (localStorage.getItem(K.t) == null) localStorage.setItem(K.t, JSON.stringify(sampleTemplates()));
    return JSON.parse(localStorage.getItem(K.t));
  };
  const writeTpls = (list) => { localStorage.setItem(K.t, JSON.stringify(list)); tplListeners.forEach((cb) => cb([...list])); };
  const listeners = new Set();
  let userCb = () => {};
  const user = { uid: 'demo', name: 'Demo athlete', email: '', photo: '' };

  const read = () => JSON.parse(localStorage.getItem(K.w) || '[]');
  const write = (list) => {
    localStorage.setItem(K.w, JSON.stringify(list));
    const sorted = [...list].sort((a, b) => b.startMs - a.startMs);
    listeners.forEach((cb) => cb(sorted));
  };

  function seed() {
    if (localStorage.getItem(K.w) && localStorage.getItem(K.v) === SEED_VERSION) return;
    localStorage.setItem(K.v, SEED_VERSION);
    localStorage.setItem(K.p, JSON.stringify({ name: 'Demo athlete', restHr: 54, maxHr: 194, periodWeeks: 12, distUnit: 'km', weightUnit: 'lb', goalSessions: 6 }));
    localStorage.setItem(K.w, JSON.stringify(sampleWorkouts()));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const now = Date.now();
    localStorage.setItem(K.g, JSON.stringify([
      { id: 'goal1', kind: 'run', name: 'The 4:40 mile', distanceM: 1609.344, targetSec: 280, startSec: 315, targetDateMs: now + 120 * 86400000, createdMs: today.getTime() - 12 * 7 * 86400000, updatedMs: now },
      { id: 'goal2', kind: 'lift', name: 'Bench 260', exercise: 'Bench press', startKg: 99.8, targetKg: 117.9, targetDateMs: now + 150 * 86400000, createdMs: today.getTime() - 10 * 7 * 86400000, updatedMs: now },
    ]));
  }

  return {
    watchUser(cb) {
      userCb = cb;
      if (localStorage.getItem(K.on)) seed();
      cb(localStorage.getItem(K.on) ? user : null);
    },
    async signIn() { seed(); localStorage.setItem(K.on, '1'); userCb(user); },
    async signOut() { localStorage.removeItem(K.on); userCb(null); },
    watchWorkouts(cb) {
      listeners.add(cb);
      cb(read().sort((a, b) => b.startMs - a.startMs));
      return () => listeners.delete(cb);
    },
    async saveWorkout(w) {
      const list = read();
      const data = { ...cleanWorkout(w), updatedMs: Date.now() };
      if (w.id) {
        const i = list.findIndex((x) => x.id === w.id);
        if (i >= 0) list[i] = { ...list[i], ...data };
        write(list);
        return w.id;
      }
      const id = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id, ...data, createdMs: Date.now() });
      write(list);
      return id;
    },
    async saveMany(items) {
      const list = read();
      const now = Date.now();
      items.forEach((w, i) => list.push({ id: `i${now.toString(36)}${i}`, ...cleanWorkout(w), createdMs: now, updatedMs: now }));
      write(list);
    },
    async deleteWorkout(id) { write(read().filter((x) => x.id !== id)); },
    async deleteSamples() { write(read().filter((x) => x.source !== 'sample')); writeGoals(readGoals().filter((g) => !String(g.id).startsWith('goal'))); },
    watchGoals(cb) {
      goalListeners.add(cb);
      cb(readGoals());
      return () => goalListeners.delete(cb);
    },
    async saveGoal(g) {
      const list = readGoals();
      const data = { ...cleanGoal(g), updatedMs: Date.now() };
      if (g.id) {
        const i = list.findIndex((x) => x.id === g.id);
        if (i >= 0) list[i] = { ...list[i], ...data };
        writeGoals(list);
        return g.id;
      }
      const id = 'g' + Date.now().toString(36);
      list.push({ id, ...data, createdMs: Date.now() });
      writeGoals(list);
      return id;
    },
    async deleteGoal(id) { writeGoals(readGoals().filter((x) => x.id !== id)); },
    watchTemplates(cb) {
      tplListeners.add(cb);
      cb(readTpls());
      return () => tplListeners.delete(cb);
    },
    async saveTemplate(t) {
      const list = readTpls();
      const data = { ...cleanTemplate(t), updatedMs: Date.now() };
      if (t.id) {
        const i = list.findIndex((x) => x.id === t.id);
        if (i >= 0) list[i] = { ...list[i], ...data };
        writeTpls(list);
        return t.id;
      }
      const id = 't' + Date.now().toString(36);
      list.push({ id, ...data, createdMs: Date.now() });
      writeTpls(list);
      return id;
    },
    async deleteTemplate(id) { writeTpls(readTpls().filter((x) => x.id !== id)); },
    async getProfile() { return JSON.parse(localStorage.getItem(K.p) || '{}'); },
    async saveProfile(p) {
      const cur = JSON.parse(localStorage.getItem(K.p) || '{}');
      localStorage.setItem(K.p, JSON.stringify({ ...cur, ...p }));
    },
    async resetDemo() {
      Object.values(K).forEach((k) => localStorage.removeItem(k));
      userCb(null);
    },
  };
}

// The sample athlete's week as routine workouts, matching the sample sessions' days.
function sampleTemplates() {
  const LB = 0.45359237, now = Date.now();
  const set = (lb, reps, rir) => ({ kg: Math.round(lb * LB * 100) / 100, reps, rir });
  const t = (i, x) => ({ id: `tpl${i}`, target: '', durationMin: null, distanceM: null, repM: null, repCount: null, repSec: null, exercises: null, createdMs: now - 13 * 7 * 86400000 + i, updatedMs: now, ...x });
  return [
    t(1, { name: 'Upper', sport: 'lift', intention: 'max', days: [0], durationMin: 60, target: 'Top sets at RIR 1. Last set can go to 0.', exercises: [
      { name: 'Bench press', acc: false, sets: [set(185, 5, 3), set(205, 3, 1), set(205, 3, 1), set(205, 3, 0)] },
      { name: 'Overhead press', acc: false, sets: [set(110, 8, 2), set(110, 8, 1), set(110, 7, 1)] },
      { name: 'Pull-up', acc: false, sets: [set(0, 10, 1), set(0, 9, 1), set(0, 8, 0)] },
      { name: 'Curl', acc: true, sets: [set(30, 12, 1), set(30, 12, 1)] },
    ] }),
    t(2, { name: 'Pool swim', sport: 'swim', intention: 'aerobic', days: [1], durationMin: 45, distanceM: 2000, target: 'Steady. Even splits around 1:55 per 100 m.' }),
    t(3, { name: '6 × 200 m', sport: 'sprint', intention: 'speed', days: [2], durationMin: 30, repM: 200, repCount: 6, repSec: 27, target: 'Full recovery between reps, about 3 minutes.' }),
    t(4, { name: 'Lower', sport: 'lift', intention: 'max', days: [3], durationMin: 60, exercises: [
      { name: 'Back squat', acc: false, sets: [set(245, 5, 3), set(275, 3, 1), set(275, 3, 1), set(275, 3, 0)] },
      { name: 'Romanian deadlift', acc: false, sets: [set(210, 8, 2), set(210, 8, 2), set(210, 8, 1)] },
      { name: 'Calf raise', acc: true, sets: [set(90, 15, 2), set(90, 15, 1)] },
    ] }),
    t(5, { name: 'Tennis', sport: 'tennis', intention: 'match', days: [4], durationMin: 75 }),
    t(6, { name: 'Long run', sport: 'run', intention: 'long', days: [5], durationMin: 60, distanceM: 10000, target: 'Easy. Heart rate under 150.' }),
  ];
}

// Twelve weeks of sample training: lifts with real sets, runs with heart rate, sprint reps,
// swims, tennis with games, a little golf and soccer, and recovery walks.
export function sampleWorkouts() {
  let s = 42;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const between = (a, b) => a + r() * (b - a);
  const int = (a, b) => Math.round(between(a, b));
  const LB = 0.45359237;
  const now = Date.now();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monday = today.getTime() - ((today.getDay() + 6) % 7) * 86400000;
  const list = [];
  const add = (weekAgo, dow, hour, w) => {
    const startMs = monday - weekAgo * 7 * 86400000 + dow * 86400000 + hour * 3600000;
    if (startMs > now) return;
    list.push({ id: `s${list.length}`, source: 'sample', notes: '', recovery: false, createdMs: now, updatedMs: now, startMs, ...w });
  };
  const set = (lb, reps, rir) => ({ kg: Math.round(lb * LB * 100) / 100, reps, rir });
  for (let wk = 11; wk >= 0; wk--) {
    const g = (11 - wk) / 11; // 0 → 1 over the block
    const day = () => between(-1, 1);
    // Upper: heavy bench + accessories
    if (r() > 0.08 || wk === 0) {
      const top = Math.round((195 + 8 * g + 10 * day()) / 5) * 5;
      add(wk, 0, 7, { sport: 'lift', title: 'Upper', durationSec: int(52, 64) * 60, avgHr: int(112, 124), maxHr: int(148, 160), rpe: int(7, 9), exercises: [
        { name: 'Bench press', acc: false, sets: [set(top - 20, 5, 3), set(top, 3, 1), set(top, 3, 1), set(top, 3, 0)] },
        { name: 'Overhead press', acc: false, sets: [set(Math.round((105 + 4 * g + 8 * day()) / 5) * 5, 8, 2), set(Math.round((105 + 4 * g) / 5) * 5, int(7, 9), 1), set(Math.round((105 + 4 * g) / 5) * 5, int(6, 8), 1)] },
        { name: 'Pull-up', acc: false, sets: [set(0, int(9, 12), 1), set(0, int(8, 11), 1), set(0, int(7, 10), 0)] },
        { name: 'Curl', acc: true, sets: [set(30, 12, 1), set(30, 11, 1)] },
      ] });
    }
    // Lower: squat + deadlift + accessory
    if (r() > 0.1 || wk === 0) {
      const sq = Math.round((265 + 10 * g + 14 * day()) / 5) * 5;
      add(wk, 3, 7, { sport: 'lift', title: 'Lower', durationSec: int(55, 68) * 60, avgHr: int(118, 130), maxHr: int(152, 165), rpe: int(8, 9), exercises: [
        { name: 'Back squat', acc: false, sets: [set(sq - 30, 5, 3), set(sq, 3, 1), set(sq, 3, 1), set(sq, 3, 0)] },
        { name: 'Romanian deadlift', acc: false, sets: [set(Math.round((205 + 6 * g + 12 * day()) / 5) * 5, 8, 2), set(Math.round((205 + 6 * g) / 5) * 5, int(7, 9), 2), set(Math.round((205 + 6 * g) / 5) * 5, int(6, 9), 1)] },
        { name: 'Calf raise', acc: true, sets: [set(90, 15, 2), set(90, 15, 1)] },
      ] });
    }
    // Endurance run with heart rate: a little faster at the same heart rate each week
    if (r() > 0.12 || wk === 0) {
      const km = int(7, 12), hr = int(146, 154);
      const pace = (330 - 5 * g + 12 * day()) * (1 + (hr - 150) * -0.004); // sec per km
      add(wk, 5, 9, { sport: 'run', title: 'Long run', distanceM: km * 1000, durationSec: Math.round(km * pace), movingSec: Math.round(km * pace * 0.98), ascentM: int(20, 70), avgHr: hr, maxHr: hr + int(14, 24), rpe: int(5, 7) });
    }
    // Sprint session: best 200 m rep
    if (r() > 0.15 || wk === 0) {
      add(wk, 2, 17, { sport: 'sprint', title: '6 × 200 m', distanceM: 1200, durationSec: int(24, 32) * 60, avgHr: int(148, 158), maxHr: int(182, 191), rpe: 9, repM: 200, repSec: Math.round((27.2 - 0.4 * g + 0.7 * day()) * 10) / 10 });
    }
    // Mile time trials toward the goal: 5:12, 5:05, 4:58
    const trial = { 9: 312, 5: 305, 1: 298 }[wk];
    if (trial) add(wk, 1, 7, { sport: 'run', title: 'Mile time trial', cardioMode: 'speed', distanceM: 1609, durationSec: trial, avgHr: 176, maxHr: 191, rpe: 10, repM: 1609, repSec: trial, notes: 'On the track.' });
    // Swim
    if (r() > 0.3 || wk === 0) {
      const m = int(14, 24) * 100;
      add(wk, 1, 18, { sport: 'swim', title: 'Pool swim', distanceM: m, durationSec: Math.round((m / 100) * (118 - 2 * g + 5 * day()) * 1.15), movingSec: Math.round((m / 100) * (118 - 2 * g + 5 * day())), avgHr: int(130, 142), maxHr: int(158, 170), rpe: int(5, 7) });
    }
    // Tennis with games
    if (r() > 0.3 || wk === 0) {
      const won = int(4, 12), lost = int(4, 11);
      add(wk, 4, 18, { sport: 'tennis', title: 'Tennis', durationSec: int(60, 90) * 60, distanceM: int(30, 45) * 100, avgHr: int(126, 142), maxHr: int(165, 182), games: { won, lost }, rpe: int(5, 7) });
    }
    // Soccer or golf on some Sundays
    if (r() > 0.55) add(wk, 6, 10, r() > 0.5
      ? { sport: 'soccer', title: 'Pickup soccer', durationSec: int(70, 95) * 60, distanceM: int(70, 95) * 100, avgHr: int(142, 154), maxHr: int(180, 190), perf: int(5, 8), rpe: int(6, 8) }
      : { sport: 'golf', title: '18 holes', durationSec: int(220, 270) * 60, distanceM: int(80, 100) * 100, golf: { score: int(84, 96), rating: 71.8, slope: 128 }, rpe: 3 });
    // Recovery walk
    if (r() > 0.5) add(wk, 6, 17, { sport: 'walk', title: 'Easy walk', recovery: true, durationSec: int(30, 60) * 60, distanceM: int(30, 55) * 100, avgHr: int(88, 100) });
  }
  return list;
}
