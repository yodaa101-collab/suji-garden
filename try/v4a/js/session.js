import { album, hint as riddle, colour } from './discoveries.js';
import { sound, daylight, prepareSound } from './sound.js';
import { photoPoint } from './trails.js';
import { activity } from './activities.js';
import { cleanName, families, exchange, load, save, today } from './storage.js';
import { quiet, say, speaker } from './voice.js';
import { items, makeWeeds, photo, prizes } from './garden.js';
import { rig } from './camera.js';
import { touch } from './touch.js';
import { element, button } from './ui.js';
import { basketKey, basketName, generate, nextPuzzle, puzzleVariant, signature } from './puzzles.js';
import { connectParent, gate } from './parent.js';

const app = document.querySelector('#app');
const screen = document.querySelector('#screen');
const parent = document.querySelector('#grownups');
let state = load();
sound(state.sound,false);
let line, puzzleUI, garden, view = '', timers = [];
const unicorn = () => state.items.find(item => item.kind === 'unicorn');
function later(action, delay) {
  timers.push(setTimeout(action, delay));
}

function hash(value) {
  let seed = 2166136261;
  for (const character of value) seed = Math.imul(seed ^ character.codePointAt(0), 16777619);
  return seed >>> 0;
}

let naming, returnTo, tray, seed, evening=false;
const grownups=document.querySelector('#parent');
const backKey=button('Back',back,'secondary back');
const actions={
  puzzle:beginSet,stop:offerName,glade:false,daylight,inGarden:()=>view==='garden',
  travel(){
    actions.glade=!actions.glade;
    state.glade??={
      items:[{kind:'unicorn',...photoPoint(0,2)},{kind:'rabbit',...photoPoint(5,-3)}],
      friendAt:photoPoint(-5,3.6),girl:photoPoint(4,3),saddle:photoPoint(-1.1,5.2)
    };
    rig.reset();
    go('garden');
  },
  rain(u){garden.waterGarden(u);save(state);},
  enabled:()=>view==='garden'&&!tray&&!evening,
  plant(at){
    const choice=state.basket.splice(seed,1)[0];
    const plant=typeof choice==='string'?{kind:choice}:choice;
    state.items.push({...at,...plant,growth:1,id:'plant-'+state.items.length+'-'+Date.now()});
    go('garden');
  }
};

function newDay(){
  if(!state.friend||state.date===today()) return;
  if(state.date){
    for(const item of state.items) if(items[item.kind].plant) item.growth=Math.min(10,item.growth+1);
    state.weeds=makeWeeds(3,hash(today()),state.items);
  }
  state.days++;
  state.date=today();
}

function go(screenName){
  last=Date.now();
  touch.cancel();
  quiet();
  timers.forEach(clearTimeout);
  timers=[];
  tray=seed=puzzleUI=line=null;
  evening=false;
  app.classList.remove('dusk');
  garden.night(false);
  view=app.dataset.screen=screenName;
  screen.replaceChildren();
  screen.scrollTop=0;
  grownups.hidden=true;
  parent.hidden=view!=='start';
  if(view!=='start'&&view!=='parent') screen.append(backKey);
  if(view==='garden') newDay();
  else actions.glade=false;
  save(state);
  garden.render(state,actions);
  const pages={start,garden:gardenScreen,animals,name:nameScreen,puzzle:puzzleScreen,parent:gate,book:()=>album(state)};
  pages[view]();
}

function back(){
  if(view==='garden'&&actions.glade) return actions.travel();
  go(({name:returnTo,book:'garden',puzzle:'garden'})[view]||'start');
}

const play=()=>state.friend?go('garden'):name(null,'start');

function start(){
  const menu=element('section','','card welcome');
  menu.append(element('h1','Suji’s Garden'),
    button('Play',play,'primary main-button'),
    button('My animals',()=>go('animals'),'secondary main-button'),
    button('Start again',confirmStart,'secondary main-button'));
  const toggle=button('',()=>{
    state.sound=!state.sound;
    sound(state.sound);
    quiet();
    save(state);
    label();
  },'secondary sound');
  function label(){
    toggle.textContent=state.sound?'Sound on':'Sound off';
    toggle.setAttribute('aria-pressed',state.sound);
  }
  label();
  screen.append(menu,toggle);
}

