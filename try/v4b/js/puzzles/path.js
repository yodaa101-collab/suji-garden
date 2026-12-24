import { range, random, shuffle, mistake } from './shared.js';

const grid=range(49), x=i=>i%7, y=i=>Math.floor(i/7);
const distance=(a,b)=>Math.abs(x(a)-x(b))+Math.abs(y(a)-y(b));
const adjacent=grid.map(i=>grid.filter(j=>distance(i,j)===1));

function route(d,start,goal,avoid){
  const seen=new Set([avoid,start]), queue=[[start]];
  for(const path of queue){
    const i=path.at(-1);
    if(i===goal) return path;
    for(const j of adjacent[i]){
      if(!seen.has(j) && !d.hedges.includes(j)){
        seen.add(j);
        queue.push([...path,j]);
      }
    }
  }
}

function finish(d,i,got){
  const first=got?[i]:route(d,i,d.key,d.gate);
  if(!first) return;
  return first.concat(route(d,first.at(-1),d.end)?.slice(1) || []);
}

// Join the sixteen junctions as a tree, then open two extra corridors.
function lanes(draw){
  const nodes=grid.filter(i=>!(x(i)%2||y(i)%2)), sets=grid.slice();
  const walls=grid.filter(i=>x(i)%2+y(i)%2===1);
  for(const i of shuffle(walls,draw)){
    const step=x(i)%2?1:7, a=sets[i-step], b=sets[i+step];
    if(a===b) continue;
    nodes.push(i);
    for(const j of nodes) if(sets[j]===b) sets[j]=a;
  }
  nodes.push(...shuffle(walls.filter(i=>!nodes.includes(i)),draw).slice(0,2));
  for(let n=draw()*4;n>0;n--){
    const tip=shuffle(nodes,draw).find(i=>adjacent[i].filter(j=>nodes.includes(j)).length===1);
    if(tip==null) break;
    nodes.splice(nodes.indexOf(tip),1);
  }
  return shuffle(nodes,draw);
}

export function make(seed){
  const draw=random(seed);
  for(;;){
    const open=lanes(draw), hedges=grid.filter(i=>!open.includes(i));
    const links=adjacent.map(row=>row.filter(i=>open.includes(i)));
    if(open.filter(i=>links[i].length>=3).length<3) continue;
    for(const key of open.slice(0,8)) for(const start of open){
      if(links[start].length<2||distance(start,key)<3) continue;
      const near=links[start].filter(j=>distance(j,key)<distance(start,key));
      if(near.length!==1) continue;
      const easy=near[0], path=route({hedges},start,key);
      if(path[1]===easy) continue;
      const detour=route({hedges},easy,key,start);
      if(!detour||detour.length<path.length+1) continue;
      for(const end of open){
        const tail=route({hedges},key,end), m=path.length+tail.length-2;
        if(m<14||m>26||end===start) continue;
        const gate=tail.slice(1,-1).find(i=>!path.includes(i)&&!detour.includes(i)&&!route({hedges},key,end,i));
        if(gate!=null) return {start,easy,hedges,key,gate,end,m,solution:path.concat(tail.slice(1))};
      }
    }
  }
}
export const start=d=>[d.start];
export function move(d,s,i){
  if(i==='back') return s.length>1?s.slice(0,-1):s;
  if(!adjacent[s.at(-1)].includes(i)||d.hedges.includes(i)||i===d.gate&&!s.includes(d.key)) return s;
  if(s.at(-2)===i && s.at(-1)!==d.key && s.at(-1)!==d.gate) return s.slice(0,-1);
  return [...s,i];
}
export const solved=(d,s)=>s.at(-1)===d.end && s.length===d.m+1;
export const long=(d,s)=>s.at(-1)===d.end&&!solved(d,s)?'You got there! Can you do it in '+d.m+'?':'';

export function hint(d,s){
  const got=s.includes(d.key), rest=finish(d,s.at(-1),got);
  if(s.length+rest.length-2>d.m) return mistake('p'+s.at(-1),'back');
  const line=got?'This way takes the fewest steps to the flower.':'This turn saves steps on the way to the key.';
  return {cells:['p'+rest[1]],look:'Which way from here?',line,action:rest[1]};
}

export const success='The tortoise found the flower!';
