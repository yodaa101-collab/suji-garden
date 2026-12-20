import { items, populate } from './garden.js';

const KEY = 'sujiGardenTry.v4a';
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
    version: 1, friend: '', days: 0, date: '', items: [], weeds: [], basket:['sunflower','rose','mangoTree'],
    book:{}, sound:true, hintTime:0, saddled:false, riding:false, active:0, cursor:0, freePlay:true,
    levels: Object.fromEntries(families.map(family => [family, { level: 1, firstRun: 0, shownRun: 0, total: 0, first: 0 }])),
    history: [], session: null,
  };
}

const dates = value => typeof value === 'string' && (value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString().slice(0, 10) === value));
const number = (value, minimum, maximum = Infinity) => Number.isFinite(value) && value >= minimum && value <= maximum;
const integer = (value, minimum, maximum) => Number.isInteger(value) && number(value, minimum, maximum);
const point = value => value && number(value.x, 0, 1) && number(value.y, 0, 1);
const kinds = Object.keys(items);

function validPuzzle(puzzle) {
  return puzzle && families.includes(puzzle.family) && integer(puzzle.level, 1, 5) && integer(puzzle.seed, 0) &&
    integer(puzzle.hints, 0, 3) && integer(puzzle.misses, 0, 3) && Array.isArray(puzzle.selected) &&
    puzzle.selected.every(cell => integer(cell, 0, 63)) && typeof puzzle.easy === 'boolean' &&
    ['', 'right', 'shown'].includes(puzzle.feedback) && (puzzle.look === null || number(puzzle.look, 0));
}

function validSet(set) {
  return !set || integer(set.index,0,3) && integer(set.seed,0) && Array.isArray(set.used) &&
    (set.puzzle ? validPuzzle(set.puzzle) : set.index>=2);
}

function valid(state) {
  return state && state.version === 1 && typeof state.friend === 'string' && cleanName(state.friend) === state.friend &&
    integer(state.days, 0) && dates(state.date) &&
    Array.isArray(state.items) && state.items.every(item => point(item) && kinds.includes(item.kind) &&
      typeof item.id === 'string' && integer(item.growth, 0, 10) &&
      (item.name === undefined || (typeof item.name === 'string' && cleanName(item.name) === item.name))) &&
    Array.isArray(state.weeds) && state.weeds.every(weed => point(weed) && typeof weed.pulled === 'boolean') &&
    Array.isArray(state.history) && state.history.every(entry => entry && dates(entry.date) && integer(entry.score, 0, 10) &&
      integer(entry.hints, 0) && number(entry.minutes, 0) && number(entry.lookTotal, 0) && integer(entry.lookCount, 0, 10)) &&
    families.every(family => {
      const stats = state.levels?.[family];
      return stats && integer(stats.level, 1, 5) && integer(stats.firstRun, 0, 2) && integer(stats.shownRun, 0, 1) &&
        integer(stats.total, 0) && integer(stats.first, 0, stats.total);
    }) && validSet(state.session) && Array.isArray(state.basket) && state.basket.every(k=>items[k.kind||k]?.plant);
}

export function load(key=KEY) {
  let state=fresh();
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved?.levels){
      for(const [kind,stats] of Object.entries(state.levels)) saved.levels[kind]??=stats;
      if(!saved.freePlay){
        saved.session=null;
        saved.resume=!!saved.friend;
        saved.cursor=(saved.rounds||0)*5;
        for(const k of ['rounds','limit','extra','paths','lastSessionDate','unicornDay','legacyGift']) delete saved[k];
      }
      const candidate={...state,...saved};
      if(valid(candidate)) state=candidate;
    }
  } catch {
    // Continue in memory when storage is disabled.
  }
  populate(state);
  state.riding=!!(state.riding&&state.saddled);
  return state;
}

const backup='sujiGardenTry.backup';
export function exchange(state,restore){
  try {
    const next=restore?load(backup):fresh();
    if(restore&&!localStorage.getItem(backup)) return;
    populate(next);
    localStorage.setItem(backup,JSON.stringify(state));
    localStorage.setItem(KEY,JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // The current visit can still be played when browser storage is unavailable.
  }
}
