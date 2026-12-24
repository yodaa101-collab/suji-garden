import * as T from 'three';
import { items } from './garden.js';
import { rig } from './camera.js';

const ray=new T.Raycaster(), point=new T.Vector2(), hits=[];
let pixels;

export function mask(atlas){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(atlas.image,0,0);
  pixels=ctx.getImageData(0,0,2048,2048).data;
}

function opaque(s,x,y){
  point.set(2*x/innerWidth-1,1-2*y/innerHeight);
  ray.setFromCamera(point,rig.camera);
  hits.length=0;
  ray.intersectObject(s.mesh,false,hits);
  for(const {uv} of hits){
    const offset=Math.floor(uv.x*2048)+2048*Math.floor((1-uv.y)*2048);
    if(pixels[4*offset+3]>38) return true;
  }
  return false;
}

function body(s,x,y){
  if(!s.mesh.visible) return false;
  s.mesh.geometry.computeBoundingSphere();
  if(opaque(s,x,y)) return true;
  const pad=s.kind==='unicorn'?6:12;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    if(opaque(s,x+pad*Math.cos(a),y+pad*Math.sin(a))) return true;
  }
  return false;
}

export function hit(x,y,skip){
  let best, priority=Infinity;
  for(const s of rig.sprites){
    if(skip&&items[skip.kind]?.flower&&(!items[s.kind]?.flower||s.closed)) continue;
    if(s.shelter||s===skip||s.on||s.kind==='rider'||!s.mesh.visible||s.depth< -1||s.depth>1) continue;
    const dx=Math.abs(x-s.left-s.w/2), dy=y-s.top;
    if(s.pos){
      if(dx>s.w*.85+18||dy<-.5*s.height-12||dy>s.height+22) continue;
      if(!body(s,x,y)&&!(s.girl.on&&s===s.uni&&body(s.rider,x,y))) continue;
    }else if(dx>Math.max(32,s.w/2)||dy<Math.min(0,s.height-58)||dy>s.height+10) continue;
    const score=s.pos?s===s.uni?2:1:s.pick??3+s.depth;
    if(score<priority||score===priority&&s.w*s.height<best.w*best.height){
      priority=score;
      best=s;
    }
  }
  return best;
}
