import { families, daysBetween } from './storage.js';
import { hold } from './garden.js';
import { element, button } from './ui.js';

const overlay = document.querySelector('#parent');
const trigger = document.querySelector('#grownups');
const titles = { pattern: 'What comes next?', square: 'Garden square', memory: 'Butterfly memory', odd:'Odd one out', count:'Count basket', shadow:'Shadow match', sort:'Sort it', order:'Smallest to biggest', spot:'Spot the difference', path:'Tortoise path', mirror:'Mirror wing', pieces:'Picture pieces' };

const panel = element('section', '', 'card parent-card');
let actions, authenticated;

export function connectParent(callbacks) {
  actions = callbacks;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'parent-title');
  overlay.append(panel);
  hold(trigger, 3000, callbacks.open);
}

const backButton = () => button('Back to garden notes', () => dashboard());

function page(title) {
  panel.replaceChildren();
  const header = element('header', '', 'parent-header');
  const heading = element('h1', title);
  heading.id = 'parent-title';
  heading.tabIndex = -1;
  header.append(heading, button('Back', actions.back, 'secondary back'));
  panel.append(header);
  panel.scrollTop = 0;
  heading.focus({ preventScroll: true });
}

export function gate() {
  if (!overlay.hidden) return;
  overlay.hidden = false;
  authenticated = false;
  page('For grown-ups');
  panel.classList.add('gate-card');
  let digits = '';
  const prompt = element('p', 'What is seven times eight?', 'gate-question');
  const display = element('output', '', 'pad-output');
  display.setAttribute('aria-label', 'Your answer');
  display.setAttribute('aria-live', 'polite');
  const feedback = element('p', '', 'gate-feedback');
  const keypad = element('div', '', 'keypad');
  function key(value) {
    if (authenticated || overlay.hidden) return;
    if (value === 'Clear') digits = '';
    else if (value === 'Enter') {
      if (digits === '56') {
        authenticated = true;
        dashboard();
        return;
      }
      digits = '';
      feedback.textContent = 'Please try that sum again.';
    } else if (digits.length < 2) {
      digits += value;
      feedback.textContent = '';
    }
    display.textContent = digits;
  }
  for (const value of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Enter']) {
    keypad.append(button(value, () => key(value), 'secondary pad-key'));
  }
  keypad.onkeydown = event => {
    if (/^\d$/.test(event.key) || event.key === 'Backspace') {
      event.preventDefault();
      key(event.key === 'Backspace' ? 'Clear' : event.key);
    }
  };
  panel.append(prompt, display, keypad, feedback);
}

function dashboard() {
  if (!authenticated) return;
  panel.classList.remove('gate-card');
  page('Garden notes');
  const state = actions.get();
  const recent = state.history.filter(e => daysBetween(e.date, state.date) < 7).reverse();
  const rounds = recent.filter(e => e.date === state.date);
  const aggregate = state.history.reduce((totals, entry) => [totals[0] + entry.lookTotal, totals[1] + entry.lookCount], [0, 0]);
  const seconds = aggregate[1] ? `${(aggregate[0] / aggregate[1] / 1000).toFixed(1)} seconds` : '—';
  const summary = element('div', '', 'parent-summary');
  summary.append(element('p', '3D garden · Quality step ' + actions.quality()));
  const total = rows => rows.reduce((n,e) => n+e.score,0) + ' out of ' + rows.reduce((n,e) => n+(e.outOf || 10),0);
  summary.append(element('p', 'Today: ' + total(rounds)),element('p', 'Average time spent looking · ' + seconds));

  panel.append(summary);
  const restore=button('Bring back the old garden',actions.restore);
  try {restore.disabled=!localStorage.getItem('sujiGardenTry.backup');}
  catch {restore.disabled=true;}
  panel.append(restore);
  const rows = [];
  for (const date of [...new Set(recent.map(e => e.date))].reverse()) {
    const day = recent.filter(e => e.date === date);
    day.forEach((e,i) => rows.push([date, 'Round ' + (i+1) + ': ' + e.score + '/' + (e.outOf || 10), e.hints, e.minutes.toFixed(1)]));
  }
  makeTable('Last 7 days',['Date','Score','Hints','Minutes'],rows);
  makeTable('Puzzle levels', ['Puzzle', 'Level', 'First try'], families.map(family => {
    const stats = state.levels[family];
    return [titles[family], stats.level, stats.total ? `${Math.round(stats.first / stats.total * 100)}%` : '—'];
  }));
  panel.append(button('Photo credits',credits));
}

function makeTable(title, headings, rows) {
  panel.append(element('h2', title));
  if (!rows.length) {
    panel.append(element('p', 'Sessions will appear here.'));
    return;
  }
  const table = element('table');
  table.setAttribute('aria-label', title);
  const header = table.createTHead().insertRow();
  for (const label of headings) {
    const cell = element('th', label);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = table.createTBody();
  rows.forEach(row => row.forEach((value, index) => {
    const target = index ? body.rows[body.rows.length - 1] : body.insertRow();
    target.insertCell().textContent = value;
  }));
  panel.append(table);
}

async function credits() {
  page('Photo and font credits');
  const back = backButton();
  const list = element('ul', '', 'credits-list');
  panel.append(back, list);
  try {
    const response = await fetch('./assets/CREDITS.md');
    if (!response.ok) throw new Error('Credits unavailable');
    const content = await response.text();
    const rows = content.split('\n').filter(line => /^\| (photos|fonts|3d|\.\.\/js)\//.test(line));
    rows.forEach(row => {
      const [, file, what, source, author, licence] = row.split('|').map(value => value.trim());
      const entry = element('li');
      entry.append(element('strong', what), element('p', `${author} · ${licence}`), element('p', source), element('small', file));
      list.append(entry);
    });
  } catch {
    list.append(element('li', 'The credits could not be opened.'));
  }
}
