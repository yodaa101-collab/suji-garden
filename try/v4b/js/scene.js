import * as T from 'three';
import { mask } from './pick.js';
import { prepare, setup, live, water, light, places } from './magic.js';
import { items, cutouts, tree, scale, radius, landmarks } from './garden.js';
import { ANIMALS, puppet, animate } from './puppet.js';
import { element } from './ui.js';
import { rig } from './camera.js';
import { touch } from './touch.js';
import { groundPoint, clamp, freePoint } from './trails.js';
import { landscape, loadGarden, stones } from './landscape.js';

const world = document.querySelector('#world');
const app = document.querySelector('#app');
const plane = new T.PlaneGeometry(1,1).translate(0,.5,0);

const minHeight={tortoise:56,rabbit:66,weed:48,unicorn:133,pond:81,dial:74};
const {camera,view,sprites,blocks,reduced}=rig;
const scene = new T.Scene();
const home = element('button', '', 'home-view secondary');
const arc = element('div', '', 'sky-rainbow');
const materials = {};
const ratios = [1.5, 1.25, 1, 1];
const base=new T.Vector3(), top=new T.Vector3(), temp=new T.Vector3();
let slowFrames=0;
const matrix = new T.Matrix4();
let renderer, land, weedMaterial, rings, shadows, glow, rain, time;
let width, height, evening, paused, lost, handle, last, frames, started;
let quality = 0, progress = 0;

let atlas, dial, field, dt=.016, rainUntil=0;
let pixels, nextLight=0, targetLight=0, place=places.garden;
const turns=Array.from({length:360},(_,i)=>'translate(-50%,-50%) rotate('+i+'deg)');
const arrow=element('button','➜','round finder');
arrow.setAttribute('aria-label','Find your unicorn');

// Keep the entire photo and its alpha, tapering the lower leaves to a rooted tuft.
const tuft = new T.PlaneGeometry(1,1,12,16).translate(0,.5,0);
const vertices = tuft.attributes.position;
for(let i=0;i<vertices.count;i++){
  const y=vertices.getY(i);
  vertices.setX(i,vertices.getX(i)*(.12+.88*T.MathUtils.smoothstep(y,0,.51)));
}

function weedRings(){
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const held=new T.InstancedBufferAttribute(new Float32Array(6),1);
  geometry.setAttribute('held',held);
  const rings=new T.InstancedMesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`attribute float held; varying float progress; varying vec2 p;
      void main(){
        p=position.xz*2.; progress=held;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying float progress; varying vec2 p;
      void main(){
        float angle=atan(p.x,-p.y)*.159155+.5;
        float fill=step(angle,progress);
        float d=abs(length(p)-.86), edge=fwidth(d)*.65;
        float w=mix(.045,.115,fill);
        gl_FragColor=vec4(mix(vec3(.96,1.,.73),vec3(1.,.76,.09),fill),
          (.82+.18*fill)*(1.-smoothstep(w-edge,w+edge,d)));
      }`
  }),held.count);
  rings.frustumCulled=false;
  rings.renderOrder=-1;
  return rings;
}

function radial(colors){
  const canvas=element('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'), fill=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [stop,color] of colors) fill.addColorStop(stop,color);
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,128,128);
  return ctx;
}

function sparkleMap(){
  const ctx=radial([[0,'#fffbc0'],[.35,'#ffd56977'],[1,'#ffcb5a00']]);
  ctx.fillStyle='#fffde2';
  for(const [x,y,r] of [[64,64,30],[93,39,13],[34,76,10]]){
    ctx.beginPath();
    ctx.moveTo(x,y-r);
    ctx.quadraticCurveTo(x,y,x+r*.7,y);
    ctx.quadraticCurveTo(x,y,x,y+r);
    ctx.quadraticCurveTo(x,y,x-r*.7,y);
    ctx.quadraticCurveTo(x,y,x,y-r);
    ctx.fill();
  }
  return new T.CanvasTexture(ctx.canvas);
}

