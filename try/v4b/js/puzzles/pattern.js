import {random,shuffle,range,mistake} from './shared.js';

export function make(seed){
  const draw=random(seed), kinds=shuffle(range(6),draw).slice(0,3);
  const flip=draw()<.5, reverse=draw()<.5, shift=draw()<.5?1:2;
  const gap=Math.floor(draw()*9), large=draw()<.5, offset=draw()<.5?0:1;
  function cell(kind,j){
    return [kind,j+1+offset,large?j:2-j];
  }
  const grid=range(9).map(i=>{
    const r=Math.floor(i/3), c=i%3, j=flip?c:r;
    return cell(kinds[(r*shift+c)%3],reverse?2-j:j);
  });
  const answer=grid[gap];
  grid[gap]=null;
  // Omit a perfect matching, so every kind, count and size occurs twice.
  let skip;
  do skip=shuffle(kinds,draw); while(skip[answer[1]-1-offset]===answer[0]);
  const choices=shuffle(skip.flatMap((omit,i)=>kinds.filter(k=>k!==omit).map(k=>cell(k,i))),draw);
  const solution=choices.findIndex(([k,n])=>k===answer[0]&&n===answer[1]);
  return {grid,gap,choices,solution,flip,reverse,large};
}
export const start=()=>({pick:null,removed:[]});
export const move=(d,s,v)=>Array.isArray(v)?{...s,removed:v}:{...s,pick:v};
export const full=(d,s)=>s.pick!=null;
export const solved=(d,s)=>s.pick===d.solution;
export function hint(d,s){
  if(s.pick!=null) return mistake('a'+s.pick,null);
  const {gap,flip,reverse,large,solution,choices}=d;
  const cells=range(9).filter(i=>flip?Math.floor(i/3)===Math.floor(gap/3):i%3===gap%3);
  const n=choices[solution][1];
  const removed=range(6).filter(i=>choices[i][1]!==n).slice(0,2);
  const change=reverse===large?'smaller':'bigger';
  const line=(flip?'Across':'Down')+' we see one '+(reverse?'fewer':'more')+', with '+change+' flowers.';
  return {cells:['m'+gap,...cells.map(i=>'m'+i)],look:'Each row and column has all three kinds.',line,
    action:s.removed.length?solution:removed};
}
export const success='The pattern is complete!';
