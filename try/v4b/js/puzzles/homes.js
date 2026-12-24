import { range, random, shuffle, replace, mistake } from './shared.js';

const four=range(4);
function order(n){
  const left=four.slice();
  return four.map(i=>{
    const j=n%(4-i);
    n=Math.floor(n/(4-i));
    return left.splice(j,1)[0];
  });
}
export function make(seed){
  const draw=random(seed), code=(seed%576*251+19)%576;
  const animals=order(code%24), foods=order(Math.floor(code/24)).map(f=>f+4);
  const [a,b,c,d]=shuffle(four,draw);
  const [e,f]=draw()<.5?[c,d]:[d,c];
  const clues=[[animals[a],a+8],[foods[b],b+8],[animals[a],foods[a]],[animals[b],foods[b]],
    [animals[c],d+8,true],[foods[e],f+8,true]];
  return {solution:[...animals,...foods],clues:shuffle(clues,draw)};
}
export const start=()=>Array(8).fill(null);
export function move(d,s,[i,v]){
  if(v!=null && Math.floor(v/4)!==Math.floor(i/4)) return s;
  return replace(s.map(n=>n===v?null:n),i,v);
}
export const full=(d,s)=>s.every(n=>n!=null);
export const solved=(d,s)=>s.every((v,i)=>v===d.solution[i]);
export function hint(d,s){
  const bad=s.findIndex((v,i)=>v!=null&&v!==d.solution[i]);
  if(bad>=0) return mistake('h'+bad,[bad,null]);
  const slots=range(8).filter(i=>s[i]==null);
  for(const [clue,[a,b,no]] of d.clues.entries()){
    if(no||b<8||s.includes(a)) continue;
    return step(a,clue,'This clue gives a home.');
  }
  for(const [clue,[a,b]] of d.clues.entries()){
    if(b>=8 || s.includes(a)===s.includes(b)) continue;
    return step(s.includes(a)?b:a,clue,'One is home, and they live together.');
  }
  const i=slots[0], free=slots.filter(j=>Math.floor(j/4)===Math.floor(i/4));
  if(free.length===1) return step(d.solution[i],-1,'Only one place is left for this one.');
  const clue=d.clues.findIndex(([a,,no])=>no&&Math.floor(a/4)===Math.floor(i/4));
  return step(d.clues[clue][0],clue,'This clue rules out one of two places.');
  function step(v,clue,line){
    const i=d.solution.indexOf(v), cells=['h'+i,'a'+v];
    if(clue>=0) cells.push('l'+clue);
    return {cells,line,action:[i,v]};
  }
}

export const success='Everyone is home!';
