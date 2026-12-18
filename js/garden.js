import { random } from './puzzles.js';

const world = document.querySelector('#world');
const scene = document.querySelector('#scene');
const layer = document.querySelector('#garden-layer');
const width = 1194;
const height = 834;
const unicornImage = photo('unicorn');

export const items = {
  sunflower: { name: 'sunflower', plant: true, flower: true, width: 168, height: 150 },
  rabbit: { name: 'rabbit', width: 139, height: 117 },
  dahlia: { name: 'dahlia', plant: true, flower: true, width: 134, height: 140 },
  tree: { name: 'tree', plant: true, width: 125, height: 234 },
  butterfly: { name: 'butterfly', width: 72, height: 48 },
  unicorn: {
    name: 'unicorn', height: 210,
    get width() { return unicornImage.naturalHeight ? this.height * unicornImage.naturalWidth / unicornImage.naturalHeight : 252; },
  },
};

for (const kind of ['rose', 'tulip', 'marigold', 'hibiscus', 'lavender', 'lotus']) {
  items[kind] = { name: kind, width: 135, height: kind === 'lotus' ? 85 : 142, plant: true, flower: true };
}
for (const [kind, name] of Object.entries({ appleTree: 'apple tree', mangoTree: 'mango tree',
  orangeTree: 'orange tree', bananaPlant: 'banana plant', strawberry: 'strawberry patch' })) {
  items[kind] = { name, width: 174, height: kind === 'strawberry' ? 110 : 208, plant: true, fruit: true };
}
items.pond = { name: 'pond', scenery: true, width: 256, height: 128 };
items.duck = { name: 'duck', width: 108, height: 74 };
items.bird = { name: 'bird', width: 92, height: 68 };

const isTree = item => item.kind === 'tree' || item.kind.endsWith('Tree');
function hosts(kind, garden) {
  return garden.filter(item => (kind === 'bird' ? isTree(item) : item.kind === 'pond') &&
    !garden.some(other => other.kind === kind && other.host === item.id));
}

function perch(kind, host) {
  const dx = kind === 'lotus' ? -55 : kind === 'duck' ? 54 : 0;
  return { x: host.x + dx/width, y: host.y - (kind === 'bird' ? items[host.kind].height*.74 : 38)/height, host: host.id };
}

export function reward(round, garden, draw) {
  if (round >= 5 && (round-5)%3 === 0) {
    const kind = ['rabbit','butterfly','duck','bird'][((round-5)/3)%4];
    if (kind === 'rabbit' || (kind === 'butterfly' ? freeFlowers(garden).length : hosts(kind,garden).length)) return [kind];
    if (kind === 'duck' && !garden.some(item => item.kind === 'pond')) return ['duck'];
    return ['rabbit'];
  }
  const pool = Object.keys(items).filter(k => items[k].plant &&
    (k !== 'lotus' || !garden.some(x => x.kind === 'pond') || hosts(k,garden).length));
  const choose = list => list[Math.floor(draw()*list.length)];
  const flower = choose(pool.filter(k => items[k].flower));
  const fruit = choose(pool.filter(k => items[k].fruit));
  return [flower, fruit, choose(pool.filter(k => k !== flower && k !== fruit))];
}

export function ensurePond(state) {
  if (state.items.some(item => item.kind === 'pond')) return;
  const space = lawnSpace('pond', state.items, []);
  const goal = { x: .66, y: .78 };
  const points = space.free().filter(p => p.x < .87 && p.x > .37 && p.y < .96);
  const point = space.nearest(goal, points) || space.leastCrowded(goal);
  state.items.push({ ...point, kind: 'pond', id: 'garden-pond', growth: 10 });
  state.paths = clearCoveredStones(state.paths, state.items);
}

const isBlooming = item => items[item.kind].flower && item.growth >= 3;
const occupiedFlowers = garden => new Set(garden.filter(item => item.kind === 'butterfly').map(item => item.host));