function rainCloud(){
  const geometry=new T.BufferGeometry(), drops=new Float32Array(1800*6);
  for(let i=0;i<drops.length;i+=6){
    drops[i]=drops[i+3]=Math.random()*12-6;
    drops[i+1]=drops[i+4]=Math.random()*13;
    drops[i+2]=drops[i+5]=Math.random()*12-6;
  }
  geometry.setAttribute('position',new T.BufferAttribute(drops,3));
  const time={value:0};
  const rain=new T.LineSegments(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time},
    vertexShader:`uniform float time;
      void main(){vec3 p=position;p.y=mod(p.y-time*7.,13.);
      if(gl_VertexID%2==0){p.y+=.32;p.x+=.055;}
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:'void main(){gl_FragColor=vec4(.84,.95,1.,.84);}'
  }));
  return {rain,time};
}

export async function createGarden(fail,state,actions) {
  const canvas=element('canvas');
  const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!context) throw Error('WebGL 2 unavailable');
  renderer=new T.WebGLRenderer({canvas,context});

  atlas=await new T.TextureLoader().loadAsync('./assets/puppets.webp');
  atlas.colorSpace=T.SRGBColorSpace;
  mask(atlas);
  const stills=new Set([...Object.keys(items).filter(k=>!ANIMALS[k]),...cutouts]);
  const assets=await loadGarden(stills,document.querySelector('#loading progress'));
  land=landscape(scene,assets);
  for(const key of stills){
    materials[key]=new T.MeshBasicMaterial({map:assets.maps[key],alphaTest:.28,side:T.DoubleSide});
  }
  const stars=new T.SpriteMaterial({map:sparkleMap(),blending:T.AdditiveBlending,depthWrite:false});
  prepare(scene,materials,land,()=>new T.Sprite(stars.clone()));
  weedMaterial=new T.MeshBasicMaterial({map:assets.maps.weed,transparent:true,alphaTest:.025});
  weedMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor *= texture2D(map,vMapUv,-.85);');
  };
  rings=weedRings();
  const shadow=radial([[0,'#080c03fa'],[.55,'#11180699'],[1,'#1b221000']]);
  const shadowMaterial=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadow.canvas),transparent:true,depthWrite:false});
  shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),shadowMaterial,256);
  shadows.frustumCulled=false;
  shadows.renderOrder=-2;

  dial=sundial(assets.maps.grassy_cobblestone_diff);
  glow=new T.Sprite(stars);
  field=new T.InstancedMesh(new T.PlaneGeometry(.5,.5).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xe6ff91,transparent:true,opacity:.34,depthWrite:false}),1700);
  field.frustumCulled=false;
  field.renderOrder=-3;
  ({rain,time}=rainCloud());
  scene.add(rings,glow,rain,shadows,field);
  for(const map of Object.values(assets.maps)) renderer.initTexture(map);
  scene.traverse(obj=>{if(obj.material?.map) renderer.initTexture(obj.material.map);});
  await renderer.compileAsync(scene,camera);
  connect(canvas,fail);
  render(state,actions);
  // Let the real puppet buffers and shaders complete their first draws under the loading screen.
  let ready=0, previous=performance.now();
  for(let i=0;i<36&&ready<10&&!document.hidden;i++){
    const t=await new Promise(requestAnimationFrame);
    ready=t-previous<25?ready+1:0;
    previous=t;
    draw(t);
  }
  return { render,waterGarden,planting,night(on){
    evening=on;
    nextLight=0;
    arc.classList.toggle('visible',on);
  },get quality(){return quality;} };
}

function connect(canvas,fail){
  home.innerHTML='<svg viewBox="0 0 44 40" aria-hidden="true"><path d="M3 19L22 3l19 16M9 15v21h10V24h7v12h9V15"/></svg>Home';
  home.type='button';
  viewButton(arrow,()=>rig.find(touch.unicorn));
  viewButton(home,()=>rig.home());
  canvas.className='garden-canvas';
  canvas.setAttribute('aria-label','Your garden. Tap to walk, drag to look around, pinch to zoom.');
  world.append(canvas,arc,home,arrow);
  app.classList.add('garden3d');
  resize();
  touch.connect(canvas, land.path);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    touch.cancel();
    wake();
  });
  recoverContext(canvas, fail);
}

// A touch finishing just after an orbit can lose its synthetic click on tablets.
function viewButton(node,action){
  node.onpointerup=e=>{if(e.isPrimary&&e.button===0) action();};
  node.onclick=e=>{if(!e.detail) action();};
}

function sundial(map){
  const group=new T.Group();
  const stone=new T.MeshStandardMaterial({map,color:0xe6d5af});
  const brass=new T.MeshStandardMaterial({color:0xad782e,metalness:.25});
  function add(geometry,y,material=stone){
    const part=new T.Mesh(geometry,material);
    part.position.y=y;
    group.add(part);
    return part;
  }
  add(new T.CylinderGeometry(.55,.74,.24,12),.12);
  add(new T.CylinderGeometry(.36,.46,1.06,12),.75);
  add(new T.CylinderGeometry(.89,.48,.3,24),1.4);
  add(new T.CylinderGeometry(.84,.89,.09,24),1.595,brass);
  add(new T.CylinderGeometry(.73,.73,.04,24),1.66);
  add(new T.ConeGeometry(.22,.75,3),2.05,brass).rotation.z=.39;
  for(let i=0;i<12;i++){
    const tick=add(new T.BoxGeometry(.05,.05,.17),1.69,brass);
    tick.rotation.y=i*Math.PI/6;
    tick.translateZ(.59);
  }
  return group;
}

function recoverContext(canvas, fail) {
  let timeout;
  canvas.addEventListener('webglcontextlost', event => {
    // Opt in to browser restoration. Three rebuilds its GPU resources before our redraw.
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(handle);
    timeout = setTimeout(fail, 10000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timeout);
    lost = false;
    try { resize(); wake(); } catch { fail(); }
  });
}

function pixelRatio(){
  // Limit fill cost on the largest tablets before the adaptive quality check runs.
  return Math.min(ratios[quality], devicePixelRatio, Math.sqrt(2200000/(width*height)));
}

function resize() {
  width = world.clientWidth;
  height = world.clientHeight;
  if (!width || !height || lost) return;
  pixels=Array.from({length:Math.max(width,height)+1},(_,i)=>i+'px');
  rig.resize(width, height);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(width, height, false);
  if (paused) draw(performance.now());
}

function paint(source,hue){
  const mat=source.clone();
  const tint=new T.Color().setHSL(hue/360,.85,.59,T.SRGBColorSpace);
  mat.onBeforeCompile=shader=>{
    shader.uniforms.petals={value:tint};
    shader.fragmentShader='uniform vec3 petals;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 c=diffuseColor.rgb;
      float peak=max(c.r,max(c.g,c.b));
      float leaf=step(max(c.r,c.b)*1.14,c.g);
      float edge=smoothstep(.28,.92,vMapUv.y);
      vec3 bloom=mix(petals,vec3(1.),.48*edge*edge);
      diffuseColor.rgb=mix(bloom*(.17+1.25*peak),c,leaf);
    `);
  };
  return mat;
}

