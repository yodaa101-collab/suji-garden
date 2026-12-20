import { photo } from './garden.js';
import { element, button } from './ui.js';

function picture(name) {
  const img = photo(name, 'subject');
  img.alt = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  return img;
}

function half(name, dots, right) {
  const frame = element('div', '', 'half' + (right ? ' mirrored' : ''));
  frame.append(picture(name));
  const spots = [[28,22],[47,75],[60,41],[74,65]];
  dots.forEach((color,i) => {
    const dot = element('i', '', 'wing-dot');
    Object.assign(dot.style, { background: color, left: spots[i][0]+'%', top: spots[i][1]+'%' });
    frame.append(dot);
  });
  return frame;
}

function draggable(node, drop) {
  let ghost;
  node.onpointerdown = event => {
    if (event.button || !event.isPrimary) return;
    node.setPointerCapture(event.pointerId);
    ghost = node.firstChild.cloneNode();
    ghost.className = 'sorting-ghost';
  };
  node.onpointermove = e => {
    if (!ghost) return;
    document.body.append(ghost);
    ghost.style.transform = 'translate(' + (e.clientX-43) + 'px,' + (e.clientY-43) + 'px)';
  };
  node.onlostpointercapture = node.onpointercancel = () => {
    ghost?.remove();
    ghost = null;
  };
  node.onpointerup = e => {
    ghost?.remove();
    ghost = null;
    const bin = document.elementFromPoint(e.clientX, e.clientY)?.closest('.sort-bin');
    if (bin && !bin.disabled) drop(Number(bin.dataset.index));
  };
}

export function activity(board, data, record, respond, persist) {
  const { family, tiles, targets, columns } = data;
  const selected = record.selected;
  let source = null;
  let ready = false;
  board.className = 'activity ' + family;
  board.style.setProperty('--cols', columns || tiles.length);
  const game = { board, data, record, act, paint,
    get source() { return source; },
    select(index) { source = index; },
  };
  function paint() {
    paintBoard(game, ready);
  }
  function act(index) {
    if (!ready || record.feedback) return;
    if (family === 'pieces') {
      if (source === null || source === index) {
        source = source === index ? null : index;
        paint();
        return;
      }
      const a = source, order = record.pieces;
      source = null;
      // Allow a swap in either direction whenever it puts a piece home.
      if (order[a] !== index && order[index] !== a) return respond(false);
      [order[a], order[index]] = [order[index], order[a]];
      persist();
      paint();
      return respond(true, order.every((v,i) => v === i));
    }
    if (family === 'sort' && source === null) return;
    const correct = family === 'sort' ? targets[source] === index :
      family === 'spot' ? targets.includes(index) : targets[selected.length] === index;
    if (!correct) return respond(false);
    selected.push(family === 'sort' ? source : index);
    source = null;
    persist();
    paint();
    respond(true, selected.length === targets.length);
  }

  paint();
  function open() {
    ready = true;
    paint();
  }
  return { paint, open };
}

function paintBoard(game, ready) {
  const { board, data, record, act } = game;
  const { family, tiles, sample } = data;
  const solved = Boolean(record.feedback);
  const clue = record.hints >= 2;
  const grid = element('div', '', 'activity-grid');
  if (data.compare) {
    const most = Math.max(...tiles);
    grid.style.setProperty('--most', most);
    grid.classList.toggle('wide-baskets', most > 6);
    grid.classList.toggle('large-count', most > 9);
  }
  board.replaceChildren();
  function tile(index, label, action = act) {
    const b = button('', () => action(index), 'activity-tile answer');
    b.dataset.index = index;
    b.setAttribute('aria-label', label);
    b.disabled = solved || !ready;
    return b;
  }
  if (family === 'count' && !data.compare) {
    const basket = element('div', '', 'count-basket');
    for (let i=0; i<data.a; i++) basket.append(picture(data.fruit));
    board.append(basket);
    if (data.b) basket.append(element('strong', data.sign+' '+data.b, 'math'));
  }
  if (family === 'shadow') board.append(picture(sample));
  if (family === 'mirror') {
    const butterfly = element('div', '', 'butterfly');
    butterfly.append(half(sample, data.dots, false));
    board.append(butterfly);
    if (solved) {
      butterfly.classList.add('complete');
      butterfly.append(half(sample, data.dots, true));
      return;
    }
  }
  const display = { ...game, grid, tile, solved, clue, selected: record.selected };
  if (family === 'sort') return sorting(display);
  if (family === 'pieces') return pieces(display);
  fill(display, grid, tiles);
  board.append(grid);
  if (family === 'spot') {
    const second = element('div', '', 'activity-grid');
    fill(display, second, data.second);
    board.append(second);
  }
}

