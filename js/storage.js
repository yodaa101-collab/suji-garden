export const KEY = 'sujiGarden.v1';
export const families = ['pattern', 'square', 'memory', 'odd', 'count', 'shadow', 'sort', 'order', 'spot', 'path', 'mirror', 'pieces'];

export function today(now = new Date()) {
  return [now.getFullYear(), `${now.getMonth() + 1}`.padStart(2, '0'), `${now.getDate()}`.padStart(2, '0')].join('-');
}

export function daysBetween(first, second) {
  return Math.round((Date.parse(second) - Date.parse(first)) / 86400000);
}

export function cleanName(value) {
  return Array.from(value.trim().replace(/\s+/g, ' ')).slice(0, 14).join('');
}

export function fresh() {
  return {
    version: 1, friend: '', days: 0, date: '', lastSessionDate: '', items: [], paths: [], weeds: [],
    levels: Object.fromEntries(families.map(family => [family, { level: 1, firstRun: 0, shownRun: 0, total: 0, first: 0 }])),
    rounds: 0, limit: 0, history: [], extra: false, session: null,
  };
}

const dates = value => typeof value === 'string' && (value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString().slice(0, 10) === value));
const number = (value, minimum, maximum = Infinity) => Number.isFinite(value) && value >= minimum && value <= maximum;
const integer = (value, minimum, maximum) => Number.isInteger(value) && number(value, minimum, maximum);
const point = value => value && number(value.x, 0, 1) && number(value.y, 0, 1);
const kinds = ['sunflower', 'rabbit', 'dahlia', 'tree', 'butterfly', 'unicorn', 'duck', 'bird', 'pond',
  'rose', 'tulip', 'marigold', 'hibiscus', 'lotus', 'lavender', 'mangoTree', 'appleTree', 'orangeTree', 'bananaPlant', 'strawberry'];

function validPuzzle(puzzle) {
  return puzzle && families.includes(puzzle.family) && integer(puzzle.level, 1, 5) && integer(puzzle.seed, 0) &&
    integer(puzzle.hints, 0, 3) && integer(puzzle.misses, 0, 3) && Array.isArray(puzzle.selected) &&
    puzzle.selected.every(cell => integer(cell, 0, 63)) && typeof puzzle.easy === 'boolean' &&
    ['', 'right', 'shown'].includes(puzzle.feedback) && (puzzle.look === null || number(puzzle.look, 0));
}

function validSession(session) {
  return session === null || Boolean(session &&
    ['weeds', 'drink', 'walk', 'watering', 'gift', 'place', 'item-name', 'puzzle', 'result', 'sleep'].includes(session.phase) &&
    (session.unicornSurprise === undefined || session.unicornSurprise === true) &&
    (session.water === undefined || ['thirsty', 'watered'].includes(session.water)) &&
    (session.waterSince === undefined || number(session.waterSince, 0)) &&
    (session.waterHinted === undefined || session.waterHinted === true) &&
    (session.phase !== 'watering' || number(session.waterSince, 0) && session.water !== undefined) &&
    Array.isArray(session.order) && [5, 10].includes(session.order.length) && session.order.every(family => families.includes(family)) &&
    integer(session.index, 0, 10) && integer(session.score, 0, session.index) && integer(session.hints, 0) &&
    integer(session.lookCount, 0, 10) && number(session.lookTotal, 0) && number(session.started, 0) &&
    integer(session.seed, 0) && typeof session.item === 'string' && (session.kind === '' || kinds.includes(session.kind)) &&
    Array.isArray(session.used) && session.used.every(value => typeof value === 'string') &&
    (session.phase === 'puzzle' ? session.index < session.order.length && validPuzzle(session.puzzle) && !session.puzzle.easy &&
      session.order[session.index] === session.puzzle.family : session.puzzle === null) &&
    (session.following === null || (validPuzzle(session.following) && session.following.easy &&
      session.puzzle?.feedback === 'shown' && session.following.family === session.puzzle.family)) &&
    (!['place', 'item-name', 'puzzle', 'result', 'sleep'].includes(session.phase) || kinds.includes(session.kind)));
}

function valid(state) {
  return state && state.version === 1 && typeof state.friend === 'string' && cleanName(state.friend) === state.friend &&
    integer(state.days, 0) && dates(state.date) && dates(state.lastSessionDate) && typeof state.extra === 'boolean' &&
    (state.unicornDay === undefined || integer(state.unicornDay, 1, state.days)) &&
    Array.isArray(state.items) && state.items.every(item => point(item) && kinds.includes(item.kind) &&
      typeof item.id === 'string' && integer(item.growth, 0, 10) &&
      (item.name === undefined || (typeof item.name === 'string' && cleanName(item.name) === item.name))) &&
    (state.session?.phase !== 'item-name' || state.items.some(item => item.id === state.session.item && item.kind === state.session.kind)) &&
    Array.isArray(state.paths) && state.paths.every(path => point(path) && number(path.size, 0, 100) && number(path.turn, -180, 180)) &&
    Array.isArray(state.weeds) && state.weeds.every(weed => point(weed) && typeof weed.pulled === 'boolean') &&
    Array.isArray(state.history) && state.history.every(entry => entry && dates(entry.date) && integer(entry.score, 0, 10) &&
      integer(entry.hints, 0) && number(entry.minutes, 0) && number(entry.lookTotal, 0) && integer(entry.lookCount, 0, 10)) &&
    families.every(family => {
      const stats = state.levels?.[family];
      return stats && integer(stats.level, 1, 5) && integer(stats.firstRun, 0, 2) && integer(stats.shownRun, 0, 1) &&
        integer(stats.total, 0) && integer(stats.first, 0, stats.total);
    }) && validSession(state.session);
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.version === 1 && saved.levels) {
      // Keep the v1 storage key and any unfinished ten-question puzzle intact.
      for (const [key, stats] of Object.entries(fresh().levels)) saved.levels[key] ??= stats;
      if (saved.rounds === undefined) {
        saved.rounds = Math.max(saved.history.length, saved.days - (saved.session && !['sleep', 'result'].includes(saved.session.phase) ? 1 : 0));
        saved.legacyGift = Boolean(saved.friend && !saved.items.some(item => item.kind === 'unicorn'));
      }
      saved.limit ??= 0;
      if (valid(saved)) return saved;
    }
  } catch {
    // A damaged save can be replaced the next time the game saves.
  }
  return fresh();
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // The current visit can still be played when browser storage is unavailable.
  }
}
