import { range, random, shuffle, mistake, replace } from './shared.js';

const types=['target','pyramid','shop','bed'];
export const variant=seed=>types[seed%4];
export const category=seed=>variant(seed)==='bed'?'times':'sums';
const valid=n=>Number.isInteger(n)&&n>=0&&n<=50;
const sum=(s,list)=>list.reduce((n,i)=>n+s[i],0);

function combine(s,[i,op,j]){
  const v=op==='+'?s[i]+s[j]:s[i]-s[j];
  if(i===j || !valid(v)) return s;
  return replace(s,i,v).filter((_,k)=>j!==k);
}
function search(s,t){
  if(s.length===1) return s[0]===t?[]:null;
  for(const i of s.keys()) for(const j of s.keys()) for(const op of ['+','−']){
    const a=[i,op,j], next=combine(s,a);
    if(next===s) continue;
    const rest=search(next,t);
    if(rest) return [a,...rest];
  }
}
function target(draw,index){
  const code=index*317%552, a=code%24+1, b=(a+Math.floor(code/24))%24+1;
  for(;;){
    const given=[a,b,...shuffle(range(24).map(i=>i+1).filter(n=>n!==a&&n!==b),draw).slice(0,2)];
    const goal=given[0]+given[1]+given[2]-given[3];
    if(!valid(goal)||goal<10||given.includes(goal)) continue;
    if(given.some(a=>given.some(b=>a+b===goal||a-b===goal))) continue;
    const solution=search(given,goal);
    if(solution) return {given,goal,solution};
  }
}
export const sums=[[0,1,2],[1,3,4],[2,4,5],[3,6,7],[4,7,8],[5,8,9]];
function pyramid(draw,index){
  const solution=Array(6).fill(0);
  let code=(index*719+43)%1296;
  for(let i=0;i<4;i++){
    solution.push(1+code%6);
    code=Math.floor(code/6);
  }
  for(const [a,b,c] of [...sums].reverse()) solution[a]=solution[b]+solution[c];
  const givens=draw()<.5?[1,3,6,9]:[2,5,9,6];
  return {solution,given:solution.map((n,i)=>givens.includes(i)?n:null)};
}
function shop(draw){
  for(;;){
    const prices=shuffle(range(21),draw).slice(0,6).map(n=>n+4);
    const offers={};
    for(let i=0;i<4;i++) for(let j=i+1;j<5;j++) for(let k=j+1;k<6;k++){
      const ids=[i,j,k], goal=sum(prices,ids);
      if(goal>=20&&goal<=50) (offers[goal]??=[]).push(ids);
    }
    for(const goal of shuffle(Object.keys(offers).map(Number),draw)){
      if(offers[goal].length!==1) continue;
      let left=goal, count=0;
      for(const n of [...prices].sort((a,b)=>b-a)){
        if(n<=left && count<3){left-=n;count++;}
      }
      if(left || count!==3) return {goal,prices,solution:offers[goal][0]};
    }
  }
}
const beds=[];
for(let r=3;r<=9;r++) for(let c=3;c<=9;c++){
  if(r*c>50) continue;
  for(let h=1;h<r-1;h++) for(let w=1;w<c-1;w++) beds.push([r,c,h,w]);
  for(let flower=0;flower<6;flower++) beds.push([r,c,0,0,flower]);
}
function bed(draw,index){
  const [r,c,h,w,flower=0]=beds[(index*997+97)%beds.length];
  return {r,c,h,w,flower,given:[null],solution:[h?r*c-h*w:r]};
}
export function make(seed){
  const type=variant(seed), index=Math.floor(seed/4);
  return {type,...({target,pyramid,shop,bed}[type])(random(seed),index)};
}
export const start=d=>d.r?[null,0]:d.given?.slice()||[];
export function move(d,s,a){
  if(a==='row') return [s[0],s[1]+1];
  if(d.type==='target') return combine(s,a);
  if(d.prices) return s.includes(a)?s.filter(i=>i!==a):s.length<3?[...s,a]:s;
  const [i,v]=a;
  return d.given[i]!=null||v!=null&&!valid(v)?s:replace(s,i,v);
}
export const full=(d,s)=>d.r?s[0]!=null:d.prices?s.length===3:d.type==='target'?s.length===1:s.every(v=>v!=null);
export const solved=(d,s)=>full(d,s)&&(d.r?s[0]===d.solution[0]:d.prices?sum(d.prices,s)===d.goal:
  d.type==='target'?s[0]===d.goal:s.every((n,i)=>n===d.solution[i]));

export function hint(d,s){
  if(d.type==='target'){
    const way=search(s,d.goal);
    if(!way) return mistake('merge','undo');
    const [i,op,j]=way[0];
    const n=op==='+'?s[i]+s[j]:s[i]-s[j];
    const line=op==='+'?'These stones make '+n+' together.':'The difference between these stones is '+n+'.';
    return {cells:['n'+i,op,'n'+j],line,action:way[0]};
  }
  if(d.prices){
    const bad=s.find(i=>!d.solution.includes(i));
    if(bad!=null) return mistake('n'+bad,bad);
    const i=d.solution.find(j=>!s.includes(j));
    const left=d.goal-sum(d.prices,[...s,i]);
    const line=s.length===2?'This price matches what is left.':
      'This plant leaves '+left+' to spend on '+(2-s.length)+' more.';
    return {cells:['n'+i],line,action:i};
  }
  const bad=s.findIndex((v,i)=>i<d.solution.length&&v!=null&&v!==d.solution[i]);
  if(bad>=0) return mistake('n'+bad,[bad,null]);
  if(d.type==='bed'){
    const line=d.h?'Count the rows, then subtract the gap.':'Count groups of '+d.c+' up to '+d.r*d.c+'.';
    const rows=s[1]||0;
    if(rows<d.r) return {cells:['row'+rows],look:'Look at one row.',line,action:'row'};
    return {cells:['n0'],line,action:[0,d.solution[0]]};
  }
  const trio=sums.find(ids=>ids.filter(i=>s[i]==null).length===1);
  const i=trio.find(j=>s[j]==null);
  const line=i===trio[0]?'Add the two stones below.':'Subtract the lower stone from the top one.';
  return {cells:['n'+i,...trio.map(j=>'n'+j)],line,action:[i,d.solution[i]]};
}
