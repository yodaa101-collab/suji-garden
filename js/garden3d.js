import * as T from 'three';
import { items, hold, freeFlowers, placement, bloom } from './garden.js';
import { say } from './voice.js';
import { landscape, loadGarden, stones } from './landscape.js';
import { groundPoint, photoPoint, freePoint, route, clamp } from './trails.js';

const world = document.querySelector('#world');
const app = document.querySelector('#app');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = T.MathUtils.lerp;
const plane = new T.PlaneGeometry(1,1).translate(0,.5,0);
const up = new T.Vector3(0,1,0);
const ground = new T.Plane(up,0);
const landmarks = [{x:6.9,z:-9,r:2},{x:-11,z:-8.6,r:1.1}];
const minHeight = { tortoise:50, weed:57, unicorn:121, pond:81 };
const tree = kind => kind==='tree' || kind.endsWith('Tree') || kind==='bananaPlant';

// Keep the entire photo and its alpha, tapering the lower leaves to a rooted tuft.
const tuft = new T.PlaneGeometry(1,1,12,16).translate(0,.5,0);
const vertices = tuft.attributes.position;
for(let i=0;i<vertices.count;i++){
  const y=vertices.getY(i);
  vertices.setX(i,vertices.getX(i)*(.12+.88*T.MathUtils.smoothstep(y,0,.51)));
}