export function freeFlowers(garden) {
  const occupied = occupiedFlowers(garden);
  return garden.filter(item => isBlooming(item) && !occupied.has(item.id));
}

const lawn = [[0.23, 0.997], [0.31, 0.88], [0.38, 0.79], [0.39, 0.65], [0.408, 0.552],
  [0.463, 0.525], [0.482, 0.481], [0.57, 0.473], [0.63, 0.455], [0.716, 0.456], [0.76, 0.467],
  [0.819, 0.454], [0.913, 0.473], [0.991, 0.508], [0.996, 0.67], [0.87, 0.657], [0.81, 0.667],
  [0.788, 0.759], [0.839, 0.889], [0.9, 0.997]];
const trees = [{ x: 0.532, y: 0.54, w: 0.067, h: 0.074 }, { x: 0.717, y: 0.456, w: 0.049, h: 0.047 }];

export function onLawn({ x, y }) {
  let inside = false;
  for (let i = 0, j = lawn.length - 1; i < lawn.length; j = i++) {
    const [ax, ay] = lawn[i];
    const [bx, by] = lawn[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside && !trees.some(tree => ((x - tree.x) / tree.w) ** 2 + ((y - tree.y) / tree.h) ** 2 < 1);
}

function scale(growth) {
  return 0.48 + 0.052 * growth;
}

export function bloom(item) {
  const size = items[item.kind];
  return { x: item.x, y: item.y - (item.growth < 3 ? 20 : size.height * scale(item.growth) * 0.77) / height };
}

function restingPoint(item, garden) {
  const host = garden.find(entry => entry.id === item.host);
  return item.kind === 'butterfly' && host ? bloom(host) : item;
}

function footprint(kind, at) {
  const size = items[kind];
  const left = at.x * width - size.width / 2;
  const top = at.y * height - size.height * (kind === 'butterfly' ? 0.86 : 1);
  return { left, top, right: left + size.width, bottom: top + size.height, area: size.width * size.height };
}

function overlap(a, b) {
  const across = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const down = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return across * down / Math.min(a.area, b.area);
}

const lawnStep = 8;
const lawnPoints = [];
for (let y = lawnStep / 2; y < height; y += lawnStep) {
  for (let x = lawnStep / 2; x < width; x += lawnStep) {
    const at = { x: x / width, y: y / height };
    if (onLawn(at)) lawnPoints.push(at);
  }
}

function lawnSpace(kind, garden, paths) {
  // Reserve the mature size so a new seedling has room to grow.
  const occupied = garden.map(item => footprint(item.kind, restingPoint(item, garden)));
  const cells = paths.filter(stone => stone.size > 0).map(stone => {
    const half = stone.size / 2;
    const x = stone.x * width;
    const y = stone.y * height;
    return { left: x - half, right: x + half, top: y - half * .52,
      bottom: y + half * .52, area: stone.size ** 2 * .52 };
  }).filter(cell => occupied.some(item => overlap(cell, item) > .25));
  occupied.push(...cells);

  function coverage(at) {
    const candidate = footprint(kind, at);
    return occupied.reduce((most, item) => Math.max(most, overlap(candidate, item)), 0);
  }
  const fits = at => coverage(at) <= .25;
  let spaces;
  return {
    fits,
    free: () => (spaces ??= lawnPoints.filter(fits)),
    nearest(at, points) {
      let best;
      let distance = Infinity;
      for (const point of points) {
        const gap = Math.hypot((at.x - point.x) * width, (at.y - point.y) * height);
        if (gap < distance) {
          distance = gap;
          best = point;
        }
      }
      return best;
    },
    leastCrowded(at) {
      let least = Infinity;
      let candidates = [];
      for (const point of lawnPoints) {
        const amount = coverage(point);
        if (amount < least) candidates = [];
        if (amount <= least) candidates.push(point);
        least = Math.min(least, amount);
      }
      return this.nearest(at, candidates);
    },
  };
}

export function placement(kind, at, garden, space) {
  if (['duck','lotus','bird'].includes(kind)) {
    const host = hosts(kind, garden).find(item => Math.abs(at.x-item.x)*width <= items[item.kind].width/2+16 &&
      at.y <= item.y+.03 && (item.y-at.y)*height <= items[item.kind].height+30);
    return host ? { ok: true, ...perch(kind,host) } :
      { ok: false, line: kind === 'bird' ? 'Find a tree for your bird.' : 'Let’s try the pond.' };
  }
  if (kind === 'butterfly') {
    const nearest = garden.filter(isBlooming)
      .map(item => ({ item, center: bloom(item) }))
      .filter(({ item, center }) => Math.hypot((at.x - center.x) * width, (at.y - center.y) * height) <
        Math.max(35, items[item.kind].width * scale(item.growth) * 0.43))
      .sort((a, b) => Math.hypot(a.center.x - at.x, a.center.y - at.y) - Math.hypot(b.center.x - at.x, b.center.y - at.y))[0];
    if (!nearest) return { ok: false, line: 'Butterflies love flowers! Let’s find one.' };
    if (occupiedFlowers(garden).has(nearest.item.id)) {
      return { ok: false, line: 'That flower already has a butterfly friend. Let’s find another flower.' };
    }
    return { ok: true, ...nearest.center, host: nearest.item.id };
  }
  if (!onLawn(at)) return {
    ok: false, line: kind === 'rabbit' ? 'Rabbits like soft grass. Let’s find some lawn.' :
      kind === 'unicorn' ? 'Your unicorn likes soft grass. Let’s find some lawn.' :
      kind === 'tree' ? 'This little tree needs grass and room to grow. Let’s try the lawn.' :
        'This flower needs a spot to grow. Let’s try the lawn.',
  };
  space ??= lawnSpace(kind, garden, []);
  if (space.fits(at)) return { ok: true, ...at };
  const free = space.free();
  if (free.length <= lawnPoints.length / 10) {
    const nearest = space.nearest(at, free) ?? space.leastCrowded(at);
    return { ok: true, ...nearest };
  }
  return { ok: false, line: 'Let’s give it its own space.' };
}

const weedSpots = [[0.46, 0.72], [0.6, 0.85], [0.73, 0.75], [0.62, 0.64], [0.49, 0.91], [0.71, 0.91],
  [0.56, 0.73], [0.63, 0.93], [0.71, 0.62], [0.54, 0.63], [0.78, 0.83], [0.85, 0.6]];

export function makeWeeds(count, seed, garden) {
  const draw = random(seed);
  const ranked = weedSpots.map(([x, y], index) => ({ x, y, rank: index + draw() * 4 +
    (garden.some(item => Math.hypot(item.x - x, item.y - y) < 0.08) ? 10 : 0) }));
  return ranked.sort((a, b) => a.rank - b.rank).slice(0, count).map(({ x, y }) => ({ x, y, pulled: false }));
}

function stoneFits(at, garden) {
  return garden.every(item => {
    const size = items[item.kind];
    return Math.abs(at.x - item.x) * width >= size.width * 0.5 + 27 || at.y >= item.y + 29 / height ||
      at.y <= item.y - (size.height + 21) / height;
  });
}

export function clearCoveredStones(paths, garden) {
  return paths.filter(stone => stoneFits(stone, garden));
}

export function makePaths(garden, seed) {
  const draw = random(seed);
  const columns = 72;
  const rows = 51;
  const point = index => ({ x: (index % columns + 0.5) / columns, y: (Math.floor(index / columns) + 0.5) / rows });
  const distance = (a, b) => Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
  const walkable = Array.from({ length: columns * rows }, (_, index) => index)
    .filter(index => onLawn(point(index)) && stoneFits(point(index), garden));
  const allowed = new Set(walkable);
  const nearest = (at, options) => options.reduce((best, index) =>
    best < 0 || distance(point(index), at) < distance(point(best), at) ? index : best, -1);
  let start = nearest({ x: 0.305, y: 0.961 }, walkable);
  const stones = [];
  if (start < 0) return stones;
  for (const item of garden) {
    const seen = new Map([[start, -1]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      const col = cell % columns;
      const neighbors = [cell - columns, cell + columns];
      if (col > 0) neighbors.push(cell - 1);
      if (col < columns - 1) neighbors.push(cell + 1);
      for (const neighbor of neighbors) {
        if (!allowed.has(neighbor) || seen.has(neighbor)) continue;
        seen.set(neighbor, cell);
        queue.push(neighbor);
      }
    }
    const end = nearest(item, queue);
    const route = [];
    for (let cell = end; cell !== -1; cell = seen.get(cell)) route.push(point(cell));
    for (const at of route.reverse()) {
      if (stones.every(stone => distance(at, stone) > 48)) {
        stones.push({ ...at, size: 26 + draw() * 12, turn: draw() * 50 - 25 });
      }
    }
    start = end;
  }
  return stones;
}

export function photo(kind, className = '') {
  const image = document.createElement('img');
  image.src = `./assets/photos/${kind}.png`;
  image.alt = '';
  image.className = className;
  image.draggable = false;
  return image;
}

let camera = 0.64;
let pan;
let lastState;
let lastOptions;
let movement;
let butterflyMovement;
let glowTimeout;
let rainTile;

function frame() {
  const box = { width: world.clientWidth, height: world.clientHeight };
  const zoom = Math.max(box.width / width, box.height / height);
  const w = width * zoom;
  const h = height * zoom;
  const x = (box.width - w) * camera;
  const y = (box.height - h) * 0.59;
  Object.assign(scene.style, { width: `${w}px`, height: `${h}px`, left: `${x}px`, top: `${y}px` });
  scene.style.setProperty('--zoom', zoom);
  const friend = layer.querySelector('.garden-friend');
  if (friend && lastState?.friendAt) {
    location(friend, lastState.friendAt);
    friend.style.left = Math.max(friend.offsetWidth/2+4-x, Math.min(w*lastState.friendAt.x, box.width-x-friend.offsetWidth/2-4))+'px';
    friend.firstChild.style.transform = lastState.friendAt.left ? 'scaleX(-1)' : '';
  } else if (friend) friend.style.left = `${100 * Math.max(0.164, (Math.max(box.width * 0.125, 114 * zoom + 8) - x) / w)}%`;
}

function resizeGarden() {
  frame();
  fitWeeds();
  fitWateringUnicorn();
}

new ResizeObserver(resizeGarden).observe(world);
window.addEventListener('resize', resizeGarden, { passive: true });
frame();

function fromClient(x, y) {
  const box = scene.getBoundingClientRect();
  return { x: (x - box.left) / box.width, y: (y - box.top) / box.height };
}

function location(element, at) {
  element.style.left = `${at.x * 100}%`;
  element.style.top = `${at.y * 100}%`;
  return element;
}

function prop(className, at) {
  const element = document.createElement('div');
  element.className = className;
  return location(element, at);
}

function visibleWeed(weed, side) {
  const box = scene.getBoundingClientRect();
  const x = box.left + weed.x * box.width;
  const y = box.top + weed.y * box.height;
  return x >= side / 2 && x <= innerWidth - side / 2 && y >= 102 && y <= innerHeight - side * 0.19;
}

function weedNode(weed, index, pull) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'weed';
  button.setAttribute('aria-label', `Weed ${index + 1}, hold to pull`);
  button.append(photo('weed'), document.createElement('i'));
  const ring = button.lastElementChild;
  const finish = () => {
    if (button.classList.contains('pulled')) return;
    button.classList.add('pulled');
    button.disabled = true;
    pull(index);
    setTimeout(() => button.remove(), 420);
  };
  hold(button, 800, finish, ring);
  return location(button, weed);
}

export function hold(button, milliseconds, finish, ring = button) {
  let start;
  let raf;
  let origin;
  function progress(fraction) {
    if (typeof ring === 'function') ring(fraction);
    else ring.style.setProperty('--held', `${fraction * 360}deg`);
  }
  const cancel = () => {
    cancelAnimationFrame(raf);
    start = undefined;
    origin = undefined;
    progress(0);
  };
  function tick(now) {
    if (start === undefined) return;
    const fraction = Math.min(1, (now - start) / milliseconds);
    progress(fraction);
    if (fraction >= 1) {
      cancel();
      if (button.isConnected) finish();
    } else raf = requestAnimationFrame(tick);
  }
  function begin() {
    if (start !== undefined) return;
    start = performance.now();
    raf = requestAnimationFrame(tick);
  }
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    origin = { x: event.clientX, y: event.clientY };
    button.setPointerCapture(event.pointerId);
    begin();
  });
  button.addEventListener('pointermove', event => {
    if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > button.offsetWidth * 0.47) cancel();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) button.addEventListener(event, cancel);
  button.addEventListener('keydown', event => {
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    begin();
  });
  button.addEventListener('keyup', cancel);
}

