import {group,tile,picture} from './board.js';
import {range} from './shared.js';
import {labels} from './scales.js';

export const weigh=d=>'How much does the '+labels[d.ask]+' weigh?';

function scales(parent,pans,i){
  const row=group(parent,'brass');
  row.dataset.id='scale'+i;
  row.innerHTML='<svg viewBox="0 0 600 170" preserveAspectRatio="none">'+
    '<path d="M30 116L145 22 260 116 M340 116L455 22 570 116" stroke="#805431" stroke-width="3" fill="none"/>'+
    '<path d="M145 23H455M300 18V149" stroke="#6b3b13" stroke-width="15" stroke-linecap="round"/>'+
    '<path d="M145 21H455M298 18V149" stroke="#eeb950" stroke-width="7"/>'+
    '<circle cx="300" cy="23" r="16" fill="#ffde76" stroke="#975a1a" stroke-width="6"/></svg>';
  group(row,'foot');
  for(const items of pans){
    const pan=group(row,'pan');
    for(const item of items){
      const token=group(pan,typeof item==='number'?'weight':'fruit');
      if(typeof item==='number') token.textContent=item;
      else picture(token,item);
      if(items.at(-1)===item&&pans.every(p=>p.includes(item))) token.classList.add('common-fruit');
    }
  }
  return row;
}
export function balance(ui){
  const {board,data:d,record,play}=ui;
  const rack=group(board,'balances'), pad=group(board,'weigh');
  const rows=d.scales.map((pans,i)=>scales(rack,pans,i));
  const result=group(rows[d.first],'result'), fruit=d.scales[d.first][0][0];
  picture(result,fruit);
  result.append(' = '+d.weights[fruit]);
  const keys=range(12).map(i=>{
    const b=tile(pad,'k'+(i+1),i+1,()=>play(i+1),'stone digit');
    b.textContent=i+1;
    return b;
  });
  ui.demo=['scale'+d.first,'k'+(d.solution%12+1)];
  return s=>{
    rows[d.first].classList.toggle('subtract',record.hints>=2&&typeof ui.state!=='number');
    result.hidden=record.hints<3||typeof ui.state==='number';
    keys.forEach((b,i)=>b.classList.toggle('picked',i+1===s));
  };
}
