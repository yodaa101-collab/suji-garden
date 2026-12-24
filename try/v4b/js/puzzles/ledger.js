import {group,tile,picture,drag} from './board.js';
import {blooms} from './flowers.js';
import {range} from './shared.js';

function bug(parent,bee){
  const icon=group(parent,'bug');
  if(!bee) return picture(icon,'butterfly');
  icon.innerHTML='<svg viewBox="0 0 60 60"><g transform="rotate(-25 30 30)" stroke="#422918" stroke-width="3">'+
    '<path d="M30 32C-8 12 22 -6 30 24C45 -8 65 18 30 32" fill="#e3ffff"/>'+
    '<ellipse cx="27" cy="36" rx="20" ry="13" fill="#ffc620"/><path d="M19 25V47M30 24V48" stroke-width="6"/>'+
    '<circle cx="45" cy="34" r="9" fill="#37241c"/><circle cx="48" cy="32" r="2" fill="white" stroke="none"/></g></svg>';
}
function example(log){
  const sample=group(log,'example');
  for(const [i,flowers] of [['Code',['rose','sunflower','lavender','tulip']],['Try',['rose','dahlia','sunflower','moonflower']]]){
    const row=group(sample,'example-row');
    row.append(i);
    for(const f of flowers) picture(group(row,'sample'),f);
    if(i==='Try'){bug(row,true);bug(row,false);}
  }
  sample.onanimationend=()=>sample.remove();
}

export function ledger(ui){
  const {board,record,data:d,play}=ui, log=group(board,'ledger'), tools=group(board,'decoder');
  const legend=group(tools,'legend');
  bug(legend,true);legend.append('Right place');
  bug(legend,false);legend.append('Other place');
  const palette=group(tools,'palette'), row=group(tools,'guess');
  const put=(i,v)=>play([i,v??null]);
  const slots=range(4).map(i=>tile(row,'slot'+i,'Place '+(i+1),()=>{
    record.pick={spot:i};ui.paint();
  },'socket'));
  const flowers=d.palette.map(v=>{
    const b=tile(palette,'f'+v,blooms[v],()=>{
      const i=record.pick.spot??ui.state.picks.indexOf(null);
      if(i>=0) put(i,v);
      else if(ui.state.picks.includes(v)) put(ui.state.picks.indexOf(v),null);
    });
    picture(b,blooms[v]);
    drag(b,v,slots,put);
    return b;
  });
  const check=tile(tools,'check','Check',()=>play('check'),'primary');
  check.textContent='Check';
  ui.demo=['f'+d.palette.find(v=>v!==d.solution[0]),'slot0'];
  const rows=range(7).map(i=>{
    const r=group(log,'attempt');
    r.dataset.id='try'+i;
    return r;
  });
  if(ui.first) example(log);
  return ({picks,tries},{spot})=>{
    if(record.moves.length||record.hints) log.querySelector('.example')?.remove();
    const done=tries.length===7||tries.at(-1)?.marks[0]===4;
    slots.forEach((b,i)=>{
      picture(b,blooms[done?d.solution[i]:picks[i]]);
      b.classList.toggle('picked',!done&&i===(spot??picks.indexOf(null)));
    });
    flowers.forEach((b,i)=>b.classList.toggle('used',picks.includes(d.palette[i])));
    check.disabled=done||picks.includes(null);
    check.textContent=done?'Code':'Check';
    rows.forEach((r,i)=>{
      r.replaceChildren(String(i+1));
      const t=tries[i];
      for(const j of range(4)) picture(group(r,'sample'),blooms[t?.row[j]]);
      if(t) for(const j of range(t.marks[0]+t.marks[1])) bug(r,j<t.marks[0]);
    });
  };
}