function itemNode(item, garden, options) {
  const size = items[item.kind];
  const center = restingPoint(item, garden);
  const water = item.kind === 'unicorn' && options.water;
  const node = document.createElement(water ? 'button' : 'div');
  node.className = `prop item ${item.kind}`;
  location(node, center);
  node.dataset.item = item.kind;
  node.dataset.itemId = item.id;
  node.style.setProperty('--object-width', size.width);
  node.style.setProperty('--object-height', size.height);
  node.style.setProperty('--growth', size.plant ? scale(item.growth) : 0.64 + 0.036 * item.growth);
  node.style.setProperty('--approach', `${(10 - item.growth) * -3}px`);
  node.style.zIndex = water ? '230' : `${10 + Math.round(center.y * 100) + (item.kind === 'butterfly' ? 100 : 0)}`;
  if (size.plant) node.classList.add('plant');
  if (size.plant && item.growth < 3 && (item.growth !== 0 || !['walk','drink'].includes(lastState.session?.phase))) {
    node.classList.add('seedling');
    node.append(document.createElement('i'));
    node.firstChild.className = item.growth ? `sprout sprout-${item.growth}` : 'seed';
  } else {
    const leafy = size.fruit && item.growth < 8;
    node.append(photo(leafy ? (item.kind === 'strawberry' ? 'weed' : 'tree') : item.kind));
    if (leafy) node.classList.add('leafy');
    if (!item.growth) node.classList.add('just-placed');
  }
  if (item.host) node.style.zIndex = '205';
  if (water) {
    node.type = 'button';
    node.classList.add('watering-unicorn');
    node.setAttribute('aria-label', `Tap ${item.name || 'your unicorn'} to make magic rain`);
    node.addEventListener('click', water);
  } else if (options.labels && !size.plant && item.name) {
    node.classList.add('named-item');
    node.tabIndex = 0;
    node.setAttribute('aria-label', `${item.name}, ${size.name}`);
    const label = document.createElement('span');
    label.className = 'item-label';
    label.textContent = item.name;
    label.hidden = true;
    node.append(label);
    let hide;
    hold(node, 650, () => {
      clearTimeout(hide);
      label.hidden = false;
      hide = setTimeout(() => { label.hidden = true; }, 2000);
    });
  }
  return node;
}