function confirmStart(){
  const message='Start a new garden? Your old one is kept safe.';
  const box=element('section','','card welcome');
  box.append(element('h2',message),button('Start again',()=>swap(false),'primary main-button'),
    button('Cancel',()=>go('start'),'secondary main-button'));
  screen.replaceChildren(box);
  say(message);
}

function swap(restore){
  const next=exchange(state,restore);
  if(!next) return say('Your garden could not be saved.');
  state=next;
  sound(state.sound);
  rig.reset();
  return restore?go('start'):play();
}

function animals(){
  const list=element('section','','card collection');
  list.append(element('h1','My animals'));
  for(const item of [null,...state.items]){
    const type=items[item?.kind];
    if(type?.plant||type?.scenery) continue;
    const label=item?item.name||type.name:state.friend||'tortoise';
    const row=element('div','','animal');
    const edit=button('Change',()=>name(item,'animals'));
    edit.setAttribute('aria-label','Change '+label);
    row.append(photo(item?.kind||'tortoise'),element('h2',label),edit);
    list.append(row);
  }
  screen.append(list);
}

function name(item,from){
  naming=item;
  returnTo=from;
  go('name');
}

function nameScreen(){
  const kind=naming?.kind||'tortoise';
  const message='What shall we call your '+kind+'?';
  const box=element('section','','card naming');
  const heading=element('header'), display=element('output');
  const ideas=element('div','','ideas'), keys=element('div','','letters');
  const done=button('Done',finish,'primary main-button');
  let draft=naming?naming.name||'':state.friend;
  function change(value){
    draft=cleanName(value);
    display.textContent=draft||'…';
    done.disabled=!draft;
  }
  function finish(){
    if(!draft) return;
    if(naming) naming.name=draft;
    else state.friend=draft;
    go(returnTo==='animals'?'animals':'garden');
  }
  heading.append(photo(kind),element('h2',message),speaker());
  for(const idea of ['Pip','Sunny','Luna','Milo','Coco','Star','Nila','Mango']){
    ideas.append(button(idea,()=>{change(idea);say(idea);},'idea'));
  }
  for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
    keys.append(button(letter,()=>change(draft+(draft?letter.toLowerCase():letter))));
  }
  keys.append(button('Delete',()=>change(draft.slice(0,-1)),'secondary erase'));
  change(draft);
  box.append(heading,display,ideas,keys,done);
  screen.append(box);
  say(message);
}

function offerName(){
  if(actions.glade||!state.led||unicorn().name||screen.querySelector('.offer')||view!=='garden'||seed!=null) return;
  screen.append(button('Name your unicorn',()=>name(unicorn(),'garden'),'secondary offer'));
}

function gardenScreen(){
  if(actions.glade) return;
  screen.append(button('Garden Book',()=>go('book'),'secondary journal'));
  screen.append(button('Basket',basket,'primary main-button basket'),
    button('Goodnight',()=>{
      evening=true;
      app.classList.add('dusk');
      garden.night(true);
      say('Goodnight!');
      later(()=>go('start'),3800);
    },'secondary goodnight'));
  offerName();
  if(state.session&&!state.session.puzzle) rewardScreen();
}

function promptBox(message){
  tray=element('section','','card tray');
  tray.append(element('h2',message));
  screen.append(tray);
  say(message);
  return tray;
}

function seedButton(entry,action){
  const kind=entry.kind||entry;
  const choice=button(entry.kind?'Mixed rose':items[kind].name,action,'secondary seed');
  const image=photo(kind==='moonflower'?'silver':kind);
  if(entry.kind) image.style.filter='hue-rotate('+(entry.hue-colour({kind}))+'deg)';
  choice.prepend(image);
  return choice;
}

function basket(){
  if(tray||evening) return;
  const box=promptBox(state.basket.length?'Choose a seed.':'Try the sundial for more seeds.');
  state.basket.forEach((kind,i)=>box.append(seedButton(kind,()=>{
    seed=i;
    tray=null;
    screen.replaceChildren(backKey,button('Cancel',()=>go('garden'),'secondary cancel'));
    garden.planting();
    say('Tap the glowing grass.');
  })));
  box.append(button('Cancel',()=>go('garden')));
}

