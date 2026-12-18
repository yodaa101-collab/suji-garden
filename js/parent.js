import { cleanName, families, daysBetween } from './storage.js';
import { hold, items, photo } from './garden.js';

const overlay = document.querySelector('#parent');
const trigger = document.querySelector('#grownups');
const titles = { pattern: 'What comes next?', square: 'Garden square', memory: 'Butterfly memory', odd:'Odd one out', count:'Count basket', shadow:'Shadow match', sort:'Sort it', order:'Smallest to biggest', spot:'Spot the difference', path:'Tortoise path', mirror:'Mirror wing', pieces:'Picture pieces' };

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function button(label, action, className = 'secondary') {
  const node = element('button', label, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function connectParent({ get, rename, renameItem, setLimit, reset }) {
  const panel = element('section', '', 'card parent-card');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'parent-title');
  overlay.append(panel);
  let authenticated = false;

  function close() {
    overlay.hidden = true;
    if (!trigger.hidden) trigger.focus();
  }

  function page(title) {
    panel.replaceChildren();
    const header = element('header', '', 'parent-header');
    const heading = element('h1', title);
    heading.id = 'parent-title';
    heading.tabIndex = -1;
    header.append(heading, button('Close', close, 'secondary close-parent'));
    panel.append(header);
    panel.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  function gate() {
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

  function dashboard(message = '') {
    if (!authenticated) return;
    panel.classList.remove('gate-card');
    page('Garden notes');
    const state = get();
    const recent = state.history.filter(e => daysBetween(e.date, state.date) < 7).reverse();
    const rounds = recent.filter(e => e.date === state.date);
    const aggregate = state.history.reduce((totals, entry) => [totals[0] + entry.lookTotal, totals[1] + entry.lookCount], [0, 0]);
    const seconds = aggregate[1] ? `${(aggregate[0] / aggregate[1] / 1000).toFixed(1)} seconds` : '—';
    const summary = element('div', '', 'parent-summary');
    const fallback = state.graphicsFallback;
    summary.append(element('p', document.querySelector('#app').dataset.graphics === '3d' ? '3D garden' : 'Flat garden'));
    if (fallback) summary.append(element('p', 'Last switch to flat garden · ' + fallback.date + ' · ' + fallback.reason));
    const total = rows => rows.reduce((n,e) => n+e.score,0) + ' out of ' + rows.reduce((n,e) => n+(e.outOf || 10),0);
    summary.append(element('p', 'Today: ' + total(rounds)),element('p', 'Average time spent looking · ' + seconds));
    const limits = element('div','','round-limits');
    limits.append(element('strong','Rounds per day'));
    for (const n of [0,2,3,5]) {
      const option = button(n || 'No limit', () => { setLimit(n); dashboard(); }, 'secondary limit');
      option.setAttribute('aria-pressed', String(state.limit === n));
      limits.append(option);
    }
    panel.append(summary, limits);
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
    if (message) panel.append(element('p', message, 'parent-message'));
    const actions = element('div', '', 'parent-actions');
    actions.append(button('Change friend’s name', edit), button('Photo credits', credits), button('Reset everything', () => confirmReset(false)));
    actions.append(button('Garden item names', itemNames));
    panel.append(actions);
  }

  function itemNames() {
    page('Garden item names');
    const garden = get().items.filter(item => !items[item.kind].plant && !items[item.kind].scenery);
    if (garden.length) {
      const list = element('ul', '', 'parent-item-list');
      for (const item of garden) {
        const kind = items[item.kind].name;
        const entry = element('li', '', 'parent-item');
        const details = element('div');
        details.append(element('strong', kind), element('p', item.name || 'Unnamed'));
        const edit = button('Rename', () => editItem(item));
        edit.setAttribute('aria-label', `Rename ${item.name || kind}`);
        entry.append(photo(item.kind), details, edit);
        list.append(entry);
      }
      panel.append(list);
    } else {
      panel.append(element('p', 'Animals will appear here after they are placed.'));
    }
    panel.append(button('Back to garden notes', () => dashboard()));
  }

  function editItem(item) {
    const kind = items[item.kind].name;
    page(`Rename ${kind}`);
    const form = element('form', '', 'parent-form');
    const input = element('input');
    input.maxLength = 14;
    input.value = item.name || '';
    input.setAttribute('aria-label', `${kind} name`);
    const submit = element('button', 'Save name', 'primary main-button');
    submit.type = 'submit';
    const finish = name => {
      renameItem(item.id, name);
      itemNames();
    };
    form.append(input, submit);
    if (item.name) form.append(button('Clear name', () => finish('')));
    form.append(button('Back to garden items', itemNames));
    form.addEventListener('submit', event => {
      event.preventDefault();
      finish(cleanName(input.value));
    });
    panel.append(form);
    input.focus();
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

  function edit() {
    page('Change your friend’s name');
    const form = element('form', '', 'parent-form');
    const input = element('input');
    input.maxLength = 14;
    input.value = get().friend;
    input.setAttribute('aria-label', 'Friend’s name');
    const submit = element('button', 'Save name', 'primary main-button');
    submit.type = 'submit';
    form.append(input, submit, button('Back to garden notes', () => dashboard()));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const name = cleanName(input.value);
      if (!name) { input.focus(); return; }
      rename(name);
      dashboard(`${name} is ready to see the garden.`);
    });
    panel.append(form);
  }

  async function credits() {
    page('Photo and font credits');
    const back = button('Back to garden notes', () => dashboard());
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

  function confirmReset(final) {
    page(final ? 'Start a new garden?' : 'Reset the garden?');
    panel.append(element('p', final ? 'Please confirm once more to start over.' : 'This clears the garden, the friend’s name and all session records.'),
      button(final ? 'Yes, reset everything' : 'Continue to confirmation', () => {
        if (!final) { confirmReset(true); return; }
        close();
        reset();
      }, 'primary main-button'), button('Keep the garden', () => dashboard()));
  }

  hold(trigger, 3000, gate);
  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
    if (event.key !== 'Tab') return;
    const controls = [...panel.querySelectorAll('button:not(:disabled), input')];
    const end = event.shiftKey ? controls[0] : controls.at(-1);
    if (document.activeElement !== end) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  });
}