export function renderGarden(state, options = {}) {
  clearInterval(movement);
  clearInterval(butterflyMovement);
  clearTimeout(glowTimeout);
  lastState = state;
  lastOptions = options;
  world.querySelector('.magic-rain')?.remove();
  layer.classList.toggle('thirsty', state.session?.phase === 'watering' && state.session.water === 'thirsty');
  frame();
  const contents = document.createDocumentFragment();
  if (options.rainbow) {
    const rainbow = document.createElement('div');
    rainbow.className = 'goodnight-rainbow';
    rainbow.setAttribute('aria-hidden', 'true');
    contents.append(rainbow);
  }
  for (const stone of state.paths) {
    const node = prop('stone', stone);
    node.style.setProperty('--size', stone.size);
    node.style.setProperty('--turn', `${stone.turn}deg`);
    contents.append(node);
  }
  for (const item of state.items) contents.append(itemNode(item, state.items, options));
  const tortoise = prop('prop garden-friend', { x: 0.164, y: 0.925 });
  tortoise.append(photo('tortoise'));
  contents.append(tortoise);
  if (options.pull) state.weeds.forEach((weed, index) => {
    if (!weed.pulled) contents.append(weedNode(weed, index, options.pull));
  });
  layer.replaceChildren(contents);
  fitWateringUnicorn();
  frame();
  if (['walk','drink','place'].includes(state.session?.phase)) {
    const kind = state.session.kind;
    const target = state.session.phase === 'place' ? (kind === 'butterfly' ? freeFlowers(state.items)[0] :
      ['bird','lotus','duck'].includes(kind) ? hosts(kind,state.items)[0] : null) :
      state.items.find(item => item.id === state.session.item);
    if (target) centerItem(target);
  }
  fitWeeds();
  world.classList.toggle('pan-ready', Boolean(options.pan));
  if (options.move) {
    movement = setInterval(() => {
      if (!document.hidden) layer.querySelectorAll('.rabbit').forEach(rabbit => {
        rabbit.classList.toggle('step');
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) rabbit.firstChild.animate([
          { translate: '0 0' }, { translate: '0 -6px' }, { translate: '0 0' },
        ], { duration: 460, easing: 'ease-in-out' });
      });
    }, 12500 + state.days % 5 * 1000);
    butterflyMovement = setInterval(() => {
      if (!document.hidden) layer.querySelectorAll('.butterfly').forEach(butterfly => {
        butterfly.classList.remove('flutter');
        requestAnimationFrame(() => butterfly.classList.add('flutter'));
      });
    }, 3200);
  }
}

