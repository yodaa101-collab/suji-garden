import { album, hint as riddle, colour } from './discoveries.js';
import { sound, daylight, prepareSound } from './sound.js';
import { photoPoint } from './trails.js';
import { directTouch } from './puzzles/board.js';
import { begin } from './puzzles/index.js';
import { puzzleScreen } from './puzzles.js';
import { cleanName, exchange, load, save, today } from './storage.js';
import { quiet, say, speaker } from './voice.js';
import { items, makeWeeds, photo, prizes } from './garden.js';
import { rig } from './camera.js';
import { touch } from './touch.js';
import { element, button } from './ui.js';
import { connectParent, gate } from './parent.js';

const app = document.querySelector('#app');
const screen = document.querySelector('#screen');
const parent = document.querySelector('#grownups');
let state = load();
sound(state.sound,false);
let garden, view = '', timers = [];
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
directTouch(backKey);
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
  tray=seed=null;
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
  const pages={start,garden:gardenScreen,animals,name:nameScreen,puzzle:()=>puzzleScreen(state,screen,later,back,advance),parent:gate,book:()=>album(state)};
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
}

function swap(restore){
  const next=exchange(state,restore);
  if(!next) return screen.append(element('p','Your garden could not be saved.','caption'));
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
  heading.append(photo(kind),element('h2',message),speaker(()=>message));
  for(const idea of ['Pip','Sunny','Luna','Milo','Coco','Star','Nila','Mango']){
    ideas.append(button(idea,()=>change(idea),'idea'));
  }
  for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
    keys.append(button(letter,()=>change(draft+(draft?letter.toLowerCase():letter))));
  }
  keys.append(button('Delete',()=>change(draft.slice(0,-1)),'secondary erase'));
  change(draft);
  box.append(heading,display,ideas,keys,done);
  screen.append(box);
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
      say('goodnight','Goodnight!');
      later(()=>go('start'),3800);
    },'secondary goodnight'));
  offerName();
  if(state.session&&!state.session.puzzle) rewardScreen();
}

function promptBox(message){
  tray=element('section','','card tray');
  tray.append(element('h2',message));
  screen.append(tray);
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
  })));
  box.append(button('Cancel',()=>go('garden')));
}

function invite(){
  const box=promptBox('Want to try a puzzle?');
  say('invitation','Want to try a puzzle?');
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
    state.session={seed:hash(String(Date.now())),index:0};
    next();
  }else if(state.session.puzzle) go('puzzle');
  else rewardScreen();
}

function next(){
  begin(state,hash(state.session.seed+'-'+state.session.index));
  go('puzzle');
}

function rewardScreen(){
  const set=state.session;
  if(set.index===2&&!set.offered){
    set.offered=true;
    save(state);
    const box=promptBox('One more?');
    box.append(button('Yes',next,'primary main-button'),
      button('No thanks',()=>go('garden'),'secondary main-button'));
    return;
  }
  const box=promptBox('Pick a seed for your basket.');
  for(const kind of prizes(set.seed)){
    box.append(seedButton(kind,()=>{
      state.basket.push(kind);
      state.session=null;
      go('garden');
    }));
  }
}

function advance(){
  const {session}=state;
  if(!session?.puzzle?.done) return;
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

// Test copy: no offline worker, so the live game stays untouched.
try {
  const { createGarden } = await import('./scene.js');
  prepareSound().catch(()=>{}); // Never wait for sound: iPad Safari holds it back until a touch.
  garden = await createGarden(graphicsError,state,actions);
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