function sorting({ board, data, source, select, selected, grid, tile, solved, clue, paint, act }) {
  const { targets, tiles, labels } = data;
  const bins = element('div', '', 'bins');
  const active = source ?? tiles.findIndex((_,i) => !selected.includes(i));
  labels.forEach((label,i) => {
    const bin = tile(i,label);
    bin.classList.add('sort-bin');
    bin.append(element('strong', label));
    const contents = element('div', '', 'contents');
    tiles.forEach((name,j) => {
      if (targets[j] === i && (selected.includes(j) || solved)) contents.append(picture(name));
    });
    bin.append(contents);
    if (active >= 0 && clue && i === targets[active]) bin.classList.add('clue');
    if (clue && labels.length > 2 && i === (targets[active]+1)%labels.length) bin.disabled = true;
    bins.append(bin);
  });
  tiles.forEach((name,i) => {
    const b = tile(i,name, () => {
      select(i);
      paint();
    });
    b.classList.add('sort-source');
    b.append(picture(name));
    if (selected.includes(i) || solved) {
      b.disabled = true;
      b.classList.add('sorted');
    }
    else {
      if (source === i || (clue && active === i)) b.classList.add('clue');
      if (clue && i !== active) {
        b.disabled = true;
        b.classList.add('eliminated');
      }
      draggable(b, index => {
        select(i);
        act(index);
      });
    }
    grid.append(b);
  });
  board.append(grid,bins);
}

function pieces({ board, data, record, source, grid, tile, solved, clue }) {
  const { tiles, sample, columns } = data;
  const preview = element('div', '', 'piece-preview');
  preview.append(picture(sample));
  board.append(preview);
  const order = record.pieces ??= [...tiles];
  const first = order.findIndex((v,i) => v !== i);
  const pair = [first,order.indexOf(first)];
  order.forEach((piece,i) => {
    const b = tile(i,'Piece '+(i+1));
    const pos = solved ? i : piece;
    const frame = element('div', '', 'piece-frame');
    frame.style.left = -(pos % columns)*100+'%';
    frame.style.top = -Math.floor(pos / columns)*100+'%';
    frame.append(picture(sample));
    b.append(frame);
    if (i === source) b.classList.add('picked');
    if (clue && pair.includes(i)) b.classList.add('clue');
    if (clue && !pair.includes(i) && i !== order.findIndex((_,j) => !pair.includes(j))) {
      b.classList.add('eliminated');
      b.disabled = true;
    }
    grid.append(b);
  });
  board.append(grid);
}

function fill({ data, selected, tile, solved, clue, record }, container, values) {
  const { family, tiles, sample, targets } = data;
  const show = solved || record.hints >= 3;
  function mark(b, done, correct, reduce) {
    if (done || (show && correct)) b.classList.add('picked');
    if (done || (clue && !correct && reduce)) {
      b.disabled = true;
      if (!done) b.classList.add('eliminated');
    }
    if (clue && correct && !done) b.classList.add('clue');
  }
  let spare = true;
  values.forEach((value,i) => {
    const done = selected.includes(i);
    const right = family === 'spot' ? targets.includes(i) : targets[selected.length] === i;
    const b = tile(i,'Picture '+(i+1));
    if (data.compare) {
      const basket = element('div', '', 'basket-contents');
      for (let j=0; j<value; j++) basket.append(picture(data.fruit));
      b.append(basket);
      b.setAttribute('aria-label', 'Basket with ' + value);
    } else if (family === 'count' || (family === 'order' && !sample)) {
      b.textContent = value;
      b.setAttribute('aria-label', value);
    } else if (family === 'mirror') b.append(half(sample,value,true));
    else if (family === 'path') {
      b.classList.add(value);
      b.setAttribute('aria-label',value+' '+(i+1));
      if (i === (solved ? targets.at(-1) : selected.at(-1) ?? data.start)) b.append(picture('tortoise'));
      else if (i === targets.at(-1)) b.append(picture(data.flower));
      if (i === data.start) b.disabled = true;
    } else {
      const img = picture(family === 'order' ? sample : value);
      if (family === 'order') img.style.width = (38 + [...tiles].sort((a,b) => a-b).indexOf(value)*29)+'%';
      b.append(img);
      if (family === 'shadow') b.setAttribute('aria-label','Shadow '+(i+1));
      else b.setAttribute('aria-label',img.alt);
    }
    const goal = solved ? targets.includes(i) : right;
    mark(b, done, goal, !spare);
    if (!goal && !done && !b.disabled) spare = false;
    if ((family === 'order' || family === 'path') && (done || solved) && targets.includes(i))
      b.append(element('span', targets.indexOf(i)+1, 'step-number'));
    container.append(b);
  });
}