const recycled={};
function sprite(item,kind=item.kind){
  const actor=ANIMALS[kind], type=items[kind], saved=groundPoint(item);
  const point=actor&&place.rocks?freePoint(saved,blocks):saved;
  const h=tree(kind)?4.5:kind==='unicorn'?3.9:kind==='pond'?2.4:kind==='tortoise'?1.04:
    kind==='weed'?.54:type?.plant?2.25:kind==='dial'?2.45:1.85;
  const s={...point,kind,item,due:0,opened:0,h:h*(type?.plant?scale(item.growth):1),sway:!!type?.plant,
    min:minHeight[kind]||(type?.plant?(tree(kind)?87:73)*scale(item.growth):73),realHeight:h,left:0,top:0,w:0,height:0,depth:0};
  if(actor){
    puppet(s,atlas,recycled[kind]?.pop());
    s.mesh.material.color.setRGB(1,1-.18*progress,1-.32*progress);
    s.aspect=actor.width/actor.ground;
  }else if(kind==='dial'){
    s.mesh=dial;
    s.aspect=.78;
  }else{
    const photo=type?.fruit&&item.growth<8?(kind==='strawberry'?'weed':'tree'):kind;
    const mat=item.hue!=null?paint(materials[photo],item.hue):kind==='weed'?weedMaterial:materials[photo];
    s.mesh=new T.Mesh(kind==='weed'?tuft:plane,mat);
    s.aspect=mat.map.image.width/mat.map.image.height;
  }
  s.mesh.rotation.order='YXZ';
  scene.add(s.mesh);
  sprites.push(s);
  return s;
}

function hoofShadows(s,angle){
  for(let i=0;i<s.legs.length&&shadows.count<256;i++){
    const l=s.legs[i], x=(l.fetlock[0]+l.dx+22-440)*s.mesh.scale.x/925;
    const w=182*(1-l.lift/130)*s.realHeight/925;
    matrix.makeScale(w,1,w*.72).setPosition(s.x+Math.cos(angle)*x,.05,s.z-Math.sin(angle)*x);
    shadows.setMatrixAt(shadows.count++,matrix);
  }
}

