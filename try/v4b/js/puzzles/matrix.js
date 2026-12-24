import {tile,picture,group} from './board.js';
import {blooms} from './flowers.js';

function plant(parent,triple){
  if(!triple){parent.textContent='?';return;}
  const [kind,n,size]=triple;
  parent.replaceChildren();
  const bunch=group(parent,'bunch size'+size);
  for(let i=0;i<n;i++) picture(group(bunch,'petal'),blooms[kind]);
}
export function matrix(ui){
  const {board,data:d,play}=ui, field=group(board,'matrix'), tray=group(board,'choices');
  const plots=d.grid.map((v,i)=>{
    const plot=group(field,'plot-cell');
    plot.dataset.id='m'+i;
    plant(plot,v);
    return plot;
  });
  const options=d.choices.map((v,i)=>{
    const b=tile(tray,'a'+i,v[1]+' '+blooms[v[0]],()=>play(i));
    plant(b,v);
    return b;
  });
  ui.demo=['m'+d.gap,'a'+((d.solution+1)%6)];
  return ({pick,removed})=>{
    plant(plots[d.gap],d.choices[pick]);
    options.forEach((b,i)=>{
      b.classList.toggle('picked',pick===i);
      b.disabled=removed.includes(i);
    });
  };
}
