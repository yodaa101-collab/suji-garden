import {range,random,shuffle,mistake} from './shared.js';

export function make(seed){
  const draw=random(seed), [a,b,c]=shuffle(['redApple','yellowBanana','goldMango'],draw);
  const n=1+(seed%1726*821+91)%1726;
  const weights=range(3).map(i=>1+Math.floor(n/12**i)%12);
  const [x,y,z]=weights, copies=draw()<.5?1:2;
  const first=[...Array(copies).fill(a),c];
  const scales=shuffle([[first,[x*copies,c]],[[a,b],[x+y]],[[b,c],[y+z]]],draw);
  // Break an extreme sum (2 or 24) so it cannot pin down the requested fruit alone.
  if(y===z&&(z===1||z===12)){
    const row=scales.find(([left])=>left[0]===b);
    row[0].push(a);
    row[1]=[x+y+z];
  }
  return {scales,first:scales.findIndex(([l])=>l===first),ask:c,weights:{[a]:x,[b]:y,[c]:z},solution:z};
}
export const start=()=>null;
export const move=(d,s,v)=>v;
export const full=(d,s)=>typeof s==='number';
export const solved=(d,s)=>s===d.solution;
export function hint(d,s){
  if(s==='reveal') return {cells:['k'+d.solution],line:'Now follow the other two scales.',action:d.solution};
  if(s!=null) return mistake('k'+s,null);
  return {cells:['scale'+d.first],look:'Which fruit is on both pans?',
    line:'Take the '+labels[d.ask]+' off both sides.',action:'reveal'};
}
export const labels={redApple:'apple',yellowBanana:'banana',goldMango:'mango'};
export const success='The scales balance!';