function invite(){
  const box=promptBox('Want to try a puzzle?');
  const yes=button('Yes',beginSet,'primary main-button');
  const keep=button('Keep playing',()=>go('garden'),'secondary main-button');
  // A finger already on its way to the garden must not choose an answer.
  yes.disabled=keep.disabled=true;
  box.append(yes,keep);
  later(()=>{yes.disabled=keep.disabled=false;},350);
}

function beginSet(){
  state.active=0;
  if(!state.session){
    state.session={seed:hash(String(Date.now())),index:0,used:[],score:0,hints:0,
      lookCount:0,lookTotal:0,started:Date.now()};
    next();
  }else if(state.session.puzzle) go('puzzle');
  else rewardScreen();
}

function next(){
  const kind=families[state.cursor++%families.length];
  state.session.puzzle=createPuzzle(kind);
  go('puzzle');
}

function rewardScreen(){
  const set=state.session;
  if(set.index===2&&!set.declined){
    const box=promptBox('One more?');
    box.append(button('Yes',next,'primary main-button'),button('No thanks',()=>{
      set.declined=true;
      go('garden');
    },'secondary main-button'));
    return;
  }
  const box=promptBox('Pick a seed for your basket.');
  for(const kind of prizes(set.seed)){
    box.append(seedButton(kind,()=>{
      state.basket.push(kind);
      state.history.unshift({outOf:set.index,date:state.date,score:set.score,hints:set.hints,
        minutes:Math.max(0,(Date.now()-set.started)/60000),lookTotal:set.lookTotal,lookCount:set.lookCount});
      state.session=null;
      go('garden');
    }));
  }
}

function speechCard(message, index) {
  const card = element('div', '', 'speech puzzle-speech');
  const words = element('div', '', 'speech-words');
  const bar = element('div', '', 'speech-meta');
  bar.append(element('span', state.friend || 'Your garden friend', 'friend-name'),
    element('span', 'Puzzle '+(index+1), 'puzzle-count'));
  line = element('p', '', 'speech-line');
  line.setAttribute('aria-live', 'polite');
  words.append(bar, line);
  card.append(words, speaker());
  setLine(message);
  return card;
}

function setLine(message) {
  message=message.replace(/\. [A-Z].*$/,'.');
  if (line) line.textContent = message;
  say(message);
}
function createPuzzle(family) {
  const session = state.session;
  const stats = state.levels[family];
  if (!stats.total && stats.level === 1) {
    const played = Object.values(state.levels).filter(other => other.total > 0);
    if (played.length && played.every(other => other.level >= 3)) stats.level = 2;
  }
  const level = stats.level;
  const candidate = hash(`${session.seed}:${session.index}:${family}`);
  const { seed, data } = nextPuzzle(family, level, candidate, session.used);
  session.used.push(signature(data));
  return { family, level, seed, variant: puzzleVariant, hints: 0, misses: 0, selected: [], easy:false, feedback: '', look: null };
}

function basketImage(cell) {
  const group = element('span', '', `fruit-group fruit-${cell.count} fruit-${cell.size}`);
  for (let i = 0; i < cell.count; i++) group.append(photo(cell.fruit));
  return group;
}