// Weeds are temporary. Find the closest clear patch for each hold ring in
// the overview, without moving a planted item or changing its saved position.
function spaceWeed(s,index){
  let best=Infinity, point;
  for(let x=-12;x<=12;x+=.6) for(let z=-7.5;z<8;z+=.6){
    let cost=(x-s.x)**2+(z-s.z)**2;
    if(cost>=best) continue;
    const {x:cx,y}=rig.project(x,z), cy=y-32;
    if(cx<60||cx>width-60||cy<140||cy>height-132) continue;
    let clear=true;
    for(let i=0;i<index&&clear;i++){
      const b=sprites[i];
      if(b.on||b.kind==="rider"||!b.mesh.visible) continue;
      const dx=Math.abs(cx-b.left-b.w*.5),dy=Math.abs(cy-b.top-b.height*.5);
      if(b.kind==='weed') {
        if(dx<108 && dy<108) clear=false;
      } else {
        const overlapX=56+b.w*.5-dx, overlapY=56+b.height*.5-dy;
        if(overlapX>0 && overlapY>0) cost+=1000+overlapX*overlapY;
      }
    }
    for(let i=0;i<land.path.count&&clear;i++) {
      if((x-stones[i].x)**2+(z-stones[i].z)**2<1.7) clear=false;
    }
    if(clear&&cost<best){
      best=cost;
      point={x,z};
    }
  }
  if(point) Object.assign(s,point);
}

function billboard(s,t,index){
  const mesh=s.mesh;
  if(!mesh.visible&&!s.pos) return;
  if(s.kind==='weed'&&s.fresh){
    spaceWeed(s,index);
    s.fresh=false;
  }
  let x=s.x,z=s.z,y=.03;
  if(s.host){
    const parent=s.host, pond=parent.kind==='pond';
    const offset=pond?(s.kind==='duck'?-.94:.94):.22;
    const angle=parent.mesh.rotation.y;
    x=s.x=parent.x+Math.cos(angle)*offset+Math.sin(angle)*.2;
    z=s.z=parent.z-Math.sin(angle)*offset+Math.cos(angle)*.2;
    y=parent.realHeight*(pond ? .22 : .73);
  }
  const angle=Math.atan2(camera.position.x-x,camera.position.z-z);
  s.angle=angle;
  mesh.rotation.y=angle;
  mesh.rotation.z=!s.pos&&s.sway&&!reduced.matches ? .019*Math.sin(t*.0014+index*2.7):0;
  mesh.position.set(x,y,z);
  base.copy(mesh.position).project(camera);
  top.set(x,y+1,z).project(camera);
  const px=Math.max(1,(top.y-base.y)*height*.5);
  const cap=T.MathUtils.lerp(s.h*1.28,8,clamp((view.distance-14)/14,0,1));
  // At a distance retain the minimum readable height independently of the hit box.
  let size=s.realHeight=Math.max(s.h,Math.min(s.min/px,s.kind==='weed'?8:cap));

  if(s.pos){
    if(!ANIMALS[s.kind].pose) size=s.realHeight=s.uni.realHeight*ANIMALS[s.kind].ground/925;
    animate(s,t*.001,dt,view);
    if(s.on||s.kind==='rider') return;
  }else if(s.kind==='dial') mesh.scale.setScalar(size/2.45);
  else mesh.scale.set(size*s.aspect,size,1);
  if(s.kind==='weed'||s.kind==='earth'&&s.held){
    const diameter=size*1.48;
    matrix.makeScale(diameter,1,diameter).setPosition(x,.048,z);
    rings.geometry.attributes.held.setX(rings.count,s.held||0);
    rings.setMatrixAt(rings.count++,matrix);
  }
  top.set(x,y+size,z).project(camera);
  s.height=(top.y-base.y)*height*.5;
  s.depth=base.z;
  temp.set(x+Math.cos(angle)*size*s.aspect*.5,y,z-Math.sin(angle)*size*s.aspect*.5).project(camera);
  s.w=Math.abs(temp.x-base.x)*width;
  s.left=(base.x+1)*width*.5-s.w*.5;
  s.top=(1-top.y)*height*.5;
  if(s.kind==='unicorn') hoofShadows(s,angle);
  if(!s.host && shadows.count<256){
    const a=size*s.aspect*(s.kind==='tortoise'?.9:s.kind==='girl'?1.15:1);
    matrix.makeScale(a*1.5,1,a*(s.pos?.91:.51)).setPosition(x,.057,z);
    shadows.setMatrixAt(shadows.count++,matrix);
  }
}