function fitWateringUnicorn() {
  const unicorn = layer.querySelector('.watering-unicorn');
  if (!unicorn) return;
  const excess = scene.offsetWidth - world.offsetWidth;
  if (excess <= 0) return;
  const box = unicorn.getBoundingClientRect();
  if (box.left >= 8 && box.right <= world.clientWidth - 8) return;
  camera = Math.max(0, Math.min(1, camera + (box.left + box.width / 2 - world.clientWidth / 2) / excess));
  frame();
}

function rainPattern() {
  const tile = document.createElement('canvas');
  tile.width = 240;
  tile.height = 200;
  const paint = tile.getContext('2d');
  const draw = random(323);
  paint.lineCap = 'round';
  paint.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    const x = 3 + draw() * 231;
    const y = 2 + draw() * 180;
    paint.strokeStyle = `rgba(233, 250, 255, ${.26 + draw() * .39})`;
    paint.beginPath();
    paint.moveTo(x, y);
    paint.lineTo(x - 2, y + 8 + draw() * 9);
    paint.stroke();
  }
  return `url(${tile.toDataURL()})`;
}

export function waterGarden() {
  const unicorn = layer.querySelector('.watering-unicorn');
  unicorn.disabled = true;
  const sparkle = document.createElement('span');
  sparkle.className = 'horn-sparkle';
  sparkle.setAttribute('aria-hidden', 'true');
  unicorn.append(sparkle);
  const rain = document.createElement('div');
  rain.className = 'magic-rain';
  rain.setAttribute('aria-hidden', 'true');
  rain.style.backgroundImage = rainTile ??= rainPattern();
  world.append(rain);
  layer.classList.remove('thirsty');
  return () => {
    rain.remove();
    sparkle.remove();
  };
}

