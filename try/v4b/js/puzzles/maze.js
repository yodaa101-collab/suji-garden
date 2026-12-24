import { group, tile, picture } from './board.js';
import { range } from './shared.js';

export function maze(ui){
  const {board,data:d,play}=ui;
  const field=group(board,'maze'), sign=group(board,'sign');
  const steps=group(sign,'steps');
  group(sign,'best').textContent='Shortest: '+d.m;
  const cells=range(49).map(i=>{
    const hedge=d.hedges.includes(i);
    const b=tile(field,'p'+i,hedge?'Hedge':'Path '+(i+1),()=>{},hedge?'hedge':'trail');
    b.disabled=hedge;
    if(hedge){
      const joins=[i-7,i%7===6?-1:i+1,i+7,i%7?i-1:-1].map(j=>d.hedges.includes(j));
      const corners=joins.map((side,k)=>side||joins[(k+3)%4]?'0':'42%');
      b.style.setProperty('--corners',corners.join(' '));
    }
    return b;
  });
  const key=group(cells[d.key],'gold-key');
  key.innerHTML='<svg viewBox="0 0 80 80"><g transform="rotate(-38 40 40)" fill="#ffcf36" stroke="#895218" stroke-width="3">'+
    '<path d="M33 34v39h22V63H45v-6h9V47h-9V34Z"/><circle cx="39" cy="21" r="17"/>'+
    '<circle cx="39" cy="21" r="7" fill="#fff0b5"/></g></svg>';
  const ink=document.createElementNS('http://www.w3.org/2000/svg','svg');
  ink.setAttribute('viewBox','0 0 700 700');
  field.append(ink);
  let pointer;
  field.onpointerdown=e=>{
    if(!cells[ui.state.at(-1)].contains(e.target)) return;
    pointer=e.pointerId;
    field.setPointerCapture(pointer);
    ui.board.querySelector('.gesture')?.remove();
  };
  field.onlostpointercapture=()=>{pointer=null;};
  field.onpointermove=e=>{
    if(pointer!==e.pointerId || !e.buttons) return;
    const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('.trail');
    if(b) play(+b.dataset.id.slice(1));
  };
  ui.demo=['p'+d.start,'p'+d.easy];
  return s=>{
    ink.innerHTML=trail(s);
    steps.textContent='Steps: '+(s.length-1);
    cells.forEach((b,i)=>{
      if(i===d.key && !s.includes(i)){
        if(!key.isConnected) b.replaceChildren(key);
        return;
      }
      b.classList.toggle('unlocked',i===d.gate&&s.includes(d.key));
      picture(b,i===s.at(-1)?'tortoise':i===d.gate?'gate':i===d.end?'sunflower':null);
    });
  };
}

// Offset each directed stroke to its right, so the way back has its own arrows.
function trail(s){
  let marks='';
  for(let i=1;i<s.length;i++){
    const a=s[i-1], x=50+a%7*100, y=50+Math.floor(a/7)*100;
    const turn=[1,7,-1,-7].indexOf(s[i]-a)*90;
    marks+='<g transform="translate('+x+' '+y+') rotate('+turn+')">'+
      '<path d="M0 0 Q0 10 12 10 H88 Q100 10 100 0" fill="none" stroke="#086962" stroke-width="10" stroke-linecap="round"/>'+
      '<path d="M42 1L57 10 42 19" fill="none" stroke="#fffbb0" stroke-width="5"/></g>';
  }
  return marks;
}
