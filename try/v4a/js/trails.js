// Keep saved photo coordinates unchanged when converting to world metres.
export const groundPoint = p => ({ x:(p.x-.615)*34, z:(p.y-.726)*30 });
export const photoPoint = (x,z) => ({ x:x/34+.615, y:z/30+.726 });
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));

function clearSegment(a,b,blocks) {
  const dx=b.x-a.x, dz=b.z-a.z;
  for (const p of blocks) {
    const u=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
    if ((a.x+dx*u-p.x)**2+(a.z+dz*u-p.z)**2 < p.r*p.r) return false;
  }
  return true;
}

// Flood the reachable half-metre grid only for obstructed walks, then remove
// redundant corners by line of sight. Never take a shortcut through a plant.
function trail(start, goal, blocks) {
  if(clearSegment(start,goal,blocks)) return [start,goal];
  const queue=[start], seen=new Set();
  let best=start, nearest=Infinity;
  for(let i=0;i<queue.length;i++) {
    const a=queue[i];
    const d=(goal.x-a.x)**2+(goal.z-a.z)**2;
    if(d<nearest){
      nearest=d;
      best=a;
    }
    if (clearSegment(a,goal,blocks)) {
      best = {...goal,from:a};
      break;
    }
    for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++){
      const x=Math.round(a.x*2)+j,z=Math.round(a.z*2)+k,key=x*100+z;
      if(Math.abs(x)>26||Math.abs(z)>16||seen.has(key)) continue;
      const b={x:x/2,z:z/2,from:a};
      if(clearSegment(a,b,blocks)){
        queue.push(b);
        seen.add(key);
      }
    }
  }
  const points=[best];
  while(best!==start){
    let next=best.from;
    while(next.from && clearSegment(best,next.from,blocks)) next=next.from;
    points.unshift(next);
    best=next;
  }
  return points;
}

export function freePoint(goal, blocks, min=0) {
  for(let r=min; r<=34; r+=.4) {
    for(let j=0;j<24;j++){
      const a=j*Math.PI/12;
      const p={x:goal.x+Math.cos(a)*r,z:goal.z+Math.sin(a)*r};
      if(Math.abs(p.x)<=13 && Math.abs(p.z)<=8 && clearSegment(p,p,blocks)) return p;
    }
  }
  return {x:0,z:0};
}

export function route(origin,target,blocks) {
  const path=trail({x:origin.x,z:origin.z},target,blocks);
  let length=0;
  path[0].at=0;
  for(let i=1;i<path.length;i++){
    length+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
    path[i].at=length;
  }
  return function follow(out,t){
    const d=t*length;
    if(path.length===1){ out.x=path[0].x; out.z=path[0].z; return; }
    let i=1;
    while(i<path.length-1 && d>path[i].at) i++;
    const a=path[i-1], b=path[i]||a, u=(d-a.at)/(b.at-a.at||1);
    out.x=a.x+(b.x-a.x)*u;
    out.z=a.z+(b.z-a.z)*u;
  };
}
