export const fruits = ['apple', 'banana', 'grapes', 'mango'];
export function random(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(values, draw) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}


export const range = n => Array.from({length:n}, (_,i)=>i);
export const replace = (list,i,v) => list.map((x,j)=>j===i?v:x);
export const mistake = (cell,action) => ({cells:[cell],line:'Look at this one again.',error:true,action});
