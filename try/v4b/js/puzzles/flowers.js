import { group, tile, picture } from './board.js';

export const blooms=['sunflower','lavender','rose','moonflower','tulip','dahlia'];
const names=['',...blooms];

export function flowers(ui){
  const {data,board,record,play}=ui;
  const grid=group(board,'beds'), tray=group(board,'flower-tray');
  function cell(i){
    const {flower,spot}=record.pick;
    if(data.given[i]) record.pick={flower:data.given[i]};
    else if(flower || ui.state[i]) return play([i,flower===ui.state[i]?0:flower||0]);
    else record.pick=spot===i?{}:{spot:i};
    ui.paint();
  }
  function choose(v){
    const {flower,spot}=record.pick;
    if(spot!=null) return play([spot,v]);
    record.pick=flower===v?{}:{flower:v};
    ui.paint();
  }
  const pots=data.given.map((v,i)=>tile(grid,'c'+i,'Row '+(1+Math.floor(i/6))+', column '+(1+i%6),
    ()=>cell(i),v?'soil':'grass'));
  const seeds=names.map((name,v)=>v&&tile(tray,'f'+v,name,()=>choose(v),'seedling'));
  const first=data.given.indexOf(0);
  ui.demo=['c'+first,'f'+(data.solution[first]%6+1)];
  return (s,{flower,spot})=>{
    pots.forEach((pot,i)=>{
      picture(pot,names[s[i]]);
      pot.classList.toggle('picked',spot===i || flower===s[i]);
    });
    seeds.forEach((b,v)=>{
      if(b){picture(b,names[v]);b.classList.toggle('picked',flower===v);}
    });
  };
}
