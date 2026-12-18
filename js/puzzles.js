export const fruits = ['apple', 'banana', 'grapes', 'mango'];
export const puzzleVariant = 2;
const basket = (fruit, count = 1, size = 'normal') => ({ fruit, count, size });
export const basketKey = cell => `${cell.fruit}/${cell.count}/${cell.size}`;

export function random(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(values, draw) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const names = { apple: 'apple', banana: 'banana', grapes: 'bunch of grapes', mango: 'mango' };
const plurals = { apple: 'apples', banana: 'bananas', grapes: 'bunches of grapes', mango: 'mangoes' };
export function basketName(cell) {
  const size = cell.size === 'normal' ? '' : `${cell.size} `;
  return `${cell.count} ${size}${cell.count === 1 ? names[cell.fruit] : plurals[cell.fruit]}`;
}

function distinctChoices(correct, candidates, size, draw) {
  const different = new Map([[basketKey(correct), correct]]);
  for (const candidate of candidates) {
    different.set(basketKey(candidate), candidate);
    if (different.size === size) break;
  }
  return shuffle([...different.values()], draw);
}

function pattern(level, draw, variant) {
  const [a, b, c, d] = shuffle(fruits, draw);
  const varied = variant === puzzleVariant;
  const counting = level === 3 || level === 4;
  const length = varied && level === 3 ? 4 + Math.floor(draw() * 3) : 6;
  const step = varied && counting && draw() < 0.5 ? -1 : 1;
  const lowest = varied && counting ? 1 + Math.floor(draw() * (7 - length)) : 1;
  const start = step === 1 ? lowest : lowest + length - 1;
  const basketSizes = varied && level === 1 ? [1 + Math.floor(draw() * 2), 1 + Math.floor(draw() * 2)] : [1, 1];
  let cycle;
  let rule;
  let alternative;
  switch (level) {
    case 1:
      cycle = [a, b];
      rule = `${names[a]}, ${names[b]}, then the same two again.`;
      break;
    case 2:
      cycle = draw() < 0.5 ? [a, b, c] : [a, a, b];
      if (varied) {
        const offset = Math.floor(draw() * cycle.length);
        cycle = [...cycle.slice(offset), ...cycle.slice(0, offset)];
      }
      rule = `${cycle.map(fruit => names[fruit]).join(', ')}. Then the same three again.`;
      break;
    case 3:
      cycle = [a];
      rule = `There is one ${step === 1 ? 'more' : 'less'} ${names[a]} each time.`;
      break;
    case 4:
      cycle = draw() < 0.5 ? [a, b] : [a, b, c];
      rule = `The fruits repeat in order, and there is one ${step === 1 ? 'more' : 'less'} piece each time.`;
      break;
    case 5:
      cycle = [a, b, c];
      alternative = draw() < 0.5;
      rule = `Three fruits repeat in order. Their sizes go ${alternative ? 'small, big' : 'big, small'}, over and over.`;
      break;
  }
  const sequence = Array.from({ length }, (_, i) => basket(cycle[i % cycle.length],
    counting ? start + i * step : basketSizes[i % 2],
    level === 5 ? ((i % 2 === 0) === alternative ? 'small' : 'big') : 'normal'));
  const correct = sequence.pop();
  const previous = sequence.at(-1);
  const candidates = level === 3 ? [basket(a, previous.count), basket(a, previous.count - step)] :
    level === 4 ? [basket(previous.fruit, correct.count), basket(correct.fruit, previous.count), basket(d, 4)] :
    level === 5 ? [basket(correct.fruit, 1, correct.size === 'big' ? 'small' : 'big'), basket(a, 1, correct.size),
      basket(b, 1, correct.size)] : shuffle(fruits.filter(fruit => fruit !== correct.fruit), draw).map(fruit => basket(fruit, correct.count));
  const missing = sequence.length;
  return {
    family: 'pattern', tiles: sequence, missing, correct, choices: distinctChoices(correct, candidates, level === 5 ? 4 : 3, draw),
    question: 'What comes next?', rule, focus: [missing - 3, missing - 2, missing - 1],
  };
}

function square(level, draw, variant) {
  const kinds = shuffle(fruits, draw);
  const columns = level < 3 ? 2 : 3;
  const missing = Math.floor(draw() * columns ** 2);
  const row = Math.floor(missing / columns);
  const column = missing % columns;
  const start = (level === 5 || level === 3 && variant === puzzleVariant) && draw() < 0.5 ? 2 : 1;
  const reverse = level === 5 && draw() < 0.5;
  const tiles = Array.from({ length: columns ** 2 }, (_, i) => {
    const y = Math.floor(i / columns);
    const x = i % columns;
    const count = level === 1 ? 1 : level === 3 ? y + start : start + (reverse ? columns - 1 - x : x);
    return basket(kinds[level === 3 ? 0 : y], count);
  });
  const correct = tiles[missing];
  tiles[missing] = null;
  const sameCount = basket(kinds[(row + 1) % kinds.length], correct.count);
  const sameFruit = basket(correct.fruit, correct.count === 1 ? 2 : correct.count - 1);
  const opposite = basket(kinds[(row + 2) % kinds.length], sameFruit.count);
  const candidates = level === 1 ? kinds.filter(fruit => fruit !== correct.fruit).map(fruit => basket(fruit)) :
    level === 2 || level === 3 ? [1, 2, 3, 4].filter(count => count !== correct.count).map(count => basket(correct.fruit, count)) :
      [sameFruit, sameCount, opposite];
  const rule = [
    'The baskets across each row have the same fruit.',
    'Each row has one fruit in the first basket and two in the next.',
    `The top row has ${start === 1 ? 'one' : 'two'} in each basket. Each row down has one more.`,
    'Each row has its own fruit. The baskets across the row hold one, two, then three.',
    `Match the fruit across the row and the number in the column. Count ${reverse ? 'down' : 'up'} across each row.`,
  ][level - 1];
  return {
    family: 'square', tiles, columns, missing, correct, choices: distinctChoices(correct, candidates, level === 5 ? 4 : 3, draw),
    question: 'Which basket fits the space?', rule,
    focus: tiles.map((_, index) => index).filter(index => Math.floor(index / columns) === row || (level >= 3 && index % columns === column)),
  };
}

function memory(level, draw) {
  const columns = level >= 4 ? 4 : 3;
  const count = [2, 3, 4, 5, 4][level - 1];
  const ordered = level === 5;
  const cells = Array.from({ length: columns ** 2 }, (_, index) => index);
  const targets = shuffle(cells, draw).slice(0, count);
  if (!ordered) targets.sort((a, b) => a - b);
  return { family: 'memory', columns, targets, ordered,
    flowers: cells.map(() => draw() < 0.48 ? 'dahlia' : 'sunflower'),
    question: ordered ? 'Where did they land, in order?' : 'Where did the butterflies land?',
    rule: ordered ? 'Follow the butterflies in the order they landed.' : 'Look for each flower that had a butterfly.',
  };
}

// Each generator describes the visible board and its solution. No state lives
// in the DOM, so a partially completed puzzle can be restored after a reload.
const flowers = ['sunflower', 'dahlia', 'rose', 'tulip', 'marigold', 'hibiscus', 'lotus', 'lavender'];
const animals = ['bird', 'duck', 'rabbit', 'butterfly', 'tortoise', 'unicorn'];
const trees = ['tree', 'mangoTree', 'orangeTree', 'appleTree', 'bananaPlant'];
const cutouts = [...flowers, ...animals, ...trees, 'strawberry', 'can'];
const groups = { Flowers: flowers, Animals: animals, Fruit: fruits,
  Red: ['rose', 'hibiscus', 'apple'], Yellow: ['sunflower', 'marigold', 'banana'],
  Fly: ['butterfly', 'bird'], Walk: ['rabbit', 'tortoise'] };
const range = n => Array.from({ length: n }, (_, i) => i);
const pick = (values, draw) => values[Math.floor(draw() * values.length)];

function odd(level, draw) {
  let [main, other] = shuffle(level === 3 ? ['Red', 'Yellow'] : ['Flowers', 'Animals', 'Fruit'], draw);
  let tiles = shuffle(groups[main], draw).slice(0, 3);
  let odd = pick(groups[other], draw);
  let rule = 'The other three are ' + main.toLowerCase() + '.';
  if (level === 1) tiles.fill(tiles[0]);
  if (level >= 4) {
    // Three satisfy at least one of the two conditions. Only one satisfies neither.
    const color = pick(['Red','Yellow'], draw);
    const opposite = color === 'Red' ? 'Yellow' : 'Red';
    const kind = level === 4 ? 'Flowers' : 'Fruit';
    const otherKind = kind === 'Flowers' ? 'Fruit' : 'Flowers';
    const colored = groups[color];
    tiles = [pick(colored.filter(x => groups[otherKind].includes(x)), draw),
      ...shuffle(groups[kind].filter(x => !colored.includes(x)), draw).slice(0, 2)];
    odd = pick(groups[opposite].filter(x => groups[otherKind].includes(x)), draw);
    rule = 'The others are ' + color.toLowerCase() + ' or ' + kind.toLowerCase() + '.';
    main = color.toLowerCase() + ' nor ' + kind.toLowerCase();
  }
  tiles = shuffle([...tiles, odd], draw);
  return { tiles, targets: [tiles.indexOf(odd)], question: level >= 4 ? 'Which is neither ' + main + '?' :
    level === 3 ? 'Which colour is different?' : 'Which picture doesn’t belong?', rule };
}

function count(level, draw) {
  const max = [5,7,9,12,15][level - 1];
  const fruit = pick(fruits, draw);
  if (level < 5 && draw() < .45) {
    const tiles = shuffle(range(max).map(n => n+1),draw).slice(0,3);
    const more = draw() < .5;
    const answer = (more ? Math.max : Math.min)(...tiles);
    return { tiles, fruit, compare: true, targets: [tiles.indexOf(answer)],
      question: 'Which basket has the ' + (more ? 'most' : 'fewest') + ' pieces of fruit?',
      rule: 'That basket has ' + answer + '.' };
  }
  const a = 1 + Math.floor(draw() * max);
  const b = level === 5 ? 1 + Math.floor(draw() * Math.min(a, 5)) : 0;
  const sign = b && (a + b > max || draw() < .5) ? '−' : '+';
  const total = a + (sign === '+' ? b : -b);
  const tiles = shuffle([total, ...shuffle(range(max + 1).filter(n => n !== total), draw).slice(0, level < 3 ? 2 : 3)], draw);
  return { tiles, fruit, a, b, sign, targets: [tiles.indexOf(total)],
    question: b ? 'How many after we ' + (sign === '+' ? 'add ' : 'take away ') + b + '?' : 'How many pieces of fruit are in the basket?',
    rule: (b ? a + ' ' + sign + ' ' + b + ' = ' : 'I counted ') + total + '.' };
}

function shadow(level, draw) {
  const pool = level < 3 ? cutouts : pick([flowers, trees, animals], draw);
  const tiles = shuffle(pool, draw).slice(0, level < 3 ? 3 : 4);
  const index = Math.floor(draw() * tiles.length);
  return { tiles, sample: tiles[index], targets: [index], question: 'Which shadow fits this picture?',
    rule: 'The edges match all the way around.' };
}

function sort(level, draw) {
  const labels = level >= 4 ? shuffle(['Fruit','Flowers','Animals'], draw)
    : level === 1 ? ['Flowers','Fruit'] : pick([['Fly','Walk'],['Red','Yellow'],['Fruit','Flowers']], draw);
  const targets = shuffle(range(level + 3).map(i => i % labels.length), draw);
  const tiles = targets.map(i => pick(groups[labels[i]], draw));
  return { tiles, labels, targets, question: 'Drag each picture to its basket. Or tap a picture, then a basket.',
    rule: 'Each basket holds one group.' };
}

function order(level, draw) {
  const length = 3 + Math.floor((level - 1) / 2);
  const tiles = shuffle(range(level * 6 + 4).map(i => i + 1), draw).slice(0, length);
  const sample = level <= 2 ? pick(cutouts, draw) : '';
  const descending = level > 1 && draw() < .5;
  const targets = range(length).sort((a,b) => (tiles[a] - tiles[b]) * (descending ? -1 : 1));
  return { tiles, targets, sample, question: descending ? 'Tap from biggest to smallest.' : 'Tap from smallest to biggest.',
    rule: descending ? 'Each one is smaller.' : 'Each one is bigger.' };
}

function spot(level, draw) {
  const columns = level < 3 ? 2 : 3;
  const tiles = shuffle(cutouts, draw).slice(0, columns * (level < 4 ? 2 : 3));
  const targets = shuffle(range(tiles.length), draw).slice(0, Math.ceil(level / 2));
  const second = tiles.map((x,i) => targets.includes(i) ? pick(cutouts.filter(y => !tiles.includes(y)), draw) : x);
  return { tiles, second, targets, columns, question: 'Find ' + targets.length + (targets.length === 1 ? ' difference.' : ' differences.') + ' Tap either garden.',
    rule: 'Look in the same spot in both gardens.' };
}

function path(level, draw) {
  const n = 3 + Math.floor((level - 1) / 2);
  const flower = pick(flowers, draw);
  const vertical = draw() < .5, reverse = draw() < .5;
  // Keep turns monotone so two nonconsecutive stones never share an edge.
  const turns = level === 1 ? 0 : level === 2 ? 1 : level === 5 ? 3 : 2;
  const direction = draw() < .5 ? -1 : 1;
  let lane = Math.floor(draw() * (n-turns)) + (direction < 0 ? turns : 0);
  const route = [];
  const add = i => route.push(vertical ? lane + i*n : lane*n + i);
  for (let i = 0; i < n; i++) {
    add(i);
    if (level > 1 && (i === 1 || (level >= 3 && i === n - 2) || (level === 5 && i === 2))) {
      lane += direction;
      add(i);
    }
  }
  if (reverse) route.reverse();
  return { columns: n, tiles: range(n*n).map(i => route.includes(i) ? 'stone' : 'puddle'),
    start: route[0], flower, targets: route.slice(1),
    question: 'Tap the next stone to reach the flower. Stay out of puddles!',
    rule: 'Take one step at a time on the dry stones.' };
}

function mirror(level, draw) {
  const palette = shuffle(['#ffda27','#166ddb','#de174e','#7822ae','#008756','#10cce2'], draw);
  const dots = palette.slice(0, [2,2,3,3,4][level-1]);
  const tiles = [dots];
  // Start with very different pairs. Later, only one spot changes.
  const positions = shuffle(range(dots.length), draw);
  for (let n=0; n<(level < 3 ? 2 : 3); n++) {
    const copy = dots.slice();
    const i = positions[n];
    copy[i] = palette[dots.length + n % (palette.length - dots.length)];
    if (level === 1 || (level === 2 && !n) || level === 3)
      copy[(i+1) % dots.length] = palette[dots.length + (n+1) % (palette.length - dots.length)];
    tiles.push(copy);
  }
  const choices = shuffle(tiles, draw);
  return { tiles: choices, sample: 'butterfly', dots, targets: [choices.indexOf(dots)],
    question: 'Which wing makes the butterfly match?', rule: 'The spots match on both wings.' };
}

// Centered close-ups with detail in every quarter and sixth of the picture.
export const piecePhotos = ['garden','pond','sunflower','dahlia','lotus','hibiscus','apple','grapes'];

function pieces(level, draw) {
  const columns = level < 4 ? 2 : 3;
  const tiles = range(columns * 2);
  const moves = [1,2,3,4,5][level-1];
  const positions = shuffle(tiles, draw);
  for (let i=0; i<moves; i++) {
    const a = positions[i], b = positions[i+1];
    [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
  }
  return { tiles, columns, sample: pick(piecePhotos, draw), question: 'Tap two pieces to swap them. Make the little picture.',
    rule: 'Match the edges to put the picture together.' };
}

const newKinds = { odd, count, shadow, sort, order, spot, path, mirror, pieces };

export function generate(family, level, seed, variant = puzzleVariant) {
  const draw = random(seed);
  return { family, ...{ pattern, square, memory, ...newKinds }[family](level, draw, variant), level, variant };
}

export function signature(puzzle, variant = puzzle.variant) {
  if (newKinds[puzzle.family]) return JSON.stringify(puzzle);
  if (puzzle.family === 'memory') {
    const targets = puzzle.level === 1 && variant === puzzleVariant
      ? puzzle.targets.map(index => `${index}/${puzzle.flowers[index]}`) : puzzle.targets;
    return `memory:${puzzle.columns}:${targets.join(',')}`;
  }
  return `${puzzle.family}:${puzzle.tiles.map(tile => tile ? basketKey(tile) : '?').join(',')}`;
}

export function nextPuzzle(family, level, seed, used) {
  let candidate = seed >>> 0;
  let data = generate(family, level, candidate);
  while (used.includes(signature(data)) || (family === 'memory' && level === 1 && used.includes(signature(data, 1)))) {
    candidate = (candidate + 1) >>> 0;
    data = generate(family, level, candidate);
  }
  return { seed: candidate, data };
}

export const facts = [
  'Some bees sleep inside flowers.',
  'A banana is a berry, but a strawberry is not.',
  'A sunflower head is made of many tiny flowers.',
  'Butterflies taste with their feet.',
  'A rabbit’s long ears help it listen for danger.',
  'Earthworms make little tunnels in the soil.',
  'A tortoise’s shell is part of its skeleton.',
  'A seed has a tiny plant inside it.',
  'Pine cones hold seeds between their scales.',
  'Some flowers open at night.',
  'A snail moves on one big, flat foot.',
  'Clover flowers give bees nectar to drink.',
  'Dandelion seeds can float on the wind.',
  'Dew is made when water in the air cools into drops.',
  'Many mushrooms help break down dead leaves.',
  'A caterpillar hatches from an egg.',
  'An acorn is the seed of an oak tree.',
  'A tree can make its own food using sunlight.',
  'Ladybird beetles often eat tiny insects called aphids.',
  'Butterflies drink nectar with a long, curled tube.',
  'Pumpkins grow on vines.',
  'Apple seeds can grow into trees that make different apples.',
  'Some birds use grass to build their nests.',
  'Grass can grow back after it has been cut.',
  'A frog drinks water through its skin.',
  'A bee can carry pollen on its hairy body.',
  'A plant’s roots can take up water from the ground.',
  'Mint makes new shoots that can spread under the ground.',
  'Some spiders build a new web every day.',
  'Banana plants grow from big underground stems.',
  'Mango trees grow best in warm places.',
  'Grapes grow in bunches on a vine.',
  'A sunflower seed has a hard coat that protects it.',
  'A moth can help carry pollen between night flowers.',
  'New leaves on a fern often start out rolled up.',
  'Poppy seeds can shake out of little holes in their pods.',
  'Peas grow inside pods.',
  'A butterfly has four wings.',
  'Ants use scents to leave trails for other ants.',
  'A daisy head has many tiny flowers in its yellow middle.',
  'A woodlouse has fourteen legs.',
  'Water can roll off many leaves in little beads.',
  'Tomato flowers can grow into tomatoes.',
  'Some trees lose their leaves to save water in winter.',
  'Dahlia plants can store food in thick roots.',
  'Crickets make their chirping sound by rubbing their wings.',
  'Some seeds can travel by sticking to an animal’s fur.',
  'A bumblebee can shake pollen loose by buzzing.',
];
