import { rig } from './camera.js';
import { items, photo } from './garden.js';
import { save, today } from './storage.js';
import { say } from './voice.js';
import { play } from './sound.js';
import { button, element } from './ui.js';

const hue={rose:354,hibiscus:5,tulip:329,marigold:38,sunflower:51,dahlia:302,lavender:265,lotus:340,moonflower:210};
export const colour=s=>s.hue??hue[s.kind];
export function blend(a,b){
  const lo=Math.min(a,b), hi=Math.max(a,b);
  return ((lo+hi)/2+(hi-lo>180?180:0))%360;
}
export const open=s=>items[s.kind]?.flower&&!s.closed;
export const unlocked=state=>Object.keys(state.book).length>=8;
const plants=()=>rig.sprites.filter(s=>items[s.kind]?.flower);
const ripe=()=>rig.sprites.some(s=>items[s.kind]?.fruit&&s.item.growth>=8);
const nearby=()=>plants().filter(open).some(a=>plants().filter(b=>open(b)&&Math.hypot(a.x-b.x,a.z-b.z)<5.6).length>=3);
const bud=()=>plants().some(s=>s.closed&&s.kind!=='moonflower');
const mixed=()=>plants().some(s=>s.item.hue!=null);
const pair=()=>plants().filter(open).length>=2;
const silver=s=>s.basket.includes('moonflower')||s.items.some(i=>i.kind==='moonflower');
const ready=()=>true;
const seed=s=>s.basket.some(i=>i.hue!=null);
const rows=[
  ['rain',wet,unfold,'buds',bud,'Closed petals are waiting for a cloud with four feet.','Rain woke the flowers!'],
  ['butterfly',cluster,visit,'butterfly',nearby,'Three open doors, and someone with wings walks in.','Three flowers brought a butterfly.'],
  ['mix',cross,combine,'dahlia',pair,'Yellow met red. Neither was the same again.','Two flowers made a new colour!'],
  ['blue',rare,visitBlue,'butterfly',s=>mixed()||seed(s),'Some guests only visit a colour nobody has seen.','A blue butterfly found your new colour.'],
  ['shake',fruitTree,fall,'redApple',ripe,'Trees hold on tight, until somebody says hello.','A little fruit rolled free.'],
  ['feed',hungry,eat,'rabbit',s=>!!s.fruit,'A full tummy remembers secret places.','Your friend knows a secret place.'],
  ['dig',buried,unearth,'silver',s=>!!s.spot,'I am standing on something. Are you curious?','You found an old silver seed.'],
  ['moon',nightBloom,shine,'moonflower',silver,'One flower sleeps all day.','The moonflower glows at dusk.'],
  ['fish',knock,jump,'koi',ready,'Knock, knock, knock on the water.','A fish leapt into the air!'],
  ['rainbow',shower,arc,'lotus',ready,'Rain loves water. Look up.','A rainbow opened the lilies.'],
  ['seek',found,peek,'tortoise',ready,'I am slow, but I am very good at hiding.','You found me!'],
  ['ring',circuit,meadow,'unicorn',ready,'Where a rider goes in a circle, the grass remembers.','A fairy ring grew in your hoofprints.']
];
export const discoveries=rows.map(([id,trigger,effect,picture,possible,hint,line])=>
  ({id,trigger,effect,picture,possible,hint,line,blue:effect===visitBlue}));