function fruitBoard(data, record, board) {
  const tiles = data.family === 'pattern' ? [...data.tiles, null] : data.tiles;
  return tiles.map((cell, index) => {
    const value = cell || (record.feedback && index === data.missing && data.correct);
    const tile = element('div', value ? '' : '?', value ? 'picture-tile' : 'picture-tile missing');
    tile.setAttribute('aria-label', value ? basketName(value) : 'Missing basket');
    if (value) tile.append(basketImage(value));
    board.append(tile);
    return tile;
  });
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

function puzzleBoard(data, record, panel) {
  const board = element('div', '', `board board-${data.family}`);
  const pattern = data.family === 'pattern';
  board.style.setProperty('--columns', pattern ? data.tiles.length + 1 : data.columns);
  panel.classList.toggle('counting-pattern', pattern && [3,4].includes(data.level));
  panel.classList.toggle('large-square', data.family === 'square' && data.columns === 3);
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
  return { board, custom, cells, choices, answers, controls };
}

function puzzleScreen() {
  const session = state.session, record = session.puzzle;
  const data = generate(record.family, record.level, record.seed, record.variant ?? 1);
  const panel = element('section', '', 'card puzzle-card');
  panel.dataset.family = data.family;

  const question={
    path:'Tap dry stones to reach the flower.',
    sort:'Move each picture to its basket.',
    pieces:'Swap two pieces to make the picture.',
  };
  const message=record.feedback?feedbackLine(record,data):question[data.family]||data.question;
  panel.append(speechCard(message, session.index));
  const { board, custom, cells, choices, answers, controls } = puzzleBoard(data, record, panel);
  const help = button('Help', () => hint(false), 'secondary help-button');
  help.prepend(element('span', '', 'leaf-mark'));
  const next = button('Next', advance, 'primary main-button next-button');
  next.hidden = true;
  controls.append(help, next);
  panel.append(board, ...(answers.length ? [choices] : []), controls);
  screen.append(panel);
  puzzleUI = { record, data, panel, cells, answers, choices, help, next, opened: performance.now(), ready: false, replay: 0 };
  if (custom) puzzleUI.activity = activity(board, data, record, respond, () => save(state));
  if (record.feedback) return finishVisuals(false);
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
  const nodes = data.family === 'memory' ? cells : answers;
  nodes.forEach((node,i) => { node.disabled = record.selected.includes(i) || node.classList.contains('eliminated'); });
}

function playMemory(delay = 0) {
  const ui = puzzleUI;
  const play = ++ui.replay;
  const { data, cells } = ui;
  ui.ready = false;
  cells.forEach(cell => {
    cell.disabled = true;
    cell.classList.remove('landed');
  });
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
  const { record, data, cells, answers, activity } = puzzleUI;
  if (activity) return activity.paint();
  const memory = data.family === 'memory';
  if (!memory) data.focus.forEach(i => cells[i].classList.add('clue'));
  if (record.hints < 2) return;
  const wrong = [];
  (memory ? cells : answers).forEach((node,i) => {
    const right = memory ? data.targets.includes(i) : basketKey(data.choices[i]) === basketKey(data.correct);
    if (!right) wrong.push(node);
    else if (memory && !record.selected.includes(i)) node.classList.add('clue');
  });
  for (const node of wrong.slice(1)) {
    node.disabled = true;
    node.classList.add('eliminated');
  }
}

function answer(index) {
  if (!puzzleUI?.ready) return;
  const { record, data, cells } = puzzleUI;
  if (data.family !== 'memory') return respond(basketKey(data.choices[index]) === basketKey(data.correct), true, index);
  const picks = record.selected, targets = data.targets;
  if (picks.includes(index)) return;
  if (data.ordered ? targets[picks.length] !== index : !targets.includes(index)) return respond(false);
  picks.push(index);
  cells[index].classList.add('picked');
  cells[index].classList.remove('clue');
  cells[index].disabled = true;
  respond(true, picks.length === targets.length);
}

function respond(correct, complete, index) {
  const { record, data, opened } = puzzleUI;
  record.look ??= performance.now() - opened;
  if (!correct) return hint(true);
  if (!complete) return save(state);
  record.feedback = 'right';
  save(state);
  setLine(feedbackLine(record, data));
  finishVisuals(true, index);
}

function hint(wrong) {
  if (!puzzleUI || puzzleUI.record.feedback || (wrong && !puzzleUI.ready)) return;
  const { record, data } = puzzleUI;
  if (wrong) record.misses = Math.min(3, record.misses + 1);
  record.hints++;
  state.session.hints++;
  if (record.hints === 1) {
    setLine('Hmm, look again…');
    if (data.family === 'memory') playMemory();
  } else if (record.hints === 2) setLine('Let me help.');
  else {
    record.feedback = 'shown';
    setLine(feedbackLine(record, data));
    finishVisuals(true);
  }
  if (!record.feedback) applyClues();
  save(state);
}

function feedbackLine(record,data){
  return data.rule || (record.feedback==='shown'?'Look at the answer.':'Well done!');
}

function finishVisuals(animate, index) {
  const { record, data, panel, cells, answers, choices, help, next } = puzzleUI;
  panel.classList.add('is-feedback');
  puzzleUI.ready = false;
  help.disabled = true;
  cells.forEach(cell => {
    cell.classList.remove('clue');
    if (data.family === 'memory') cell.disabled = true;
  });
  answers.forEach(node => { node.disabled = true; });
  const wait = puzzleUI.opened + 2000 - performance.now();
  if (!animate || wait <= 0) choices.classList.add('answers-visible');
  else later(() => choices.classList.add('answers-visible'), wait);
  if (puzzleUI.activity) puzzleUI.activity.paint();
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
  stats.total++;
  if (record.feedback === 'right' && !record.misses && !record.hints) {
    stats.first++;
    stats.level = Math.min(5, stats.level + 1);
  }
  stats.firstRun = 0; // Retain the field for saved gardens.
  stats.shownRun = record.misses ? stats.shownRun + record.misses : 0;
  if (stats.shownRun >= 2) {
    stats.level = Math.max(1, stats.level - 1);
    stats.shownRun = 0;
  }
}

function advance() {
  const session = state.session;
  if(!session?.puzzle?.feedback||puzzleUI?.next.hidden) return;
  const counted = session.puzzle;
  adapt(counted);
  if (counted.feedback === 'right' && counted.misses <= 1) session.score++;
  if (counted.look !== null) {
    session.lookCount++;
    session.lookTotal += counted.look;
  }
  session.index++;
  session.puzzle=null;
  if(session.index<2) next();
  else go('garden');
}

connectParent({
  get:()=>state,quality:()=>garden.quality,
  open:()=>go('parent'),back,restore:()=>swap(true)
});

let last=0,activeUntil=0;
function count(allowInvite=false){
  const now=Date.now();
  if(view==='garden'&&!document.hidden&&!tray&&!evening&&seed===null){
    const elapsed=Math.max(0,Math.min(activeUntil,now)-last);
    state.active+=elapsed;
    if(!actions.glade){
      state.hintTime+=elapsed;
      if(allowInvite&&state.hintTime>=90000&&!touch.active) riddle(state,rig.sprites.find(s=>s.kind==='tortoise'));
    }
    if(allowInvite&&!actions.glade&&state.active>=360000&&!touch.active){
      state.active=0;
      save(state);
      invite();
    }
    if(allowInvite&&state.friend&&!touch.active&&state.date!==today()) go('garden');
  }
  last=now;
}

for(const event of ['pointerdown','pointermove','pointerup']){
  document.addEventListener(event,e=>{
    if(event==='pointermove'&&!e.buttons) return;
    count();
    activeUntil=Date.now()+20000;
  });
}
setInterval(()=>count(true),250);
document.addEventListener('visibilitychange',()=>{
  last=Date.now();
  activeUntil=0;
  save(state);
});
window.addEventListener('pagehide',()=>save(state));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&view!=='start') back();});
for (const type of ['contextmenu', 'selectstart', 'gesturestart', 'touchmove']) {
  document.addEventListener(type, event => {
    if (type === 'touchmove' && event.touches.length < 2) return;
    if (!event.target.closest('input')) event.preventDefault();
  }, { passive: false });
}

function graphicsError() {
  timers.forEach(clearTimeout);
  garden = null;
  app.dataset.screen = 'error';
  const message = element('div', 'Your garden couldn’t open.');
  message.id = 'loading';
  message.setAttribute('role', 'alert');
  message.append(button('Try again', () => location.reload(), 'primary main-button'));
  app.replaceChildren(message);
}

// Test copy: no offline worker, so the live game's offline files and save stay untouched.
try {
  const { createGarden } = await import('./scene.js');
  [garden] = await Promise.all([createGarden(graphicsError,state,actions),prepareSound().catch(()=>{})]);
  app.dataset.graphics = '3d';
} catch (error) {
  console.error(error);
  graphicsError();
}
if (garden) {
  const resume=state.resume;
  delete state.resume;
  go(resume?'garden':'start');
  document.querySelector('#loading').remove();
}

