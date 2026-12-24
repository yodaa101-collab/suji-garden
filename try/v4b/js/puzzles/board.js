import { element, button } from '../ui.js';
import { photo } from '../garden.js';

export function tile(parent,id,label,tap,style='tile'){
  const b=button('',tap,style);
  directTouch(b);
  b.dataset.id=id;
  b.setAttribute('aria-label',label);
  parent.append(b);
  return b;
}

export function directTouch(b){
  let origin,handled;
  b.onpointerdown=e=>{handled=false;origin=[e.pointerId,e.clientX,e.clientY];};
  b.addEventListener('click',e=>{
    if(e.detail && (handled||b.closest('[data-screen=puzzle]'))) e.stopImmediatePropagation();
  },true);
  b.onpointerup=e=>{
    if(!b.closest('[data-screen=puzzle]')) return;
    handled=true;
    if(origin?.[0]===e.pointerId && Math.hypot(e.clientX-origin[1],e.clientY-origin[2])<15) b.click();
    origin=null;
  };
}

export function picture(b,name){
  if(name && b.firstChild?.dataset.kind===name || !name && !b.firstChild) return;
  b.replaceChildren();
  if(name){
    const img=photo(name);
    img.dataset.kind=name;
    b.append(img);
  }
}

export function group(board,style){
  const div=element('div','',style);
  board.append(div);
  return div;
}

export function demonstrate(board,[from,to]){
  const hand=element('div','','gesture');
  hand.innerHTML='<svg viewBox="0 0 64 72"><path d="M20 41V10a6 6 0 0 1 12 0v19q5-8 11 0 8-4 10 4 9-2 9 9l-3 16-7 11H26L6 45Q0 34 11 35Z" fill="#ffdcac" stroke="#71452b" stroke-width="3"/></svg>';
  const center=id=>{
    const r=board.querySelector('[data-id="'+id+'"]').getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  };
  const [x,y]=center(from), [a,b]=center(to);
  hand.style.cssText='left:'+x+'px;top:'+y+'px;--dx:'+(a-x)+'px;--dy:'+(b-y)+'px';
  board.append(hand);
  hand.onanimationend=()=>hand.remove();
}
export function drag(b,i,slots,put){
  b.addEventListener('pointerdown',e=>b.setPointerCapture(e.pointerId));
  b.onpointermove=e=>{
    if(!b.hasPointerCapture(e.pointerId)) return;
    const r=b.getBoundingClientRect();
    b.firstChild.style.transform='translate('+(e.clientX-r.x-r.width/2)+'px,'+(e.clientY-r.y-r.height/2)+'px)';
    b.style.zIndex=4;
  };
  b.onlostpointercapture=()=>{
    b.style.zIndex='';
    b.firstChild.style.transform='';
  };
  b.addEventListener('pointerup',e=>{
    const j=slots.indexOf(document.elementFromPoint(e.clientX,e.clientY)?.closest('.socket'));
    if(j>=0){
      b.releasePointerCapture(e.pointerId);
      put(j,i);
    }
  });
}
