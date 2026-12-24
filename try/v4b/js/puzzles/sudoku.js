import { random, shuffle, range, replace, mistake } from './shared.js';

const six=range(6), cells=range(36), digits=six.map(i=>i+1);
const units=six.flatMap(i=>[
  six.map(j=>6*i+j), six.map(j=>6*j+i),
  six.map(j=>12*Math.floor(i/2)+3*(i%2)+6*Math.floor(j/3)+j%3)
]);
const peers=cells.map(i=>[...new Set(units.filter(u=>u.includes(i)).flat())]);

function single(s){
  const choices=s.map((v,i)=>v?[]:digits.filter(n=>!peers[i].some(j=>s[j]===n)));
  const i=choices.findIndex(c=>c.length===1);
  if(i>=0) return [i,choices[i][0],-1];
  for(const [k,unit] of units.entries()){
    for(const v of digits){
      const hits=unit.filter(j=>choices[j].includes(v));
      if(hits.length===1) return [hits[0],v,k];
    }
  }
}

export function make(seed){
  const draw=random(seed), n=14+Math.floor(draw()*3);
  const order=size=>shuffle(range(6/size),draw).flatMap(i=>shuffle(range(size),draw).map(j=>i*size+j));
  const symbols=shuffle(digits,draw), cols=order(3);
  const solution=order(2).flatMap(i=>cols.map(j=>symbols[(3*i+Math.floor(i/2)+j)%6]));
  for(;;){
    const taken=shuffle(cells,draw).slice(0,n);
    const given=solution.map((v,i)=>taken.includes(i)?v:0);
    const s=given.slice();
    for(let k=n;k<36;k++){
      const step=single(s);
      if(!step) break;
      s[step[0]]=step[1];
    }
    if(s.every(Boolean)) return {given,solution};
  }
}
export const start=d=>d.given.slice();
export const move=(d,s,[i,v])=>d.given[i]||!cells.includes(i)||v<0||v>6?s:replace(s,i,v);
export const solved=(d,s)=>s.every((n,i)=>n===d.solution[i]);
export const full=(d,s)=>s.every(Boolean);

export function hint(d,s){
  const bad=s.findIndex((n,i)=>n&&n!==d.solution[i]);
  if(bad>=0) return mistake('c'+bad,[bad,0]);
  const [i,v,k]=single(s);
  const line=k<0?'The other five grow in its row, column or box.':
    'Only this spot in the '+['row','column','box'][k%3]+' can grow that flower.';
  return {cells:['c'+i,'f'+v],line,action:[i,v]};
}
