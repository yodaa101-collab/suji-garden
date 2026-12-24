import { group, tile, picture } from './board.js';
import { range } from './shared.js';

const plants=['sunflower','lavender','rose','lotus','tulip','hibiscus'];
export function question(d){
  if(d.prices) return 'Can you spend exactly '+d.goal+' on three plants?';
  if(d.type==='target') return 'Can you make '+d.goal+' with all four stones?';
  if(d.type==='pyramid') return 'Does each pair add up to the stone above?';
  return d.h?'How many flowers are left?':d.c+' in each row, '+d.c*d.r+' flowers — how many rows?';
}

export function stones(ui){
  const {data:d,board}=ui;
  const field=group(board,'lawn '+d.type);
  if(d.prices) return shop(ui,field);
  if(d.type==='target') return target(ui,field);
  if(d.h!=null) flowers(field,d);
  const pots=d.given.map((v,i)=>{
    const b=tile(field,'n'+i,'Stone '+(i+1),()=>{
      if(v==null){ui.record.pick={spot:i};ui.paint();}
    },'stone');
    b.disabled=v!=null;
    if(!d.r) b.style.gridColumn=([4,3,5,2,4,6,1,3,5,7][i])+' / span 2';
    return b;
  });
  const pad=group(board,'digits');
  function key(n){
    const {spot,typing}=ui.record.pick;
    const i=spot??ui.state.indexOf(null);
    if(i<0) return;
    const v=n===10?null:typing?ui.state[i]*10+n:n;
    ui.play([i,v>50?n:v]);
    ui.record.pick={spot:i,typing:!typing&&n>0&&n<=5};
    if(!ui.record.done) ui.paint();
  }
  range(11).forEach(n=>tile(pad,'k'+n,n===10?'Clear':n,()=>key(n),'stone digit').textContent=n===10?'Clear':n);
  const first=d.given.indexOf(null);
  ui.demo=['n'+first,'k'+(d.solution[first]%8+1)];
  return (s,{spot})=>pots.forEach((b,i)=>{
    if(d.r){
      field.querySelectorAll('.row').forEach((r,j)=>r.classList.toggle('counted',j<s[1]));
      field.classList.toggle('clear-sky',s[1]>0||s[0]===d.solution[0]);
    }
    b.textContent=s[i]??'?';
    b.classList.toggle('picked',i===(spot??s.indexOf(null)));
  });
}

function flowers(field,d){
  const plot=group(field,'plot');
  plot.dataset.id='rows';
  for(const i of range(d.r)){
    const row=group(plot,'row');
    row.dataset.id='row'+i;
    for(const j of range(d.c)){
      const pot=group(row,'bud');
      if(i<d.r-d.h||j<d.c-d.w) picture(pot,plants[d.flower]);
      else pot.classList.add('empty');
    }
  }
  if(!d.h) group(plot,'cloud');
}

function target(ui,field){
  const {record,data:d,play}=ui;
  const goal=group(field,'goal');
  goal.textContent=d.goal;
  const last=group(field,'calculation');
  last.dataset.id='merge';
  const stones=group(field,'pile'), signs=group(field,'pile');
  function choose(i){
    const {first,op}=record.pick;
    if(op&&first!==i) return play([first,op,i]);
    record.pick=first===i?{}:{first:i};
    ui.paint();
  }
  const pots=range(4).map(i=>tile(stones,'n'+i,'Number',()=>choose(i),'stone'));
  const ops=['+','−'].map(op=>{
    const b=tile(signs,op,op,()=>{
      if(record.pick.first!=null){record.pick.op=op;ui.paint();}
    },'stone');
    b.textContent=op;
    return b;
  });
  ui.demo=['n0','+'];
  return (s,{first,op})=>{
    const a=record.moves.at(-1);
    const prev=ui.before;
    last.textContent='';
    if(a){
      const [i,sign,j]=a, result=s[i-(j<i?1:0)];
      last.textContent=[prev[i],sign,prev[j],'=',result].join(' ');
    }
    pots.forEach((b,i)=>{
      b.hidden=i>=s.length;
      b.textContent=s[i]??'';
      b.classList.toggle('picked',first===i);
    });
    for(const b of ops) b.classList.toggle('picked',op===b.textContent);
  };
}

function shop(ui,field){
  const {data:d,play}=ui;
  const total=group(field,'total');
  const items=d.prices.map((price,i)=>{
    const b=tile(field,'n'+i,plants[i]+' '+price,()=>play(i),'tile');
    picture(b,plants[i]);
    b.append(String(price));
    return b;
  });
  ui.demo=['n'+range(6).find(i=>!d.solution.includes(i)),'n0'];
  return s=>{
    const spent=s.reduce((n,i)=>n+d.prices[i],0);
    total.textContent=spent>50?'Over by '+(spent-d.goal):spent+' of '+d.goal+' spent';
    items.forEach((b,i)=>b.classList.toggle('picked',s.includes(i)));
  };
}
