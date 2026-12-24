import {group,tile,picture} from './board.js';
import {flow,turn} from './pipes.js';

function channel(v,wet){
  const ports=['50 -2','102 50','50 102','-2 50'].filter((_,i)=>v&(1<<i));
  const path=ports.length===2?'M'+ports[0]+' Q50 50 '+ports[1]:ports.map(p=>'M50 50L'+p).join('');
  const strokes=[[55,'#74401e'],[49,'#e1a26a'],[39,'#ffce96'],[32,'#874729'],
    [25,wet?'#0089b5':'#b76b3b'],[16,wet?'#34e5ff':'#aa6037']];
  if(wet) strokes.push([5,'#d5ffff']);
  return '<svg viewBox="0 0 100 100">'+strokes.map(([w,c])=>
    '<path d="'+path+'" stroke="'+c+'" stroke-width="'+w+'"/>').join('')+'</svg>';
}

export function channels(ui){
  const {board,data:d,play}=ui, field=group(board,'channels');
  const tiles=d.given.map((v,i)=>{
    const end=d.ends.indexOf(i);
    const name=end===0?'Spring':end>0?'Flower':v?'Turn channel':'Grass';
    const b=tile(field,'w'+i,name,()=>play(i),'pipe');
    b.disabled=!d.order.includes(i);
    const trough=group(b,'trough');
    if(end>=0) picture(group(b,end?'thirsty':'source'),['spring','rose','sunflower','dahlia'][end]);
    return {b,trough};
  });
  const demo='w'+(d.order.find(i=>turn(d.given[i])!==d.solution[i])??d.order[0]);
  ui.demo=[demo,demo];
  let previous=[], flowing=new Set();
  return s=>{
    const wet=flow(d,s);
    tiles.forEach(({b,trough},i)=>{
      const active=wet.has(i);
      if(previous[i]===s[i]&&flowing.has(i)===active) return;
      b.classList.toggle('running',active);
      if(s[i]) trough.innerHTML=channel(s[i],active);
    });
    previous=s;
    flowing=wet;
  };
}
