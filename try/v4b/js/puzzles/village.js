import { group, tile, picture, drag } from './board.js';
import { range } from './shared.js';

const names=['Rabbit','Duck','Bird','Tortoise','Apple','Banana','Mango','Strawberry','Tree','Burrow','Nest','Pond'];
const images=['rabbit','duck','bird','tortoise','redApple','yellowBanana','goldMango','berry'];
function icon(b,i){
  const art=group(b,'icon');
  if(i>=8) art.classList.add('home'+i);
  else picture(art,images[i]);
}
function clue(ui,list,[a,b,no],i){
  const lives=no?' does not live in the ':' lives in the ';
  const food=no?' is not in the ':' is in the ';
  const link=b<8?' eats the ':a<4?lives:food;
  const text='The '+names[a].toLowerCase()+link+names[b].toLowerCase()+'.';
  const line=tile(list,'l'+i,text,()=>{
    const {dim}=ui.record;
    ui.record.dim=dim.includes(i)?dim.filter(n=>n!==i):[...dim,i];
    ui.paint();
    ui.say('clue',text,true);
  },'clue-line');
  icon(line,a);
  line.append(text);
  icon(line,b);
  return line;
}
export function village(ui){
  const {board,record,data,play}=ui;
  const lawn=group(board,'village'), tray=group(lawn,'pantry');
  function put(i,v=record.pick.item){
    if(v==null && ui.state[i]==null) return;
    play([i,v??null]);
  }
  const slots=range(8).map(i=>{
    if(i<4) icon(lawn,i+8);
    const b=tile(lawn,'h'+i,names[8+i%4]+(i<4?' animal':' food'),()=>put(i),'socket');
    b.style.gridArea=(i%4+1)+'/'+(i<4?2:3);
    return b;
  });
  const tokens=range(8).map(i=>{
    const b=tile(tray,'a'+i,names[i],()=>{
      record.pick=record.pick.item===i?{}:{item:i};
      ui.paint();
    },'tile');
    picture(b,images[i]);
    drag(b,i,slots,put);
    return b;
  });
  const list=group(board,'clues');
  const clues=data.clues.map((pair,i)=>clue(ui,list,pair,i));
  ui.demo=['a0','h'+((data.solution.indexOf(0)+1)%4)];
  return (s,{item})=>{
    tokens.forEach((b,i)=>{
      b.classList.toggle('picked',i===item);
      b.classList.toggle('used',s.includes(i));
    });
    slots.forEach((b,i)=>picture(b,images[s[i]]));
    clues.forEach((b,i)=>b.classList.toggle('used',record.dim.includes(i)));
  };
}
