import { rig } from './camera.js';

let context, master, noise, night=false, enabled=true;
const tracks=[];
export const audible=()=>enabled;

async function ambience(file,index){
  const response=await fetch('./assets/sounds/'+file+'.mp3');
  const buffer=await context.decodeAudioData(await response.arrayBuffer());
  // Blend the tail into the first second, then loop from the end of that overlap.
  const n=Math.min(buffer.sampleRate,Math.floor(buffer.length/4));
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const data=buffer.getChannelData(channel);
    for(let i=0;i<n;i++){
      const t=i/n, j=data.length-n+i;
      data[j]=data[j]*Math.cos(t*Math.PI/2)+data[i]*Math.sin(t*Math.PI/2);
    }
  }
  const loop=context.createBufferSource(), gain=tracks[index]=context.createGain();
  gain.gain.value=0;
  loop.buffer=buffer;
  loop.loop=true;
  loop.loopStart=n/buffer.sampleRate;
  loop.connect(gain).connect(master);
  loop.start(0,loop.loopStart);
  daylight(night);
}

export function daylight(dark){
  night=dark;
  tracks.forEach((g,i)=>g.gain.setTargetAtTime(i===Number(dark)?.16:0,context.currentTime,1.3));
}

export async function prepareSound(){
  if(!window.AudioContext) return;
  context=new AudioContext();
  context.suspend().catch(()=>{});
  master=context.createGain();
  master.gain.value=.55;
  master.connect(context.destination);
  noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
  const data=noise.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  await Promise.allSettled(['birds','crickets'].map(ambience));
}

function unlock(){
  if(!enabled||document.hidden||!window.AudioContext) return;
  if(context?.state==='suspended') context.resume();
}
document.addEventListener('pointerdown',unlock,true);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) context?.suspend();
  else if(context&&enabled) unlock();
});

export function sound(on,start=true){
  enabled=on;
  if(on&&start) unlock();
  else context?.suspend();
}
export function duck(talking){
  if(master) master.gain.setTargetAtTime(talking?.13:.55,context.currentTime,talking?.04:.35);
}

const sounds={
  hoof:[145,.125,.72], splash:[1550,.46,.24], rain:[2800,2.6,.083],
  leaves:[4100,.6,.1], drop:[255,.25,.56], chime:[740,1.5,.075], stone:[430,.085,.34]
};

export function play(key,at){
  if(!enabled||!context||context.state!=='running') return;
  const [hz,duration,level]=sounds[key], t=context.currentTime;
  const distance=at?Math.hypot(at.x-rig.view.x,at.z-rig.view.z):0;
  const chime=key==='chime', node=chime?context.createOscillator():context.createBufferSource();
  const gain=context.createGain(), filter=context.createBiquadFilter();
  if(chime) node.frequency.value=hz;
  else node.buffer=noise;
  filter.frequency.value=hz*(.9+.2*Math.random());
  node.connect(filter).connect(gain).connect(master);
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(level/(1+distance*.18),t+Math.min(.02,duration*.12));
  if(key==='rain') gain.gain.setValueAtTime(level/(1+distance*.18),t+1.85);
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  node.start(t);
  node.stop(t+duration);
}