function weedRings(){
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const held=new T.InstancedBufferAttribute(new Float32Array(5),1);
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

function contactMap(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'), fill=ctx.createRadialGradient(32,32,0,32,32,32);
  fill.addColorStop(0,'rgba(20,24,5,.72)');
  fill.addColorStop(.55,'rgba(25,35,14,.32)');
  fill.addColorStop(1,'rgba(27,34,16,0)');
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}

function rainCloud(){
  const geometry=new T.BufferGeometry(), drops=new Float32Array(1800*6);
  for(let i=0;i<drops.length;i+=6){
    drops[i]=drops[i+3]=Math.random()*34-17;
    drops[i+1]=drops[i+4]=Math.random()*13;
    drops[i+2]=drops[i+5]=Math.random()*24-12;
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
  rain.visible=false;
  return {rain,time};
}

export async function createGarden(fail) {
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!context) throw Error('WebGL 2 unavailable');
  const renderer=new T.WebGLRenderer({canvas,context});
  const assets=await loadGarden(Object.keys(items),document.querySelector('#loading progress'));
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(44,1,.15,180);
  const land=landscape(scene,assets);
  const materials={};
  for(const [key,map] of Object.entries(assets.maps)){
    materials[key]=new T.MeshBasicMaterial({map,alphaTest:.28,side:T.DoubleSide});
  }
  const weedMaterial=new T.MeshBasicMaterial({map:assets.maps.weed,transparent:true,alphaTest:.025});
  weedMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor *= texture2D(map,vMapUv,-.85);');
  };
  const rings=weedRings();
  scene.add(rings);
  const shadowMaterial=new T.MeshBasicMaterial({map:contactMap(),transparent:true,depthWrite:false});
  const shadowPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const shadows=new T.InstancedMesh(shadowPlane,shadowMaterial,256);
  shadows.frustumCulled=false;
  const mark=new T.Mesh(new T.RingGeometry(.73,.86,48).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false}));
  mark.visible=false;
  const {rain,time}=rainCloud();
  scene.add(mark,rain,shadows);
  const overlay=document.createElement('div'), home=document.createElement('button');
  overlay.className='garden-targets';
  home.className='home-view secondary';
  home.innerHTML='<svg viewBox="0 0 44 40" aria-hidden="true"><path d="M3 19L22 3l19 16M9 15v21h10V24h7v12h9V15"/></svg>Home';
  home.type='button';
  const arc=document.createElement('div'), note=document.createElement('output');
  note.className='visit-note';
  note.hidden=true;
  arc.className='sky-rainbow';
  canvas.className='garden-canvas';
  canvas.setAttribute('aria-label','Your garden. Tap to walk, drag to look around, pinch to zoom.');
  world.append(canvas,arc,overlay,home,note);
  app.classList.add('garden3d');
  const view={x:0,z:0,distance:0,pitch:0,yaw:0};
  const friend={x:-8,z:5};
  const blocks=[], sprites=[], pointers=new Map();
  const base=new T.Vector3(), top=new T.Vector3(), temp=new T.Vector3();
  const matrix=new T.Matrix4(), ray=new T.Raycaster(), mouse=new T.Vector2();
  const stats=new Float32Array(1024);
  let width,height,overview,phase,state,options,choose,flight,lastMove=performance.now(),last=0;
  let handle=0,progress=0,frames=0,started=0,low=false,paused=false,dead=false;
  let settle=true, markEnd=0, noteTimer, pinch, cameraDirty=true;
  const api={render,walkTo,place,waterGarden,dispose,scene,camera,renderer,sprites,view,friend,
    get moving(){return !!flight;},get overview(){return overview;},project,check};
  const abort=new AbortController(), listener={signal:abort.signal};

  function resize(){
    width=world.clientWidth; height=world.clientHeight;
    if (!width||!height) return;
    const aspect=width/height;
    camera.aspect=aspect;
    camera.setViewOffset(width,height,0,-height*.077,width,height);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(low?1:1.5,devicePixelRatio));
    renderer.setSize(width,height,false);
    const previous=overview;
    overview={x:0,z:0,distance:Math.max(31,8.5+40.6/aspect),pitch:aspect<1 ? .59 : .53,yaw:0};
    if(!previous || (!flight && view.distance===previous.distance)) Object.assign(view,overview);
    if(flight?.home) goHome(650);
    cameraDirty=settle=true;
    if(paused) draw(performance.now());
  }

  function updateCamera(){
    const r=view.distance*Math.cos(view.pitch);
    const x=view.x+r*Math.sin(view.yaw), z=view.z+r*Math.cos(view.yaw);
    let y=Math.max(3.4,view.distance*Math.sin(view.pitch)+.68);
    // Lift over tall objects as the orbit swings behind them.
    for(let i=0;i<sprites.length;i++){
      const s=sprites[i];
      if(s.kind==='tortoise') continue;
      const d=Math.hypot(x-s.x,z-s.z);
      if(d<4) y=Math.max(y,2.5+(s.realHeight||4)*clamp((4-d)/2,0,1));
    }
    camera.position.set(x,y,z);
    camera.lookAt(view.x,.68,view.z);
    camera.updateMatrixWorld();
    land.dome.position.copy(camera.position);
    scene.fog.near=view.distance+3;
    scene.fog.far=view.distance+46;
    cameraDirty=false;
  }

  function project(x,z,y=0){
    temp.set(x,y,z).project(camera);
    return {x:(temp.x+1)*width/2,y:(1-temp.y)*height/2};
  }

  function onGround(x,y){
    mouse.set(x*2/width-1,1-y*2/height);
    ray.setFromCamera(mouse,camera);
    const p=ray.ray.intersectPlane(ground,temp);
    return p && {x:p.x,z:p.z};
  }

  function sprite(item,point,kind=item.kind){
    const type=items[kind];
    const photo=type?.fruit && item.growth<8 ? (kind==='strawberry'?'weed':'tree') : kind;
    const material=kind==='weed'?weedMaterial:materials[photo];
    const mesh=new T.Mesh(kind==='weed'?tuft:plane,material);
    mesh.rotation.order='YXZ';
    const h=tree(kind)?4.5:kind==='unicorn'?3.9:kind==='pond'?2.4:kind==='tortoise'?1.04:
      kind==='weed' ? .54 : type?.plant?2.25:1.85;
    const factor=type?.plant ? .48+.052*item.growth : 1;
    const image=material.map.image;
    const s={...point,kind,item,mesh,h:h*factor,aspect:image.width/image.height,
      min:minHeight[kind] || (tree(kind)?87:73), sway:!!type?.plant, realHeight:h,
      left:0,top:0,w:0,height:0,depth:0};
    if(item.host) s.host=sprites.find(other=>other.item.id===item.host);
    scene.add(mesh);
    sprites.push(s);
    return s;
  }

  function target(s,index){
    const weed=s.kind==='weed';
    const n=document.createElement(weed?'button':'div');
    s.node=n;
    if(weed){
      n.type='button';
      n.className='weed';
      n.setAttribute('aria-label','Weed '+(index+1)+', hold to pull');
      hold(n,800,()=>{
        if(!s.mesh.visible) return;
        n.remove();
        s.mesh.visible=false;
        options.pull(index);
        const next=sprites.find(t=>t.kind==='weed'&&t.mesh.visible);
        if(next) focusWeeds(next);
      },fraction=>{s.held=fraction;});
    }else{
      n.className='garden-hit';
      n.dataset.itemId=s.item.id;
      n.dataset.item=s.kind;
      if(s.kind==='unicorn'&&options.water) {
        n.classList.add('watering-unicorn');
        n.onclick=options.water;
      }
    }
    overlay.append(n);
  }

  function layout(s){
    const n=s.node;
    if(!n) return;
    n.hidden=s.depth>1||s.depth< -1;
    const w=Math.max(96,s.w),h=Math.max(96,s.height);
    n.style.width=w+'px';
    n.style.height=h+'px';
    n.style.left=(s.left+(s.w-w)*.5)+'px';
    n.style.top=(s.top+(s.height-h)*.5)+'px';
  }

  // Weeds are temporary. Find the closest clear patch for each hold ring in
  // the overview, without moving a planted item or changing its saved position.
  function spaceWeed(s,index){
    const origin=groundPoint(s.item);
    let best=Infinity;
    for(let x=-12;x<=12;x+=.6) for(let z=-7.5;z<8;z+=.6){
      let cost=(x-origin.x)**2+(z-origin.z)**2;
      if(cost>=best) continue;
      temp.set(x,0,z).project(camera);
      const cx=(1+temp.x)*width*.5,cy=(1-temp.y)*height*.5-32;
      if(cx<60||cx>width-60||cy<224||cy>height-156) continue;
      let clear=true;
      for(let i=0;i<index&&clear;i++){
        const b=sprites[i];
        if(!b.mesh.visible) continue;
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
      if(clear && cost<best){s.x=x;s.z=z;best=cost;}
    }
  }

  function billboard(s,t,index){
    const mesh=s.mesh;
    if(!mesh.visible) return;
    if(settle && s.kind==='weed' && atHome()) spaceWeed(s,index);
    let x=s.x,z=s.z,y=.03;
    if(s.kind==='tortoise'){
      x=s.x=friend.x; z=s.z=friend.z;
      if(flight&&!flight.home&&!reduced.matches) y+=.06*Math.abs(Math.sin(t*.012));
    }
    if(s.host){
      const parent=s.host, pond=parent.kind==='pond';
      const offset=pond?(s.kind==='duck'?-.94:.94):.22;
      const angle=parent.mesh.rotation.y;
      x=s.x=parent.x+Math.cos(angle)*offset+Math.sin(angle)*.2;
      z=s.z=parent.z-Math.sin(angle)*offset+Math.cos(angle)*.2;
      y=parent.realHeight*(pond ? .22 : .73);
    }
    const angle=Math.atan2(camera.position.x-x,camera.position.z-z);
    mesh.rotation.y=angle;
    mesh.rotation.z=s.sway&&!reduced.matches ? .019*Math.sin(t*.0014+index*2.7):0;
    mesh.position.set(x,y,z);
    base.copy(mesh.position).project(camera);
    top.set(x,y+1,z).project(camera);
    const px=Math.max(1,(top.y-base.y)*height*.5);
    const cap=lerp(s.h*1.28,8,clamp((view.distance-14)/14,0,1));
    // At a distance retain the minimum readable height independently of the hit box.
    const size=s.realHeight=Math.max(s.h,Math.min(s.min/px,s.kind==='weed'?8:cap));
    if(s.kind==='weed'){
      const diameter=size*1.48;
      matrix.makeScale(diameter,1,diameter).setPosition(x,.048,z);
      rings.geometry.attributes.held.setX(rings.count,s.held||0);
      rings.setMatrixAt(rings.count++,matrix);
    }
    mesh.scale.set(size*s.aspect,size,1);
    top.set(x,y+size,z).project(camera);
    s.height=(top.y-base.y)*height*.5;
    s.depth=base.z;
    temp.set(x+Math.cos(angle)*size*s.aspect*.5,y,z-Math.sin(angle)*size*s.aspect*.5).project(camera);
    s.w=Math.abs(temp.x-base.x)*width;
    s.left=(base.x+1)*width*.5-s.w*.5;
    s.top=(1-top.y)*height*.5;
    if(settle) layout(s);
    if(!s.host && shadows.count<256){
      const a=size*s.aspect;
      matrix.makeScale(a*1.27,1,a*.57).setPosition(x,.041,z);
      shadows.setMatrixAt(shadows.count++,matrix);
    }
  }

  function draw(t){
    if(cameraDirty) updateCamera();
    shadows.count=rings.count=0;
    for(let i=0;i<sprites.length;i++) billboard(sprites[i],t,i);
    shadows.instanceMatrix.needsUpdate=true;
    rings.visible=rings.count>0;
    if(rings.visible){
      rings.instanceMatrix.needsUpdate=true;
      rings.geometry.attributes.held.needsUpdate=true;
    }
    shadows.visible=!low||rings.visible;
    land.wind.value=reduced.matches?0:t*.0017;
    time.value=t*.001;
    if(mark.visible){
      mark.material.opacity=clamp((markEnd-t)/500,0,.98);
      if(t>=markEnd) mark.visible=false;
    }
    if(settle){ overlay.hidden=false;settle=false; }
    renderer.render(scene,camera);
  }

  function run(t){
    handle=0;
    if(dead||document.hidden||paused) return;
    const dt=last?t-last:0;
    last=t;
    if(dt>0 && frames<stats.length) stats[frames++]=dt;
    if(!started) started=t;
    if(t-started>=3000){
      // Sorting a fixed buffer with unused slots set high needs no per-frame arrays.
      stats.fill(Infinity,frames);
      stats.sort();
      const median=stats[frames>>1];
      frames=0; started=t;
      if(median>30){ fail('Slow graphics ('+median.toFixed(1)+' ms median over 3 s)');return; }
      if(!low && median>19){
        low=true;
        land.grass.count=3000;
        resize();
      }
    }
    if(!flight&&!pointers.size&&t-lastMove>20000&&!atHome()) goHome(2600);
    if(flight){
      const u=clamp((t-flight.start)/flight.ms,0,1), v=u*u*(3-2*u);
      const a=flight.from,b=flight.to;
      if(flight.path) flight.path(friend,v);
      view.x=lerp(a.x,b.x,v);view.z=lerp(a.z,b.z,v);
      view.yaw=lerp(a.yaw,b.yaw,v);view.pitch=lerp(a.pitch,b.pitch,v);
      view.distance=lerp(a.distance,b.distance,v);
      cameraDirty=true;
      if(u===1){Object.assign(view,b);flight=null;settle=true;}
    }
    const evening=phase==='sleep'||phase==='look';
    const next=clamp(progress+(evening?1:-1)*dt/1850,0,1);
    if(next!==progress){
      progress=land.golden.value=next;
      land.sun.color.setRGB(1,.9-.46*next,.72-.54*next);
      land.sun.position.y=17-13*next;
      land.fill.intensity=2.05-.48*next;
    }
    draw(t);
    handle=requestAnimationFrame(run);
  }

  function wake(){
    cancelAnimationFrame(handle);
    last=frames=started=0;
    if(!document.hidden&&!paused&&!dead) handle=requestAnimationFrame(run);
  }
  function atHome(){return view.distance===overview.distance && view.yaw===0 && view.pitch===overview.pitch && !view.x && !view.z;}
  function fly(to,ms,path=null,home=false){
    lastMove=performance.now();
    flight={from:{...view},to,ms:reduced.matches?1:ms,start:lastMove,path,home};
    overlay.hidden=true;
    return flight.ms;
  }
  function goHome(ms=1080){
    note.hidden=true;
    view.yaw=Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw));
    return fly(overview,ms,null,true);
  }
  function walk(goal,visit=false){
    const end=freePoint(goal,blocks,visit?(tree(goal.kind)||goal.kind==='unicorn'?3.65:2.75):0);
    const distance=Math.hypot(friend.x-end.x,friend.z-end.z);
    const target={x:visit?goal.x:end.x,z:visit?goal.z:end.z,distance:visit?13:10.8,pitch:.42,yaw:visit?0:view.yaw};
    if(visit) view.yaw=Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw));
    const duration=clamp(840+distance*79,950,2770);
    return fly(target,duration,route(friend,end,blocks));
  }
  function walkTo(state,item){
    const s=sprites.find(s=>s.item===item);
    const duration=walk(s,true);
    const dest={};
    flight.path(dest,1);
    state.friendAt=photoPoint(dest.x,dest.z);
    return duration+70;
  }
  function focusWeeds(s){
    if(!s) return;
    fly({x:s.x,z:s.z,yaw:0,pitch:.46,distance:6.2},740);
  }
  function waterGarden(){
    rain.visible=true;
    return ()=>{rain.visible=false;};
  }
  function place(kind,accept,reject){ choose={kind,accept,reject}; }

  function render(data,opts={}){
    state=data; options=opts; choose=null;
    const previous=phase;
    phase=app.dataset.screen;
    pointers.clear();
    clearTimeout(noteTimer);
    note.hidden=true;
    rain.visible=mark.visible=false;
    flight=null;
    lastMove=performance.now();
    overlay.replaceChildren();
    for(const s of sprites) scene.remove(s.mesh);
    sprites.length=blocks.length=0;
    blocks.push(...landmarks);
    land.beds.count=0;
    for(const item of state.items){
      const pos=groundPoint(item),s=sprite(item,pos);
      if(!item.host) blocks.push({...pos,r:item.kind==='pond'?2.65:tree(item.kind)?1.42:1.15});
      target(s);
      if(items[item.kind].plant&&!item.host && land.beds.count<128){
        matrix.makeScale(tree(item.kind)?1.65:1.18,1,1.04).setPosition(pos.x,.018,pos.z);
        land.beds.setMatrixAt(land.beds.count++,matrix);
      }
    }
    land.beds.instanceMatrix.needsUpdate=true;
    land.path.count=Math.min(stones.length,8+Math.floor(state.days/2)*2);
    if(!previous && state.friendAt) Object.assign(friend,groundPoint(state.friendAt));
    Object.assign(friend,freePoint(friend,blocks));
    sprite({kind:'tortoise'},friend);
    if(opts.pull) state.weeds.forEach((weed,i)=>{
      if(!weed.pulled) target(sprite(weed,groundPoint(weed),'weed'),i);
    });
    if(!['drink','item-name','puzzle','look'].includes(phase)) Object.assign(view,overview);
    if(phase==='drink' && previous!=='walk'){
      const pos=groundPoint(state.items.find(i=>i.id===state.session.item));
      Object.assign(view,pos,{distance:13,pitch:.42,yaw:0});
    }
    paused=['name','puzzle','item-name'].includes(phase);
    home.hidden=paused||phase==='walk';
    arc.classList.toggle('visible',phase==='look'||phase==='sleep');
    cameraDirty=settle=true;
    draw(performance.now());
    if(phase==='weeds' && previous!=='weeds') focusWeeds(sprites.find(s=>s.kind==='weed'));
    wake();
  }

  function hit(x,y){
    let best=null,depth=Infinity;
    for(const s of sprites){
      if(!s.mesh.visible || s.depth< -1 || s.depth>=Math.min(1,depth)) continue;
      if(x>=s.left && x<=s.left+s.w && y>=s.top && y<=s.top+s.height){best=s;depth=s.depth;}
    }
    return best;
  }

  function check(kind,p,s){
    const garden=state.items;
    if(['bird','butterfly','duck','lotus'].includes(kind)){
      const host=s?.item;
      const right=host && (kind==='butterfly'?freeFlowers(garden).includes(host):
        kind==='bird'?tree(host.kind)&&host.kind!=='bananaPlant':host.kind==='pond');
      if(!right) return {ok:false,line:kind==='butterfly'?'Let’s find a flower for your butterfly.':
        kind==='bird'?'Let’s try a tree.':'Let’s try the middle of the pond.'};
      if(kind==='butterfly') return {ok:true,...bloom(host),host:host.id};
      return placement(kind,host,garden);
    }
    if(s) return {ok:false,line:'Let’s leave a little room to grow.'};
    if(!p || Math.abs(p.x)>12.6 || Math.abs(p.z)>7.8) return {ok:false,line:'Let’s try the soft lawn inside the garden.'};
    if(blocks.some(b=>Math.hypot(p.x-b.x,p.z-b.z)<b.r+1.15)) return {ok:false,line:'Let’s leave a little room to grow.'};
    for(let i=0;i<land.path.count;i++) if(Math.hypot(p.x-stones[i].x,p.z-stones[i].z)<1.38)
      return {ok:false,line:'Let’s keep the path clear. Try the grass.'};
    return {ok:true,...photoPoint(p.x,p.z)};
  }
  function glow(p,ok,ms){
    if(!p) return;
    mark.position.set(p.x,.066,p.z);
    mark.material.color.setHex(ok?0xa9ff82:0xffad62);
    markEnd=performance.now()+ms;
    mark.visible=true;
  }
  function point(e,commit){
    const x=e.clientX,y=e.clientY,p=onGround(x,y),s=hit(x,y);
    if(choose){
      const verdict=check(choose.kind,p,s);
      glow(p,verdict.ok,commit?1250:60000);
      if(commit){
        if(verdict.ok) choose.accept(verdict);
        else choose.reject(verdict.line);
      }
    }else if(commit){
      if(s && s.kind!=='weed'){
        const info=items[s.kind], name=s.item.name || info?.name || state.friend;
        const message=name+(info?.plant?(s.item.growth>=8?' is all grown!':' is growing a little every day.'):' is happy today!');
        note.textContent=message;
        note.hidden=false;
        clearTimeout(noteTimer);
        noteTimer=setTimeout(()=>{note.hidden=true;},3600);
        say(message);
        if(s.kind!=='tortoise') walk(s,true);
      }else if(p && Math.abs(p.x)<14 && Math.abs(p.z)<9){
        glow(p,true,1800);
        walk(p);
      }
    }
  }
  function separation(){
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(paused||phase==='walk'||e.button!==0) return;
    lastMove=performance.now();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
    if(pointers.size>1){
      for(const p of pointers.values()) p.moved=true;
      pinch=separation();
      mark.visible=false;
    }else if(choose) point(e,false);
  },listener);
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p) return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(!p.moved && Math.hypot(dx,dy)<8) return;
    p.moved=true;p.x=e.clientX;p.y=e.clientY;
    lastMove=performance.now();
    flight=null;
    if(pointers.size>1){
      const d=separation();
      view.distance=clamp(view.distance*pinch/Math.max(1,d),6,overview.distance);
      pinch=d;
    }else if(choose){ point(e,false);return; }
    else{
      view.yaw-=dx*.006;
      view.pitch=clamp(view.pitch+dy*.005,.24,1.06);
    }
    overlay.hidden=true;
    cameraDirty=true;
  },listener);
  function release(e){
    const p=pointers.get(e.pointerId);
    if(!p) return;
    pointers.delete(e.pointerId);
    lastMove=performance.now();
    if(e.type==='pointerup' && (!p.moved || (choose&&!pinch))) point(e,true);
    else mark.visible=false;
    if(!pointers.size){pinch=0;settle=!flight;}
  }
  canvas.addEventListener('pointerup',release,listener);
  canvas.addEventListener('pointercancel',release,listener);
  home.onpointerup=e=>{ if(e.isPrimary) goHome(); };
  home.onclick=e=>{ if(!e.detail) goHome(); };
  window.addEventListener('resize',resize,listener);
  document.addEventListener('visibilitychange',()=>{
    pointers.clear();pinch=0;settle=true;wake();
  },listener);
  canvas.addEventListener('webglcontextlost',()=>fail('Graphics context lost'),listener);
  function dispose(){
    dead=true;
    abort.abort();
    cancelAnimationFrame(handle);
    clearTimeout(noteTimer);
    for(const n of [canvas,arc,home,overlay,note]) n.remove();
    app.classList.remove('garden3d');
    renderer.dispose();
  }
  resize();
  return api;
}
