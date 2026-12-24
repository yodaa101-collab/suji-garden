import { puzzles } from './puzzles/index.js';
import { element, button } from './ui.js';
import { demonstrate, group, directTouch } from './puzzles/board.js';
import { speaker, say } from './voice.js';
import { save } from './storage.js';

export function puzzleScreen(state,screen,later,back,next){
  const record=state.session.puzzle, {kind,seed}=record;
  const {game,view,question,title}=puzzles[kind], data=game.make(seed);
  const panel=element('section','','card puzzle-card');
  const header=element('header'), words=element('h2'), line=element('p',question(data));
  const board=group(panel,'board '+kind), controls=group(panel,'controls');
  const ui={first:!state.demos.includes(kind),data,board,record,panel,line,words};
  const undo=button('Undo',()=>ui.play('undo')), help=button('',()=>ui.hint(),'primary help');
  const resume=button('Later',back), onward=button('Next',next,'primary next-button');
  const retry=button(game.fresh||'Try again',()=>{
    if(!game.fresh) return ui.restart();
    Object.assign(record,{seed:seed+1,moves:[],pick:{},hints:0,done:false,shown:false});
    state.stats[record.key].played++;
    panel.remove();
    puzzleScreen(state,screen,later,back,next);
  });
  const hear=speaker(()=>question(data));
  header.append(words,line,hear);
  line.setAttribute('aria-live','polite');
  panel.prepend(header);
  controls.append(undo,help,resume,retry,onward);
  for(const b of [hear,undo,help,resume,retry,onward]) directTouch(b);
  screen.append(panel);
  mount(Object.assign(ui,{undo,help,resume,onward,retry}),
    {game,view,question,title,state,later});
}

function mount(ui,context){
  const {data,board,record}=ui;
  const {game,view,later}=context;
  const {moves}=record;
  function restart(){
    moves.length=0;
    record.done=board.inert=false;
    rebuild();
    ui.paint();
  }
  Object.assign(ui,{play,hint,restart,say});
  function rebuild(){
    ui.state=game.start(data);
    for(const a of moves){
      ui.before=ui.state;
      ui.state=game.move(data,ui.state,a);
    }
  }
  rebuild();
  const draw=view(ui);
  function play(action,auto=false){
    if(record.done || (record.auto&&!auto)) return;
    if(action==='undo'){
      moves.pop();
      rebuild();
    }else{
      const updated=game.move(data,ui.state,action);
      if(updated===ui.state) return;
      ui.before=ui.state;
      ui.state=updated;
      moves.push(action);
    }
    record.pick={};
    ui.paint();
  }
  function hint(){
    if(record.hints===3){
      record.auto=record.shown=true;
      return show();
    }
    const step=game.hint(data,ui.state);
    record.hints++;
    if(record.hints===3) play(step.action);
    else ui.paint(step);
  }
  function show(){
    if(!record.auto || record.done) return;
    const step=game.hint(data,ui.state,true);
    ui.paint(step);
    later(()=>{play(step.action,true);later(show,240);},530);
  }
  connect(ui,context,draw);
  if(record.auto) show();
}

function connect(ui,context,draw){
  const {data,board,record,panel,line,words,undo,help,resume,onward,retry}=ui;
  const {game,question,title,state,later}=context;
  const {moves,kind}=record;
  function celebrate(long){
    if(!record.done){
      record.done=true;
      record.auto=false;
      if(!long) state.stats[record.key][record.shown?'shown':record.hints?'helped':'alone']++;
      panel.classList.add('bloom');
      later(()=>{onward.hidden=false;panel.classList.remove('bloom');},1900);
    }else onward.hidden=false;
    board.inert=true;
    retry.hidden=!long;
    onward.textContent=long?'Go on':'Next';
    return long || game.success || 'The garden is blooming!';
  }
  function paint(step){
    const s=ui.state, done=game.solved(data,s), long=game.long?.(data,s);
    words.textContent=title;
    record.tip=step;
    board.querySelector('.gesture')?.remove();
    board.inert=!!record.auto;
    draw(s,record.pick);
    for(const b of board.querySelectorAll('[data-id]')){
      b.classList.toggle('lit',!!step && (record.hints===1?step.cells[0]===b.dataset.id:step.cells.includes(b.dataset.id)));
    }
    undo.disabled=!moves.length || record.auto;
    help.disabled=!!record.auto;
    help.textContent=record.hints===3?'Show me':'Hint';
    if(record.hints<3) help.append(element('span','●'.repeat(3-record.hints)+'○'.repeat(record.hints),'dots'));
    undo.hidden=help.hidden=resume.hidden=!!(done||long);
    onward.hidden=retry.hidden=true;
    const message=step && (step.error||record.hints>1?step.line:step.look||'What fits here?');
    line.textContent=done||long?celebrate(long):message ||
      (game.full?.(data,s)?'Not yet. Something does not fit.':question(data));
    save(state);
  }
  ui.paint=paint;
  paint(record.tip);
  if(ui.first){
    state.demos.push(kind);
    demonstrate(board,ui.demo);
    save(state);
  }
}
