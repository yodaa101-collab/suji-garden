import {range,random,shuffle,replace} from './shared.js';

const cells=range(36), bits=[1,2,4,8];
const beside=cells.map(i=>[i-6,i%6===5?-1:i+1,i+6,i%6?i-1:-1]);
export const turn=v=>(v<<1&15)|(v>>3);
const rotations=v=>[...new Set([v,turn(v),turn(turn(v)),turn(turn(turn(v)))])];

// Peel off only pieces forced by the rim or by already fixed ports.
function forced(solution,fixed){
  const known=new Set(fixed), order=[];
  for(let pass=-1;pass!==known.size;){
    pass=known.size;
    for(const i of cells){
      if(known.has(i)) continue;
      const choices=rotations(solution[i]).filter(v=>beside[i].every((j,k)=>
        cells.includes(j)&&!known.has(j)||!!(v&bits[k])===!!(solution[j]&bits[k^2])));
      if(choices.length===1){order.push(i);known.add(i);}
    }
  }
  if(known.size===36) return order;
}

function network(draw){
  const path=cells.map(i=>Math.floor(i/6)%2?i+5-2*(i%6):i);
  for(let n=0;n<65;n++){
    if(draw()<.5) path.reverse();
    const j=shuffle(beside[path[0]],draw).find(i=>path.indexOf(i)>1);
    path.unshift(...path.splice(0,path.indexOf(j)).reverse());
  }
  const solution=cells.map(()=>0);
  function join(i,j){
    const k=beside[i].indexOf(j);
    solution[i]|=bits[k];
    solution[j]|=bits[k^2];
  }
  const ends=[path[0],path[31],path[32],path[35]];
  for(let i=1;i<32;i++) join(path[i-1],path[i]);
  for(const i of ends.slice(2)){
    const j=shuffle(beside[i],draw).find(j=>solution[j]&&!ends.includes(j)&&rotations(solution[j]).length>1);
    if(j==null) return;
    join(i,j);
  }
  const free=shuffle(path.slice(1,31),draw).filter(i=>bits.filter(b=>solution[i]&b).length===2);
  const i=free.find(i=>beside[i].some((j,k)=>free.includes(j)&&!(solution[i]&bits[k])));
  if(i==null) return;
  join(i,beside[i].find((j,k)=>free.includes(j)&&!(solution[i]&bits[k])));
  const order=forced(solution,[...ends,path[33],path[34]]);
  if(order) return {solution,order,ends:shuffle(ends,draw)};
}

export function make(seed){
  const draw=random(seed);
  for(;;){
    const d=network(draw);
    if(!d) continue;
    const given=d.solution.map((v,i)=>d.order.includes(i)?shuffle(rotations(v),draw)[0]:v);
    if(given.filter((v,i)=>v!==d.solution[i]).length>=14) return {...d,given};
  }
}
export const start=d=>d.given.slice();
export function move(d,s,a){
  const [i,v]=Array.isArray(a)?a:[a,turn(s[a])];
  return d.order.includes(i)?replace(s,i,v):s;
}
export const solved=(d,s)=>s.every((v,i)=>v===d.solution[i]);
export function flow(d,s){
  const wet=new Set([d.ends[0]]);
  for(const i of wet) beside[i].forEach((j,k)=>{
    if(s[i]&bits[k]&&s[j]&bits[k^2]) wet.add(j);
  });
  return wet;
}
export function hint(d,s){
  const i=d.order.find(j=>s[j]!==d.solution[j]), v=d.solution[i];
  const ports=bits.flatMap((b,k)=>v&b?[['up','right','down','left'][k]]:[]);
  const edge=beside[i].some(j=>!d.solution[j]);
  const line=(edge?'Avoid the edge':'Match the fixed ends')+' — '+ports.join(', ')+'.';
  return {cells:['w'+i],look:'Which way can this piece turn?',line,action:[i,v]};
}
export const success='Water for all three flowers!';
