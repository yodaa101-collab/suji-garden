import { activity } from './activities.js';
import { cleanName, families, daysBetween, fresh, load, save, today } from './storage.js';
import { quiet, say, speaker } from './voice.js';
import { clearCoveredStones, dragItem, freeFlowers, items, makePaths, makeWeeds, photo, renderGarden as flatGarden, reward, waterGarden as flatRain, ensurePond, walkTo as flatWalk } from './garden.js';
import { basketKey, basketName, facts, generate, nextPuzzle, puzzleVariant, random, signature } from './puzzles.js';
import { connectParent } from './parent.js';

const app = document.querySelector('#app');
const screen = document.querySelector('#screen');
const parent = document.querySelector('#grownups');
let state = load();
let text = '';
let title;
let line;
let timers = [];
let puzzleUI;
let view = '';
let garden;
function renderGarden(data, options) {
  if (garden) garden.render(data, options);
  else flatGarden(data, options);
}
const itemIdeas = {
  duck: ['Pip', 'Sunny', 'Puddle', 'Lily'],
  bird: ['Chirpy', 'Piku', 'Peep', 'Kiwi'],
  rabbit: ['Fluffy', 'Bunny', 'Coco', 'Thumper'],
  butterfly: ['Flutter', 'Rani', 'Wings', 'Bella'],
  unicorn: ['Sparkle', 'Rainbow', 'Pari', 'Misty'],
};

const sessionItem = () => state.items.find(item => item.id === state.session.item);
const unicorn = () => state.items.find(item => item.kind === 'unicorn');
const hasPlants = () => state.items.some(item => items[item.kind].plant);