function wet(e){return e.wet?.length;}
function unfold(e,m){m.unfold(e.wet);}
function cluster(e){return e.flowers?.length>=3;}
function visit(e,m){m.visit(e.flowers,false);}
function cross(e){return open(e.from||{})&&open(e.to||{})&&e.from!==e.to&&colour(e.from.item)!==colour(e.to.item);}
function combine(e,m){
  const hue=blend(colour(e.from.item),colour(e.to.item));
  m.state.basket.push({kind:'rose',hue});
  m.flash(e.to);
}
function rare(e){return e.bloom?.item.hue!=null;}
function visitBlue(e,m){m.visit([e.bloom],true);}
function fruitTree(e){return items[e.tap?.kind]?.fruit&&e.tap.item.growth>=8;}
function fall(e,m){m.fall(e.tap);}
function hungry(e){return e.from===e.fruit&&!!e.fruit&&e.to?.pos&&e.to.stride!=null;}
function eat(e,m){m.eat(e.to);}
function buried(e){return e.dig;}
function unearth(e,m){m.dig();}
function nightBloom(e){return e.moon;}
function shine(e,m){m.flash(e.moon);}
function knock(e){return e.knocks===3;}
function jump(e,m){m.jump();}
function shower(e){return e.rainAtPond;}
function arc(e,m){m.rainbow();}
function found(e){return e.found;}
function peek(e,m){m.flash(e.found);}
function circuit(e){return e.lap;}
function meadow(e,m){m.ring();}

let timer;
function caption(line,request){
  const screen=document.querySelector('#screen');
  screen.querySelector('.caption')?.remove();
  const note=element('p',line,'caption');
  (screen.querySelector('.reading')||screen).append(note);
  if(request) say(request,line,true);
  clearTimeout(timer);
  timer=setTimeout(()=>note.remove(),3600);
}
function icon(row){
  return photo(row.picture,row.blue?'azure':'');
}
export function discover(e,m){
  for(const row of discoveries){
    if(!row.trigger(e)) continue;
    row.effect(e,m);
    const state=m.state, first=!state.book[row.id];
    if(first){
      state.book[row.id]=today();
      state.hintTime=0;
      document.querySelector('.riddle')?.remove();
    }
    save(state);
    if(!first) continue;
    m.gateChange();
    play('chime');
    const dest=document.querySelector('.journal');
    if(!dest) continue;
    const picture=icon(row), box=dest.getBoundingClientRect();
    picture.classList.add('flying');
    const s=e.to||e.at||e.tap;
    const x=s?s.left+s.w/2:innerWidth/2, y=s?s.top:innerHeight/2;
    picture.style.left=x-46+'px';
    picture.style.top=y-46+'px';
    dest.parentNode.append(picture);
    const end='translate('+(box.x+box.width/2-x)+'px,'+(box.y+box.height/2-y)+'px) scale(.28)';
    picture.animate([{transform:'scale(.5)'},{transform:'scale(1.2)',offset:.32},
      {transform:end,opacity:.1}],{duration:1550,easing:'ease-in-out'}).onfinish=()=>picture.remove();
    caption(row.line);
  }
}

export function hint(state,friend){
  const screen=document.querySelector('#screen');
  let mark=screen.querySelector('.riddle');
  if(!mark){
    const row=discoveries.find(r=>!state.book[r.id]&&r.possible(state));
    if(!row) return;
    mark=button('…',()=>{caption(row.hint,'riddle');mark.remove();state.hintTime=0;},'round riddle');
    mark.setAttribute('aria-label','Hear a riddle');
    screen.append(mark);
  }
  mark.style.left=Math.max(5,Math.min(innerWidth-70,friend.left+friend.w/2-32))+'px';
  mark.style.top=Math.max(112,Math.min(innerHeight-194,friend.top-70))+'px';
}

export function album(state,page=0){
  const screen=document.querySelector('#screen');
  screen.querySelector('.album')?.remove();
  const book=element('section','','card album');
  book.append(element('h1','Garden Book'),element('div','','reading'));
  const grid=element('div','','frames');
  for(const row of discoveries.slice(page*6,page*6+6)){
    const date=state.book[row.id];
    const frame=button('',()=>caption(row.line,'book'),'frame');
    frame.disabled=!date;
    frame.append(icon(row));
    if(date) frame.append(element('time',new Date(date+'T12:00').toLocaleDateString('en-IN',
      {day:'numeric',month:'short',year:'numeric'})));
    frame.setAttribute('aria-label',date?row.line:'Undiscovered');
    grid.append(frame);
  }
  book.append(grid,button(page?'‹  First page':'Next page  ›',()=>album(state,1-page),'secondary turn'));
  screen.append(book);
}
