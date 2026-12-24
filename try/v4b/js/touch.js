import { hit } from './pick.js';
import { tap as respond, movable, releaseItem, take } from './magic.js';
import { rig } from './camera.js';
import { clamp, freePoint, photoPoint, route } from './trails.js';
import { save } from './storage.js';
import { stones } from './landscape.js';

const { sprites, blocks, view, onGround }=rig;
const target={x:0,z:0}, pointers=new Map();
let state, actions, drag, pinch, walking, path, holdStart, lastTouch=0;
let uni, girl, saddle, friend, sites, canvas;

export const touch={
  connect, reset, tick, cancel, plantSites,
  get active(){return pointers.size>0;},
  get idle(){return performance.now()-lastTouch;},
  get leading(){return drag?.who?.held===true;},
  get unicorn(){return uni;},
};

function reset(data,callbacks){
  cancel();
  state=data;
  actions=callbacks;
  walking=null;
  uni=sprites.find(s=>s.kind==='unicorn');
  girl=sprites.find(s=>s.kind==='girl');
  saddle=sprites.find(s=>s.kind==='saddle');
  friend=sprites.find(s=>s.kind==='tortoise');
  saddle.mount=Number(saddle.on=state.saddled);
  girl.mount=Number(girl.on=state.riding);
  for(const s of sprites){
    if(!s.pos) continue;
    s.uni=uni;
    s.girl=girl;
  }
  uni.rider=sprites.find(s=>s.kind==='rider');
  sites=null;
}

function part(s,x,y){
  if(s!==uni) return s?.kind;
  const px=(x-s.left-s.w/2)/s.w*982*s.side+440;
  const py=(y-s.top)/s.height*925;
  if(girl.on&&px>330&&px<660&&py<300) return 'rider';
  if(!girl.on&&saddle.on&&px>305&&px<585&&py>255&&py<500) return 'seat';
  return 'unicorn';
}

function remember(s){
  Object.assign(s.item,photoPoint(s.x,s.z),{side:s.side});
  save(state);
}

function detach(s){
  const dx=s===girl?-1.8:.4, dz=s===girl?1.6:2.3;
  const x=uni.x+Math.cos(view.yaw)*dx*uni.side+Math.sin(view.yaw)*dz;
  const z=uni.z-Math.sin(view.yaw)*dx*uni.side+Math.cos(view.yaw)*dz;
  Object.assign(s,freePoint({x,z},blocks));
  s.on=false;
  remember(s);
}

function mount(s){
  if(s===saddle){
    state.usedSaddle=state.saddled=s.on=true;
    saddle.new=false;
  }
  else if(saddle.on) state.riding=s.on=true;
  else {
    uni.shake=1;
    saddle.settle=1;
  }
  if(s.on) s.settle=1;
  save(state);
}

function tap(d){
  const s=d.who;
  switch(d.part){
    case 'tortoise': friend.hide=2.6; respond(friend); break;
    case 'rabbit': if(s.leap<=0) s.leap=1; break;
    case 'girl': mount(girl); break;
    case 'seat': state.saddled=false; detach(saddle); break;
    case 'rider': state.riding=false; detach(girl); break;
    case 'unicorn': actions.rain(uni); break;
    case 'saddle': saddle.settle=1; break;
    case 'dial': actions.puzzle(); break;
    case 'weed': break;
    default:{
      if(s&&respond(s)) break;
      take(friend);
      const goal=freePoint(onGround(d.x,d.y,target),blocks);
      const distance=Math.hypot(goal.x-friend.x,goal.z-friend.z);
      walking={start:performance.now(),ms:clamp(840+distance*79,950,2770),path:route(friend,goal,blocks)};
      friend.hide=0;
    }
  }
}

