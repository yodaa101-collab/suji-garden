import {random,range,replace} from './shared.js';

const six=range(6), codes=[];
for(const a of six) for(const b of six) for(const c of six) for(const d of six){
  if(new Set([a,b,c,d]).size===4) codes.push([a,b,c,d]);
}
export function make(seed){
  const draw=random(seed);
  const left=six.slice();
  let n=seed%720*313%720;
  const palette=six.map(()=>{
    const i=n%left.length;
    n=Math.floor(n/left.length);
    return left.splice(i,1)[0];
  });
  return {palette,solution:codes[Math.floor(draw()*codes.length)]};
}
const empty=()=>Array(4).fill(null);
export const start=()=>({picks:empty(),tries:[]});
function score(answer,row){
  const bees=row.filter((v,i)=>answer[i]===v).length;
  return [bees,row.filter(v=>answer.includes(v)).length-bees];
}
export function move(d,s,a){
  const {picks,tries}=s;
  if(a==='check'){
    if(picks.includes(null)||tries.length===7) return s;
    return {picks:empty(),tries:[...tries,{row:picks,marks:score(d.solution,picks)}]};
  }
  const [i,v]=a;
  return {tries,picks:replace(picks.map(n=>n===v?null:n),i,v)};
}
export const solved=(d,s)=>s.tries.at(-1)?.marks[0]===4;
export const long=(d,s)=>s.tries.length===7&&!solved(d,s)?'Here are the four hidden flowers.':'';
export const fresh='New code';
export const success='You found the secret flowers!';

export function hint(d,{tries,picks},show=false){
  const possible=codes.filter(c=>tries.every(t=>String(score(c,t.row))===String(t.marks)));
  const fit=possible.find(c=>picks.every((v,i)=>v==null||v===c[i]));
  const row=show?d.solution:fit||possible[0];
  const i=row.findIndex((v,j)=>picks[j]!==v);
  const last=tries.at(-1), cells=[last?'try'+(tries.length-1):'slot'+Math.max(0,i)];
  let line='Try four different flowers.';
  if(last){
    const [a,b]=last.marks;
    line=!a?'None of these flowers is in its right place.':!b?'No flower here belongs in another place.':
      a+b===4?'All four belong, but some need to move.':(4-a-b===1?'One of these flowers is missing.':'Two of these flowers are missing.');
  }
  if(!fit&&!show){
    const j=picks.findIndex((v,k)=>v!=null&&v!==row[k]);
    return {cells:['slot'+j,...cells],error:true,line:'These choices do not fit the clues.',action:[j,row[j]]};
  }
  if(i<0) return {cells:['check'],line:'Check these four flowers.',action:'check'};
  return {cells:[...cells,'slot'+i],look:last?'What does this try tell you?':'Which four will you try?',
    line,action:[i,row[i]]};
}
