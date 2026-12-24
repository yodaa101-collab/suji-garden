import { element } from './ui.js';
import { random, fruits } from './puzzles/shared.js';
import { groundPoint, photoPoint, freePoint } from './trails.js';

export const items = {
  sunflower: {name:'sunflower', plant:true, flower:true},
  dahlia: {name:'dahlia', plant:true, flower:true},
  tree: {name:'tree', plant:true},
  moonflower:{name:'silver seed',plant:true,flower:true},
  pond: {name:'pond', scenery:true},
};
for(const kind of ['rabbit','butterfly','unicorn','duck','bird']) items[kind]={name:kind};
for(const kind of ['rose','tulip','marigold','hibiscus','lavender','lotus']){
  items[kind]={name:kind, plant:true, flower:true};
}
for(const [kind,name] of Object.entries({
  appleTree:'apple tree', mangoTree:'mango tree', orangeTree:'orange tree',
  bananaPlant:'banana plant', strawberry:'strawberry patch'
})) items[kind]={name,plant:true,fruit:true};

export const tree = kind => kind==='tree'||kind.endsWith('Tree')||kind==='bananaPlant';
export const scale = growth => .48 + .052*growth;
export const radius = kind => kind==='pond'?2.65:tree(kind)?1.42:kind==='dial'?1.1:.85;
export const landmarks = [{x:6.9,z:-9,r:2},{x:-11,z:-8.6,r:1.1}];

const starters = {
  pond:[-9,-2], appleTree:[8,-4], unicorn:[0,1], rabbit:[-4.5,-3.5],
  friendAt:[-5.6,4.6], girl:[4.8,3.6], saddle:[-.8,5.7], dial:[9,4.8]
};

export function populate(state){
  const empty=!state.items.length;
  const occupied=landmarks.slice();
  for(const item of state.items){
    if(!item.host) occupied.push({...groundPoint(item),r:radius(item.kind)+1.3});
  }
  for(const [kind,[x,z]] of Object.entries(starters)){
    const prop=['friendAt','girl','saddle','dial'].includes(kind);
    const old=prop?state[kind]:state.items.find(i=>i.kind===kind);
    let goal={x,z};
    if(!old&&(kind==='saddle'||kind==='girl')){
      const u=groundPoint(state.items.find(i=>i.kind==='unicorn'));
      goal={x:u.x+x*(u.x>7?-1:1),z:u.z+(z-1)*(u.z>3?-1:1)};
    }
    const p=old?groundPoint(old):freePoint(goal,occupied);
    if(!old){
      const at=photoPoint(p.x,p.z);
      if(prop) state[kind]=at;
      else state.items.push({...at,kind,id:'garden-'+kind,growth:10});
    }
    if(prop||!old) occupied.push({...p,r:radius(kind)+1.3});
  }
  if(empty){
    for(const [kind,x,z] of [['rose',2.85,2.7],['sunflower',5,-1.25],['lavender',3.15,-2.75]]){
      state.items.push({...photoPoint(x,z),kind,id:'first-'+kind,growth:8,closed:true});
    }
  }
}

export function prizes(seed){
  const draw=random(seed), kinds=Object.keys(items).filter(k=>items[k].plant&&k!=='lotus'&&k!=='moonflower');
  const pick=list=>list[Math.floor(draw()*list.length)];
  const flower=pick(kinds.filter(k=>items[k].flower));
  const fruit=pick(kinds.filter(k=>items[k].fruit));
  return [flower,fruit,pick(kinds.filter(k=>k!==flower&&k!==fruit))];
}

const weedSpots = [[0.46, 0.72], [0.6, 0.85], [0.73, 0.75], [0.62, 0.64], [0.49, 0.91], [0.71, 0.91],
  [0.56, 0.73], [0.63, 0.93], [0.71, 0.62], [0.54, 0.63], [0.78, 0.83], [0.85, 0.6]];

export function makeWeeds(count, seed, garden) {
  const draw = random(seed);
  const ranked = weedSpots.map(([x, y], index) => ({ x, y, rank: index + draw() * 4 +
    (garden.some(item => Math.hypot(item.x - x, item.y - y) < 0.08) ? 10 : 0) }));
  return ranked.sort((a, b) => a.rank - b.rank).slice(0, count).map(({ x, y }) => ({ x, y, pulled: false }));
}

export const cutouts='gate open ivy moonflower koi redApple spring buds goldMango orange yellowBanana berry silver earth'.split(' ');
export const picture=kind=>cutouts.includes(kind)?'./assets/secrets/'+kind+'.png':
  './assets/photos/'+kind+(fruits.includes(kind)||kind==='garden'?'.jpg':'.png');

export function photo(kind, className = '') {
  const image = element('img', '', className);
  image.src=picture(kind);
  image.alt = '';
  image.draggable = false;
  return image;
}
export function hold(button, milliseconds, finish) {
  let animation, origin;
  function cancel() {
    animation?.cancel();
    animation = origin = null;
  }
  function begin(event) {
    if (animation) return;
    origin = event;
    animation = button.animate({'--held': ['0deg', '360deg']}, milliseconds);
    animation.onfinish = () => {
      cancel();
      if (button.isConnected) finish();
    };
  }
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    begin(event);
  });
  button.addEventListener('pointermove', event => {
    if (origin && Math.hypot(event.clientX-origin.clientX, event.clientY-origin.clientY) > button.offsetWidth*.47) cancel();
  });
  button.addEventListener('keydown', event => {
    if (!['Space','Enter'].includes(event.code)) return;
    event.preventDefault();
    if (!event.repeat) begin();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture','blur','keyup']) button.addEventListener(type,cancel);
}
