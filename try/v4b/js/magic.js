import * as T from 'three';
import { rig } from './camera.js';
import { items } from './garden.js';
import { clamp, freePoint, photoPoint, route } from './trails.js';
import { play } from './sound.js';
import { discover, open, unlocked } from './discoveries.js';
import { save } from './storage.js';

const {sprites,blocks,view}=rig;
const fruit={appleTree:'redApple',mangoTree:'goldMango',orangeTree:'orange',bananaPlant:'yellowBanana',strawberry:'berry'};
export const places={
  garden:{ground:0xe2ffdc,limits:[13,8],light:1,objects:[['gate',0,-8,5.3]]},
  glade:{rocks:[],ground:0xeaffcc,limits:[9,7],light:1.1,objects:[['gate',0,-7,4.7],['spring',-5,-2,3.7]]}
};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const find=kind=>sprites.find(s=>s.kind===kind);
const nearby=(s,r)=>sprites.filter(b=>open(b)&&dist(s,b)<r);
const now=()=>performance.now();
const magic={unfold,visit,fall,eat,dig,jump,rainbow,ring,flash,gateChange};
const event=e=>discover(e,magic);
let land,mats,gate,pond,spring,ivy,pulse,flashlight,horn,fruitDrop,spot,friend,u,group,hidden;
let fish,waves,flowers,lilies,flies,arc,blue,orange,walk,actions,actors,shade,leaves,dirt,seed;
let wander,lap,angle,nextWave,steps,shake,night,gateTime,pondTaps,tortoiseTaps;
const state=()=>magic.state;

export function prepare(scene,materials,ground,sparkle){
  mats=materials;
  land=ground;
  group=new T.Group();
  scene.add(group);
  function image(kind,width){
    const s=new T.Sprite(new T.SpriteMaterial({map:mats[kind]?.map??kind,depthWrite:false}));
    s.scale.setScalar(width);
    group.add(s);
    return s;
  }
  const many=(n,build)=>Array.from({length:n},(_,i)=>build(i));
  ivy=new T.Mesh(new T.PlaneGeometry(1,1,40,1),new T.MeshBasicMaterial({map:mats.ivy.map,alphaTest:.66,color:0xd9eac9}));
  group.add(ivy);
  [pulse,flashlight,horn]=many(3,sparkle);
  orange=image('butterfly',1.25);
  blue=image(blueMap(mats.butterfly.map),1.3);
  fish=many(4,()=>image('koi',.86));
  lilies=many(3,()=>image('lotus',1));
  const ring=new T.RingGeometry(.91,1,40);
  waves=many(5,()=>new T.Mesh(ring,new T.MeshBasicMaterial({color:0xe1fcff,transparent:true,depthWrite:false})));
  arc=image(rainArc(),1);
  flowers=many(26,i=>image(i%2?'marigold':'dahlia',.64));
  seed=image('silver',1.6);
  dirt=many(10,()=>image('earth',.34));
  leaves=many(11,()=>image('ivy',.48));
  const firefly=sparkle();
  flies=many(34,()=>new T.Sprite(firefly.material));
  group.add(pulse,flashlight,horn,...flies,...waves);
  shade=new T.Group();
  scene.add(shade);
  woodland(shade,ground.rock);
}