// Project out of circular obstacles, including overlaps and the lawn boundary.
function slide(s,x,z){
  for(let pass=0;pass<8;pass++){
    let clear=true;
    for(let i=0;i<blocks.length;i++){
      const b=blocks[i], dx=x-b.x, dz=z-b.z, d=Math.hypot(dx,dz);
      if(d>=b.r) continue;
      const k=(b.r+.002)/(d||1);
      x=clamp(b.x+(d?dx*k:b.r+.002),-rig.limits[0],rig.limits[0]);
      z=clamp(b.z+dz*k,-rig.limits[1],rig.limits[1]);
      clear=false;
    }
    if(clear){
      s.x=x;
      s.z=z;
      return;
    }
  }
  // A tight corner may need a tangential exit.
  for(let j=1;j<=48;j++){
    const a=j*2.4,r=.28*Math.sqrt(j);
    const px=clamp(x+r*Math.cos(a),-rig.limits[0],rig.limits[0]), pz=clamp(z+r*Math.sin(a),-rig.limits[1],rig.limits[1]);
    if(free(px,pz,blocks,0)){
      s.x=px;
      s.z=pz;
      return;
    }
  }
}

function free(x,z,list,pad){
  for(let i=0;i<list.length;i++){
    const b=list[i];
    if((x-b.x)**2+(z-b.z)**2<((b.r||.55)+pad)**2) return false;
  }
  return true;
}

function plantSites(){
  sites=[];
  const occupied=blocks.concat(sprites.filter(s=>s.pos&&!s.on&&s.kind!=='rider'),stones.slice(0,path.count));
  for(let pad=.92;!sites.length&&pad>=-.1;pad-=.2){
    for(let x=-12.5;x<=12.5;x+=.5) for(let z=-7.5;z<=7.5;z+=.5){
      if(free(x,z,occupied,pad)) sites.push({x,z});
    }
  }
  return sites;
}

function plant(x,y){
  const p=onGround(x,y,target);
  let best, distance=Infinity;
  for(const site of sites){
    const d=(site.x-p.x)**2+(site.z-p.z)**2;
    if(d<distance){distance=d;best=site;}
  }
  if(best) actions.plant(photoPoint(best.x,best.z));
}

// Subdivide fast strokes so a single input event cannot jump over the pond.
function advance(s,x,z){
  let dx=x-s.x, dz=z-s.z;
  const steps=Math.ceil(Math.hypot(dx,dz)/.32);
  for(let i=0;i<steps;i++){
    dx=(x-s.x)/(steps-i);
    dz=(z-s.z)/(steps-i);
    const length=Math.hypot(dx,dz);
    if(length>.32){dx*=.32/length;dz*=.32/length;}
    for(let j=0;j<blocks.length;j++){
      const b=blocks[j], rx=s.x-b.x, rz=s.z-b.z;
      if((rx+dx)**2+(rz+dz)**2>=b.r*b.r) continue;
      if((x-b.x)**2+(z-b.z)**2<=b.r*b.r) continue;
      const turn=rx*dz-rz*dx>=0?1:-1;
      const tangent=Math.min(length,.32)*turn/Math.max(.01,Math.hypot(rx,rz));
      dx=-rz*tangent;
      dz=rx*tangent;
      break;
    }
    slide(s,clamp(s.x+dx,-rig.limits[0],rig.limits[0]),clamp(s.z+dz,-rig.limits[1],rig.limits[1]));
  }
}

function lead(d,dt){
  const s=d.who;
  onGround(d.x+d.dx,d.y+d.dy,target);
  const ease=1-Math.exp(-dt/(s===girl?.04:s===saddle?.03:.035));
  const x=s.x+(target.x-s.x)*ease, z=s.z+(target.z-s.z)*ease;
  if(s===girl||s===saddle){
    const dx=(x-s.x)*Math.cos(view.yaw)-(z-s.z)*Math.sin(view.yaw);
    if(s===girl&&Math.abs(dx)>.01) s.face=Math.sign(dx);
    if(s===saddle) s.face+=(uni.side-s.face)*(1-Math.exp(-dt/.06));
    s.x=x;
    s.z=z;
  }else{
    advance(s,x,z);
    rig.pan(s,d.x,d.y,dt);
  }
}