function fitWeeds() {
  if (!lastOptions?.pull) return;
  const occupied = [];
  const lawnSlots = [...weedSpots, [0.56, 0.85], [0.66, 0.76], [0.75, 0.83], [0.61, 0.73], [0.44, 0.82]];
  const box = scene.getBoundingClientRect();
  for (const node of layer.querySelectorAll('.weed:not(.pulled)')) {
    const index = Number(node.getAttribute('aria-label').match(/\d+/)[0]) - 1;
    const start = lastState.weeds[index];
    const side = node.offsetWidth + 4;
    const fit = [start, ...lawnSlots.map(([x, y]) => ({ x, y }))].find(at => visibleWeed(at, side) &&
      occupied.every(other => Math.abs(other.x - at.x) * box.width >= side || Math.abs(other.y - at.y) * box.height >= side));
    const at = fit || start;
    occupied.push(at);
    location(node, at);
  }
}

world.addEventListener('pointerdown', event => {
  if (!lastOptions?.pan || event.target.closest('button, .named-item') || !event.isPrimary || event.button !== 0) return;
  const excess = scene.offsetWidth - world.offsetWidth;
  if (excess < 20) return;
  pan = { camera, x: event.clientX, excess };
  world.setPointerCapture(event.pointerId);
});
world.addEventListener('pointermove', event => {
  if (!pan) return;
  camera = Math.max(0, Math.min(1, pan.camera - (event.clientX - pan.x) / pan.excess));
  frame();
});
for (const event of ['pointerup', 'pointercancel']) world.addEventListener(event, () => { pan = null; });

