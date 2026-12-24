import { hasBackup } from './storage.js';
import { puzzles } from './puzzles/index.js';
import { hold } from './garden.js';
import { element, button } from './ui.js';

const overlay = document.querySelector('#parent');
const trigger = document.querySelector('#grownups');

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
  const summary = element('div', '', 'parent-summary');
  summary.append(element('p', '3D garden · Quality step ' + actions.quality()));
  panel.append(summary);
  const restore=button('Bring back the old garden',actions.restore);
  restore.disabled=!hasBackup();
  panel.append(restore);
  const rows=Object.entries(puzzles).flatMap(([kind,p])=>
    Object.entries(p.groups||{[kind]:p.title}).map(([key,title])=>{
      const s=state.stats[key]||{};
      return [title,s.played||0,s.alone||0,s.helped||0,s.shown||0];
    }));
  makeTable('Puzzles',['Puzzle','Played','Without hints','With hints','Shown'],rows);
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