function hints(t){
  const u=touch.unicorn;
  glow.visible=false;
  const enabled=u&&app.dataset.screen==='garden'&&!field.visible&&!evening;
  const outside=enabled&&(u.left+u.w/2<0||u.left+u.w/2>width||u.top+u.height/2<0||
    u.top+u.height/2>height||u.depth>1||u.depth< -1);
  const show=outside&&!touch.leading;
  if(arrow.hidden===!!show) arrow.hidden=!show;
  if(!enabled||touch.leading&&!u.saddle.held) return;
  const cx=u.left+u.w/2, cy=u.top+u.height/2;
  if(show){
    const dx=(cx-width/2)*(u.depth>1?-1:1),dy=(cy-height/2)*(u.depth>1?-1:1);
    const k=Math.min((width/2-52)/Math.abs(dx),(height/2-52)/Math.abs(dy));
    const left=clamp(width/2+dx*k,62,width-62);
    const edge=left<204||left>width-228||Math.abs(left-width/2)<176;
    const top=clamp(height/2+dy*k,edge?138:60,height-(edge?173:60));
    arrow.style.left=pixels[Math.round(left)];
    arrow.style.top=pixels[Math.round(top)];
    arrow.style.transform=turns[(360+Math.round(Math.atan2(dy,dx)*180/Math.PI))%360];
  }
  const {girl:a,saddle}=u;
  const focus=saddle.settle||saddle.held||saddle.new&&!saddle.on?saddle:a.settle?a:null;
  if(focus||touch.idle>15000&&!touch.active){
    let near=u, best=Infinity;
    for(let i=0;i<sprites.length;i++){
      const s=sprites[i];
      if(s.on||s.kind==='rider'||!s.mesh.visible||s.depth>1) continue;
      const d=(s.left+s.w/2-width/2)**2+(s.top+s.height/2-height/2)**2;
      if(d<best){best=d;near=s;}
    }
    const spot=focus?(focus.on||focus.held?u:focus):near;
    const rise=focus&&spot===u?(focus===a?.84:.6):.44;
    glow.position.set(spot.x,spot.realHeight*rise,spot.z);
    glow.renderOrder=5;
    glow.scale.setScalar(spot.realHeight*(focus&&!saddle.new?1.3:.7));
    glow.material.opacity=focus&&!focus.new?Math.max(.32,focus.settle):.45+.22*Math.sin(t*.003);
    glow.visible=true;
  }
  saddle.settle=Math.max(0,saddle.settle-dt*1.3);
  a.settle=Math.max(0,a.settle-dt*1.3);
}

function draw(t){
  if (rig.dirty) rig.updateCamera(land, scene);
  shadows.count=rings.count=0;
  if(place.rocks) for(const {x,z} of place.rocks){
    shadows.setMatrixAt(shadows.count++,matrix.makeScale(2.55,1,1.86).setPosition(x,.046,z));
  }
  for(let i=0;i<sprites.length;i++) billboard(sprites[i],t,i);
  shadows.instanceMatrix.needsUpdate=true;
  rings.visible=rings.count>0;
  if(rings.visible) rings.instanceMatrix.needsUpdate=rings.geometry.attributes.held.needsUpdate=true;
  land.wind.value=reduced.matches?0:t*.0017;
  time.value=t*.001;
  rain.visible=!app.dataset.screen||t<rainUntil;
  if(touch.unicorn) live(t,touch,t<rainUntil);
  hints(t);
  renderer.render(scene,camera);
}

function measure(t, dt) {
  if (quality === ratios.length - 1) return;
  if (!started) started=t;
  if (dt>0) frames++;
  if (dt>30) slowFrames++;
  if (t-started<3000) return;
  const slow=slowFrames>frames/2;
  slowFrames=frames=started=0;
  if (!slow) return;
  quality++;
  if (quality === ratios.length - 1) land.grass.count /= 2;
  else renderer.setPixelRatio(pixelRatio());
}

