// Line icons on a 24 grid. Stroke width comes from CSS (--sw) so each theme can set its weight.
const IC = {
  current: '<path d="M6 17a6 6 0 0 1 12 0"/><path d="M2.5 17h19M12 5.5v2.2M5.3 8.8l1.5 1.5M18.7 8.8l-1.5 1.5M2.5 20.5h19"/>',
  history: '<path d="M3 17c3-4 5-1 8-4s5-6 10-5"/><path d="M3 12c3-3 5-1 8-3s5-4 10-3"/><path d="M3 21h18"/>',
  goals: '<path d="M6 21V3.5"/><path d="M6 4.5h11l-2.6 3.6L17 11.7H6"/>',
  insights: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="M15.6 15.6 21 21"/><path d="M7 12.2l2.2-2.6 2 1.6 2.6-3.2"/>',
  grip: '<path d="M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01" stroke-width="2.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 6l-6 6 6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>', chev: '<path d="M9 6l6 6-6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M5.5 18.5l1.9-1.9M16.6 7.4l1.9-1.9"/>',
  import: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 2.8h5"/>',
  lift: '<path d="M4 9v6M7 6.5v11M17 6.5v11M20 9v6M7 12h10"/>',
  run: '<path d="M3.5 17.5h12l4.5-2.5c1-.6.6-2-.5-2l-5.5-.5-3-5-3 1.5 1 3-4 1z"/><path d="M3.5 20.5h17"/>',
  ball: '<circle cx="12" cy="12" r="8.5"/><path d="M5 6.5c3.5 2.5 3.5 8.5 0 11M19 6.5c-3.5 2.5-3.5 8.5 0 11"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/>',
  swim: '<path d="M2.5 16c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4 2-1.4 3-1.4"/><path d="M2.5 20c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4 2-1.4 3-1.4"/><circle cx="16" cy="7" r="2"/><path d="M5 13l5-5 3 3"/>',
  bike: '<circle cx="6" cy="16" r="3.8"/><circle cx="18" cy="16" r="3.8"/><path d="M6 16l4-7h6l2 7M10 9l3 7h-7M14.5 6.5h3"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2.5-6.5-2.5-3 1-4 4 2 2 3M12.5 14.5l2 6.5M11 7.5L8 10l-1 3.5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4 20.5c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
  mtn: '<path d="M2.5 19.5h19M4 19.5l5.5-11 3 5 2-3 5.5 9"/><path d="M7.6 12.3l1.9 1.2 1.6-1.3"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>', trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', flag: '<path d="M6 21V3.5"/><path d="M6 4.5h11l-2.6 3.6L17 11.7H6"/>',
};
export const ic = (name, size = 20, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${IC[name] || ''}</svg>`;

// The icon for a sport.
export const sportIcon = (sportId, kind) => ({
  run: 'run', sprint: 'run', hike: 'walk', walk: 'walk', swim: 'swim', bike: 'bike', lift: 'lift', calisthenics: 'lift',
}[sportId] || (kind === 'lift' ? 'lift' : kind === 'cardio' ? 'run' : 'ball'));