function blueMap(map){
  const c=document.createElement('canvas');
  c.width=map.image.width;
  c.height=map.image.height;
  const ctx=c.getContext('2d');
  ctx.filter='hue-rotate(185deg) saturate(1.7)';
  ctx.drawImage(map.image,0,0);
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function woodland(shade,rock){
  const geo=rock.geometry.clone(), pos=geo.attributes.position, colors=[];
  const height=geo.boundingBox.max.y;
  for(let i=0;i<pos.count;i++){
    const moss=T.MathUtils.smoothstep(pos.getY(i)/height+.09*Math.sin(34*pos.getX(i)),.35,.83);
    colors.push(1.18+.43*moss,1.24+2.32*moss,1.18-.45*moss);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mat=new T.MeshLambertMaterial({map:rock.material.map,vertexColors:true});
  const circle=new T.InstancedMesh(geo,mat,18), o=new T.Object3D();
  for(let i=0;i<circle.count;i++){
    const a=(i+.5)*Math.PI/9, size=(1.5+.24*Math.cos(i*4))/Math.max(height,geo.boundingBox.max.x*2);
    o.position.set(9.35*Math.sin(a),-.12,-7.65*Math.cos(a));
    o.rotation.y=a*3.4;
    o.scale.set(size,size*.83,size);
    o.updateMatrix();
    circle.setMatrixAt(i,o.matrix);
    places.glade.rocks.push({x:o.position.x,z:o.position.z,r:1.65});
  }
  shade.add(circle);
}

function rainArc(){
  const c=document.createElement('canvas');
  c.width=512;
  c.height=256;
  const ctx=c.getContext('2d'), g=ctx.createRadialGradient(256,256,156,256,256,245);
  ['#8652ff00','#9356df','#68bdff','#69efab','#fff97d','#ffa85e','#ff7171','#ff907000']
    .forEach((color,i)=>g.addColorStop(i/7,color));
  ctx.fillStyle=g;
  ctx.fillRect(0,0,512,256);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function setup(stateData,callbacks,sprite){
  actions=callbacks;
  magic.state=stateData;
  hidden=callbacks.glade;
  const place=places[hidden?'glade':'garden'];
  rig.limits=place.limits;
  land.grove.scale.set(...(hidden?[.78,1.3,.76]:[1,1,1]));
  land.ferns.scale.set(...(hidden?[.89,1.4,.96]:[1,1,1]));
  land.hedge.scale.set(1,hidden?1.45:1,hidden?.87:1);
  land.lawn.setAttribute('color',land.lighting[Number(hidden)]);
  land.turf.color.setHex(place.ground);
  land.path.visible=land.decor.visible=!hidden;
  land.misty=shade.visible=hidden;
  for(const [kind,x,z,h] of place.objects) Object.assign(sprite(photoPoint(x,z),kind),{h,min:108});
  [gate,pond,spring,friend,u]=['gate','pond','spring','tortoise','unicorn'].map(find);
  actors=sprites.filter(s=>s.kind==='unicorn'||s.kind==='rabbit'||s===friend);
  fruitDrop=sprite(stateData.fruit||photoPoint(0,0),stateData.fruit?.photo||'redApple');
  spot=sprite(stateData.spot||photoPoint(0,0),'earth');
  for(const s of [fruitDrop,spot]){
    Object.assign(s,{pick:.5,min:46,h:1.3});
    s.mesh.visible=!hidden&&!!(s===spot?stateData.spot:stateData.fruit);
  }
  for(const obj of group.children) obj.visible=false;
  for(const b of sprites) if(items[b.kind]?.flower){
    b.closed=b.kind==='moonflower'||b.item.closed===true||b.item.closed==null&&b.item.growth<2;
    b.petals=b.mesh.material;
    if(b.closed) b.mesh.material=mats.buds;
  }
  drape();
  gate.mesh.material=hidden||unlocked(stateData)?mats.open:mats.gate;
  gateTime=shake=steps=lap=nextWave=pondTaps=tortoiseTaps=0;
  walk=angle=night=null;
  wander=now()+10000+Math.random()*15000;
  land.feet.value.fill(100);
}

function drape(){
  const {position,uv}=ivy.geometry.attributes, n=Object.keys(state().book).length;
  ivy.visible=!hidden&&n<8;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i);
    const arch=1.014-.87*x*x-.99*x**4+.011*Math.sin(24*x);
    position.setY(i,arch-(1-uv.getY(i))*(.81-.08*n)*(1-1.25*x*x));
  }
  position.needsUpdate=true;
}

export function gateChange(){
  drape();
  gateTime=now();
  if(unlocked(state())&&gate.mesh.material!==mats.open){
    gate.mesh.material=mats.open;
    for(const leaf of leaves) leaf.visible=true;
    play('leaves',gate);
  }
}

function flash(s){
  Object.assign(flashlight,{at:s,end:now()+1700,visible:true});
}
function bloom(s){
  s.closed=s.item.closed=false;
  s.mesh.material=s.petals;
  s.opened=now();
  flash(s);
  event({at:s,bloom:s,flowers:nearby(s,5.6)});
  save(state());
}
function unfold(list){
  for(let i=0;i<list.length;i++) list[i].due=now()+i*440;
}
function visit(list,rare){
  Object.assign(rare?blue:orange,{visible:true,list,start:now()});
}
function flutter(b,t){
  if(!b.visible) return;
  const q=(t-b.start)/1700, i=Math.max(0,Math.floor(q)), f=q-i, n=b.list.length;
  const a=b.list[i%n], end=b.list[(i+1)%n], k=clamp((f-.27)*1.4,0,1);
  const lift=.47+Math.sin(Math.PI*k)*1.36;
  b.position.set(a.x+(end.x-a.x)*k+.32*Math.sin(t*.004),
    a.realHeight+(end.realHeight-a.realHeight)*k+lift,a.z+(end.z-a.z)*k+.28);
  b.scale.x=.4+Math.abs(Math.cos(t*.012))*.98;
  b.visible=q<Math.max(5,n*2);
}
function fall(tree){
  shake=tree;
  tree.shaken=now();
  const dest=freePoint({x:tree.x+(tree.x>10?-2.5:2.25),z:tree.z+3.6},blocks);
  const photo=fruit[tree.kind];
  state().fruit={...photoPoint(dest.x,dest.z),photo};
  Object.assign(fruitDrop,dest,{start:now(),tree,landed:false});
  fruitDrop.mesh.material=mats[photo];
  fruitDrop.mesh.visible=true;
  play('leaves',tree);
}
function eat(animal){
  fruitDrop.mesh.visible=false;
  delete state().fruit;
  flash(animal);
  animal.leap=animal.shake=1;
  const goal=freePoint({x:animal.x+(animal.x>0?2:-2),z:animal.z>2?animal.z-2:animal.z+3},blocks);
  stroll(animal,goal,1800,'food');
}
function dig(){
  delete state().spot;
  spot.mesh.visible=false;
  state().basket.push('moonflower');
  seed.start=now();
  seed.visible=true;
  flash(spot);
  play('leaves',spot);
}
function jump(){pond.jump=now();}
function rainbow(){arc.visible=true;arc.start=now();}
function ring(){
  for(let i=0;i<flowers.length;i++){
    const a=i*Math.PI*2/flowers.length;
    const f=Object.assign(flowers[i],{visible:true,start:now()+i*55});
    f.position.set(pond.x+3.54*Math.cos(a),.26,pond.z+3.54*Math.sin(a));
  }
}

function ripple(t,sound=true){
  if(!pond) return;
  const w=waves[steps++%waves.length];
  Object.assign(w,{start:t,visible:true,offset:Math.sin(steps*5)*.66});
  if(sound) play('splash',pond);
}
function pool(t,rain){
  const a=pond.angle, x=pond.x,z=pond.z, h=pond.realHeight;
  const q=(t-pond.jump)/2100, gather=q<1||pondTaps;
  if(rain&&t>nextWave){
    ripple(t,false);
    nextWave=t+240;
  }
  for(let i=0;i<fish.length;i++){
    const f=fish[i], phase=t*.001+i*1.67;
    const dx=(gather?.65:1.36)*Math.sin(phase), leap=i===0&&q<1?Math.sin(q*Math.PI):0;
    f.visible=true;
    f.material.opacity=.5+.5*leap;
    f.material.color.setScalar(.28+.72*leap);
    f.material.rotation=Math.cos(phase)*.53;
    f.scale.x=Math.sign(Math.cos(phase))*(.78+leap);
    f.scale.y=.53+leap;
    f.position.set(x+Math.cos(a)*dx+Math.sin(a)*.22,h*(.42+.08*Math.cos(phase))+leap*2.8,
      z-Math.sin(a)*dx+Math.cos(a)*.22);
  }
  for(const w of waves) if(w.visible){
    const r=clamp((t-w.start)/980,0,1);
    w.visible=r<1;
    w.rotation.y=a;
    w.position.set(x+Math.cos(a)*w.offset+Math.sin(a)*.28,h*.48,z-Math.sin(a)*w.offset+Math.cos(a)*.28);
    w.scale.set(1.6*r,.49*r,1);
    w.material.opacity=(1-r)*.92;
  }
  if(arc.visible){
    const k=clamp((t-arc.start)/800,0,1);
    arc.scale.set(8*k,4*k,1);
    arc.position.set(x,h*.62+2*k,z);
    arc.material.opacity=.78*clamp((arc.start+8000-t)/1600,0,1);
    arc.visible=arc.material.opacity>0;
    for(let i=0;i<3;i++){
      const l=lilies[i], dx=(i-1)*1.3;
      l.visible=true;
      l.scale.setScalar(k);
      l.position.set(x+Math.cos(a)*dx+Math.sin(a)*.42,h*(.29+.13*(i%2)),z-Math.sin(a)*dx+Math.cos(a)*.42);
    }
  }
  for(const f of flowers) if(f.visible) f.scale.setScalar(.72*clamp((t-f.start)/470,0,1));
}

export function tap(s){
  if(s===gate){
    if(hidden||unlocked(state())) actions.travel();
    else {gateChange();play('leaves',gate);}
  }else if(s===pond){
    ripple(now());
    event({tap:s,knocks:++pondTaps});
    if(pondTaps===3) pondTaps=0;
  }else if(s===friend&&!hidden){
    if(s.seeking){
      s.seeking=false;
      s.hide=0;
      walk=null;
      event({at:s,found:s});
    }else if(++tortoiseTaps===3){
      tortoiseTaps=0;
      const plant=nearest(s);
      if(plant){
        s.seeking=true;
        stroll(s,{x:plant.x+1.1,z:plant.z-.52},1400,'seek');
      }
    }
  }else if(s===spring){if(dist(u,spring)<3) drink();else play('splash',s);}
  else if(open(s)) event({at:s,bloom:s,flowers:nearby(s,5.6)});
  else if(s===spot) flash(spot);
  else if(!items[s.kind]?.fruit) return false;
  else event({tap:s});
  return true;
}
export function water(s){
  play('rain',s);
  if(!pond) return;
  const wet=sprites.filter(b=>b.closed&&b.kind!=='moonflower'&&dist(s,b)<5.5);
  const rainAtPond=dist(s,pond)<5.6;
  if(rainAtPond) ripple(now());
  event({at:s,wet,rainAtPond});
  if(!wet.length){
    const list=nearby(s,5.5);
    event({at:s,flowers:list,bloom:list.find(b=>b.item.hue!=null)});
  }
  const rabbit=find('rabbit'), plant=rabbit&&nearest(rabbit);
  if(plant&&(!walk||walk.type==='wander')){
    rabbit.home??={x:rabbit.x,z:rabbit.z};
    stroll(rabbit,{x:plant.x+.36,z:plant.z-.5},1080,'shelter');
  }
}
export function movable(s){return !!s&&(s===fruitDrop||open(s));}
export function releaseItem(s,to){
  if(s===spot) event({at:s,dig:true});
  else event({from:s,to,fruit:fruitDrop});
}
function nearest(s){
  let best;
  for(const b of sprites) if(items[b.kind]?.plant&&(!best||dist(s,b)<dist(s,best))) best=b;
  return best;
}
function stroll(s,goal,ms,type){
  walk={s,ms,type,start:now(),last:now(),path:route(s,goal,type==='seek'||type==='shelter'||type==='return'?[]:blocks)};
}
export function take(s){
  if(walk?.s===s) walk=null;
  if(s){
    Object.assign(s,{seeking:false,shelter:false,home:null});
    s.mesh.material.opacity=1;
  }
}
function move(t,touch,rain){
  if(touch.active||!actions.enabled()){
    if(walk) walk.start+=Math.max(0,t-walk.last);
    if(walk) walk.last=t;
    return;
  }
  if(walk){
    const {s,type,start,ms}=walk, k=clamp((t-start)/ms,0,1);
    walk.last=t;
    walk.path(s,k*k*(3-2*k));
    if(k<1) return;
    walk=null;
    if(type==='food'){
      const p=freePoint({x:s.x+(s.x>0?-2.6:2.6),z:s.z+1.9},blocks);
      Object.assign(spot,p);
      spot.mesh.visible=true;
      state().spot=photoPoint(p.x,p.z);
      s.side=Math.sign(p.x-s.x);
      flash(spot);
    }
    if(type==='shelter') s.shelter=true;
    if(type==='return') s.home=null;
    if(type==='seek') s.hide=600;
    if(type!=='seek'&&type!=='shelter'){
      Object.assign(s.item,photoPoint(s.x,s.z));
      save(state());
    }
  }else if(t>wander&&!rain){
    wander=t+10000+Math.random()*15000;
    const s=actors[Math.floor(Math.random()*actors.length)];
    if(s.seeking||s===u&&state().riding) return;
    const a=s===u?Math.atan2(view.z-s.z,view.x-s.x):Math.random()*Math.PI*2;
    const goal=freePoint({x:s.x+2.1*Math.cos(a),z:s.z+2.1*Math.sin(a)},blocks);
    if(dist(goal,u)>2.4||s===u) stroll(s,goal,3300,'wander');
  }
}

function drink(){
  if(u.drink>now()) return;
  u.drink=now()+3600;
  play('splash',spring);
}
function travel(s){
  if(dist(s,gate)<1.5&&(hidden||unlocked(state()))){
    actions.travel();
    return true;
  }
  if(s!==u) return;
  if(spring&&dist(u,spring)<2.65) drink();
  if(!pond||!state().riding||dist(u,pond)>7){
    lap=0;
    angle=null;
    return;
  }
  const a=Math.atan2(u.z-pond.z,u.x-pond.x);
  if(angle!=null) lap+=Math.atan2(Math.sin(a-angle),Math.cos(a-angle));
  angle=a;
  if(Math.abs(lap)>6.05){
    event({lap:true,at:pond});
    lap=0;
  }
}

function treeAndSeed(t){
  if(shake){
    const elapsed=t-shake.shaken;
    shake.mesh.rotation.z+=.086*Math.sin(elapsed*.033)*clamp(1-elapsed/820,0,1);
    if(elapsed>820) shake=null;
  }
  if(fruitDrop.mesh.visible&&fruitDrop.tree){
    const k=clamp((t-fruitDrop.start)/940,0,1), tree=fruitDrop.tree;
    const p=fruitDrop.mesh.position, f=clamp(k*2,0,1);
    p.x+=(tree.x-p.x)*(1-k);
    p.z+=(tree.z-p.z)*(1-k);
    p.y+=tree.realHeight*.59*(1-f*f)+.28*Math.abs(Math.sin(k*Math.PI*4))*(1-k);
    const spin=k*Math.PI*2;
    p.y+=fruitDrop.realHeight*.5*(1-Math.cos(spin));
    p.x+=fruitDrop.realHeight*.5*Math.sin(spin);
    fruitDrop.mesh.rotation.z=spin;
    if(f===1&&!fruitDrop.landed){fruitDrop.landed=true;play('drop',fruitDrop);}
  }
  if(!seed.visible) return;
  const k=clamp((t-seed.start)/2200,0,1);
  seed.position.set(spot.x,1+Math.sin(k*Math.PI),spot.z);
  seed.scale.setScalar(1.6*Math.min(1,(1-k)*4));
  seed.visible=k<1;
  for(let i=0;i<dirt.length;i++){
    const d=dirt[i], r=k*5;
    d.visible=k<.46;
    d.position.set(spot.x+r*Math.sin(i*4),.2+r*(2.4-r),spot.z+r*Math.cos(i*4));
  }
}

function entrance(t){
  const age=t-gateTime, size=gate.realHeight;
  ivy.position.copy(gate.mesh.position);
  ivy.rotation.copy(gate.mesh.rotation);
  ivy.translateZ(.09);
  ivy.rotation.z=age<800?.046*Math.sin(age*.028):0;
  ivy.scale.set(size*.93,size,1);
  pulse.visible=ivy.visible;
  pulse.position.copy(gate.mesh.position);
  pulse.position.y=size*.46;
  pulse.material.depthTest=false;
  pulse.renderOrder=2;
  pulse.scale.setScalar(size*(age<1100?1.33:.63));
  pulse.material.opacity=.42+.18*Math.sin(t*.004);
  for(let i=0;i<leaves.length;i++){
    const l=leaves[i];
    if(!l.visible) continue;
    l.position.set(gate.x+Math.cos(i*5)*2,size*(1-age/1250)+.23*Math.sin(i),gate.z+.5);
    l.material.rotation=i+age*.004;
    l.visible=age<1300;
  }
  if(flashlight.visible){
    const s=flashlight.at;
    flashlight.position.set(s.x,s.realHeight*.7,s.z+.3);
    flashlight.scale.setScalar(3);
    flashlight.material.opacity=clamp((flashlight.end-t)/1450,0,1);
    flashlight.visible=t<flashlight.end;
  }
}

function glade(t){
  for(let i=0;i<flies.length;i++){
    const f=flies[i], a=t*.0007+i*3;
    f.visible=true;
    f.position.set(11*Math.cos(i*2)+Math.sin(a),1.9+Math.sin(a*.7),6*Math.sin(i*7)+Math.cos(a));
    f.scale.setScalar(.28+.15*Math.cos(a*3));
  }
  horn.visible=t<u.drink;
  if(!horn.visible) return;
  const dx=u.mesh.scale.x*.54;
  horn.position.set(u.x+Math.cos(u.angle)*dx,u.realHeight*(.98-u.head*.45),u.z-Math.sin(u.angle)*dx);
  horn.scale.setScalar(1.55+.25*Math.cos(t*.006));
  horn.material.opacity=.7;
  horn.material.depthTest=false;
}

export function light(evening){
  const hour=new Date().getHours(), dusk=evening||hour>=18||hour<6;
  if(night!==dusk){
    night=dusk;
    actions.daylight(dusk);
    for(const s of sprites) if(s.kind==='moonflower'){
      s.closed=!night;
      s.mesh.material=night?s.petals:mats.buds;
      if(night&&actions.inGarden()) event({at:s,moon:s});
    }
  }
  return dusk?1:hour<10?.34:0;
}
export function live(t,touch,rain){
  move(t,touch,rain);
  for(let i=0;i<actors.length;i++){
    const s=actors[i];
    land.feet.value[2*i]=s.x;
    land.feet.value[2*i+1]=s.z;
    if(s.held&&travel(s)) return;
    if(s.shelter&&!rain){
      s.shelter=false;
      if(!walk) stroll(s,s.home,1350,'return');
    }
    s.mesh.material.opacity=s.shelter?.28:1;
    if(s===u&&s.go>.2&&s.beat!==Math.floor(s.phase*4)){
      s.beat=Math.floor(s.phase*4);
      const wet=pond&&dist(pond,u)<3.55;
      if(wet) ripple(t);
      else play(hidden?'stone':'hoof',s);
    }
  }
  for(const s of sprites){
    if(s.due&&t>=s.due){s.due=0;bloom(s);}
    if(s.opened&&t<s.opened+520) s.mesh.scale.multiplyScalar(.38+.62*(t-s.opened)/520);
    if(s.kind==='moonflower'&&night) s.mesh.material.color.setScalar(1.35+.3*Math.sin(t*.003));
  }
  entrance(t);
  if(hidden) return glade(t);
  flutter(orange,t);
  flutter(blue,t);
  pool(t,rain&&dist(pond,u)<5.6);
  treeAndSeed(t);
}
