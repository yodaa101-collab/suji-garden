import * as T from 'three';
import { clamp } from './trails.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = T.MathUtils.lerp;
const view={x:0,z:0,distance:0,pitch:0,yaw:0}, axes=Object.keys(view);
const camera = new T.PerspectiveCamera(44,1,.15,180);
const ray = new T.Raycaster(), mouse = new T.Vector2(), temp = new T.Vector3();
const sprites = [], blocks = [];
let width,height,overview,flight;
export const rig={
  limits:[13,8],camera,view,sprites,blocks,reduced,resize,updateCamera,project,onGround,follow,
  stop(){flight=null;},
  reset(){Object.assign(view,overview);rig.dirty=true;},
  home(){
    view.yaw=Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw));
    glide(overview);
  },
  find(s){glide({...view,x:s.x,z:s.z,distance:14});},
  pan(s,x,y,dt){
    const dx=clamp((x-width*.5)/width,-.5,.5);
    const dy=clamp((y-height*.5)/height,-.5,.5);
    const vx=(s.x-view.x)*.24, vz=(s.z-view.z)*.24;
    const rate=view.distance*dt*3;
    const rx=(dx-clamp(dx,-.38,.38))*rate, rz=(dy-clamp(dy,-.38,.38))*rate;
    const a=Math.cos(view.yaw),b=Math.sin(view.yaw);
    view.x=clamp(view.x+vx*dt+rx*a+rz*b,-13,13);
    view.z=clamp(view.z+vz*dt-rx*b+rz*a,-8,8);
    rig.dirty=true;
  },
  adjust(dx, dy, zoom) {
    if (zoom != null) view.distance = clamp(view.distance * zoom, 6, overview.distance);
    else {
      view.yaw -= dx * .006;
      view.pitch = clamp(view.pitch + dy * .005, .24, 1.06);
    }
    rig.dirty = true;
  },
};

function resize(w, h) {
  width = w;
  height = h;
  const aspect=width/height;
  camera.aspect=aspect;
  camera.setViewOffset(width,height,0,-height*.077,width,height);
  camera.updateProjectionMatrix();
  const previous=overview;
  overview={x:0,z:0,distance:Math.max(29,6+36/aspect),pitch:aspect<1?.59:.53,yaw:0};
  if(!previous || (!flight && view.distance===previous.distance && !view.yaw && !view.x && !view.z))
    Object.assign(view,overview);
  rig.dirty=true;
}
function updateCamera(land, scene){
  const r=view.distance*Math.cos(view.pitch);
  const x=view.x+r*Math.sin(view.yaw), z=view.z+r*Math.cos(view.yaw);
  let y=Math.max(3.4,view.distance*Math.sin(view.pitch)+.68);
  camera.position.set(x,y,z);
  camera.lookAt(view.x,.68,view.z);
  camera.updateMatrixWorld();
  land.dome.position.copy(camera.position);
  scene.fog.near=view.distance+(land.misty?1:3);
  scene.fog.far=view.distance+(land.misty?27:46);
  rig.dirty = false;
}

function project(x,z,y=0){
  temp.set(x,y,z).project(camera);
  return {x:(temp.x+1)*width/2,y:(1-temp.y)*height/2};
}


function onGround(x,y,out){
  mouse.set(x*2/width-1,1-y*2/height);
  ray.setFromCamera(mouse,camera);
  const d=-ray.ray.origin.y/Math.min(-.001,ray.ray.direction.y);
  ray.ray.at(d,temp);
  out.x=clamp(temp.x,-rig.limits[0],rig.limits[0]);
  out.z=clamp(temp.z,-rig.limits[1],rig.limits[1]);
  return out;
}

function glide(to){
  flight={from:{...view},to,start:performance.now()};
}

function follow(t){
  if(!flight) return;
  const u=reduced.matches?1:clamp((t-flight.start)/850,0,1), v=u*u*(3-2*u);
  const a=flight.from,b=flight.to;
  for(const key of axes) view[key]=lerp(a[key],b[key],v);
  rig.dirty=true;
  if(u===1) flight=null;
}
