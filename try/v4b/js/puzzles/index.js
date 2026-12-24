import * as pattern from './pattern.js';
import { matrix } from './matrix.js';
import * as code from './code.js';
import { ledger } from './ledger.js';
import * as scales from './scales.js';
import { balance, weigh } from './balance.js';
import * as pipes from './pipes.js';
import { channels } from './channels.js';
import * as homes from './homes.js';
import { village } from './village.js';
import * as number from './number.js';
import { stones, question } from './stones.js';
import * as path from './path.js';
import { maze } from './maze.js';
import * as sudoku from './sudoku.js';
import { flowers } from './flowers.js';

export const puzzles = {
  pipes:{title:'Water pipes',game:pipes,view:channels,question:()=>'Can you water all three flowers without leaks?'},
  sudoku:{title:'Garden sudoku',game:sudoku,view:flowers,question:()=>'Six flowers in each row, column and box?'},
  number:{game:number,view:stones,title:'Number garden',question,groups:{sums:'Plus / minus',times:'Times'}},
  homes:{game:homes,view:village,title:'Who lives where?',question:()=>'Who lives here and what do they eat?'},
  code:{title:'Flower code',game:code,view:ledger,question:()=>'Which four flowers are hiding in order?'},
  path:{game:path,view:maze,title:'Shortest path',question:()=>'Which way to the key, gate and flower?'},
  scales:{title:'Balance scales',game:scales,view:balance,question:weigh},
  pattern:{title:'Two-rule pattern',game:pattern,view:matrix,question:()=>'Which flowers fit both rules?'},
};

export function begin(state,seed){
  const kinds=Object.keys(puzzles);
  const kind=kinds[state.cursor++ % kinds.length], {game}=puzzles[kind];
  while(game.variant && game.variant(seed)===state.lastVariant) seed++;
  if(game.variant) state.lastVariant=game.variant(seed);
  const key=game.category?.(seed) || kind;
  const stats=state.stats[key]??={played:0,alone:0,helped:0,shown:0};
  stats.played++;
  state.session.puzzle={kind,seed,key,moves:[],hints:0,pick:{},dim:[]};
}