function run(t){
  handle=0;
  if(lost||document.hidden||paused) return;
  const elapsed=last?t-last:0;
  last=t;
  dt=clamp(elapsed*.001,.001,.05);
  measure(t,elapsed);
  rig.follow(t);
  touch.tick(t,dt);
  if(t>=nextLight){
    targetLight=light(evening);
    nextLight=t+1200;
  }
  const next=progress+clamp(targetLight-progress,-elapsed/2300,elapsed/2300);
  if(next!==progress){
    progress=land.golden.value=next;
    land.sun.color.setRGB(1,.9-.29*next,.72-.43*next);
    land.sun.position.y=17-6*next;
    land.fill.intensity=(2.05-.12*next)*place.light;
    scene.fog.color.setRGB(.65+.25*next,.78-.18*next,.69-.28*next);
    for(const s of sprites) if(s.pos) s.mesh.material.color.setRGB(1,1-.18*next,1-.32*next);
  }
  draw(t);
  handle=requestAnimationFrame(run);
}

function wake(){
  cancelAnimationFrame(handle);
  last=slowFrames=frames=started=0;
  if(!document.hidden&&!paused&&!lost) handle=requestAnimationFrame(run);
}

function waterGarden(u){
  water(u);
  rain.position.set(u.x,0,u.z);
  rainUntil=performance.now()+2600;
  for(const s of sprites){
    const item=s.item;
    if(!items[s.kind]?.plant||Math.hypot(s.x-u.x,s.z-u.z)>5.5) continue;
    const old=scale(item.growth);
    item.growth=Math.min(10,item.growth+1);
    s.h*=scale(item.growth)/old;
    s.min*=scale(item.growth)/old;
    if(items[s.kind].fruit&&item.growth===8){
      s.mesh.material=materials[s.kind];
      const image=materials[s.kind].map.image;
      s.aspect=image.width/image.height;
    }
  }
}

function planting(){
  field.count=0;
  for(const {x,z} of touch.plantSites()) field.setMatrixAt(field.count++,matrix.makeTranslation(x,.075,z));
  field.instanceMatrix.needsUpdate=true;
  field.visible=true;
}

function render(state,options){
  const phase=app.dataset.screen, {glade}=options;
  place=glade?places.glade:places.garden;
  land.fill.intensity=(2.05-.12*progress)*place.light;
  nextLight=rainUntil=0;
  paused=phase!=='garden'&&phase!=='start';
  home.hidden=phase!=='garden';
  rig.stop();
  field.visible=false;
  for(const s of sprites){
    scene.remove(s.mesh);
    if(s.item.hue!=null) s.petals.dispose();
    if(s.pos) (recycled[s.kind]??=[]).push(s);
  }
  sprites.length=blocks.length=0;
  blocks.push(...(glade?place.rocks:landmarks));
  land.beds.count=0;
  const data=glade?state.glade:state;
  for(const item of data.items){
    const s=sprite(item);
    if(!item.host&&!s.pos) blocks.push({x:s.x,z:s.z,r:radius(s.kind)});
    if(items[s.kind].plant&&!item.host&&land.beds.count<128){
      matrix.makeScale(tree(s.kind)?1.65:1.18,1,1.04).setPosition(s.x,.018,s.z);
      land.beds.setMatrixAt(land.beds.count++,matrix);
    }
  }
  for(const s of sprites) if(s.item.host) s.host=sprites.find(b=>b.item.id===s.item.host);
  land.beds.instanceMatrix.needsUpdate=true;
  land.path.count=Math.min(34,8+Math.floor(state.days/2)*2);
  if(!glade){
    const dial=sprite(state.dial,'dial');
    dial.mesh.children[3].material.emissive.set(state.session?.puzzle?0xffbd3e:0);
    blocks.push({x:dial.x,z:dial.z,r:radius('dial')});
  }
  sprite(data.friendAt,'tortoise');
  const saddle=sprite(data.saddle,'saddle');
  sprite(data.girl,'girl');
  sprite(data.girl,'rider');
  if(!glade) for(const weed of state.weeds) if(!weed.pulled) sprite(weed,'weed').fresh=true;
  setup(state,options,sprite);
  touch.reset(state,options);
  saddle.new=!state.usedSaddle&&!saddle.on;
  touch.unicorn.saddle=saddle;
  rig.dirty=true;
  if(!lost) draw(performance.now());
  wake();
}