function later(action, delay) {
  timers.push(setTimeout(action, delay));
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function button(label, action, className = 'primary main-button') {
  const node = element('button', label, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function hash(value) {
  let seed = 2166136261;
  for (const character of value) seed = Math.imul(seed ^ character.codePointAt(0), 16777619);
  return seed >>> 0;
}

function startSession(date, bonus = false) {
  const missed = state.date ? Math.max(0, daysBetween(state.date, date) - 1) : 0;
  if (!bonus) state.days++;
  const seed = hash(`${date}:${state.days}:${bonus ? state.history.length : 0}`);
  const order = Array.from({length: 5}, (_,i) => families[(state.rounds * 5 + i) % families.length]);
  state.date = date;
  state.extra = false;
  state.weeds = bonus ? [] : makeWeeds(Math.min(5, 3 + missed), seed, state.items);
  if (!bonus && state.days % 2 === 0) state.paths = makePaths(state.items, state.days);
  state.session = {
    phase: bonus ? 'gift' : 'weeds', order, seed, index: 0, score: 0, hints: 0, lookTotal: 0, lookCount: 0,
    started: Date.now(), kind: '', item: '', puzzle: null, following: null, used: [],
  };
  if (!bonus && hasPlants()) state.session.water = 'thirsty';
  if (!unicorn() && (state.rounds >= 1 || state.legacyGift)) state.session.unicornSurprise = true;
  save(state);
}

function change(phase) {
  state.session.phase = phase;
  save(state);
  render();
}

function finishWeeds() {
  if (state.session.water === 'thirsty' && hasPlants()) {
    state.session.waterSince = Date.now();
    change('watering');
  } else change('gift');
}

function beginDay(reopened = false) {
  if (state.friend) {
    if (['result', 'sleep'].includes(state.session?.phase)) {
      const finished = state.items.find(item => item.id === state.session.item);
      if (finished && items[finished.kind].plant && finished.growth < 10) {
        finished.growth = 10;
        save(state);
      }
    }
    if (state.date !== today() || !state.session) startSession(today());
    else if (reopened && state.session.phase === 'result') {
      state.session.phase = 'sleep';
      save(state);
    }
    if (state.session.phase === 'weeds' && state.weeds.every(weed => weed.pulled)) {
      finishWeeds();
      return;
    }
    if (state.session.phase === 'item-name' && items[state.session.kind].plant) {
      startFirstPuzzle();
      return;
    }
    if (state.legacyGift && ['weeds','watering','gift'].includes(state.session.phase)) {
      state.session.unicornSurprise = true;
    }
    if (state.session.phase === 'place' && state.session.kind === 'butterfly' && !freeFlowers(state.items).length) {
      state.session.kind = 'sunflower';
      save(state);
    }
  }
  render();
}

function speechCard(layout, message, meta = '') {
  const card = element('div', '', `speech ${layout}`);
  const words = element('div', '', 'speech-words');
  title = element('span', state.friend || 'Your garden friend', 'friend-name');
  const bar = element('div', '', 'speech-meta');
  bar.append(title);
  if (meta) bar.append(element('span', meta, 'puzzle-count'));
  line = element('p', '', 'speech-line');
  line.setAttribute('aria-live', 'polite');
  words.append(bar, line);
  card.append(words, speaker());
  setLine(message);
  return card;
}

function setLine(message) {
  text = message;
  if (line) line.textContent = message;
  say(message);
}

function nameScreen() {
  const friend = element('div', '', 'intro-friend');
  friend.append(photo('tortoise'));
  const panel = element('section', '', 'card intro-card');
  panel.append(element('h1', 'Suji’s Garden', 'garden-title'),
    speechCard('intro-speech', 'Hi! I’m going to be your garden friend. What would you like to call me?'));
  panel.append(nameForm('friend-name', 'Give your friend a name', ['Shelly', 'Tiku', 'Kachhu', 'Moti'], 'That’s my friend!', name => {
    if (state.friend) return;
    if (!name) {
      setLine('Let’s think of a name together. You can tap one of the ideas if you like.');
      return;
    }
    state.friend = name;
    save(state);
    title.textContent = name;
    panel.querySelectorAll('.name-form input, .name-form button').forEach(node => { node.disabled = true; });
    setLine(`I love it! From now on I’m ${name}.`);
    later(() => beginDay(), 3000);
  }));
  screen.append(friend, panel);
}

function nameForm(id, label, suggestions, submitLabel, submitName, skip) {
  const form = element('form', '', 'name-form');
  const input = element('input');
  input.id = id;
  input.name = id === 'friend-name' ? 'friend' : 'item';
  input.maxLength = 14;
  input.autocomplete = 'off';
  input.autocapitalize = 'words';
  input.placeholder = label;
  input.setAttribute('aria-label', label);
  const ideas = element('div', '', 'ideas');
  for (const idea of suggestions) {
    ideas.append(button(idea, () => {
      input.value = idea;
      ideas.querySelectorAll('button').forEach(chip => chip.setAttribute('aria-pressed', `${chip.textContent === idea}`));
    }, 'idea'));
  }
  input.addEventListener('input', () => ideas.querySelectorAll('button').forEach(chip => chip.removeAttribute('aria-pressed')));
  const submit = element('button', submitLabel, 'primary main-button');
  submit.type = 'submit';
  form.append(input, ideas, submit);
  if (skip) form.append(button('Skip', skip, 'secondary skip-name'));
  form.addEventListener('submit', event => {
    event.preventDefault();
    submitName(cleanName(input.value));
  });
  return form;
}

function weedsScreen() {
  const count = state.weeds.filter(weed => !weed.pulled).length;
  const label = value => `${value} ${value === 1 ? 'weed' : 'weeds'} left`;
  const chip = element('p', label(count), 'weed-count');
  chip.setAttribute('aria-live', 'polite');
  screen.append(speechCard('card garden-speech', 'Let’s pull a few weeds. Press and hold a weed until the ring fills.'), chip);
  renderGarden(state, { move: true, labels: true, pull(index) {
    if (state.weeds[index].pulled || state.session.phase !== 'weeds') return;
    state.weeds[index].pulled = true;
    save(state);
    const left = state.weeds.filter(weed => !weed.pulled).length;
    chip.textContent = label(left);
      if (!left) later(finishWeeds, 460);
  } });
}

function walkScreen() {
  const item = sessionItem();
  const duration = garden ? garden.walkTo(state, item) : flatWalk(state, item);
  save(state);
  later(() => change(items[item.kind].plant ? 'drink' : 'item-name'), duration);
}

function wateringScreen() {
  const session = state.session;
  const morning = session.phase === 'watering';
  const animal = morning && unicorn();
  const plant = sessionItem();
  const watered = session.wateredIds ??= [];
  const plants = morning ? state.items.filter(i => items[i.kind].plant) : [plant];
  const remaining = () => plants.filter(i => !watered.includes(i.id));
  let finished = false;
  function proceed() {
    if (state.session !== session) return;
    if (morning) {
      session.water = 'watered';
      change('gift');
    } else startFirstPuzzle();
  }
  if (!remaining().length || (morning && session.water === 'watered')) return proceed();
  renderGarden(state, { pan: morning, water: animal ? () => pour(null,true) : undefined });
  const message = morning ? 'Water your plants with the can, or tap Water all.' +
    (animal ? ' Tap ' + (animal.name || 'your unicorn') + ' for magic rain!' : '') :
    'Drag the can over your ' + items[plant.kind].name + ', or tap the plant.';
  screen.append(speechCard('card garden-speech', message));
  const tray = element('div','','water-tools');
  const can = element('button', '', 'secondary watering-can');
  can.type = 'button';
  can.addEventListener('click', e => {
    if (e.detail === 0) pour(morning ? null : plant);
  });
  can.setAttribute('aria-label','Watering can');
  can.append(photo('can'));
  tray.append(can);
  if (morning) tray.append(button('Water all',() => pour(null), 'primary main-button water-all'));
  screen.append(tray);
  const nodes = new Map(plants.map(i => [i,document.querySelector('[data-item-id="'+CSS.escape(i.id)+'"]')]));
  for (const [item,node] of nodes) {
    if (watered.includes(item.id)) { node.classList.add('watered'); continue; }
    // A central touch target leaves the overlapping edges of adjacent plants free.
    const target = button('', () => pour(item), 'drink-target');
    target.setAttribute('aria-label','Water your '+items[item.kind].name);
    node.append(target);
    node.classList.add('can-drink');
    node.onclick = () => pour(item);
  }
  function pour(single, magic = false) {
    if (finished || (single && watered.includes(single.id))) return;
    const stop = magic ? (garden ? garden.waterGarden() : flatRain()) : null;
    for (const item of single ? [single] : remaining()) {
      watered.push(item.id);
      const node = nodes.get(item);
      node.querySelector('.drink-target')?.remove();
      node.classList.remove('can-drink');
      node.classList.add('watered');
      node.onclick = null;
      if (!magic) {
        const drops = element('span','','water-drops');
        for (let i=0;i<9;i++) {
          const drop = element('i');
          drop.style.left = (10+(i*37)%82)+'%';
          drop.style.animationDelay = (i*.08)+'s';
          drops.append(drop);
        }
        node.append(drops);
        later(() => drops.remove(),1500);
      }
    }
    finished = !remaining().length;
    if (finished) {
      can.disabled = true;
      const all = tray.querySelector('.water-all');
      if (all) all.disabled = true;
      if (morning) session.water = 'watered';
      setLine(magic ? 'Thank you, ' + (animal.name || 'little unicorn') + '! The plants feel happy.' :
        morning ? 'Your plants have had a lovely drink!' : 'Good job! Your ' + items[plant.kind].name + ' is having a drink.');
      later(() => { stop?.(); proceed(); },magic ? 2500 : 1500);
    }
    save(state);
  }
  let drag;
  can.onpointerdown = e => {
    if (!e.isPrimary) return;
    drag = e;
    can.setPointerCapture(e.pointerId);
  };
  can.onpointermove = e => {
    if (!drag) return;
    can.style.translate = (e.clientX-drag.clientX)+'px '+(e.clientY-drag.clientY)+'px';
    const target = remaining().find(item => {
      const r = nodes.get(item).getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (target) pour(target);
  };
  can.onpointerup = can.onpointercancel = can.onlostpointercapture = () => { drag = null; can.style.translate = ''; };
  if (morning) later(() => { if (!finished) proceed(); }, Math.max(0, 20000 - (Date.now()-session.waterSince)));
}

function giftScreen() {
  const surprise = state.session.unicornSurprise && !unicorn();
  const session = state.session;
  const options = session.options ??= surprise ? ['unicorn'] : reward(state.rounds+1, state.items, random(session.seed));
  if (options.includes('lotus') || options.includes('duck')) {
    ensurePond(state);
    renderGarden(state, { pan:true, labels:true });
  }
  save(state);
  const choice = options.length === 3;
  const message = surprise ? 'A baby unicorn has come to live in your garden! It has water magic.'
    : choice ? 'What shall we plant? ' + options.map(k => items[k].name).join(', or ') + '?'
    : `I brought you a ${items[options[0]].name}! Let’s find a home for it in your garden.`;
  screen.append(speechCard('card garden-speech', message));
  const tray = element('section', '', 'card gift-tray');
  tray.setAttribute('aria-label', 'Today’s surprise');
  for (const kind of options) {
    const pick = button(items[kind].name, () => {
      if (state.session.phase !== 'gift') return;
      state.session.kind = kind;
      change('place');
    }, 'secondary main-button gift-choice');
    pick.dataset.kind = kind;
    pick.prepend(photo(kind));
    if (surprise) pick.classList.add('unicorn-surprise');
    tray.append(pick);
  }
  screen.append(tray);
}

function placeScreen() {
  const { kind } = state.session;
  const name = items[kind].name;
  if (garden) {
    const where = kind === 'bird' ? 'a tree' : ['duck','lotus'].includes(kind) ? 'the pond' :
      kind === 'butterfly' ? 'a flower' : 'a spot on the lawn';
    screen.append(speechCard('card garden-speech', `Tap ${where} for your ${name}.`));
    garden.place(kind, accept, setLine);
    return;
  }
  screen.append(speechCard('card garden-speech', kind === 'bird' ? 'Drag your bird onto a tree.' :
    ['duck','lotus'].includes(kind) ? 'Drag your ' + name + ' onto the pond.' :
    kind === 'butterfly' ? 'Drag the butterfly onto a flower where it can rest.' :
    `Drag your ${name} to a spot you like on the lawn.`));
  const tray = element('section', '', 'card place-tray');
  const drag = element('button', `Drag the ${name}`, 'secondary main-button place-piece');
  drag.type = 'button';
  drag.prepend(photo(kind));
  tray.append(drag);
  screen.append(tray);
  dragItem(drag, kind, state.items, state.paths, accept, setLine);
  function accept(verdict) {
    const session = state.session;
    if (!verdict.ok || session.phase !== 'place') return;
    const { x, y, host } = verdict;
    const id = `item-${state.days}-${state.items.length}`;
    state.items.push({ kind, x, y, host, id, growth: 0 });
    if (kind === 'unicorn') {
      state.unicornDay = state.days;
      state.legacyGift = false;
    }
    session.item = id;
    state.paths = state.days % 2 === 0 ? makePaths(state.items, state.days) : clearCoveredStones(state.paths, state.items);
    change('walk');
  }
}

function startFirstPuzzle() {
  const session = state.session;
  session.puzzle = createPuzzle(session.order[0], false);
  change('puzzle');
}

function itemNameScreen() {
  const item = sessionItem();
  const name = items[item.kind].name;
  const panel = element('section', '', 'card intro-card item-name-card');
  panel.append(speechCard('intro-speech', `What would you like to call your ${name}?`));
  const finish = value => {
    const session = state.session;
    if (session.phase !== 'item-name') return;
    if (value) item.name = value;
    startFirstPuzzle();
  };
  panel.append(nameForm('item-name', `Give your ${name} a name`, itemIdeas[item.kind] ?? [], 'That’s its name!', value => {
    if (value) finish(value);
    else setLine('You can write a name, choose an idea or skip for now.');
  }, () => finish('')));
  screen.append(panel);
}

function createPuzzle(family, easy, baseLevel) {
  const session = state.session;
  const stats = state.levels[family];
  if (!easy && !stats.total && stats.level === 1) {
    const played = Object.values(state.levels).filter(other => other.total > 0);
    if (played.length && played.every(other => other.level >= 3)) stats.level = 2;
  }
  const level = baseLevel || stats.level;
  const candidate = hash(`${session.seed}:${session.index}:${family}:${easy}`);
  const { seed, data } = nextPuzzle(family, level, candidate, session.used);
  session.used.push(signature(data));
  return { family, level, seed, variant: puzzleVariant, hints: 0, misses: 0, selected: [], easy, feedback: '', look: null };
}

function basketImage(cell) {
  const group = element('span', '', `fruit-group fruit-${cell.count} fruit-${cell.size}`);
  for (let index = 0; index < cell.count; index++) {
    const image = element('img');
    image.src = `./assets/photos/${cell.fruit}.jpg`;
    image.alt = '';
    image.draggable = false;
    group.append(image);
  }
  return group;
}

function fruitBoard(data, record, board) {
  const tiles = [...data.tiles];
  if (data.family === 'pattern') tiles.push(null);
  const nodes = tiles.map((cell, index) => {
    const solved = index === data.missing && Boolean(record.feedback);
    const tile = element('div', '', `picture-tile${cell || solved ? '' : ' missing'}`);
    if (cell || solved) {
      const value = cell || data.correct;
      tile.setAttribute('aria-label', basketName(value));
      tile.append(basketImage(value));
    } else {
      tile.textContent = '?';
      tile.setAttribute('aria-label', 'Missing basket');
    }
    board.append(tile);
    return tile;
  });
  return nodes;
}

function memoryBoard(data, record, board) {
  return data.flowers.map((kind, index) => {
    const cell = button(`Flower ${index + 1}`, () => answer(index), 'flower-cell picture-tile');
    cell.setAttribute('aria-label', `Flower ${index + 1}`);
    cell.replaceChildren(photo(kind, 'memory-flower'), photo('butterfly', 'memory-butterfly'));
    cell.disabled = true;
    if (record.selected.includes(index)) cell.classList.add('picked');
    if (record.feedback && data.targets.includes(index)) cell.classList.add('landed');
    board.append(cell);
    return cell;
  });
}

function puzzleScreen() {
  const session = state.session;
  const record = session.following || session.puzzle;
  const data = generate(record.family, record.level, record.seed, record.variant ?? 1);
  const panel = element('section', '', 'card puzzle-card');
  panel.dataset.family = data.family;
  const meta = record.easy ? `A little practice · ${session.index + 1} of ${session.order.length}` : `Puzzle ${session.index + 1} of ${session.order.length}`;
  const item = sessionItem();
  const name = item && (items[item.kind].plant ? `your ${items[item.kind].name}` : item.name);
  const question = name && data.family !== 'mirror' ? `Let’s help ${name}. ${data.question}` : data.question;
  const message = record.feedback ? feedbackLine(record, data) : question;
  panel.append(speechCard('puzzle-speech', message, meta));
  const board = element('div', '', `board board-${data.family}`);
  if (data.family === 'pattern') {
    const length = data.tiles.length + 1;
    board.style.setProperty('--columns', length);
    panel.classList.toggle('counting-pattern', data.level === 3 || data.level === 4);
  } else {
    board.style.setProperty('--columns', data.columns);
    if (data.family === 'square' && data.columns === 3) panel.classList.add('large-square');
  }
  board.setAttribute('aria-label', data.family === 'memory' ? 'Flower grid' : 'Picture puzzle');
  const custom = !['memory','pattern','square'].includes(data.family);
  const cells = custom ? [] : data.family === 'memory' ? memoryBoard(data, record, board) : fruitBoard(data, record, board);
  const choices = element('div', '', 'answer-row');
  const answers = (data.choices || []).map((cell, index) => {
    const node = button(basketName(cell), () => answer(index), 'answer picture-tile');
    node.setAttribute('aria-label', basketName(cell));
    node.replaceChildren(basketImage(cell));
    node.disabled = true;
    choices.append(node);
    return node;
  });
  const controls = element('div', '', 'puzzle-controls');
  const help = button('Help', () => hint(false), 'secondary help-button');
  const mark = element('span', '', 'leaf-mark');
  mark.setAttribute('aria-hidden', 'true');
  help.prepend(mark);
  const next = button('Next', advance);
  next.classList.add('next-button');
  next.hidden = true;
  controls.append(help, next);
  if (item && items[item.kind].fruit) {
    const stage = item.growth < 4 ? 'small' : item.growth < 8 ? 'leafy' : 'fruit';
    const preview = photo(stage === 'fruit' ? item.kind : item.kind === 'strawberry' ? 'weed' : 'tree', 'fruit-progress');
    preview.dataset.stage = stage;
    preview.alt = items[item.kind].name + ' · ' + stage;
    controls.append(preview);
  }
  panel.append(board);
  if (answers.length) panel.append(choices);
  panel.append(controls);
  screen.append(panel);
  puzzleUI = { record, data, panel, cells, answers, choices, help, next, opened: performance.now(), ready: false, replay: 0 };
  if (custom) {
    puzzleUI.activity = activity(board, data, record, (correct, complete) => {
      if (record.look === null) record.look = performance.now() - puzzleUI.opened;
      if (!correct) return hint(true);
      if (!complete) { save(state); return; }
      record.feedback = 'right';
      save(state);
      setLine(feedbackLine(record,data));
      finishVisuals(true);
    }, () => save(state));
  }
  if (record.feedback) {
    finishVisuals(false);
    return;
  }
  if (record.hints) applyClues();
  if (data.family === 'memory') playMemory(200);
  else later(exposeAnswers, 2000);
}

function exposeAnswers() {
  if (!puzzleUI || puzzleUI.record.feedback) return;
  const { data, cells, answers, choices, record } = puzzleUI;
  puzzleUI.ready = true;
  puzzleUI.activity?.open();
  choices.classList.add('answers-visible');
  if (data.family === 'memory') cells.forEach((cell, index) => { cell.disabled = record.selected.includes(index) || cell.classList.contains('eliminated'); });
  else answers.forEach(node => { node.disabled = node.classList.contains('eliminated'); });
}

function playMemory(delay = 0) {
  const ui = puzzleUI;
  const play = ++ui.replay;
  const { data, cells } = ui;
  ui.ready = false;
  cells.forEach(cell => { cell.disabled = true; cell.classList.remove('landed'); });
  const valid = () => puzzleUI === ui && play === ui.replay && !ui.record.feedback;
  const duration = data.ordered ? (data.targets.length - 1) * 1720 + 1500 : 1500;
  data.targets.forEach((index, sequence) => {
    const start = delay + (data.ordered ? sequence * 1720 : 0);
    later(() => { if (valid()) cells[index].classList.add('landed'); }, start);
    later(() => { if (valid()) cells[index].classList.remove('landed'); }, start + 1500);
  });
  const total = Math.max(delay + duration + 200, ui.opened + 2000 - performance.now());
  later(() => { if (valid()) exposeAnswers(); }, total);
}

function applyClues() {
  if (puzzleUI.activity) return puzzleUI.activity.paint();
  const { record, data, cells, answers } = puzzleUI;
  if (data.family === 'memory') {
    const spare = cells.findIndex((_,i) => !data.targets.includes(i));
    cells.forEach((cell, index) => {
      cell.classList.toggle('clue', record.hints >= 2 && data.targets.includes(index) && !record.selected.includes(index));
      if (record.hints >= 2 && !data.targets.includes(index) && index !== spare) {
        cell.disabled = true;
        cell.classList.add('eliminated');
      }
    });
  } else {
    data.focus.forEach(index => cells[index].classList.add('clue'));
    if (record.hints >= 2) {
      const wrong = data.choices.map((choice, i) => basketKey(choice) === basketKey(data.correct) ? -1 : i).filter(i => i >= 0);
      wrong.slice(0, wrong.length - 1).forEach(index => {
        answers[index].classList.add('eliminated');
        answers[index].disabled = true;
      });
    }
  }
}

function answer(index) {
  const ui = puzzleUI;
  if (!ui || !ui.ready || ui.record.feedback) return;
  const { record, data } = ui;
  if (record.selected.includes(index)) return;
  if (record.look === null) record.look = performance.now() - ui.opened;
  let correct;
  if (data.family === 'memory') {
    correct = data.ordered ? data.targets[record.selected.length] === index : data.targets.includes(index);
    if (correct) {
      record.selected.push(index);
      ui.cells[index].classList.add('picked');
      ui.cells[index].classList.remove('clue');
      ui.cells[index].disabled = true;
      save(state);
      if (record.selected.length < data.targets.length) return;
    }
  } else correct = basketKey(data.choices[index]) === basketKey(data.correct);
  if (!correct) { hint(true); return; }
  record.feedback = 'right';
  save(state);
  setLine(feedbackLine(record, data));
  finishVisuals(true, index);
}

function hint(wrong) {
  const ui = puzzleUI;
  if (!ui || ui.record.feedback || (wrong && !ui.ready)) return;
  const { record, data } = ui;
  if (wrong) record.misses = Math.min(3, record.misses + 1);
  if (record.hints === 3 && record.easy) {
    setLine('You can do it. Try the spot that’s glowing.');
    save(state);
    return;
  }
  record.hints++;
  state.session.hints++;
  if (record.hints === 1) {
    setLine('Hmm, look again…');
    if (data.family === 'memory') playMemory();
  } else if (record.hints === 2) setLine('Let me help.');
  else if (record.easy) setLine(`Here’s a clue. ${data.rule} Now you try.`);
  else {
    record.feedback = 'shown';
    setLine(feedbackLine(record, data));
    finishVisuals(true);
  }
  if (!record.feedback) applyClues();
  if (!ui.activity && record.easy && record.hints === 3 && data.family !== 'memory') {
    const correct = data.choices.findIndex(cell => basketKey(cell) === basketKey(data.correct));
    ui.answers[correct].classList.add('clue');
  }
  save(state);
}

function feedbackLine(record, data) {
  if (record.feedback === 'shown') return `See? ${data.rule} Let’s try a little practice puzzle together.`;
  const index = (state.session.seed % facts.length + state.session.index) % facts.length;
  return `Yes! ${data.rule} ${facts[index]}`;
}

function finishVisuals(animate, index) {
  const ui = puzzleUI;
  const { record, data, panel, cells, answers, choices, help, next } = ui;
  panel.classList.add('is-feedback');
  ui.ready = false;
  help.disabled = true;
  cells.forEach(cell => { cell.classList.remove('clue'); if (data.family === 'memory') cell.disabled = true; });
  answers.forEach(node => { node.disabled = true; });
  const wait = ui.opened + 2000 - performance.now();
  if (!animate || wait <= 0) choices.classList.add('answers-visible');
  else later(() => choices.classList.add('answers-visible'), wait);
  if (ui.activity) ui.activity.paint();
  else if (data.family === 'memory') {
    data.targets.forEach((at, step) => {
      if (record.feedback === 'shown' && animate) later(() => cells[at].classList.add('landed'), step * 240);
      else cells[at].classList.add('landed');
    });
  } else if (animate) {
    const tile = cells[data.missing];
    const picture = basketImage(data.correct);
    tile.classList.remove('missing');
    tile.setAttribute('aria-label', basketName(data.correct));
    tile.replaceChildren(picture);
    const target = tile.getBoundingClientRect();
    const from = answers[index]?.getBoundingClientRect();
    picture.animate(from ? [
      { transform: `translate(${from.x - target.x + (from.width - target.width) / 2}px, ${from.y - target.y + (from.height - target.height) / 2}px) scale(${from.width / target.width})` },
      { transform: 'translate(0, 0) scale(1)' },
    ] : [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1)' }],
    { duration: 460, easing: 'cubic-bezier(.2,.72,.25,1)' });
  }
  const delay = data.family === 'memory' && record.feedback === 'shown' ? (data.targets.length - 1) * 240 + 280 : 460;
  later(() => { next.hidden = false; }, animate ? delay : 0);
}

function adapt(record) {
  const stats = state.levels[record.family];
  const first = record.feedback === 'right' && record.misses === 0 && record.hints === 0;
  stats.total++;
  if (first) {
    stats.first++;
    stats.level = Math.min(5, stats.level + 1);
  }
  stats.firstRun = 0; // Retain the field for saved gardens.
  stats.shownRun = record.misses ? stats.shownRun + record.misses : 0;
  if (stats.shownRun >= 2) { stats.level = Math.max(1, stats.level - 1); stats.shownRun = 0; }
}

function advance() {
  const session = state.session;
  const record = session.following || session.puzzle;
  if (!record.feedback || puzzleUI?.next.hidden || session.phase !== 'puzzle') return;
  if (!record.easy && record.feedback === 'shown') {
    session.following = createPuzzle(record.family, true, Math.max(1, record.level - 1));
    change('puzzle');
    return;
  }
  const counted = session.puzzle;
  adapt(counted);
  if (counted.feedback === 'right' && counted.misses <= 1) session.score++;
  if (counted.look !== null) { session.lookCount++; session.lookTotal += counted.look; }
  session.index++;
  const planted = state.items.find(item => item.id === session.item);
  if (planted) planted.growth = Math.round(10 * session.index/session.order.length);
  session.following = null;
  if (session.index === session.order.length) {
    session.puzzle = null;
    state.lastSessionDate = state.date;
    state.rounds++;
    state.history.unshift({ outOf: session.order.length, date: state.date, score: session.score, hints: session.hints,
      minutes: Math.max(0, (Date.now() - session.started) / 60000), lookTotal: session.lookTotal, lookCount: session.lookCount });
    change('result');
  } else {
    session.puzzle = createPuzzle(session.order[session.index], false);
    change('puzzle');
  }
}



function revealReadyPlant() {
  if (garden) return;
  const preview = screen.querySelector('.ready-plant');
  if (!preview) return;
  const panel = preview.parentElement;
  panel.classList.remove('plant-on-left');
  preview.hidden = true;
  const plant = document.querySelector(`[data-item-id="${CSS.escape(state.session.item)}"]`);
  if (!plant) {
    preview.hidden = false;
    return;
  }
  plant.style.visibility = '';
  const card = panel.getBoundingClientRect();
  const area = plant.getBoundingClientRect();
  const covered = area.right > card.left && area.left < card.right && area.bottom > card.top && area.top < card.bottom;
  const onScreen = area.left >= 0 && area.top >= 0 && area.right <= app.clientWidth && area.bottom <= app.clientHeight;
  if (onScreen && !covered) return;
  const rightEdge = area.right + 20;
  const rightInset = parseFloat(getComputedStyle(parent).right);
  const space = app.clientWidth - rightEdge - rightInset;
  if (onScreen && app.clientWidth > app.clientHeight && space >= 425) {
    panel.style.setProperty('--result-space', `${space}px`);
    panel.classList.add('plant-on-left');
  } else {
    plant.style.visibility = 'hidden';
    preview.hidden = false;
  }
}

function eveningScreen(phase) {
  if (phase === 'look') {
    screen.append(button('Back', () => render('sleep'), 'secondary look-back'));
    quiet();
    return;
  }
  const session = state.session;
  const result = phase === 'result';
  const panel = element('section', '', 'card evening-card');
  panel.append(element('h1', result ? `You solved ${session.score} out of ${session.order.length}` : 'The garden is sleeping'));
  const kind = items[session.kind];
  const name = kind.plant ? undefined : sessionItem()?.name;
  const ready = `${name || `Your ${kind.name}`} is ready!`;
  if (result) panel.append(element('p', ready, 'ready-item'));
  const gardenItem = !result && state.days % 3 === 1 && state.items.find(item => !items[item.kind].plant && item.name);
  const capped = state.limit && state.history.filter(e => e.date === state.date).length >= state.limit;
  const resting = 'Your garden is resting. You can look around or play more.';
  const message = capped ? 'That’s all the garden magic for today!' :
    result ? ready + ' Would you like to play more?' : gardenItem ? 'Let’s see how ' + gardenItem.name + ' is doing! ' + resting : resting;
  panel.append(speechCard('evening-speech', message));
  if (!capped) panel.append(button('Play more', () => {
    startSession(today(), state.date === today());
    render();
  }, 'primary main-button play-more'));
  panel.append(button(result ? 'Goodnight garden' : 'Just look around', () => result ? change('sleep') : render('look'), 'secondary main-button goodnight'));
  if (result && kind.plant) {
    const { width, height } = kind;
    const preview = photo(session.kind, 'ready-plant');
    preview.width = width;
    preview.height = height;
    preview.hidden = true;
    panel.append(preview);
  }
  screen.append(panel);
  revealReadyPlant();
}

function render(override) {
  timers.forEach(clearTimeout);
  timers = [];
  puzzleUI = null;
  screen.replaceChildren();
  line = null;
  title = null;
  view = override || (state.friend ? state.session.phase : 'name');
  app.dataset.screen = view;
  app.classList.toggle('evening', ['result', 'sleep', 'look'].includes(view));
  parent.hidden = view === 'name';
  if (view !== 'weeds' && view !== 'watering' && view !== 'drink') renderGarden(state, {
    pan: ['gift', 'place', 'look', 'sleep'].includes(view),
    labels: ['gift', 'look', 'sleep', 'result'].includes(view),
    rainbow: ['result', 'sleep'].includes(view) && Boolean(unicorn()),
  });
  const routes = { name: nameScreen, weeds: weedsScreen, watering: wateringScreen, drink: wateringScreen, walk: walkScreen, gift: giftScreen, place: placeScreen,
    'item-name': itemNameScreen, puzzle: puzzleScreen };
  if (routes[view]) routes[view]();
  else eveningScreen(view);
}

connectParent({
  get: () => state,
  rename(name) {
    state.friend = name;
    save(state);
    if (title) { title.textContent = name; setLine(text); }
  },
  renameItem(id, name) {
    const item = state.items.find(entry => entry.id === id);
    if (!item || items[item.kind].plant) return;
    if (name) item.name = name;
    else delete item.name;
    save(state);
    if (['gift', 'look', 'sleep', 'result'].includes(view) ||
        (view === 'weeds' && state.weeds.some(weed => !weed.pulled)) ||
        (view === 'watering' && state.session.water === 'thirsty')) render(view);
  },
  setLimit(limit) {
    state.limit = limit;
    save(state);
    if (['result','sleep'].includes(view)) render();
  },
  reset() {
    quiet();
    state = fresh();
    save(state);
    render();
  },
});

document.addEventListener('contextmenu', event => { if (!event.target.closest('input')) event.preventDefault(); });
document.addEventListener('selectstart', event => { if (!event.target.closest('input')) event.preventDefault(); });
document.addEventListener('gesturestart', event => { if (!event.target.closest('input')) event.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', event => {
  if (event.touches.length > 1 && !event.target.closest('input')) event.preventDefault();
}, { passive: false });
window.addEventListener('focus', () => { if (state.friend && state.date && state.date !== today()) beginDay(); });
window.addEventListener('resize', revealReadyPlant, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.friend && state.date && state.date !== today()) beginDay();
});

function useFlat(reason) {
  garden?.dispose();
  garden = null;
  app.dataset.graphics = 'flat';
  state.graphicsFallback = { date: today(), reason };
  save(state);
  if (view) render(view);
}
try {
  const { createGarden } = await import('./garden3d.js');
  garden = await createGarden(useFlat);
  app.dataset.graphics = '3d';
} catch (error) {
  useFlat(error.message);
}
beginDay(true);
document.querySelector('#loading').remove();
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => {});
