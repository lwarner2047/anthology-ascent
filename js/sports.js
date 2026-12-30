// Sports and the Field score mode each one is judged in.
//   kind:  'cardio'  distance/time/heart rate sessions (endurance or speed)
//          'lift'    set-by-set sessions (each exercise gets a strength score)
//          'sport'   judged by an outcome you enter (games won, strokes, rating)
//   dist:  how distance is entered/shown: 'km' for long, 'm' for short, null = none
//   eff:   endurance is judged by efficiency (distance per heartbeat above resting)
//   recovery: logged as recovery by default (not scored)
export const SPORTS = [
  { id: 'run', name: 'Run', kind: 'cardio', dist: 'km', eff: true },
  { id: 'sprint', name: 'Sprint', kind: 'cardio', dist: 'm', speedOnly: true },
  { id: 'swim', name: 'Swim', kind: 'cardio', dist: 'm' },
  { id: 'bike', name: 'Bike', kind: 'cardio', dist: 'km', eff: true },
  { id: 'row', name: 'Row', kind: 'cardio', dist: 'm', eff: true },
  { id: 'elliptical', name: 'Elliptical', kind: 'cardio', dist: 'km', eff: true },
  { id: 'hike', name: 'Hike', kind: 'cardio', dist: 'km', eff: true },
  { id: 'walk', name: 'Walk', kind: 'cardio', dist: 'km', recovery: true },
  { id: 'lift', name: 'Lift', kind: 'lift', dist: null },
  { id: 'calisthenics', name: 'Calisthenics', kind: 'lift', dist: null },
  { id: 'tennis', name: 'Tennis', kind: 'sport', dist: 'km', outcome: 'games' },
  { id: 'pickleball', name: 'Pickleball', kind: 'sport', dist: 'km', outcome: 'games' },
  { id: 'discgolf', name: 'Disc golf', kind: 'sport', dist: 'km', outcome: 'par' },
  { id: 'golf', name: 'Golf', kind: 'sport', dist: 'km', outcome: 'golf' },
  { id: 'soccer', name: 'Soccer', kind: 'sport', dist: 'km', outcome: 'rating' },
  { id: 'basketball', name: 'Basketball', kind: 'sport', dist: 'km', outcome: 'rating' },
  { id: 'volleyball', name: 'Volleyball', kind: 'sport', dist: null, outcome: 'rating' },
  { id: 'climbing', name: 'Climbing', kind: 'sport', dist: null, outcome: 'rating' },
  { id: 'martial', name: 'Martial arts', kind: 'sport', dist: null, outcome: 'rating' },
  { id: 'yoga', name: 'Yoga', kind: 'sport', dist: null, outcome: 'rating', recovery: true },
  { id: 'other', name: 'Other', kind: 'sport', dist: 'km', outcome: 'rating' },
];

// Offered first when starting a session; the rest are under More until you've used them.
export const CORE = ['run', 'sprint', 'swim', 'bike', 'lift', 'calisthenics', 'tennis', 'soccer'];

const BY_ID = Object.fromEntries(SPORTS.map((s) => [s.id, s]));
export const sportById = (id) => BY_ID[id] || BY_ID.other;

export const MODES = {
  strength: { id: 'strength', name: 'Strength', tag: 'STR' },
  endurance: { id: 'endurance', name: 'Endurance', tag: 'END' },
  speed: { id: 'speed', name: 'Speed', tag: 'SPD' },
  sport: { id: 'sport', name: 'Sport', tag: 'SPT' },
  lift: { id: 'lift', name: 'Lift session', tag: 'LFT' },
};