function tick(now,dt){
  if(walking){
    const t=clamp((now-walking.start)/walking.ms,0,1);
    walking.path(friend,t*t*(3-2*t));
    if(t===1){
      walking=null;
      remember(friend);
    }
  }
  if(drag?.who?.held===true) lead(drag,dt);
  if(holdStart){
    const weed=drag.who;
    weed.held=clamp((now-holdStart)/800,0,1);
    if(weed.held===1){
      if(weed.kind==='earth'){
        holdStart=weed.held=0;
        releaseItem(weed);
        return;
      }
      weed.item.pulled=true;
      weed.mesh.visible=false;
      save(state);
      holdStart=0;
    }
  }
}

function drop(d,commit){
  const s=d.who;
  if(d.ghost){
    d.ghost.remove();
    if(commit) releaseItem(s,hit(d.x,d.y,s));
  }
  if(!s?.held||!s.pos) return;
  s.held=false;
  canvas.parentNode.parentNode.classList.remove('leading');
  if(s===girl||s===saddle){
    const x=uni.left+uni.w*.5, y=uni.top+uni.height*.36;
    const reach=Math.max(48,uni.height*(s===girl?.36:.29));
    const centerY=d.y+d.dy-s.height*(s===girl?.48:.215);
    const near=Math.min(Math.hypot(d.x-x,d.y-y),Math.hypot(d.x+d.dx-x,centerY-y))<reach;
    slide(s,s.x,s.z);
    if(commit&&near) mount(s);
  }
  if(s===uni) state.led=true;
  remember(s);
  actions.stop();
}

function cancel(){
  if(drag){
    if(holdStart) drag.who.held=0;
    drop(drag,false);
  }
  holdStart=pinch=0;
  drag=null;
  pointers.clear();
  lastTouch=performance.now();
}

function separation(){
  const [a,b]=pointers.values();
  return Math.hypot(a.x-b.x,a.y-b.y);
}

function down(e){
  if(!actions?.enabled()||e.button!==0) return;
  rig.stop();
  if(walking){walking=null;remember(friend);}
  const x=e.clientX,y=e.clientY;
  if(e.isTrusted) canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x,y});
  if(pointers.size>1){
    if(drag) drop(drag,false);
    if(holdStart) drag.who.held=0;
    holdStart=0;
    drag=null;
    pinch=separation();
    return;
  }
  const who=sites?null:hit(x,y);
  drag={x,y,who,part:part(who,x,y),moved:false,dx:0,dy:0};
  if(who?.pos){
    drag.dx=who.left+who.w/2-x;
    drag.dy=who.top+who.height-y;
  }
  if(who?.kind==='weed'||who?.kind==='earth') holdStart=performance.now();
}

function move(e){
  const p=pointers.get(e.pointerId);
  if(!p) return;
  const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
  if(drag&&!drag.moved&&Math.hypot(dx,dy)<9) return;
  p.x=x;
  p.y=y;
  if(pointers.size>1){
    const distance=separation();
    rig.adjust(0,0,pinch/Math.max(1,distance));
    pinch=distance;
  }else if(drag&&!sites){
    const s=drag.who;
    if(holdStart){holdStart=0;s.held=0;}
    if(!drag.moved&&s?.pos){
      take(s);
      s.held=true;
      s.hide=0;
      canvas.parentNode.parentNode.classList.add('leading');
    }
    drag.moved=true;
    drag.x=x;
    drag.y=y;
    if(s?.pos) lead(drag,.008);
    else if(movable(s)){
      if(!drag.ghost){
        const ghost=drag.ghost=new Image();
        ghost.src=s.mesh.material.map.image.src;
        ghost.className='sorting-ghost';
        document.body.append(ghost);
      }
      drag.ghost.style.transform='translate('+(x-43)+'px,'+(y-43)+'px)';
    }else rig.adjust(dx,dy);
  }
}

function release(e){
  if(!pointers.delete(e.pointerId)) return;
  if(pointers.size) return;
  const d=drag;
  if(e.type==='pointerup'&&d){
    if(sites) plant(e.clientX,e.clientY);
    else if(!d.moved) tap(d);
    else drop(d,true);
  }
  cancel();
}

function connect(node,stonesPath){
  canvas=node;
  path=stonesPath;
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointercancel',release);
  document.addEventListener('pointerdown',()=>{lastTouch=performance.now();},true);
}