function glow(kind, garden, space) {
  clearTimeout(glowTimeout);
  layer.querySelectorAll('.lawn-glow, .bloom-glow').forEach(node => node.remove());
  const glows = [];
  if (['duck','lotus','bird'].includes(kind)) {
    for (const host of hosts(kind,garden)) glows.push(prop('bloom-glow',perch(kind,host)));
  } else if (kind === 'butterfly') {
    for (const flower of freeFlowers(garden)) glows.push(prop('bloom-glow', bloom(flower)));
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.className = 'lawn-glow';
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(243, 255, 174, .40)';
    for (const at of space.free()) {
      context.fillRect(Math.round(at.x * width) - lawnStep / 2, Math.round(at.y * height) - lawnStep / 2, lawnStep, lawnStep);
    }
    glows.push(canvas);
  }
  layer.append(...glows);
  glowTimeout = setTimeout(() => glows.forEach(node => node.remove()), 3000);
}

export function dragItem(button, kind, garden, paths, accept, reject) {
  let drag;
  let tapped = false;
  let returnTimer;
  const space = kind === 'butterfly' ? undefined : lawnSpace(kind, garden, paths);
  const element = photo(kind, 'drag-photo');
  const move = (x, y) => { element.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -75%)`; };
  function drop(x, y) {
    const verdict = placement(kind, fromClient(x, y), garden, space);
    button.classList.remove('dragging');
    if (verdict.ok) {
      element.remove();
      accept(verdict);
    } else {
      const tray = button.getBoundingClientRect();
      if (!element.isConnected) {
        document.body.append(element);
        move(x, y);
        element.getBoundingClientRect();
      }
      element.classList.add('returning');
      move(tray.left + tray.width / 2, tray.top + tray.height / 2);
      returnTimer = setTimeout(() => element.remove(), 420);
      reject(verdict.line);
      glow(kind, garden, space);
    }
  }
  button.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    clearTimeout(returnTimer);
    element.remove();
    drag = { x: event.clientX, y: event.clientY };
    button.setPointerCapture(event.pointerId);
    element.classList.remove('returning');
  });
  button.addEventListener('pointermove', event => {
    if (!drag) return;
    if (!element.isConnected && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) {
      document.body.append(element);
      button.classList.add('dragging');
    }
    if (element.isConnected) move(event.clientX, event.clientY);
  });
  button.addEventListener('pointerup', event => {
    if (!drag) return;
    const moved = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8;
    drag = undefined;
    if (moved) drop(event.clientX, event.clientY);
  });
  button.addEventListener('pointercancel', () => {
    drag = undefined;
    button.classList.remove('dragging');
    element.remove();
  });
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    tapped = !tapped;
    button.setAttribute('aria-pressed', `${tapped}`);
    if (tapped) glow(kind, garden, space);
  });
  button.addEventListener('keydown', event => {
    if (!tapped || event.key !== 'ArrowUp') return;
    event.preventDefault();
    const flower = freeFlowers(garden)[0];
    if (kind === 'butterfly' && !flower) return;
    const preferred = { x: 0.63, y: 0.73 };
    const at = ['duck','lotus','bird'].includes(kind) ? perch(kind,hosts(kind,garden)[0]) : kind === 'butterfly' ? bloom(flower) : space.nearest(preferred, space.free()) ?? preferred;
    accept(placement(kind, at, garden, space));
  });
}
function centerItem(item) {
  const excess = scene.offsetWidth - world.offsetWidth;
  if (excess < 1) return;
  const x = item.x * scene.offsetWidth - excess * camera;
  const margin = Math.min(world.clientWidth/3, items[item.kind].width * scene.offsetWidth/width/2+15);
  if (x < margin || x > world.clientWidth-margin) {
    camera = Math.max(0,Math.min(1,(item.x*scene.offsetWidth-world.clientWidth/2)/excess));
    frame();
  }
}

// Animate a single compositor transform. Store the destination in photo coordinates
// so a reload or a rotation keeps the friend beside the same plant.
export function walkTo(state, item) {
  const friend = layer.querySelector('.garden-friend');
  const start = friend.getBoundingClientRect();
  const rect = scene.getBoundingClientRect();
  const plant = layer.querySelector('[data-item-id="'+CSS.escape(item.id)+'"]').getBoundingClientRect();
  const mature = items[item.kind].width * rect.width/width;
  const center = plant.left+plant.width/2;
  const offset = (start.width+Math.max(mature,plant.width))/2+6;
  const sides = [center-offset, center+offset].filter(x => x > start.width/2 && x < innerWidth-start.width/2);
  const origin = start.left+start.width/2;
  const x = sides.sort((a,b) => Math.abs(a-origin)-Math.abs(b-origin))[0] ?? (center > innerWidth/2 ? center-offset : center+offset);
  const y = Math.min(innerHeight-6, Math.max(innerHeight*.43,plant.bottom));
  state.friendAt = { x: (x-rect.left)/rect.width, y: (y-rect.top)/rect.height, left: x < origin };
  frame();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  const end = friend.getBoundingClientRect();
  const dx = start.left-end.left, dy = start.top-end.top;
  const frames = [{ transform: 'translate(calc(-50% + '+dx+'px),calc(-100% + '+dy+'px))' }];
  if ((origin-center)*(x-center) < 0) {
    const detour = plant.top-start.height-15;
    for (const side of [origin, x]) frames.push({
      transform: 'translate(calc(-50% + '+(side-x)+'px),calc(-100% + '+(detour-y)+'px))' });
  }
  frames.push({ transform: 'translate(-50%,-100%)' });
  friend.animate(frames, { duration: 1900, easing: 'ease-in-out' });
  friend.firstChild.animate([{translate:'0 0'},{translate:'0 -3px'},{translate:'0 0'}],
    { duration: 380, iterations: 5, easing:'ease-in-out' });
  return 1900;
}

